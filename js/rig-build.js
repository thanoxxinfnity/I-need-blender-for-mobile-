// Builds a THREE.Skeleton + THREE.SkinnedMesh from RIG_BONE_DEFS.
// Vertices near a joint are blended between the bone and its parent so
// elbows / knuckles bend smoothly instead of splitting apart.

(function (global) {
  function v3(a) { return new THREE.Vector3(a[0], a[1], a[2]); }

  function makePiece(fromPos, toPos, rBottom, rTop, boneIdx, parentIdx, blend) {
    const height = Math.max(fromPos.distanceTo(toPos), 0.001);
    const geo = new THREE.CylinderGeometry(rTop, rBottom, height, 8, 1, false);
    const pos = geo.attributes.position;
    const skinIndex = new Float32Array(pos.count * 4);
    const skinWeight = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      let t = (y + height / 2) / height; // 0 = parent end, 1 = self end
      t = Math.min(Math.max(t, 0), 1);
      let wSelf = 1, wParent = 0;
      if (blend && parentIdx !== null && t < 0.3) {
        wParent = (0.3 - t) / 0.3 * 0.5;
        wSelf = 1 - wParent;
      }
      skinIndex[i * 4] = boneIdx;
      skinIndex[i * 4 + 1] = parentIdx !== null ? parentIdx : boneIdx;
      skinWeight[i * 4] = wSelf;
      skinWeight[i * 4 + 1] = wParent;
    }
    geo.setAttribute('skinIndex', new THREE.Float32BufferAttribute(skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));

    const dir = new THREE.Vector3().subVectors(toPos, fromPos).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const mid = new THREE.Vector3().addVectors(fromPos, toPos).multiplyScalar(0.5);
    const m = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(m);
    geo.computeVertexNormals();
    return geo;
  }

  function makeSphere(pos, radius, boneIdx) {
    const geo = new THREE.SphereGeometry(radius, 8, 6);
    const count = geo.attributes.position.count;
    const skinIndex = new Float32Array(count * 4);
    const skinWeight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      skinIndex[i * 4] = boneIdx;
      skinWeight[i * 4] = 1;
    }
    geo.setAttribute('skinIndex', new THREE.Float32BufferAttribute(skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
    geo.translate(pos.x, pos.y, pos.z);
    geo.computeVertexNormals();
    return geo;
  }

  function buildCharacter() {
    const defs = global.RIG_BONE_DEFS;
    const bones = [];
    const boneByName = {};
    const defByName = {};
    let rootBone = null;

    defs.forEach((def) => {
      defByName[def.name] = def;
      const bone = new THREE.Bone();
      bone.name = def.name;
      const parentDef = def.parent ? defByName[def.parent] : null;
      const world = v3(def.pos);
      if (parentDef) {
        const parentWorld = v3(parentDef.pos);
        bone.position.copy(world.clone().sub(parentWorld));
        boneByName[def.parent].add(bone);
      } else {
        bone.position.copy(world);
        rootBone = bone;
      }
      boneByName[def.name] = bone;
      bones.push(bone);
    });

    rootBone.updateMatrixWorld(true);

    const pieces = [];
    defs.forEach((def, idx) => {
      if (def.dynamic) return; // joint-only: no body geometry of its own
      const selfPos = v3(def.pos);
      if (def.parent) {
        const parentDef = defByName[def.parent];
        const parentIdx = defs.indexOf(parentDef);
        pieces.push(makePiece(v3(parentDef.pos), selfPos, parentDef.radius, def.radius, idx, parentIdx, true));
        pieces.push(makeSphere(selfPos, def.radius, idx));
      } else {
        pieces.push(makeSphere(selfPos, def.radius * 1.3, idx));
      }
      if (def.tip) {
        const [len, rScale] = def.tip;
        const dir = def.parent
          ? selfPos.clone().sub(v3(defByName[def.parent].pos)).normalize()
          : new THREE.Vector3(0, 1, 0);
        const tipPos = selfPos.clone().addScaledVector(dir, len);
        pieces.push(makePiece(selfPos, tipPos, def.radius, def.radius * rScale, idx, idx, false));
        pieces.push(makeSphere(tipPos, def.radius * rScale, idx));
      }
    });

    const merged = THREE.BufferGeometryUtils.mergeBufferGeometries(pieces, false);
    merged.uvsNeedUpdate = true;

    const material = new THREE.MeshStandardMaterial({
      color: 0xd9a679,
      roughness: 0.75,
      metalness: 0.02,
      flatShading: false,
    });
    material.skinning = true;

    const mesh = new THREE.SkinnedMesh(merged, material);
    // rootBone is NOT parented to mesh: the skeleton must keep working
    // (for clothing/hair/eyes/mouth) even if the body mesh itself is
    // hidden or removed. The caller adds rootBone to the scene separately.
    const skeleton = new THREE.Skeleton(bones);
    mesh.bind(skeleton);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    return { mesh, skeleton, bones, boneByName, defByName, rootBone };
  }

  global.buildCharacter = buildCharacter;
  global.RigGeomUtils = { makePiece, makeSphere, v3 };
})(window);
