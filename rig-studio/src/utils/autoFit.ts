import type { BoneDef, MeshBounds, Vec3 } from '../types';

const NORM_X_RANGE = 0.35;
const NORM_Z_RANGE = 0.2;

/**
 * Maps the normalized humanoid template onto the actual loaded mesh's
 * bounding box, giving a reasonable starting pose the user then fine-tunes
 * by dragging joints (Blender-style "fit to mesh" heuristic).
 */
export function autoFitPositions(
  template: BoneDef[],
  bounds: MeshBounds,
): Record<string, Vec3> {
  const out: Record<string, Vec3> = {};
  for (const bone of template) {
    const [nx, ny, nz] = bone.pos;
    const x = bounds.center[0] + (nx / NORM_X_RANGE) * (bounds.size[0] / 2);
    const y = bounds.min[1] + ny * bounds.size[1];
    const z = bounds.center[2] + (nz / NORM_Z_RANGE) * (bounds.size[2] / 2);
    out[bone.id] = [x, y, z];
  }
  return out;
}
