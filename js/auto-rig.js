// Binds an arbitrary imported mesh onto our existing skeleton by
// nearest-bone-segment distance weighting — the same idea used to skin the
// built-in body, generalized to any geometry. The imported model should be
// scaled/positioned to roughly match the skeleton's rest (T/A) pose before
// calling this; the current world transform at call time IS the bind pose.
//
// Two specialized variants reuse the same shared physics rig that already
// drives the built-in clothing/hair, so an imported garment or hairpiece
// gets the same real sway instead of rigidly following the skeleton:
//   - autoRigObject(obj, character, { clothSway: true }) blends a little
//     extra weight from each low-lying vertex toward the nearest hem/cuff
//     dangler bone, so an imported garment's hem sways like the built-in
//     shirt/pants.
//   - autoRigAsHair(obj, character) binds the whole mesh to the dedicated
//     'hairsway' dangler bone, so an imported hairpiece swings with head
//     movement the same way the built-in hair does.

(function (global) {
  function closestPointOnSegment(p, a, b, out) {
    const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
    const lenSq = abx * abx + aby * aby + abz * abz || 1e-8;
    let t = ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / lenSq;
    t = Math.max(0, Math.min(1, t));
    out.set(a.x + abx * t, a.y + aby * t, a.z + abz * t);
    return out;
  }

  function gatherMeshes(object3D) {
    const meshes = [];
    object3D.traverse((n) => { if (n.isMesh) meshes.push(n); });
    if (!meshes.length) throw new Error('No mesh found in imported model');
    return meshes;
  }

  function finalizeSkinned(pieces, character) {
    const merged = pieces.length === 1
      ? pieces[0].geo
      : THREE.BufferGeometryUtils.mergeBufferGeometries(pieces.map((p) => p.geo), false);
    const material = pieces[0].material;
    if (Array.isArray(material)) material.forEach((m) => { m.skinning = true; });
    else material.skinning = true;

    const skinned = new THREE.SkinnedMesh(merged, material);
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.bind(character.skeleton);
    return skinned;
  }

  function autoRigObject(object3D, character, options) {
    const clothSway = !!(options && options.clothSway);
    object3D.updateMatrixWorld(true);
    const defs = global.RIG_BONE_DEFS;
    const segs = defs
      .filter((d) => !d.dynamic)
      .map((d) => {
        const self = global.RigGeomUtils.v3(d.pos);
        const parent = d.parent ? global.RigGeomUtils.v3(defs.find((x) => x.name === d.parent).pos) : self;
        return { a: parent, b: self, idx: defs.indexOf(d) };
      });
    // Hem/cuff dangler bones as point targets (not 'hairsway' — that's head gear, not a hem).
    const danglers = defs
      .filter((d) => d.dynamic && d.name !== 'hairsway')
      .map((d) => ({ pos: global.RigGeomUtils.v3(d.pos), idx: defs.indexOf(d) }));

    const meshes = gatherMeshes(object3D);
    const closest = new THREE.Vector3();
    const p = new THREE.Vector3();
    const pieces = [];

    meshes.forEach((mesh) => {
      const geo = mesh.geometry.clone();
      if (!geo.attributes.normal) geo.computeVertexNormals();
      geo.applyMatrix4(mesh.matrixWorld);
      const posAttr = geo.attributes.position;
      const count = posAttr.count;
      const skinIndex = new Float32Array(count * 4);
      const skinWeight = new Float32Array(count * 4);

      let minY = Infinity, maxY = -Infinity;
      if (clothSway) {
        geo.computeBoundingBox();
        minY = geo.boundingBox.min.y;
        maxY = geo.boundingBox.max.y;
      }
      const yRange = (maxY - minY) || 1;

      for (let i = 0; i < count; i++) {
        p.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
        let best1 = Infinity, best1Idx = 0, best2 = Infinity, best2Idx = 0;
        for (let s = 0; s < segs.length; s++) {
          closestPointOnSegment(p, segs[s].a, segs[s].b, closest);
          const d = closest.distanceToSquared(p);
          if (d < best1) { best2 = best1; best2Idx = best1Idx; best1 = d; best1Idx = segs[s].idx; }
          else if (d < best2) { best2 = d; best2Idx = segs[s].idx; }
        }
        const d1 = Math.sqrt(best1) + 1e-4;
        const d2 = Math.sqrt(best2) + 1e-4;
        const w1 = 1 / d1, w2 = 1 / d2;
        const sum = w1 + w2;
        let n1 = w1 / sum, n2 = w2 / sum;

        skinIndex[i * 4] = best1Idx;
        skinIndex[i * 4 + 1] = best2Idx;
        skinWeight[i * 4] = n1;
        skinWeight[i * 4 + 1] = n2;

        if (clothSway) {
          const heightPct = (p.y - minY) / yRange;
          if (heightPct < 0.2) {
            const blend = (0.2 - heightPct) / 0.2 * 0.5; // up to 50% at the very hem
            let bestDangler = 0, bestDanglerDist = Infinity;
            for (let s = 0; s < danglers.length; s++) {
              const d = danglers[s].pos.distanceToSquared(p);
              if (d < bestDanglerDist) { bestDanglerDist = d; bestDangler = danglers[s].idx; }
            }
            skinIndex[i * 4 + 2] = bestDangler;
            skinWeight[i * 4] = n1 * (1 - blend);
            skinWeight[i * 4 + 1] = n2 * (1 - blend);
            skinWeight[i * 4 + 2] = blend;
          }
        }
      }
      geo.setAttribute('skinIndex', new THREE.Float32BufferAttribute(skinIndex, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
      pieces.push({ geo, material: mesh.material });
    });

    return finalizeSkinned(pieces, character);
  }

  function autoRigAsHair(object3D, character) {
    object3D.updateMatrixWorld(true);
    const hairswayIdx = global.RIG_BONE_DEFS.findIndex((d) => d.name === 'hairsway');
    const meshes = gatherMeshes(object3D);
    const pieces = [];

    meshes.forEach((mesh) => {
      const geo = mesh.geometry.clone();
      if (!geo.attributes.normal) geo.computeVertexNormals();
      geo.applyMatrix4(mesh.matrixWorld);
      const count = geo.attributes.position.count;
      const skinIndex = new Float32Array(count * 4);
      const skinWeight = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        skinIndex[i * 4] = hairswayIdx;
        skinWeight[i * 4] = 1;
      }
      geo.setAttribute('skinIndex', new THREE.Float32BufferAttribute(skinIndex, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
      pieces.push({ geo, material: mesh.material });
    });

    return finalizeSkinned(pieces, character);
  }

  global.autoRigObject = autoRigObject;
  global.autoRigAsHair = autoRigAsHair;
})(window);
