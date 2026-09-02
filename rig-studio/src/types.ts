export type Vec3 = [number, number, number];

export interface BoneDef {
  id: string;
  name: string;
  parentId: string | null;
  /** Normalized "unit human" position: x in roughly [-0.3,0.3] (left/right),
   *  y in [0,1] (feet to head top), z in roughly [-0.15,0.15] (back/front). */
  pos: Vec3;
  /** Visual grouping used for bone color coding, Blender-outliner style. */
  group: 'spine' | 'head' | 'face' | 'arm' | 'hand' | 'finger' | 'leg' | 'foot';
  /**
   * Optional cap on how far this bone may influence skin, as a fraction of the
   * model's height. Keeps small bones (eyes, jaw) from dragging the whole face.
   */
  influence?: number;
}

export type Mode = 'view' | 'edit' | 'pose' | 'skin';

export interface MeshBounds {
  min: Vec3;
  max: Vec3;
  center: Vec3;
  size: Vec3;
}
