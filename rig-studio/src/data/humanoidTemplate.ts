import type { BoneDef } from '../types';

/**
 * Default humanoid rig, Mixamo/Blender-Rigify style: spine chain, head,
 * arms with full 3-bone fingers (thumb/index/middle/ring/pinky), and legs
 * with toes. Positions are in normalized "unit human" space (height 0..1,
 * feet at y=0, head top at y=1, centered on x=0) and get mapped onto the
 * loaded model's actual bounding box by autoFit().
 */

interface RawBone {
  name: string;
  parent: string | null;
  pos: [number, number, number];
  group: BoneDef['group'];
  influence?: number;
}

const side = (s: 'Left' | 'Right', x: number) => (s === 'Left' ? x : -x);

function fingerChain(
  s: 'Left' | 'Right',
  finger: string,
  base: [number, number, number],
  dir: [number, number, number],
  lengths: [number, number, number],
): RawBone[] {
  const parentName = `${s}Hand`;
  const bones: RawBone[] = [];
  let [x, y, z] = base;
  let prevName = parentName;
  for (let i = 0; i < 3; i++) {
    x += dir[0] * lengths[i];
    y += dir[1] * lengths[i];
    z += dir[2] * lengths[i];
    const name = `${s}Hand${finger}${i + 1}`;
    bones.push({ name, parent: prevName, pos: [x, y, z], group: 'finger' });
    prevName = name;
  }
  return bones;
}

function armAndHand(s: 'Left' | 'Right'): RawBone[] {
  const sx = side(s, 1);
  const bones: RawBone[] = [
    { name: `${s}Shoulder`, parent: 'Spine2', pos: [sx * 0.09, 0.8, 0], group: 'arm' },
    { name: `${s}Arm`, parent: `${s}Shoulder`, pos: [sx * 0.19, 0.8, 0], group: 'arm' },
    { name: `${s}ForeArm`, parent: `${s}Arm`, pos: [sx * 0.19, 0.615, 0], group: 'arm' },
    { name: `${s}Hand`, parent: `${s}ForeArm`, pos: [sx * 0.19, 0.45, 0], group: 'hand' },
  ];
  const handX = sx * 0.19;
  const dirOut: [number, number, number] = [sx * 0.35, -0.55, 0.1];
  bones.push(...fingerChain(s, 'Thumb', [handX, 0.45, 0], normalize(dirOut), [0.028, 0.02, 0.017]));
  const fingers: [string, number, number][] = [
    ['Index', 0.012, 0.012],
    ['Middle', 0.006, 0.0],
    ['Ring', 0.0, -0.008],
    ['Pinky', -0.006, -0.016],
  ];
  for (const [name, zOff, xOff] of fingers) {
    bones.push(
      ...fingerChain(
        s,
        name,
        [handX + sx * xOff, 0.4, zOff],
        [sx * 0.02, -1, 0.02],
        [0.032, 0.022, 0.018],
      ),
    );
  }
  return bones;
}

function normalize(v: [number, number, number]): [number, number, number] {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function legAndFoot(s: 'Left' | 'Right'): RawBone[] {
  const sx = side(s, 1);
  return [
    { name: `${s}UpLeg`, parent: 'Hips', pos: [sx * 0.09, 0.5, 0], group: 'leg' },
    { name: `${s}Leg`, parent: `${s}UpLeg`, pos: [sx * 0.1, 0.27, 0], group: 'leg' },
    { name: `${s}Foot`, parent: `${s}Leg`, pos: [sx * 0.1, 0.045, 0.02], group: 'foot' },
    { name: `${s}ToeBase`, parent: `${s}Foot`, pos: [sx * 0.1, 0.01, 0.12], group: 'foot' },
    { name: `${s}ToeEnd`, parent: `${s}ToeBase`, pos: [sx * 0.1, 0.005, 0.17], group: 'foot' },
  ];
}

const RAW: RawBone[] = [
  { name: 'Hips', parent: null, pos: [0, 0.5, 0], group: 'spine' },
  { name: 'Spine', parent: 'Hips', pos: [0, 0.58, 0], group: 'spine' },
  { name: 'Spine1', parent: 'Spine', pos: [0, 0.65, 0], group: 'spine' },
  { name: 'Spine2', parent: 'Spine1', pos: [0, 0.72, 0], group: 'spine' },
  { name: 'Neck', parent: 'Spine2', pos: [0, 0.82, 0], group: 'head' },
  { name: 'Head', parent: 'Neck', pos: [0, 0.87, 0], group: 'head' },
  { name: 'HeadTop', parent: 'Head', pos: [0, 1.0, 0], group: 'head' },
  // Face: jaw opens the mouth, eyes drive look-at. Their influence is capped so
  // they deform only their own area instead of dragging the whole head.
  { name: 'Jaw', parent: 'Head', pos: [0, 0.9, 0.02], group: 'face', influence: 0.06 },
  { name: 'JawEnd', parent: 'Jaw', pos: [0, 0.878, 0.075], group: 'face', influence: 0.06 },
  { name: 'LeftEye', parent: 'Head', pos: [0.022, 0.925, 0.07], group: 'face', influence: 0.018 },
  { name: 'RightEye', parent: 'Head', pos: [-0.022, 0.925, 0.07], group: 'face', influence: 0.018 },
  ...armAndHand('Left'),
  ...armAndHand('Right'),
  ...legAndFoot('Left'),
  ...legAndFoot('Right'),
];

export const HUMANOID_TEMPLATE: BoneDef[] = RAW.map((b) => ({
  id: b.name,
  name: b.name,
  parentId: b.parent,
  pos: b.pos,
  group: b.group,
  influence: b.influence,
}));

export const BONE_GROUP_COLORS: Record<BoneDef['group'], string> = {
  spine: '#4fc3f7',
  head: '#ba68c8',
  face: '#f06292',
  arm: '#ffb74d',
  hand: '#ff8a65',
  finger: '#ffd54f',
  leg: '#81c784',
  foot: '#4db6ac',
};
