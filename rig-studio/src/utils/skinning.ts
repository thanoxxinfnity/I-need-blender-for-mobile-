import * as THREE from 'three';
import type { BoneDef, Vec3 } from '../types';
import { bakeMeshToWorld } from './geometryBake';
import { computeGeodesicWeights, MAX_INFLUENCES, type WeightSegment } from './geodesicWeights';

export interface BindResult {
  group: THREE.Group;
  rootBone: THREE.Bone;
  bones: Record<string, THREE.Bone>;
  skeleton: THREE.Skeleton;
}

type Segment = WeightSegment;

function buildBones(template: BoneDef[], positions: Record<string, Vec3>) {
  const bones: Record<string, THREE.Bone> = {};
  for (const def of template) {
    const bone = new THREE.Bone();
    bone.name = def.id;
    bones[def.id] = bone;
  }
  let root: THREE.Bone | null = null;
  for (const def of template) {
    const bone = bones[def.id];
    const world = positions[def.id] ?? def.pos;
    if (def.parentId === null) {
      bone.position.set(world[0], world[1], world[2]);
      root = bone;
    } else {
      const parentWorld = positions[def.parentId] ?? [0, 0, 0];
      bone.position.set(
        world[0] - parentWorld[0],
        world[1] - parentWorld[1],
        world[2] - parentWorld[2],
      );
      bones[def.parentId].add(bone);
    }
  }
  if (!root) throw new Error('Rig template has no root bone');
  root.updateMatrixWorld(true);
  return { root, bones };
}

function buildSegments(
  template: BoneDef[],
  positions: Record<string, Vec3>,
  modelHeight: number,
): Segment[] {
  const children: Record<string, string[]> = {};
  for (const def of template) {
    if (def.parentId) (children[def.parentId] ??= []).push(def.id);
  }
  const segments: Segment[] = [];
  for (const def of template) {
    const a = positions[def.id] ?? def.pos;
    const reach = def.influence ? (def.influence * modelHeight) ** 2 : Infinity;
    const kids = children[def.id];
    const spreadOf = (len: number) =>
      def.influence
        ? def.influence * modelHeight
        : Math.min(len * 3 + modelHeight * 0.06, modelHeight * 0.4);
    if (kids && kids.length) {
      for (const childId of kids) {
        const b = positions[childId] ?? def.pos;
        const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        segments.push({
          boneId: def.id,
          ax: a[0], ay: a[1], az: a[2],
          bx: b[0], by: b[1], bz: b[2],
          maxDistSq: reach,
          spread: spreadOf(len),
        });
      }
    } else {
      // Leaf bone (fingertip, head top, toe end): small self-influence point.
      segments.push({
        boneId: def.id,
        ax: a[0], ay: a[1], az: a[2],
        bx: a[0], by: a[1], bz: a[2],
        maxDistSq: reach,
        spread: spreadOf(0),
      });
    }
  }
  return segments;
}

function sqDistToSegment(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
): number {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let t = abLenSq > 1e-10 ? (apx * abx + apy * aby + apz * abz) / abLenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + abx * t, cy = ay + aby * t, cz = az + abz * t;
  const dx = px - cx, dy = py - cy, dz = pz - cz;
  return dx * dx + dy * dy + dz * dz;
}

