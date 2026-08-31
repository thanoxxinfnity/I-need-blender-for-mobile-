import * as THREE from 'three';
import type { BoneDef, MeshBounds, Vec3 } from '../types';
import { autoFitPositions } from './autoFit';
import { collectWorldPoints } from './geometryBake';

/**
 * Geometry-driven auto-rig.
 *
 * Instead of scaling a template onto the bounding box (which lands bones in
 * mid-air whenever the model has hair, a skirt or wide sleeves), this reads the
 * actual mesh: it slices the model horizontally, clusters each slice to tell the
 * torso apart from the arms and legs, fits an axis through each limb, and places
 * every joint on the real anatomy. Anything it can't detect confidently falls
 * back to the proportional template, so it never produces a broken rig.
 */

const MAX_SAMPLES = 60000;
const NUM_SLICES = 160;

interface Cluster {
  minX: number;
  maxX: number;
  cx: number;
  cz: number;
  minZ: number;
  maxZ: number;
  count: number;
}

interface Slice {
  y: number;
  clusters: Cluster[];
  central: Cluster | null;
  total: number;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
  return sorted[i];
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return percentile(s, 0.5);
}

function buildSlices(pts: Float32Array, minY: number, height: number, gap: number): Slice[] {
  const bins: { x: number; z: number }[][] = Array.from({ length: NUM_SLICES }, () => []);
  for (let i = 0; i < pts.length; i += 3) {
    const t = (pts[i + 1] - minY) / height;
    const si = Math.min(NUM_SLICES - 1, Math.max(0, Math.floor(t * NUM_SLICES)));
    bins[si].push({ x: pts[i], z: pts[i + 2] });
  }

  return bins.map((bin, i) => {
    const y = minY + ((i + 0.5) / NUM_SLICES) * height;
    bin.sort((a, b) => a.x - b.x);
    const clusters: Cluster[] = [];
    let sumX = 0;
    let sumZ = 0;
    let cur: Cluster | null = null;
    for (const p of bin) {
      if (!cur || p.x - cur.maxX > gap) {
        if (cur) {
          cur.cx = sumX / cur.count;
          cur.cz = sumZ / cur.count;
        }
        cur = { minX: p.x, maxX: p.x, cx: p.x, cz: p.z, minZ: p.z, maxZ: p.z, count: 0 };
        clusters.push(cur);
        sumX = 0;
        sumZ = 0;
      }
      cur.maxX = p.x;
      cur.minZ = Math.min(cur.minZ, p.z);
      cur.maxZ = Math.max(cur.maxZ, p.z);
      cur.count++;
      sumX += p.x;
      sumZ += p.z;
    }
    if (cur) {
      cur.cx = sumX / cur.count;
      cur.cz = sumZ / cur.count;
    }
    return { y, clusters, central: null, total: bin.length };
  });
}

function pickCentral(slice: Slice, bodyCx: number): Cluster | null {
  if (!slice.clusters.length) return null;
  const maxCount = Math.max(...slice.clusters.map((c) => c.count));
  let best: Cluster | null = null;
  let bestDist = Infinity;
  for (const c of slice.clusters) {
    if (c.count < maxCount * 0.12) continue;
    const inside = bodyCx >= c.minX && bodyCx <= c.maxX;
    const dist = inside ? 0 : Math.min(Math.abs(c.minX - bodyCx), Math.abs(c.maxX - bodyCx));
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best;
}

/** Principal axis of a point set, via power iteration on the covariance matrix. */
function principalAxis(xs: number[], ys: number[], zs: number[]) {
  const n = xs.length;
  const origin = new THREE.Vector3(
    xs.reduce((a, b) => a + b, 0) / n,
    ys.reduce((a, b) => a + b, 0) / n,
    zs.reduce((a, b) => a + b, 0) / n,
  );
  let cxx = 0, cxy = 0, cxz = 0, cyy = 0, cyz = 0, czz = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - origin.x;
    const dy = ys[i] - origin.y;
    const dz = zs[i] - origin.z;
    cxx += dx * dx; cxy += dx * dy; cxz += dx * dz;
    cyy += dy * dy; cyz += dy * dz; czz += dz * dz;
  }
  let v = new THREE.Vector3(1, 0.1, 0.1);
  for (let it = 0; it < 24; it++) {
    const nx = cxx * v.x + cxy * v.y + cxz * v.z;
    const ny = cxy * v.x + cyy * v.y + cyz * v.z;
    const nz = cxz * v.x + cyz * v.y + czz * v.z;
    v = new THREE.Vector3(nx, ny, nz);
    if (v.lengthSq() < 1e-20) return { origin, dir: new THREE.Vector3(1, 0, 0) };
    v.normalize();
  }
  return { origin, dir: v };
}

