import { useMemo } from 'react';
import { useRigStore } from '../store/rigStore';
import { BONE_GROUP_COLORS } from '../data/humanoidTemplate';
import type { BoneDef } from '../types';

function buildChildrenMap(template: BoneDef[]) {
  const map: Record<string, BoneDef[]> = {};
  for (const b of template) {
    if (b.parentId) (map[b.parentId] ??= []).push(b);
  }
  return map;
}

function Node({
  bone,
  depth,
  childrenMap,
}: {
  bone: BoneDef;
  depth: number;
  childrenMap: Record<string, BoneDef[]>;
}) {
  const selectedId = useRigStore((s) => s.selectedId);
  const select = useRigStore((s) => s.select);
  const kids = childrenMap[bone.id] ?? [];
  return (
    <div>
      <div
        className={`bone-row${selectedId === bone.id ? ' bone-row-selected' : ''}`}
        style={{ paddingLeft: 10 + depth * 14 }}
        onClick={() => select(bone.id)}
      >
        <span className="bone-dot" style={{ background: BONE_GROUP_COLORS[bone.group] }} />
        {bone.name}
      </div>
      {kids.map((k) => (
        <Node key={k.id} bone={k} depth={depth + 1} childrenMap={childrenMap} />
      ))}
    </div>
  );
}

export default function BoneTree() {
  const template = useRigStore((s) => s.template);
  const childrenMap = useMemo(() => buildChildrenMap(template), [template]);
  const roots = template.filter((b) => !b.parentId);

  return (
    <div className="bone-tree">
      <div className="panel-title">Skeleton ({template.length} bones)</div>
      {roots.map((r) => (
        <Node key={r.id} bone={r} depth={0} childrenMap={childrenMap} />
      ))}
    </div>
  );
}
