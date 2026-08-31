// Merges several separate mesh layers (e.g. body parts exported/imported
// one at a time) into a single Mesh object, in world space, preserving
// each source piece's own material as a group — so a character assembled
// from multiple pieces becomes one real object you can auto-rig, texture,
// and export as a single file, instead of several loosely-aligned layers.

(function (global) {
  function normalizeGeometry(geometry) {
    let geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) {
      const count = geo.attributes.position.count;
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Drop any attribute not in the common set (position/normal/uv) so
    // pieces with extra attributes (color, skinIndex, etc.) still merge.
    const keep = ['position', 'normal', 'uv'];
    Object.keys(geo.attributes).forEach((name) => { if (!keep.includes(name)) geo.deleteAttribute(name); });
    return geo;
  }

  function combineLayers(objects3D) {
    const geometries = [];
    const materials = [];

    objects3D.forEach((obj) => {
      obj.updateMatrixWorld(true);
      obj.traverse((node) => {
        if (!node.isMesh) return;
        const geo = normalizeGeometry(node.geometry);
        geo.applyMatrix4(node.matrixWorld);
        geometries.push(geo);
        const mat = Array.isArray(node.material) ? node.material[0] : node.material;
        materials.push(mat ? mat.clone() : new THREE.MeshStandardMaterial({ color: 0x8fb3ff }));
      });
    });

    if (geometries.length === 0) throw new Error('No mesh found in the selected layers');

    const merged = THREE.BufferGeometryUtils.mergeBufferGeometries(geometries, true);
    if (!merged) throw new Error('Could not merge these pieces (incompatible geometry)');

    const mesh = new THREE.Mesh(merged, materials.length > 1 ? materials : materials[0]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.sculptable = true;
    return mesh;
  }

  global.combineLayers = combineLayers;
})(window);
