// Mouth: upper/lower lip + a dark cavity behind them, parented rigidly to
// the head bone like the eyes. Expressions (neutral/smile/frown/open) pose
// the lips; Talk mode drives the jaw with a continuous procedural
// open/close motion (a real animated jaw, not a static shape) so it reads
// as talking rather than a fixed expression.

(function (global) {
  const CENTER = new THREE.Vector3(0, -0.033, 0.081); // head-bone-local

  function applyMouthShape(state) {
    const { jawOpen, widthScale } = state;
    state.upperLip.scale.set(0.025 * widthScale, 0.009, 0.009);
    state.lowerLip.scale.set(0.023 * widthScale, 0.009, 0.009);
    state.lowerLip.position.copy(CENTER).add(new THREE.Vector3(0, -0.007 - jawOpen * 0.05, 0.004));
    state.cavity.scale.set(0.02 * widthScale, 0.006 + jawOpen * 0.05, 0.012);
    state.cavity.position.copy(CENTER).add(new THREE.Vector3(0, -jawOpen * 0.02, -0.004));
    state.group.rotation.x = state.tilt;
  }

  function buildMouth(opts) {
    const { lipColor = 0xb56958 } = opts || {};
    const group = new THREE.Group();
    const lipMat = new THREE.MeshStandardMaterial({ color: lipColor, roughness: 0.6 });
    const cavityMat = new THREE.MeshBasicMaterial({ color: 0x220c0c });
    const lipGeo = new THREE.SphereGeometry(1, 10, 8);
    const cavityGeo = new THREE.SphereGeometry(1, 8, 6);

    const cavity = new THREE.Mesh(cavityGeo, cavityMat);
    group.add(cavity);
    const upperLip = new THREE.Mesh(lipGeo, lipMat);
    upperLip.position.copy(CENTER).add(new THREE.Vector3(0, 0.007, 0.004));
    group.add(upperLip);
    const lowerLip = new THREE.Mesh(lipGeo, lipMat);
    group.add(lowerLip);

    const state = {
      group, material: lipMat, cavity, upperLip, lowerLip,
      jawOpen: 0.02, widthScale: 1, tilt: 0,
      talking: false, talkPhase: 0,
    };
    applyMouthShape(state);
    return state;
  }

  const EXPRESSIONS = {
    neutral: { jawOpen: 0.02, widthScale: 1.0, tilt: 0 },
    smile: { jawOpen: 0.12, widthScale: 1.3, tilt: -0.15 },
    frown: { jawOpen: 0.0, widthScale: 0.85, tilt: 0.12 },
    open: { jawOpen: 0.7, widthScale: 0.9, tilt: 0 },
  };

  function setExpression(state, name) {
    if (!state) return;
    const e = EXPRESSIONS[name] || EXPRESSIONS.neutral;
    state.jawOpen = e.jawOpen;
    state.widthScale = e.widthScale;
    state.tilt = e.tilt;
    state.talking = false;
    applyMouthShape(state);
  }

  function setTalking(state, on) {
    if (!state) return;
    state.talking = on;
    if (!on) { state.jawOpen = 0.02; applyMouthShape(state); }
  }

  function updateMouth(state, dt) {
    if (!state || !state.talking) return;
    state.talkPhase += dt * 9;
    const n = Math.sin(state.talkPhase) * 0.5 + Math.sin(state.talkPhase * 2.7) * 0.3;
    state.jawOpen = THREE.MathUtils.clamp(0.15 + n * 0.35, 0.02, 0.7);
    applyMouthShape(state);
  }

  global.buildMouth = buildMouth;
  global.setExpression = setExpression;
  global.setTalking = setTalking;
  global.updateMouth = updateMouth;
  global.MOUTH_EXPRESSIONS = Object.keys(EXPRESSIONS);
})(window);
