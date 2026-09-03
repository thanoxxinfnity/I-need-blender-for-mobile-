import * as THREE from 'three';

/**
 * Live face driving: microphone lip sync, blinking and eye look-at.
 *
 * Models come with wildly different naming for expression shapes (VRM uses
 * A/I/U/E/O, VRChat uses vrc.v_aa..., ARKit uses jawOpen/eyeBlinkLeft), so the
 * shapes are matched by pattern. A model with no expression shapes at all still
 * gets mouth movement, driven through the rig's Jaw bone instead.
 */

export type Viseme = 'A' | 'I' | 'U' | 'E' | 'O';

export interface FaceTargets {
  /** Meshes that own morph targets, with the index of each matched shape. */
  visemes: Partial<Record<Viseme, { mesh: THREE.Mesh; index: number }[]>>;
  blink: { mesh: THREE.Mesh; index: number }[];
  /** Every morph target found, for manual sliders. */
  all: { name: string; mesh: THREE.Mesh; index: number }[];
}

const VISEME_PATTERNS: [Viseme, RegExp][] = [
  ['A', /(^|[^a-z])(a|aa|ah)([^a-z]|$)|v_aa|jawopen|mouth_a|vowel_a/i],
  ['I', /(^|[^a-z])(i|ih|ee)([^a-z]|$)|v_ih|mouth_i|vowel_i/i],
  ['U', /(^|[^a-z])(u|ou|oo)([^a-z]|$)|v_ou|mouth_u|vowel_u|funnel|pucker/i],
  ['E', /(^|[^a-z])(e|eh)([^a-z]|$)|v_e|mouth_e|vowel_e/i],
  ['O', /(^|[^a-z])(o|oh)([^a-z]|$)|v_oh|mouth_o|vowel_o/i],
];

const BLINK_PATTERN = /blink|eyeclose|eye_close|eyesclosed/i;

export function findFaceTargets(root: THREE.Object3D): FaceTargets {
  const targets: FaceTargets = { visemes: {}, blink: [], all: [] };
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.morphTargetDictionary) return;
    for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
      targets.all.push({ name, mesh, index });
      if (BLINK_PATTERN.test(name)) targets.blink.push({ mesh, index });
      for (const [viseme, pattern] of VISEME_PATTERNS) {
        if (pattern.test(name)) {
          (targets.visemes[viseme] ??= []).push({ mesh, index });
          break;
        }
      }
    }
  });
  return targets;
}

/** Latest live values, shared with the UI without re-rendering every frame. */
export const liveFace = { level: 0, jawDegrees: 0 };

export function setMorph(entry: { mesh: THREE.Mesh; index: number }, value: number) {
  const influences = entry.mesh.morphTargetInfluences;
  if (influences) influences[entry.index] = THREE.MathUtils.clamp(value, 0, 1);
}

export interface MicReading {
  /** 0..1 loudness, already smoothed. */
  level: number;
  /** 0..1 brightness of the sound; separates "ee" from "oh". */
  brightness: number;
}

/** Microphone loudness and brightness, the two signals lip sync needs. */
export class MicAnalyser {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private time = new Float32Array(0) as Float32Array<ArrayBuffer>;
  private freq = new Uint8Array(0) as Uint8Array<ArrayBuffer>;
  private smoothed = 0;

  get running() {
    return !!this.analyser;
  }

  async start() {
    if (this.analyser) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const Ctx: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    if (ctx.state === 'suspended') await ctx.resume();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.5;
    ctx.createMediaStreamSource(stream).connect(analyser);

    this.stream = stream;
    this.ctx = ctx;
    this.analyser = analyser;
    this.time = new Float32Array(analyser.fftSize) as Float32Array<ArrayBuffer>;
    this.freq = new Uint8Array(analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close();
    this.stream = null;
    this.ctx = null;
    this.analyser = null;
    this.smoothed = 0;
  }

  read(): MicReading {
    if (!this.analyser || !this.ctx) return { level: 0, brightness: 0.5 };

    this.analyser.getFloatTimeDomainData(this.time);
    let sum = 0;
    for (let i = 0; i < this.time.length; i++) sum += this.time[i] * this.time[i];
    const rms = Math.sqrt(sum / this.time.length);
    // Speech sits well below full scale, so lift it into a usable 0..1 range.
    const level = THREE.MathUtils.clamp((rms - 0.006) * 14, 0, 1);
    // Rise fast, fall slower: mouths snap open and close more gently.
    this.smoothed = level > this.smoothed
      ? this.smoothed + (level - this.smoothed) * 0.6
      : this.smoothed + (level - this.smoothed) * 0.25;

    this.analyser.getByteFrequencyData(this.freq);
    const nyquist = this.ctx.sampleRate / 2;
    const binOf = (hz: number) =>
      THREE.MathUtils.clamp(Math.round((hz / nyquist) * this.freq.length), 0, this.freq.length - 1);
    let low = 0;
    let high = 0;
    for (let i = binOf(200); i < binOf(1000); i++) low += this.freq[i];
    for (let i = binOf(1800); i < binOf(4000); i++) high += this.freq[i];
    const brightness = low + high > 0 ? high / (low + high) : 0.5;

    return { level: this.smoothed, brightness };
  }
}

/**
 * Turns a microphone reading into viseme weights. Loudness opens the mouth;
 * brightness slides it between a rounded "oh" and a wide "ee".
 */
export function visemeWeights(reading: MicReading): Record<Viseme, number> {
  const { level, brightness } = reading;
  const wide = THREE.MathUtils.clamp((brightness - 0.32) * 3.2, 0, 1);
  return {
    A: level * (1 - Math.abs(wide - 0.5) * 1.4),
    I: level * wide * 0.9,
    E: level * wide * 0.5,
    O: level * (1 - wide) * 0.7,
    U: level * (1 - wide) * 0.45,
  };
}

/** Random, natural-looking blink timing. */
export class BlinkTimer {
  private next = 0;
  private start = 0;
  private open = true;

  /** Returns how closed the eyes should be, 0..1. */
  update(now: number): number {
    if (this.next === 0) this.next = now + 1500 + Math.random() * 3000;
    if (this.open && now >= this.next) {
      this.open = false;
      this.start = now;
    }
    if (!this.open) {
      const t = (now - this.start) / 160;
      if (t >= 1) {
        this.open = true;
        this.next = now + 1800 + Math.random() * 4000;
        return 0;
      }
      return Math.sin(t * Math.PI);
    }
    return 0;
  }
}
