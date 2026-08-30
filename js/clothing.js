// Clothing items are built the same way the body is (capsule segments
// blended at the joints) but bound to the SAME shared skeleton, so a shirt
// or pants layer bends with the body's pose automatically — real
// rig-driven clothing, not a static overlay.

(function (global) {
  const defs = global.RIG_BONE_DEFS;
  function idx(name) { return defs.findIndex((d) => d.name === name); }
  function defOf(name) { return defs[idx(name)]; }

  const CLOTHING_KINDS = {
    shirt: {
      label: 'Shirt',
      color: 0x3b6fd6,
      radiusScale: 1.14,
      radiusPad: 0.012,
      segments: [
        ['hips', 'spine'], ['spine', 'chest'],
        ['chest', 'shoulder.L'], ['shoulder.L', 'upperarm.L'], ['upperarm.L', 'forearm.L'],
        ['chest', 'shoulder.R'], ['shoulder.R', 'upperarm.R'], ['upperarm.R', 'forearm.R'],
        ['hips', 'shirthem.L'], ['hips', 'shirthem.R'],
      ],
    },
    pants: {
      label: 'Pants',
      color: 0x2b2f3a,
      radiusScale: 1.16,
      radiusPad: 0.014,
      segments: [
        ['hips', 'upperleg.L'], ['upperleg.L', 'lowerleg.L'],
        ['hips', 'upperleg.R'], ['upperleg.R', 'lowerleg.R'],
        ['lowerleg.L', 'pantscuff.L'], ['lowerleg.R', 'pantscuff.R'],
      ],
    },
    shoes: {
      label: 'Shoes',
      color: 0x141414,
      radiusScale: 1.3,
      radiusPad: 0.02,
      segments: [
        ['lowerleg.L', 'foot.L'], ['foot.L', 'toe.L'],
        ['lowerleg.R', 'foot.R'], ['foot.R', 'toe.R'],
      ],
    },
  };

  function buildSegments(segments, radiusScale, radiusPad) {
    const pieces = [];
    segments.forEach(([parentName, selfName]) => {
      const parentDef = defOf(parentName);
      const selfDef = defOf(selfName);
      const parentIdx = idx(parentName);
      const selfIdx = idx(selfName);
      const rBottom = parentDef.radius * radiusScale + radiusPad;
      const rTop = selfDef.radius * radiusScale + radiusPad;
      pieces.push(global.RigGeomUtils.makePiece(
        global.RigGeomUtils.v3(parentDef.pos), global.RigGeomUtils.v3(selfDef.pos),
        rBottom, rTop, selfIdx, parentIdx, true
      ));
      pieces.push(global.RigGeomUtils.makeSphere(global.RigGeomUtils.v3(selfDef.pos), rTop, selfIdx));
    });
    return pieces;
  }

  function buildClothingItem(kind, skeleton) {
    let pieces, color, label;
    if (kind === 'hat') {
      const headIdx = idx('head');
      const headDef = defOf('head');
      const headPos = global.RigGeomUtils.v3(headDef.pos);
      const brimPos = headPos.clone().add(new THREE.Vector3(0, 0.12, 0));
      const topPos = headPos.clone().add(new THREE.Vector3(0, 0.30, 0));
      pieces = [
        global.RigGeomUtils.makePiece(brimPos, topPos, headDef.radius * 1.05, headDef.radius * 0.2, headIdx, headIdx, false),
        global.RigGeomUtils.makeSphere(brimPos, headDef.radius * 1.12, headIdx),
      ];
      color = 0xb23b3b;
      label = 'Hat';
    } else {
      const cfg = CLOTHING_KINDS[kind];
      pieces = buildSegments(cfg.segments, cfg.radiusScale, cfg.radiusPad);
      color = cfg.color;
      label = cfg.label;
    }

    const geo = THREE.BufferGeometryUtils.mergeBufferGeometries(pieces, false);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05 });
    material.skinning = true;
    const mesh = new THREE.SkinnedMesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.bind(skeleton);
    return { mesh, label, kind, color };
  }

  global.CLOTHING_KINDS = CLOTHING_KINDS;
  global.buildClothingItem = buildClothingItem;
})(window);
