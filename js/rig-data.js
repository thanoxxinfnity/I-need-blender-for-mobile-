// Rig definition: a full humanoid skeleton with finger bones, authored as
// WORLD-SPACE bind-pose joint positions (bone has identity bind rotation;
// local position = worldPos - parent.worldPos). Character stands on y=0,
// faces +z, is roughly 1.75m tall.
//
// Each entry: { name, parent, pos:[x,y,z], radius, tip:[len, radiusScale] }
// "tip" extends a capsule beyond the bone's own joint, continuing the
// parent->self direction (used for skull, fingertip pads, toes).
//
// "dynamic" bones (shirt hems, pants cuffs) carry no body geometry of
// their own and aren't posable by hand — cloth-physics.js drives their
// rotation each frame as a damped pendulum, so a garment's loose edges
// swing and settle instead of rigidly following the skeleton.

(function (global) {
  const BONES = [];

  function add(name, parent, pos, radius, tip, dynamic) {
    BONES.push({ name, parent, pos, radius, tip: tip || null, dynamic: !!dynamic });
  }

  // ---- spine / head ----
  add('hips', null, [0, 1.00, 0], 0.11);
  add('spine', 'hips', [0, 1.13, 0], 0.10);
  add('chest', 'spine', [0, 1.30, 0], 0.115);
  add('neck', 'chest', [0, 1.44, 0], 0.05);
  add('head', 'neck', [0, 1.54, 0], 0.09, [0.16, 1.05]);

  // ---- arms + hands (built per side) ----
  function buildArm(side, sign) {
    const shoulder = `shoulder.${side}`;
    const upperarm = `upperarm.${side}`;
    const forearm = `forearm.${side}`;
    const hand = `hand.${side}`;

    add(shoulder, 'chest', [0.09 * sign, 1.41, 0], 0.05);
    add(upperarm, shoulder, [0.18 * sign, 1.18, 0.01], 0.055);
    add(forearm, upperarm, [0.19 * sign, 0.92, 0.02], 0.045);
    add(hand, forearm, [0.19 * sign, 0.74, 0.02], 0.03);

    // fingers: [name, segments, spreadX, spreadZ, segLen, startRadius]
    const fingers = [
      ['thumb', 3, 0.045, 0.045, 0.032, 0.020],
      ['index', 3, 0.032, 0.005, 0.034, 0.016],
      ['middle', 3, 0.010, 0.005, 0.038, 0.016],
      ['ring', 3, -0.012, 0.005, 0.035, 0.015],
      ['pinky', 3, -0.032, 0.005, 0.028, 0.013],
    ];

    fingers.forEach(([fname, segs, spreadX, spreadZ, segLen, r0]) => {
      let parentName = hand;
      let px = 0.19 * sign + spreadX * sign;
      let py = 0.74 - 0.02;
      let pz = 0.02 + spreadZ;
      for (let i = 1; i <= segs; i++) {
        const boneName = `${fname}.${side}.${i}`;
        const isThumb = fname === 'thumb';
        // thumb curls mostly downward+inward; other fingers curl straight down
        const stepY = isThumb ? segLen * 0.6 : segLen;
        const stepX = isThumb ? -0.012 * sign : 0;
        px += stepX;
        py -= stepY;
        const radius = Math.max(r0 - i * 0.003, 0.006);
        const tip = i === segs ? [segLen * 0.5, 0.7] : null;
        add(boneName, parentName, [px, py, pz], radius, tip);
        parentName = boneName;
      }
    });
  }
  buildArm('L', -1);
  buildArm('R', 1);

  // ---- legs ----
  function buildLeg(side, sign) {
    const upperleg = `upperleg.${side}`;
    const lowerleg = `lowerleg.${side}`;
    const foot = `foot.${side}`;
    const toe = `toe.${side}`;
    add(upperleg, 'hips', [0.10 * sign, 0.58, 0], 0.085);
    add(lowerleg, upperleg, [0.10 * sign, 0.20, 0], 0.06);
    add(foot, lowerleg, [0.10 * sign, 0.05, 0.035], 0.045);
    add(toe, foot, [0.10 * sign, 0.02, 0.16], 0.03, [0.03, 0.6]);
  }
  buildLeg('L', -1);
  buildLeg('R', 1);

  // ---- dynamic (physics-driven) cloth/hair attachment points ----
  add('shirthem.L', 'hips', [-0.16, 0.86, 0.02], 0.02, null, true);
  add('shirthem.R', 'hips', [0.16, 0.86, 0.02], 0.02, null, true);
  add('pantscuff.L', 'lowerleg.L', [-0.10, 0.06, 0.03], 0.02, null, true);
  add('pantscuff.R', 'lowerleg.R', [0.10, 0.06, 0.03], 0.02, null, true);
  add('hairsway', 'head', [0, -0.05, -0.06], 0.02, null, true);

  global.RIG_BONE_DEFS = BONES;

  // Convenience: pose presets operate on a bone-name -> euler(degrees) map.
  global.RIG_PRESETS = {
    tpose: {},
    fist: (side) => {
      const m = {};
      ['thumb', 'index', 'middle', 'ring', 'pinky'].forEach((f) => {
        for (let i = 1; i <= 3; i++) {
          m[`${f}.${side}.${i}`] = { x: 0, y: 0, z: f === 'thumb' ? (side === 'L' ? -40 : 40) : (side === 'L' ? -75 : 75) };
        }
      });
      return m;
    },
    openHand: (side) => {
      const m = {};
      ['thumb', 'index', 'middle', 'ring', 'pinky'].forEach((f) => {
        for (let i = 1; i <= 3; i++) m[`${f}.${side}.${i}`] = { x: 0, y: 0, z: 0 };
      });
      return m;
    },
    point: (side) => {
      const m = {};
      ['thumb', 'middle', 'ring', 'pinky'].forEach((f) => {
        for (let i = 1; i <= 3; i++) m[`${f}.${side}.${i}`] = { x: 0, y: 0, z: f === 'thumb' ? (side === 'L' ? -30 : 30) : (side === 'L' ? -80 : 80) };
      });
      return m;
    },
    wave: (side) => ({
      [`shoulder.${side}`]: { x: 0, y: 0, z: side === 'L' ? 10 : -10 },
      [`upperarm.${side}`]: { x: 0, y: 0, z: side === 'L' ? -140 : 140 },
      [`forearm.${side}`]: { x: 0, y: 0, z: side === 'L' ? -60 : 60 },
    }),
  };
})(window);
