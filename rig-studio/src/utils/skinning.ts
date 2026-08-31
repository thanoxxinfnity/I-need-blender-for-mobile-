import * as THREE from 'three';
import type { BoneDef, Vec3 } from '../types';
import { bakeMeshToWorld } from './geometryBake';

export interface BindResult {
  group: THREE.Group;
  rootBone: THREE.Bone;
  bones: Record<string, THREE.Bone>;
  skeleton: THREE.Skeleton;
}

interface Segment {
  boneId: string;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
}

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

function buildSegments(template: BoneDef[], positions: Record<string, Vec3>): Segment[] {
  const children: Record<string, string[]> = {};
  for (const def of template) {
    if (def.parentId) (children[def.parentId] ??= []).push(def.id);
  }
  const segments: Segment[] = [];
  for (const def of template) {
    const a = positions[def.id] ?? def.pos;
    const kids = children[def.id];
    if (kids && kids.length) {
      for (const childId of kids) {
        const b = positions[childId] ?? def.pos;
        segments.push({ boneId: def.id, ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2] });
      }
    } else {
      // Leaf bone (fingertip, head top, toe end): small self-influence point.
      segments.push({ boneId: def.id, ax: a[0], ay: a[1], az: a[2], bx: a[0], by: a[1], bz: a[2] });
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

const MAX_INFLUENCES = 4;

function computeSkinAttributes(geometry: THREE.BufferGeometry, segments: Segment[], boneIndex: Record<string, number>) {
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;
  const skinIndex = new Uint16Array(count * MAX_INFLUENCES);
  const skinWeight = new Float32Array(count * MAX_INFLUENCES);

  const topIdx = new Int32Array(MAX_INFLUENCES);
  const topDist = new Float64Array(MAX_INFLUENCES);

  for (let i = 0; i < count; i++) {
    const px = posAttr.getX(i), py = posAttr.getY(i), pz = posAttr.getZ(i);
    topDist.fill(Infinity);
    topIdx.fill(0);

    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      const d = sqDistToSegment(px, py, pz, seg.ax, seg.ay, seg.az, seg.bx, seg.by, seg.bz);
      if (d < topDist[MAX_INFLUENCES - 1]) {
        let pos = MAX_INFLUENCES - 1;
        while (pos > 0 && topDist[pos - 1] > d) {
          topDist[pos] = topDist[pos - 1];
          topIdx[pos] = topIdx[pos - 1];
          pos--;
        }
        topDist[pos] = d;
        topIdx[pos] = boneIndex[seg.boneId];
      }
    }

    let sum = 0;
    const w = new Float64Array(MAX_INFLUENCES);
    for (let k = 0; k < MAX_INFLUENCES; k++) {
      w[k] = 1 / (topDist[k] + 1e-6);
      sum += w[k];
    }
    for (let k = 0; k < MAX_INFLUENCES; k++) {
      skinIndex[i * MAX_INFLUENCES + k] = topIdx[k];
      skinWeight[i * MAX_INFLUENCES + k] = sum > 0 ? w[k] / sum : 0;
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
  const segments = buildSegments(template, positions);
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
    computeSkinAttributes(geometry, segments, boneIndex);

    const material = mesh.material;
    const skinnedMesh = new THREE.SkinnedMesh(geometry, material as THREE.Material | THREE.Material[]);
    skinnedMesh.name = mesh.name || 'mesh';
    skinnedMesh.castShadow = true;
    skinnedMesh.receiveShadow = true;
    skinnedMesh.bind(skeleton);
    skinnedMesh.frustumCulled = false;
    group.add(skinnedMesh);
  });

  return { group, rootBone: root, bones, skeleton };
}
