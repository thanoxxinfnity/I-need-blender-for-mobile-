import * as THREE from 'three';

/**
 * Helpers for reading a model's *rendered* vertex positions.
 *
 * Models that already carry a skeleton (VRM/VTuber, Mixamo, ...) store their
 * geometry in bind space, which is often rotated or offset relative to what you
 * see on screen. Multiplying by `matrixWorld` alone therefore gives the wrong
 * points — the skeleton has to be applied too, or every measurement (and every
 * re-bind) lands in the wrong place.
 */

const _skinIndex = new THREE.Vector4();
const _skinWeight = new THREE.Vector4();
const _boneMatrix = new THREE.Matrix4();
const _vertexMatrix = new THREE.Matrix4();
const _worldMatrix = new THREE.Matrix4();
const _normalMatrix = new THREE.Matrix3();
const _vec = new THREE.Vector3();

function isSkinned(mesh: THREE.Mesh): mesh is THREE.SkinnedMesh {
  const sm = mesh as THREE.SkinnedMesh;
  return !!sm.isSkinnedMesh && !!sm.skeleton?.bones?.length
    && !!mesh.geometry.attributes.skinIndex && !!mesh.geometry.attributes.skinWeight;
}

/** Linear-blend skinning matrix for one vertex, in the mesh's local space. */
function vertexMatrix(mesh: THREE.SkinnedMesh, index: number, out: THREE.Matrix4): boolean {
  const geometry = mesh.geometry;
  _skinIndex.fromBufferAttribute(geometry.attributes.skinIndex as THREE.BufferAttribute, index);
  _skinWeight.fromBufferAttribute(geometry.attributes.skinWeight as THREE.BufferAttribute, index);

  const e = out.elements;
  for (let k = 0; k < 16; k++) e[k] = 0;
  let total = 0;

  for (let j = 0; j < 4; j++) {
    const w = _skinWeight.getComponent(j);
    if (w === 0) continue;
    const boneIndex = _skinIndex.getComponent(j);
    const bone = mesh.skeleton.bones[boneIndex];
    const inverse = mesh.skeleton.boneInverses[boneIndex];
    if (!bone || !inverse) continue;
    _boneMatrix.multiplyMatrices(bone.matrixWorld, inverse);
    const be = _boneMatrix.elements;
    for (let k = 0; k < 16; k++) e[k] += be[k] * w;
    total += w;
  }

  if (total === 0) return false;
  if (Math.abs(total - 1) > 1e-4) for (let k = 0; k < 16; k++) e[k] /= total;

  out.multiply(mesh.bindMatrix);
  out.premultiply(mesh.bindMatrixInverse);
  return true;
}

function listMeshes(root: THREE.Object3D): THREE.Mesh[] {
  root.updateWorldMatrix(true, true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry?.attributes?.position) meshes.push(m);
  });
  return meshes;
}

/** Samples world-space vertex positions across every mesh under `root`. */
export function collectWorldPoints(root: THREE.Object3D, maxSamples: number): Float32Array {
  const meshes = listMeshes(root);
  let total = 0;
  for (const m of meshes) total += (m.geometry.attributes.position as THREE.BufferAttribute).count;
  if (!total) return new Float32Array(0);

  const step = Math.max(1, Math.ceil(total / maxSamples));
  const out: number[] = [];

  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const skinned = isSkinned(mesh);
    for (let i = 0; i < pos.count; i += step) {
      _vec.fromBufferAttribute(pos, i);
      if (skinned && vertexMatrix(mesh as THREE.SkinnedMesh, i, _vertexMatrix)) {
        _worldMatrix.multiplyMatrices(mesh.matrixWorld, _vertexMatrix);
        _vec.applyMatrix4(_worldMatrix);
      } else {
        _vec.applyMatrix4(mesh.matrixWorld);
      }
      out.push(_vec.x, _vec.y, _vec.z);
    }
  }
  return Float32Array.from(out);
}

/**
 * Returns a copy of the mesh's geometry with vertices (and normals) baked into
 * world space exactly as rendered, so it can be re-bound to a new skeleton.
 */
export function bakeMeshToWorld(mesh: THREE.Mesh): THREE.BufferGeometry {
  const geometry = mesh.geometry.clone();
  geometry.deleteAttribute('skinIndex');
  geometry.deleteAttribute('skinWeight');

  if (!isSkinned(mesh)) {
    geometry.applyMatrix4(mesh.matrixWorld);
    return geometry;
  }

  const src = mesh.geometry;
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const normal = geometry.attributes.normal as THREE.BufferAttribute | undefined;
  // Morph targets (visemes, blinks, expressions) are deltas, so they need the
  // same rotation/scale as the positions or they'd point the wrong way.
  const morphPos = (geometry.morphAttributes.position ?? []) as THREE.BufferAttribute[];
  const srcMorphPos = (src.morphAttributes.position ?? []) as THREE.BufferAttribute[];
  const morphNormal = (geometry.morphAttributes.normal ?? []) as THREE.BufferAttribute[];
  const srcMorphNormal = (src.morphAttributes.normal ?? []) as THREE.BufferAttribute[];
  const _linear = new THREE.Matrix3();

  for (let i = 0; i < pos.count; i++) {
    if (!vertexMatrix(mesh as THREE.SkinnedMesh, i, _vertexMatrix)) {
      _worldMatrix.copy(mesh.matrixWorld);
    } else {
      _worldMatrix.multiplyMatrices(mesh.matrixWorld, _vertexMatrix);
    }

    _vec.fromBufferAttribute(src.attributes.position as THREE.BufferAttribute, i);
    _vec.applyMatrix4(_worldMatrix);
    pos.setXYZ(i, _vec.x, _vec.y, _vec.z);

    if (normal) {
      _normalMatrix.getNormalMatrix(_worldMatrix);
      _vec.fromBufferAttribute(src.attributes.normal as THREE.BufferAttribute, i);
      _vec.applyMatrix3(_normalMatrix).normalize();
      normal.setXYZ(i, _vec.x, _vec.y, _vec.z);
    }

    if (morphPos.length || morphNormal.length) {
      _linear.setFromMatrix4(_worldMatrix);
      for (let m = 0; m < morphPos.length; m++) {
        _vec.fromBufferAttribute(srcMorphPos[m], i).applyMatrix3(_linear);
        morphPos[m].setXYZ(i, _vec.x, _vec.y, _vec.z);
      }
      for (let m = 0; m < morphNormal.length; m++) {
        _vec.fromBufferAttribute(srcMorphNormal[m], i).applyMatrix3(_linear);
        morphNormal[m].setXYZ(i, _vec.x, _vec.y, _vec.z);
      }
    }
  }

  pos.needsUpdate = true;
  if (normal) normal.needsUpdate = true;
  for (const a of morphPos) a.needsUpdate = true;
  for (const a of morphNormal) a.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
