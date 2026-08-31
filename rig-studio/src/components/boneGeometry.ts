import * as THREE from 'three';

/** Unit-length Blender-style bone: pyramid base -> waist -> tip, along +Y. */
function makeUnitBoneGeometry() {
  const w = 0.09;
  const waistY = 0.12;
  const verts = new Float32Array([
    0, 0, 0, // base
    0, 1, 0, // tip
    w, waistY, 0,
    0, waistY, w,
    -w, waistY, 0,
    0, waistY, -w,
  ]);
  const idx = [
    0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 2,
    1, 3, 2, 1, 4, 3, 1, 5, 4, 1, 2, 5,
  ];
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  return geom;
}

export const UNIT_BONE_GEOMETRY = makeUnitBoneGeometry();

/** Blender draws a bone ~10% as wide as it is long; the unit shape is 0.09 wide. */
export function boneWidth(length: number, minWidth: number) {
  return THREE.MathUtils.clamp(length * 0.85, minWidth * 0.25, length * 1.4);
}

export const BONE_UP = new THREE.Vector3(0, 1, 0);