interface ArmFit {
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  shoulderT: number;
  elbowT: number;
  wristT: number;
  tipT: number;
  handWidth: number;
  spreadAxis: THREE.Vector3;
  thickAxis: THREE.Vector3;
}

function fitArm(
  pts: Float32Array,
  side: 1 | -1,
  bodyCx: number,
  minY: number,
  height: number,
  torsoHalf: number,
  torsoHalfAt: (y: number) => number,
): ArmFit | null {
  // Candidate points: clearly outside the torso silhouette, upper half of the body.
  const cx: number[] = [], cy: number[] = [], cz: number[] = [];
  let maxOut = 0;
  for (let i = 0; i < pts.length; i += 3) {
    const dx = (pts[i] - bodyCx) * side;
    if (dx <= torsoHalf * 1.1) continue;
    if (pts[i + 1] < minY + height * 0.3) continue;
    cx.push(pts[i]); cy.push(pts[i + 1]); cz.push(pts[i + 2]);
    maxOut = Math.max(maxOut, dx);
  }
  if (cx.length < 60 || maxOut < torsoHalf * 1.5) return null;

  // Seed the axis with the outer half of the limb — that part is unambiguously
  // arm+hand, never hair or clothing hanging near the torso.
  const ox: number[] = [], oy: number[] = [], oz: number[] = [];
  for (let i = 0; i < cx.length; i++) {
    if ((cx[i] - bodyCx) * side > maxOut * 0.5) {
      ox.push(cx[i]); oy.push(cy[i]); oz.push(cz[i]);
    }
  }
  if (ox.length < 30) return null;

  let { origin, dir } = principalAxis(ox, oy, oz);
  if (dir.x * side < 0) dir.negate();
  if (Math.abs(dir.x) < 0.25) return null; // not a sideways limb — bail out

  // Refit using only points near the seeded axis, dropping hair/cloth outliers.
  const p = new THREE.Vector3();
  const rel = new THREE.Vector3();
  const radiusOf = (i: number, o: THREE.Vector3, d: THREE.Vector3) => {
    p.set(cx[i], cy[i], cz[i]);
    rel.subVectors(p, o);
    const t = rel.dot(d);
    return Math.sqrt(Math.max(0, rel.lengthSq() - t * t));
  };
  const radii = cx.map((_, i) => radiusOf(i, origin, dir));
  const medRadius = median(radii);
  const keep: number[] = [];
  for (let i = 0; i < cx.length; i++) if (radii[i] < medRadius * 2.2 + 1e-6) keep.push(i);
  if (keep.length > 40) {
    const fit = principalAxis(keep.map((i) => cx[i]), keep.map((i) => cy[i]), keep.map((i) => cz[i]));
    origin = fit.origin;
    dir = fit.dir;
    if (dir.x * side < 0) dir.negate();
  }

  // Parametrise every arm point along the axis.
  const ts: number[] = [];
  const rs: number[] = [];
  for (let i = 0; i < cx.length; i++) {
    p.set(cx[i], cy[i], cz[i]);
    rel.subVectors(p, origin);
    const t = rel.dot(dir);
    ts.push(t);
    rs.push(Math.sqrt(Math.max(0, rel.lengthSq() - t * t)));
  }
  const sortedT = [...ts].sort((a, b) => a - b);
  const tipT = percentile(sortedT, 0.995);

  // Shoulder sits where the limb axis crosses the shoulder line of the torso.
  // Measure the torso at the limb's own height rather than at the waist.
  let shoulderT = (bodyCx + side * torsoHalf * 0.8 - origin.x) / dir.x;
  if (!Number.isFinite(shoulderT)) return null;
  const approxY = origin.y + dir.y * shoulderT;
  const halfAtShoulder = torsoHalfAt(approxY);
  shoulderT = (bodyCx + side * halfAtShoulder * 0.8 - origin.x) / dir.x;
  if (!Number.isFinite(shoulderT) || tipT - shoulderT < height * 0.08) return null;
  const armLen = tipT - shoulderT;

  // Wrist: the narrowest point of the outer arm, just before the hand widens.
  const BINS = 28;
  const sum = new Array(BINS).fill(0);
  const cnt = new Array(BINS).fill(0);
  for (let i = 0; i < ts.length; i++) {
    const f = (ts[i] - shoulderT) / armLen;
    if (f < 0 || f >= 1) continue;
    const b = Math.min(BINS - 1, Math.floor(f * BINS));
    sum[b] += rs[i];
    cnt[b]++;
  }
  let wristF = 0.74;
  let bestR = Infinity;
  for (let b = Math.floor(BINS * 0.55); b <= Math.floor(BINS * 0.85); b++) {
    if (cnt[b] < 5) continue;
    const r = sum[b] / cnt[b];
    if (r < bestR) {
      bestR = r;
      wristF = (b + 0.5) / BINS;
    }
  }
  const wristT = shoulderT + armLen * wristF;
  const elbowT = shoulderT + (wristT - shoulderT) * 0.54;

  // Hand frame: which perpendicular axis the fingers spread across.
  const a1 = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
  if (a1.lengthSq() < 1e-8) a1.set(0, 0, 1);
  a1.normalize();
  const a2 = new THREE.Vector3().crossVectors(dir, a1).normalize();
  const spreadAxis = Math.abs(a1.z) >= Math.abs(a2.z) ? a1.clone() : a2.clone();
  if (spreadAxis.z < 0) spreadAxis.negate();
  const thickAxis = new THREE.Vector3().crossVectors(dir, spreadAxis).normalize();

  const spreads: number[] = [];
  for (let i = 0; i < cx.length; i++) {
    if (ts[i] < wristT) continue;
    p.set(cx[i], cy[i], cz[i]).sub(origin);
    spreads.push(Math.abs(p.dot(spreadAxis)));
  }
  spreads.sort((a, b) => a - b);
  const handWidth = spreads.length ? percentile(spreads, 0.9) * 2 : armLen * 0.12;

  return { origin, dir, shoulderT, elbowT, wristT, tipT, handWidth, spreadAxis, thickAxis };
}

