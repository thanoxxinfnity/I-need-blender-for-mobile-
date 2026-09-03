import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useRigStore } from '../store/rigStore';
import {
  BlinkTimer,
  MicAnalyser,
  findFaceTargets,
  liveFace,
  setMorph,
  visemeWeights,
  type Viseme,
} from '../utils/faceRuntime';

const VISEMES: Viseme[] = ['A', 'I', 'U', 'E', 'O'];

/** Applies microphone lip sync, blinking and eye look-at to the bound rig. */
export default function FaceDriver() {
  const riggedGroup = useRigStore((s) => s.riggedGroup);
  const skeletonBones = useRigStore((s) => s.skeletonBones);
  const lipSync = useRigStore((s) => s.lipSync);
  const autoBlink = useRigStore((s) => s.autoBlink);
  const eyeLook = useRigStore((s) => s.eyeLook);
  const setLipSync = useRigStore((s) => s.setLipSync);

  const targets = useMemo(() => (riggedGroup ? findFaceTargets(riggedGroup) : null), [riggedGroup]);
  const mic = useRef<MicAnalyser>(new MicAnalyser());
  const blink = useRef(new BlinkTimer());
  const jawOpen = useRef(0);

  useEffect(() => {
    const analyser = mic.current;
    if (lipSync) {
      analyser.start().catch((err) => {
        console.error(err);
        alert('Could not use the microphone: ' + (err as Error).message);
        setLipSync(false);
      });
    } else {
      analyser.stop();
    }
  }, [lipSync, setLipSync]);

  useEffect(() => {
    const analyser = mic.current;
    return () => analyser.stop();
  }, []);

  useFrame(() => {
    if (!targets || !skeletonBones) return;
    const now = performance.now();

    // --- mouth ---------------------------------------------------------------
    const reading = lipSync && mic.current.running ? mic.current.read() : { level: 0, brightness: 0.5 };
    liveFace.level = reading.level;

    const hasVisemes = VISEMES.some((v) => targets.visemes[v]?.length);
    if (hasVisemes) {
      const weights = visemeWeights(reading);
      for (const v of VISEMES) {
        for (const entry of targets.visemes[v] ?? []) setMorph(entry, weights[v]);
      }
    }

    const jaw = skeletonBones['Jaw'];
    const jawEnd = skeletonBones['JawEnd'];
    if (jaw && jawEnd) {
      // Without expression shapes the jaw bone carries the mouth movement. Its
      // opening direction follows wherever the chin actually points.
      const target = hasVisemes ? reading.level * 0.35 : reading.level;
      jawOpen.current += (target - jawOpen.current) * 0.4;
      const chin = new THREE.Vector3();
      const pivot = new THREE.Vector3();
      jawEnd.getWorldPosition(chin);
      jaw.getWorldPosition(pivot);
      const facing = chin.z - pivot.z >= 0 ? 1 : -1;
      jaw.rotation.x = facing * jawOpen.current * THREE.MathUtils.degToRad(17);
      liveFace.jawDegrees = Math.abs(THREE.MathUtils.radToDeg(jaw.rotation.x));
    }

    // --- eyes ----------------------------------------------------------------
    const closed = autoBlink ? blink.current.update(now) : 0;
    if (targets.blink.length) {
      for (const entry of targets.blink) setMorph(entry, closed);
    }

    if (eyeLook) {
      const t = now / 1000;
      // Slow idle wander, so the eyes never look dead.
      const yaw = Math.sin(t * 0.6) * 0.18 + Math.sin(t * 0.23) * 0.1;
      const pitch = Math.sin(t * 0.45 + 1.2) * 0.08;
      for (const id of ['LeftEye', 'RightEye']) {
        const eye = skeletonBones[id];
        if (!eye) continue;
        eye.rotation.y = yaw;
        eye.rotation.x = pitch;
      }
    }
  });

  return null;
}
