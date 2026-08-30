// Basic modeling primitives — the building blocks for creating a new
// object from scratch, like Blender's Add > Mesh menu. Each one is a
// plain (non-skinned) Mesh so it can be freely transformed, textured, and
// sculpted (see sculpt.js).

(function (global) {
  const KINDS = ['box', 'sphere', 'cylinder', 'cone', 'torus', 'plane'];

  function buildPrimitive(kind) {
    let geo;
    switch (kind) {
      case 'box': geo = new THREE.BoxGeometry(0.3, 0.3, 0.3, 2, 2, 2); break;
      case 'sphere': geo = new THREE.SphereGeometry(0.18, 24, 16); break;
      case 'cylinder': geo = new THREE.CylinderGeometry(0.15, 0.15, 0.35, 24, 4); break;
      case 'cone': geo = new THREE.ConeGeometry(0.18, 0.35, 24, 4); break;
      case 'torus': geo = new THREE.TorusGeometry(0.15, 0.06, 16, 32); break;
      case 'plane': geo = new THREE.PlaneGeometry(0.4, 0.4, 6, 6); break;
      default: geo = new THREE.BoxGeometry(0.3, 0.3, 0.3, 2, 2, 2);
    }
    const material = new THREE.MeshStandardMaterial({ color: 0x8fb3ff, roughness: 0.6 });
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.sculptable = true;
    const label = kind.charAt(0).toUpperCase() + kind.slice(1);
    return { mesh, label };
  }

  global.buildPrimitive = buildPrimitive;
  global.PRIMITIVE_KINDS = KINDS;
})(window);
