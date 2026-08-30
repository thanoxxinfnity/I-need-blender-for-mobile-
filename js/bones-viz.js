// Blender-style octahedral bone gizmos: a diamond shape stretching from
// each bone's parent joint to its own joint, so the skeleton itself is
// clearly visible on top of the skin (drawn with depthTest off, like
// Blender's x-ray bone display).

(function (global) {
  function buildUnitBoneGeometry() {
    const w = 1, y0 = 0.15;
    const A = [0, 0, 0];
    const B = [0, 1, 0];
    const ring = [[w, y0, 0], [0, y0, w], [-w, y0, 0], [0, y0, -w]];
    const verts = [];
    for (let i = 0; i < 4; i++) {
      const p1 = ring[i], p2 = ring[(i + 1) % 4];
      verts.push(...A, ...p1, ...p2);
    }
    for (let i = 0; i < 4; i++) {
      const p1 = ring[i], p2 = ring[(i + 1) % 4];
      verts.push(...B, ...p2, ...p1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
  }

  const NORMAL_COLOR = 0xffb020;
  const SELECTED_COLOR = 0xff3b3b;

  function buildBoneViz(character) {
    const unitGeo = buildUnitBoneGeometry();
    const group = new THREE.Group();
    const meshByName = {};
    const defByName = {};
    character.defByName && Object.assign(defByName, character.defByName);

    const worldA = new THREE.Vector3();
    const worldB = new THREE.Vector3();
    const dirV = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion();

    character.bones.forEach((bone) => {
      if (!bone.parent || !bone.parent.isBone) return;
      const def = character.defByName[bone.name];
      if (def && def.dynamic) return;
      const width = Math.max((def ? def.radius : 0.03) * 0.55, 0.008);
      const mat = new THREE.MeshBasicMaterial({
        color: NORMAL_COLOR, transparent: true, opacity: 0.55,
        depthTest: false, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(unitGeo, mat);
      mesh.renderOrder = 998;
      mesh.userData.boneName = bone.name;
      mesh.userData.width = width;
      meshByName[bone.name] = mesh;
      group.add(mesh);
    });

    function update() {
      character.bones.forEach((bone) => {
        const mesh = meshByName[bone.name];
        if (!mesh) return;
        bone.getWorldPosition(worldB);
        bone.parent.getWorldPosition(worldA);
        const length = Math.max(worldA.distanceTo(worldB), 0.001);
        dirV.subVectors(worldB, worldA).normalize();
        quat.setFromUnitVectors(up, dirV);
        mesh.position.copy(worldA);
        mesh.quaternion.copy(quat);
        mesh.scale.set(mesh.userData.width, length, mesh.userData.width);
      });
    }

    function setSelected(name) {
      Object.entries(meshByName).forEach(([n, mesh]) => {
        mesh.material.color.setHex(n === name ? SELECTED_COLOR : NORMAL_COLOR);
        mesh.material.opacity = n === name ? 0.85 : 0.55;
      });
    }

    return { group, update, setSelected };
  }

  global.buildBoneViz = buildBoneViz;
})(window);
