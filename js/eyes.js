// Eyes: sclera + iris + pupil per side, plus an eyelid dome that actually
// closes over the eyeball on a randomized timer (and on demand) — a real
// procedural blink, not a texture swap. Everything is parented directly to
// the head bone (rigid, like hair/hats), since a blink is local geometry
// motion, not something that needs world-space physics.

(function (global) {
  const HEAD_RADIUS = 0.09; // must match rig-data.js head bone radius

  function buildEyes(opts) {
    const { irisColor = 0x4a3222 } = opts || {};
    const group = new THREE.Group();
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.3 });
    const irisMat = new THREE.MeshStandardMaterial({ color: irisColor, roughness: 0.4 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0a0a0a });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0xd9a679, roughness: 0.8 });

    const scleraGeo = new THREE.SphereGeometry(0.019, 12, 10);
    const irisGeo = new THREE.CircleGeometry(0.009, 16);
    const pupilGeo = new THREE.CircleGeometry(0.0038, 12);
    const lidGeo = new THREE.SphereGeometry(1, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);

    const lids = [];
    [-1, 1].forEach((sign) => {
      const eyePos = new THREE.Vector3(0.034 * sign, 0.015, 0.078);
      const normal = eyePos.clone().normalize();

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.position.copy(eyePos);
      group.add(sclera);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.copy(eyePos).addScaledVector(normal, 0.0185);
      iris.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      group.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.copy(eyePos).addScaledVector(normal, 0.019);
      pupil.quaternion.copy(iris.quaternion);
      group.add(pupil);

      const lid = new THREE.Mesh(lidGeo, lidMat);
      lid.position.copy(eyePos).add(new THREE.Vector3(0, 0.017, 0));
      lid.scale.set(0.021, 0.021 * 0.15, 0.021);
      group.add(lid);
      lids.push(lid);
    });

    return {
      group, material: irisMat, lids,
      timeToNextBlink: 2 + Math.random() * 3,
      blinkT: null,
      blinkDuration: 0.16,
    };
  }

  function updateEyes(eyeState, dt) {
    if (!eyeState) return;
    if (eyeState.blinkT === null) {
      eyeState.timeToNextBlink -= dt;
      if (eyeState.timeToNextBlink <= 0) eyeState.blinkT = 0;
    } else {
      eyeState.blinkT += dt / eyeState.blinkDuration;
      if (eyeState.blinkT >= 1) {
        eyeState.blinkT = null;
        eyeState.timeToNextBlink = 2 + Math.random() * 4;
      }
    }
    const closeAmount = eyeState.blinkT === null ? 0 : Math.sin(Math.min(eyeState.blinkT, 1) * Math.PI);
    const depthFactor = THREE.MathUtils.lerp(0.15, 2.3, closeAmount);
    eyeState.lids.forEach((lid) => { lid.scale.y = 0.021 * depthFactor; });
  }

  function triggerBlink(eyeState) {
    if (eyeState) eyeState.blinkT = 0;
  }

  global.buildEyes = buildEyes;
  global.updateEyes = updateEyes;
  global.triggerBlink = triggerBlink;
})(window);
