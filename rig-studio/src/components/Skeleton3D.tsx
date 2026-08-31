import { useMemo } from 'react';
import { useRigStore } from '../store/rigStore';
import { BONE_GROUP_COLORS } from '../data/humanoidTemplate';
import BoneMesh from './BoneMesh';
import JointHandle from './JointHandle';
import type { Vec3 } from '../types';

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export default function Skeleton3D() {
  const template = useRigStore((s) => s.template);
  const positions = useRigStore((s) => s.positions);
  const selectedId = useRigStore((s) => s.selectedId);
  const bounds = useRigStore((s) => s.bounds);

  const diag = bounds ? Math.hypot(bounds.size[0], bounds.size[1], bounds.size[2]) : 1;
  const unit = Math.max(diag * 0.01, 0.004);

  /**
   * Joint size follows the bones it connects, so fingertips get small handles
   * and hips get big ones instead of every joint being the same fat ball.
   */
  const jointRadius = useMemo(() => {
    const lengths: Record<string, number[]> = {};
    for (const bone of template) {
      if (!bone.parentId) continue;
      const a = positions[bone.parentId];
      const b = positions[bone.id];
      if (!a || !b) continue;
      const d = dist(a, b);
      (lengths[bone.id] ??= []).push(d);
      (lengths[bone.parentId] ??= []).push(d);
    }
    const radii: Record<string, number> = {};
    for (const bone of template) {
      const near = lengths[bone.id];
      const ref = near && near.length ? Math.min(...near) : unit * 2;
      radii[bone.id] = Math.min(Math.max(ref * 0.22, unit * 0.09), unit * 0.55);
    }
    return radii;
  }, [template, positions, unit]);

  if (!bounds || Object.keys(positions).length === 0) return null;

  return (
    <group>
      {template.map((bone) => {
        if (!bone.parentId) return null;
        const from = positions[bone.parentId];
        const to = positions[bone.id];
        if (!from || !to) return null;
        return (
          <BoneMesh
            key={`bone-${bone.id}`}
            from={from}
            to={to}
            color={BONE_GROUP_COLORS[bone.group]}
            selected={selectedId === bone.id || selectedId === bone.parentId}
            minWidth={unit}
          />
        );
      })}
      {template.map((bone) => {
        const pos = positions[bone.id];
        if (!pos) return null;
        return (
          <JointHandle
            key={`joint-${bone.id}`}
            id={bone.id}
            name={bone.name}
            position={pos}
            color={BONE_GROUP_COLORS[bone.group]}
            radius={jointRadius[bone.id] ?? unit * 0.3}
          />
        );
      })}
    </group>
  );
}
