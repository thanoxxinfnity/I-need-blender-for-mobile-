// Lightweight "dynamic bone" style secondary motion for cloth. Each
// dangler bone (shirt hem, pants cuff — see rig-data.js's `dynamic` bones)
// is a damped pendulum spring: it reacts to how fast its parent bone is
// rotating (posing or animation) and settles back to its rest hang, the
// same cheap trick real-time games use for jiggling capes/ponytails.

(function (global) {
  function createClothPhysics(character) {
    const defs = global.RIG_BONE_DEFS;
    const states = defs
      .filter((d) => d.dynamic)
      .map((d) => {
        const bone = character.boneByName[d.name];
        const parent = bone.parent;
        return {
          bone, parent,
          prevParentX: parent.rotation.x, prevParentZ: parent.rotation.z,
          swingX: 0, swingZ: 0, velX: 0, velZ: 0,
          restX: bone.rotation.x, restZ: bone.rotation.z,
        };
      });

    const EXCITE = 7;
    const STIFFNESS = 45;
    const MAX_SWING = 0.55;

    function update(dt) {
      const clampedDt = Math.min(dt, 0.05);
      const damp = Math.pow(0.04, clampedDt);
      states.forEach((s) => {
        const dRotX = s.parent.rotation.x - s.prevParentX;
        const dRotZ = s.parent.rotation.z - s.prevParentZ;
        s.velX += dRotX * EXCITE - s.swingX * STIFFNESS * clampedDt;
        s.velZ += dRotZ * EXCITE - s.swingZ * STIFFNESS * clampedDt;
        s.velX *= damp;
        s.velZ *= damp;
        s.swingX = THREE.MathUtils.clamp(s.swingX + s.velX * clampedDt, -MAX_SWING, MAX_SWING);
        s.swingZ = THREE.MathUtils.clamp(s.swingZ + s.velZ * clampedDt, -MAX_SWING, MAX_SWING);
        s.bone.rotation.x = s.restX + s.swingX;
        s.bone.rotation.z = s.restZ + s.swingZ;
        s.prevParentX = s.parent.rotation.x;
        s.prevParentZ = s.parent.rotation.z;
      });
    }

    return { update, states };
  }

  global.createClothPhysics = createClothPhysics;
})(window);
