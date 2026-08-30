// Dynamic hair: each strand is its own tiny mesh whose transform is driven
// every frame by a small pendulum-spring simulation (root anchored to the
// scalp, tip free), so hair actually swings and settles when the head
// moves — not a static, rigidly-attached mesh.

(function (global) {
  const HEAD_RADIUS = 0.09; // must match rig-data.js head bone radius
  let unitGeo = null;
  function getUnitGeo() {
    if (!unitGeo) unitGeo = new THREE.CylinderGeometry(0.15, 1, 1, 5, 1, false);
    return unitGeo;
  }

  const STYLES = {
    short: { downBias: 0.35, backBias: 0 },
    long: { downBias: 0.8, backBias: 0.1 },
    ponytail: { downBias: 0.55, backBias: 0.75 },
  };

  function makeRng(seed) {
    let s = seed;
    return () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return (s % 10000) / 10000;
    };
  }

  // Builds the strand set + a Group of tiny meshes. Physics state (tip
  // position/velocity) lives alongside each strand and is advanced by
  // updateHairPhysics() every frame from app.js's render loop.
  function buildHair(opts) {
    const { length = 0.16, density = 80, color = 0x3a2a20, style = 'short' } = opts;
    const cfg = STYLES[style] || STYLES.short;
    const rng = makeRng(42);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05 });
    const group = new THREE.Group();
    const strands = [];
    const backAnchor = new THREE.Vector3(0, -length * 0.6, -HEAD_RADIUS * 1.4);

    for (let i = 0; i < density; i++) {
      const theta = rng() * Math.PI * 2;
      const phi = rng() * (Math.PI * 0.42);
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
      const strandLen = length * (0.75 + rng() * 0.5);
      const radiusScale = 0.0035 - i % 3 * 0.0004;

      const mesh = new THREE.Mesh(getUnitGeo(), material);
      mesh.castShadow = true;
      group.add(mesh);

      strands.push({
        mesh,
        rootLocal: root,          // local to head bone
        restDirLocal: dir,        // local to head bone
        length: strandLen,
        radiusScale,
        tipPos: new THREE.Vector3(),  // world space, initialized on first update
        tipVel: new THREE.Vector3(),
        initialized: false,
      });
    }

    return { group, strands, material };
  }

  const tmpRoot = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpRest = new THREE.Vector3();
  const tmpToRest = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const GRAVITY = 0.9;
  const STIFFNESS = 55;

  function updateHairPhysics(hairState, headBone, dt) {
    if (!hairState) return;
    headBone.updateMatrixWorld();
    const clampedDt = Math.min(dt, 0.05);
    const damp = Math.pow(0.05, clampedDt);
    hairState.strands.forEach((s) => {
      tmpRoot.copy(s.rootLocal).applyMatrix4(headBone.matrixWorld);
      tmpDir.copy(s.restDirLocal).transformDirection(headBone.matrixWorld);
      tmpRest.copy(tmpRoot).addScaledVector(tmpDir, s.length);

      if (!s.initialized) {
        s.tipPos.copy(tmpRest);
        s.initialized = true;
      }

      tmpToRest.copy(tmpRest).sub(s.tipPos);
      s.tipVel.addScaledVector(tmpToRest, STIFFNESS * clampedDt);
      s.tipVel.y -= GRAVITY * clampedDt;
      s.tipVel.multiplyScalar(damp);
      s.tipPos.addScaledVector(s.tipVel, clampedDt);

      // keep strand length constant (simple distance constraint)
      const dir = s.tipPos.clone().sub(tmpRoot);
      const len = dir.length() || 0.0001;
      dir.multiplyScalar(1 / len);
      s.tipPos.copy(tmpRoot).addScaledVector(dir, s.length);

      tmpMid.copy(tmpRoot).add(s.tipPos).multiplyScalar(0.5);
      s.mesh.position.copy(tmpMid);
      s.mesh.quaternion.setFromUnitVectors(UP, dir);
      s.mesh.scale.set(s.radiusScale, s.length, s.radiusScale);
    });
  }

  global.buildHair = buildHair;
  global.updateHairPhysics = updateHairPhysics;
  global.HAIR_STYLES = Object.keys(STYLES);
})(window);