function pointOnAxis(fit: ArmFit, t: number, spread = 0, thick = 0): Vec3 {
  const v = fit.origin.clone().addScaledVector(fit.dir, t);
  if (spread) v.addScaledVector(fit.spreadAxis, spread);
  if (thick) v.addScaledVector(fit.thickAxis, thick);
  return [v.x, v.y, v.z];
}

const FINGERS = [
  // name, offset across the palm (fraction of hand width), start/end along the hand
  { name: 'Index', spread: 0.3, start: 0.52, end: 0.99 },
  { name: 'Middle', spread: 0.1, start: 0.53, end: 1.02 },
  { name: 'Ring', spread: -0.1, start: 0.52, end: 0.97 },
  { name: 'Pinky', spread: -0.29, start: 0.5, end: 0.88 },
];

export function autoRigFromMesh(
  root: THREE.Object3D,
  template: BoneDef[],
  bounds: MeshBounds,
): Record<string, Vec3> {
  const positions = autoFitPositions(template, bounds);
  const pts = collectWorldPoints(root, MAX_SAMPLES);
  if (pts.length < 900) return positions;

  const minY = bounds.min[1];
  const height = bounds.size[1];
  if (height <= 0) return positions;

  const allX: number[] = [];
  for (let i = 0; i < pts.length; i += 3) allX.push(pts[i]);
  allX.sort((a, b) => a - b);
  const bodyCx = percentile(allX, 0.5);

  const gap = Math.max(bounds.size[0] * 0.035, height * 0.012);
  const slices = buildSlices(pts, minY, height, gap);
  for (const s of slices) s.central = pickCentral(s, bodyCx);

  const sliceAt = (y: number) =>
    slices[Math.min(NUM_SLICES - 1, Math.max(0, Math.floor(((y - minY) / height) * NUM_SLICES)))];

  // --- torso silhouette -----------------------------------------------------
  const torsoWidths: number[] = [];
  const torsoDepths: number[] = [];
  for (const s of slices) {
    const f = (s.y - minY) / height;
    if (f < 0.45 || f > 0.75 || !s.central) continue;
    torsoWidths.push((s.central.maxX - s.central.minX) / 2);
    torsoDepths.push(s.central.maxZ - s.central.minZ);
  }
  const torsoHalf = torsoWidths.length ? median(torsoWidths) : bounds.size[0] * 0.12;
  const torsoDepth = torsoDepths.length ? median(torsoDepths) : bounds.size[2] * 0.4;

  const bodyZs: number[] = [];
  for (let i = 0; i < pts.length; i += 3) {
    const f = (pts[i + 1] - minY) / height;
    if (f < 0.45 || f > 0.75) continue;
    if (Math.abs(pts[i] - bodyCx) > torsoHalf) continue;
    bodyZs.push(pts[i + 2]);
  }
  bodyZs.sort((a, b) => a - b);
  const bodyCz = bodyZs.length ? percentile(bodyZs, 0.5) : bounds.center[2];

  const torsoCenter = (y: number): { x: number; z: number } => {
    const c = sliceAt(y).central;
    if (!c) return { x: bodyCx, z: bodyCz };
    const x = THREE.MathUtils.clamp(c.cx, bodyCx - torsoHalf * 0.4, bodyCx + torsoHalf * 0.4);
    const z = THREE.MathUtils.clamp(c.cz, bodyCz - torsoDepth * 0.2, bodyCz + torsoDepth * 0.2);
    return { x, z };
  };

  const torsoHalfAt = (y: number) => {
    const c = sliceAt(y).central;
    if (!c) return torsoHalf;
    return THREE.MathUtils.clamp((c.maxX - c.minX) / 2, torsoHalf * 0.55, torsoHalf * 1.7);
  };

  // --- arms (done first: they tell us where the shoulder line is) -----------
  const arms: Record<'Left' | 'Right', ArmFit | null> = {
    Left: fitArm(pts, 1, bodyCx, minY, height, torsoHalf, torsoHalfAt),
    Right: fitArm(pts, -1, bodyCx, minY, height, torsoHalf, torsoHalfAt),
  };

  let shoulderY = minY + height * 0.8;
  const shoulderYs: number[] = [];
  for (const side of ['Left', 'Right'] as const) {
    const fit = arms[side];
    if (fit) shoulderYs.push(fit.origin.y + fit.dir.y * fit.shoulderT);
  }
  if (shoulderYs.length) shoulderY = shoulderYs.reduce((a, b) => a + b, 0) / shoulderYs.length;

  // --- head top: only look above the shoulders, and ignore thin hair --------
  const headBase = shoulderY + height * 0.01;
  let headWidth = 0;
  let headCount = 0;
  for (const s of slices) {
    if (s.y < headBase || !s.central) continue;
    headWidth = Math.max(headWidth, s.central.maxX - s.central.minX);
    headCount = Math.max(headCount, s.central.count);
  }
  let headTopY = minY + height;
  if (headWidth > 0) {
    for (let i = slices.length - 1; i >= 0; i--) {
      const s = slices[i];
      if (s.y < headBase) break;
      if (!s.central) continue;
      const wide = s.central.maxX - s.central.minX >= headWidth * 0.5;
      const solid = s.central.count >= headCount * 0.25;
      if (wide && solid) {
        headTopY = s.y;
        break;
      }
    }
  }
  if (headTopY <= shoulderY + height * 0.04) headTopY = Math.min(minY + height, shoulderY + height * 0.2);
  const bodyHeight = headTopY - minY;

  for (const side of ['Left', 'Right'] as const) {
    const fit = arms[side];
    if (!fit) continue;
    const sign = side === 'Left' ? 1 : -1;

    positions[`${side}Arm`] = pointOnAxis(fit, fit.shoulderT);
    positions[`${side}ForeArm`] = pointOnAxis(fit, fit.elbowT);
    positions[`${side}Hand`] = pointOnAxis(fit, fit.wristT);
    positions[`${side}Shoulder`] = [
      bodyCx + sign * torsoHalfAt(shoulderY) * 0.3,
      shoulderY + height * 0.004,
      bodyCz,
    ];

    const handLen = fit.tipT - fit.wristT;
    const hw = fit.handWidth;
    for (const f of FINGERS) {
      const spread = hw * f.spread;
      const span = f.end - f.start;
      const stops = [f.start, f.start + span * 0.42, f.start + span * 0.74];
      stops.forEach((frac, i) => {
        positions[`${side}Hand${f.name}${i + 1}`] = pointOnAxis(
          fit,
          fit.wristT + handLen * frac,
          spread,
          0,
        );
      });
    }
    // Thumb: sits lower on the palm, angled off the index side.
    const thumbStops = [0.2, 0.42, 0.62];
    thumbStops.forEach((frac, i) => {
      positions[`${side}HandThumb${i + 1}`] = pointOnAxis(
        fit,
        fit.wristT + handLen * frac,
        hw * (0.4 + i * 0.09),
        -hw * 0.12,
      );
    });
  }

  // --- legs -----------------------------------------------------------------
  interface LegSample { y: number; x: number; z: number; depth: number }
  const legSamples: Record<'Left' | 'Right', LegSample[]> = { Left: [], Right: [] };
  for (const s of slices) {
    const f = (s.y - minY) / height;
    if (f > 0.55) continue;
    const near = s.clusters.filter(
      (c) => c.count > s.total * 0.08 && Math.abs(c.cx - bodyCx) < torsoHalf * 1.4,
    );
    if (near.length < 2) continue;
    const left = near.filter((c) => c.cx > bodyCx).sort((a, b) => b.count - a.count)[0];
    const right = near.filter((c) => c.cx <= bodyCx).sort((a, b) => b.count - a.count)[0];
    if (left) legSamples.Left.push({ y: s.y, x: left.cx, z: left.cz, depth: left.maxZ - left.minZ });
    if (right) legSamples.Right.push({ y: s.y, x: right.cx, z: right.cz, depth: right.maxZ - right.minZ });
  }

  const hipY = minY + bodyHeight * 0.53;
  for (const side of ['Left', 'Right'] as const) {
    const samples = legSamples[side];
    if (samples.length < 6) continue;
    samples.sort((a, b) => a.y - b.y);
    const sampleAt = (y: number) => {
      let best = samples[0];
      let bestD = Infinity;
      for (const s of samples) {
        const d = Math.abs(s.y - y);
        if (d < bestD) { bestD = d; best = s; }
      }
      return best;
    };

    // Ankle: where the silhouette suddenly gets deeper because the foot sticks out.
    const shinDepths = samples
      .filter((s) => (s.y - minY) / height > 0.08 && (s.y - minY) / height < 0.3)
      .map((s) => s.depth);
    const shinDepth = shinDepths.length ? median(shinDepths) : 0;
    let ankleY = minY + bodyHeight * 0.055;
    if (shinDepth > 0) {
      for (const s of samples) {
        if ((s.y - minY) / height > 0.22) break;
        if (s.depth > shinDepth * 1.5) ankleY = Math.max(ankleY, s.y);
      }
    }
    ankleY = Math.min(ankleY, minY + bodyHeight * 0.12);

    // Hip joint: use the thigh centres from the highest slices where the legs
    // are still separable (below a skirt they merge), with a sane minimum
    // separation so hips never collapse onto the centre line.
    const upper = samples.slice(Math.floor(samples.length * 0.75));
    const thighX = upper.length
      ? upper.reduce((s, p) => s + p.x, 0) / upper.length
      : samples[samples.length - 1].x;
    const sign = side === 'Left' ? 1 : -1;
    const hipX = bodyCx + sign * Math.max(
      Math.abs(thighX - bodyCx),
      torsoHalfAt(hipY) * 0.35,
    );
    const kneeY = ankleY + (hipY - ankleY) * 0.5;
    const kneeSample = sampleAt(kneeY);
    const ankleSample = sampleAt(ankleY);
    const footSample = sampleAt(minY + bodyHeight * 0.02);

    positions[`${side}UpLeg`] = [hipX, hipY, bodyCz];
    positions[`${side}Leg`] = [kneeSample.x, kneeY, kneeSample.z];
    positions[`${side}Foot`] = [ankleSample.x, ankleY, ankleSample.z];
    const toeZ = footSample.z + Math.max(footSample.depth * 0.3, bodyHeight * 0.01);
    positions[`${side}ToeBase`] = [footSample.x, minY + bodyHeight * 0.018, toeZ];
    positions[`${side}ToeEnd`] = [
      footSample.x,
      minY + bodyHeight * 0.012,
      toeZ + Math.max(footSample.depth * 0.25, bodyHeight * 0.008),
    ];
  }

  // --- spine, neck, head ----------------------------------------------------
  const hipCenter = torsoCenter(hipY);
  positions['Hips'] = [bodyCx, hipY, hipCenter.z];
  const spineStops: [string, number][] = [
    ['Spine', 0.3],
    ['Spine1', 0.6],
    ['Spine2', 0.88],
  ];
  for (const [name, frac] of spineStops) {
    const y = hipY + (shoulderY - hipY) * frac;
    const c = torsoCenter(y);
    positions[name] = [c.x, y, c.z];
  }

  const neckY = shoulderY + (headTopY - shoulderY) * 0.16;
  const headY = shoulderY + (headTopY - shoulderY) * 0.42;
  const neckC = torsoCenter(neckY);
  const headC = torsoCenter(headY);
  positions['Neck'] = [neckC.x, neckY, neckC.z];
  positions['Head'] = [headC.x, headY, headC.z];
  positions['HeadTop'] = [headC.x, headTopY, headC.z];

  return positions;
}