function computeSkinAttributes(
  geometry: THREE.BufferGeometry,
  segments: Segment[],
  boneIndex: Record<string, number>,
  modelHeight: number,
) {
  // Preferred path: distance measured along the mesh surface, so influence can
  // only reach parts the model is actually connected to.
  const geodesic = computeGeodesicWeights(geometry, segments, boneIndex, modelHeight);
  if (geodesic) {
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(geodesic.skinIndex, MAX_INFLUENCES));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(geodesic.skinWeight, MAX_INFLUENCES));
    return;
  }

  // Fallback for geometry with no usable triangles (point clouds, stray props).
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;
  const skinIndex = new Uint16Array(count * MAX_INFLUENCES);
  const skinWeight = new Float32Array(count * MAX_INFLUENCES);

  const topIdx = new Int32Array(MAX_INFLUENCES);
  const topDist = new Float64Array(MAX_INFLUENCES);
  const topScale = new Float64Array(MAX_INFLUENCES);

  for (let i = 0; i < count; i++) {
    const px = posAttr.getX(i), py = posAttr.getY(i), pz = posAttr.getZ(i);
    topDist.fill(Infinity);
    topIdx.fill(0);
    topScale.fill(1);

    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      const d = sqDistToSegment(px, py, pz, seg.ax, seg.ay, seg.az, seg.bx, seg.by, seg.bz);
      if (d > seg.maxDistSq) continue;
      // Capped bones fade out towards their limit so an eye bone never grabs
      // the cheek next to it with full strength.
      const falloff = seg.maxDistSq === Infinity ? 1 : (1 - d / seg.maxDistSq) ** 2;
      if (d < topDist[MAX_INFLUENCES - 1]) {
        let pos = MAX_INFLUENCES - 1;
        while (pos > 0 && topDist[pos - 1] > d) {
          topDist[pos] = topDist[pos - 1];
          topIdx[pos] = topIdx[pos - 1];
          topScale[pos] = topScale[pos - 1];
          pos--;
        }
        topDist[pos] = d;
        topIdx[pos] = boneIndex[seg.boneId];
        topScale[pos] = falloff;
      }
    }

    let sum = 0;
    const w = new Float64Array(MAX_INFLUENCES);
    for (let k = 0; k < MAX_INFLUENCES; k++) {
      w[k] = topScale[k] / (topDist[k] + 1e-6);
      sum += w[k];
    }
    for (let k = 0; k < MAX_INFLUENCES; k++) {
      skinIndex[i * MAX_INFLUENCES + k] = topIdx[k];
      // A vertex with no weights at all would collapse to the origin, so pin
      // anything unreachable to the root bone.
      skinWeight[i * MAX_INFLUENCES + k] = sum > 0 ? w[k] / sum : k === 0 ? 1 : 0;
    }
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, MAX_INFLUENCES));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, MAX_INFLUENCES));
}

/**
 * Builds a THREE.Bone hierarchy from the rig's current joint positions and
 * binds every mesh found under `sourceRoot` to it, computing per-vertex skin
 * weights from distance to the nearest bone segments (auto envelope skin,
 * similar to Blender's "Automatic Weights").
 */
export function bindSkin(sourceRoot: THREE.Object3D, template: BoneDef[], positions: Record<string, Vec3>): BindResult {
  const { root, bones } = buildBones(template, positions);
  let minY = Infinity;
  let maxY = -Infinity;
  for (const def of template) {
    const p = positions[def.id];
    if (!p) continue;
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }
  const modelHeight = Number.isFinite(maxY - minY) && maxY > minY ? maxY - minY : 1;
  const segments = buildSegments(template, positions, modelHeight);
  const boneArray = template.map((d) => bones[d.id]);
  const boneIndex: Record<string, number> = {};
  template.forEach((d, i) => (boneIndex[d.id] = i));

  const group = new THREE.Group();
  group.name = 'RiggedModel';
  group.add(root);

  sourceRoot.updateWorldMatrix(true, false);
  const skeleton = new THREE.Skeleton(boneArray);

  sourceRoot.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!(mesh as THREE.Mesh).isMesh) return;
    // Bake the mesh exactly as rendered — for a model that already has a
    // skeleton that means applying it, not just the node transform.
    const geometry = bakeMeshToWorld(mesh);
    computeSkinAttributes(geometry, segments, boneIndex, modelHeight);

    const material = mesh.material;
    const skinnedMesh = new THREE.SkinnedMesh(geometry, material as THREE.Material | THREE.Material[]);
    skinnedMesh.name = mesh.name || 'mesh';
    // Carry expression/viseme targets across so lip sync and blinks survive.
    if (mesh.morphTargetDictionary) {
      skinnedMesh.morphTargetDictionary = { ...mesh.morphTargetDictionary };
      skinnedMesh.morphTargetInfluences = (mesh.morphTargetInfluences ?? []).slice();
    }
    skinnedMesh.castShadow = true;
    skinnedMesh.receiveShadow = true;
    skinnedMesh.bind(skeleton);
    skinnedMesh.frustumCulled = false;
    group.add(skinnedMesh);
  });

  return { group, rootBone: root, bones, skeleton };
}
