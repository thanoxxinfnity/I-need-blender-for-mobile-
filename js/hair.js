// Parametric hair: a bundle of thin tapered strands rooted on the scalp.
// Not a physics simulation — it's a plain mesh parented directly to the
// head bone, so it moves rigidly with the head like Blender's simple
// "hair cap" convention.

(function (global) {
  const HEAD_RADIUS = 0.09; // must match rig-data.js head bone radius

  const STYLES = {
    short: { downBias: 0.35, backBias: 0 },
    long: { downBias: 0.8, backBias: 0.1 },
    ponytail: { downBias: 0.55, backBias: 0.75 },
  };

  function strandGeometry(root, tip, r0, r1) {
    const height = Math.max(root.distanceTo(tip), 0.001);
    const geo = new THREE.CylinderGeometry(r1, r0, height, 5, 1, false);
    const dir = new THREE.Vector3().subVectors(tip, root).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const mid = new THREE.Vector3().addVectors(root, tip).multiplyScalar(0.5);
    geo.applyMatrix4(new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)));
    return geo;
  }

  // Deterministic pseudo-random so the same settings always regenerate the same style.
  function makeRng(seed) {
    let s = seed;
    return () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return (s % 10000) / 10000;
    };
  }

  function buildHair(opts) {
    const { length = 0.16, density = 80, color = 0x3a2a20, style = 'short' } = opts;
    const cfg = STYLES[style] || STYLES.short;
    const rng = makeRng(42);
    const pieces = [];
    const backAnchor = new THREE.Vector3(0, -length * 0.6, -HEAD_RADIUS * 1.4);

    for (let i = 0; i < density; i++) {
      const theta = rng() * Math.PI * 2;
      const phi = rng() * (Math.PI * 0.42); // stay on upper hemisphere (scalp)
      const nx = Math.sin(phi) * Math.cos(theta);
      const ny = Math.cos(phi);
      const nz = Math.sin(phi) * Math.sin(theta);
      const normal = new THREE.Vector3(nx, ny, nz);
      const root = normal.clone().multiplyScalar(HEAD_RADIUS * 1.01);

      const outward = normal.clone().multiplyScalar(1 - cfg.downBias);
      const down = new THREE.Vector3(0, -1, 0).multiplyScalar(cfg.downBias);
      let dir = outward.add(down);
      if (cfg.backBias > 0) {
        const toAnchor = backAnchor.clone().sub(root).normalize();
        dir = dir.multiplyScalar(1 - cfg.backBias).add(toAnchor.multiplyScalar(cfg.backBias));
      }
      dir.normalize();

      const jitter = 0.75 + rng() * 0.5;
      const tip = root.clone().addScaledVector(dir, length * jitter);
      pieces.push(strandGeometry(root, tip, 0.0035, 0.0008));
    }

    const geo = THREE.BufferGeometryUtils.mergeBufferGeometries(pieces, false);
    geo.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05 });
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  global.buildHair = buildHair;
  global.HAIR_STYLES = Object.keys(STYLES);
})(window);
