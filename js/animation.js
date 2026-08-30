// Whole-pose keyframe animation: each keyframe stores every bone's
// rotation at a point in time; playback slerps between the surrounding
// keyframes. Exportable as a real THREE.AnimationClip baked into the glb.

(function (global) {
  function createAnimator(character) {
    const state = { keyframes: [], time: 0, duration: 4, playing: false };

    function captureBonePose() {
      const pose = {};
      character.bones.forEach((b) => { pose[b.name] = [b.rotation.x, b.rotation.y, b.rotation.z]; });
      return pose;
    }

    function addKeyframe(t) {
      const pose = captureBonePose();
      const i = state.keyframes.findIndex((k) => Math.abs(k.t - t) < 0.001);
      if (i >= 0) state.keyframes[i] = { t, pose };
      else state.keyframes.push({ t, pose });
      state.keyframes.sort((a, b) => a.t - b.t);
      state.duration = Math.max(state.duration, t + 0.001);
    }

    function removeKeyframe(t) {
      state.keyframes = state.keyframes.filter((k) => Math.abs(k.t - t) > 0.001);
    }

    function applyPose(pose) {
      character.bones.forEach((b) => {
        const r = pose[b.name];
        if (r) b.rotation.set(r[0], r[1], r[2]);
      });
    }

    const qa = new THREE.Quaternion();
    const qb = new THREE.Quaternion();
    const ea = new THREE.Euler();
    const eb = new THREE.Euler();

    function applyTime(t) {
      const kfs = state.keyframes;
      if (kfs.length === 0) return;
      if (kfs.length === 1 || t <= kfs[0].t) { applyPose(kfs[0].pose); return; }
      if (t >= kfs[kfs.length - 1].t) { applyPose(kfs[kfs.length - 1].pose); return; }
      let i = 0;
      while (i < kfs.length - 1 && kfs[i + 1].t < t) i++;
      const k0 = kfs[i], k1 = kfs[i + 1];
      const f = (t - k0.t) / ((k1.t - k0.t) || 1);
      character.bones.forEach((b) => {
        const r0 = k0.pose[b.name] || [0, 0, 0];
        const r1 = k1.pose[b.name] || [0, 0, 0];
        ea.set(r0[0], r0[1], r0[2]);
        eb.set(r1[0], r1[1], r1[2]);
        qa.setFromEuler(ea);
        qb.setFromEuler(eb);
        qa.slerp(qb, f);
        b.quaternion.copy(qa);
      });
    }

    function buildClip() {
      if (state.keyframes.length < 2) return null;
      const tracks = [];
      character.bones.forEach((b) => {
        const times = [];
        const values = [];
        state.keyframes.forEach((k) => {
          const r = k.pose[b.name] || [0, 0, 0];
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2]));
          times.push(k.t);
          values.push(q.x, q.y, q.z, q.w);
        });
        tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, values));
      });
      return new THREE.AnimationClip('PoseAnimation', state.duration, tracks);
    }

    return { state, addKeyframe, removeKeyframe, applyTime, applyPose, captureBonePose, buildClip };
  }

  global.createAnimator = createAnimator;
})(window);
