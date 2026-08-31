import { useRigStore } from '../store/rigStore';
import { BONE_GROUP_COLORS } from '../data/humanoidTemplate';
import BoneMesh from './BoneMesh';
import JointHandle from './JointHandle';

export default function Skeleton3D() {
  const template = useRigStore((s) => s.template);
  const positions = useRigStore((s) => s.positions);
  const selectedId = useRigStore((s) => s.selectedId);
  const bounds = useRigStore((s) => s.bounds);

  if (!bounds || Object.keys(positions).length === 0) return null;

  const diag = Math.hypot(bounds.size[0], bounds.size[1], bounds.size[2]);
  const jointRadius = Math.max(diag * 0.012, 0.008);
  const minBoneWidth = Math.max(diag * 0.01, 0.006);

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
            selected={selectedId === bone.id}
            minWidth={minBoneWidth}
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
            radius={jointRadius}
          />
        );
      })}
    </group>
  );
}
