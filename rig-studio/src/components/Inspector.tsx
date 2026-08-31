import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { useRigStore } from '../store/rigStore';

function EditInspector() {
  const selectedId = useRigStore((s) => s.selectedId);
  const positions = useRigStore((s) => s.positions);
  const setPosition = useRigStore((s) => s.setPosition);

  if (!selectedId || !positions[selectedId]) {
    return <p className="hint">Tap a joint in the viewport to select it, then drag it to fit the model.</p>;
  }
  const [x, y, z] = positions[selectedId];

  const update = (axis: 0 | 1 | 2, value: number) => {
    const next: [number, number, number] = [x, y, z];
    next[axis] = value;
    setPosition(selectedId, next);
  };

  return (
    <div className="inspector">
      <div className="panel-title">{selectedId}</div>
      {(['X', 'Y', 'Z'] as const).map((label, i) => (
        <label key={label} className="field-row">
          <span>{label}</span>
          <input
            type="number"
            step="0.001"
            value={[x, y, z][i].toFixed(4)}
            onChange={(e) => update(i as 0 | 1 | 2, parseFloat(e.target.value) || 0)}
          />
        </label>
      ))}
    </div>
  );
}

function PoseInspector() {
  const selectedId = useRigStore((s) => s.selectedId);
  const skeletonBones = useRigStore((s) => s.skeletonBones);
  const [rot, setRot] = useState<[number, number, number]>([0, 0, 0]);

  useEffect(() => {
    if (selectedId && skeletonBones?.[selectedId]) {
      const b = skeletonBones[selectedId];
      setRot([
        THREE.MathUtils.radToDeg(b.rotation.x),
        THREE.MathUtils.radToDeg(b.rotation.y),
        THREE.MathUtils.radToDeg(b.rotation.z),
      ]);
    }
  }, [selectedId, skeletonBones]);

  if (!selectedId || !skeletonBones?.[selectedId]) {
    return <p className="hint">Tap a joint (highlighted line) or pick a bone from the list to pose-test it.</p>;
  }
  const bone = skeletonBones[selectedId];

  const update = (axis: 0 | 1 | 2, deg: number) => {
    const next: [number, number, number] = [...rot];
    next[axis] = deg;
    setRot(next);
    bone.rotation.set(
      THREE.MathUtils.degToRad(next[0]),
      THREE.MathUtils.degToRad(next[1]),
      THREE.MathUtils.degToRad(next[2]),
    );
  };

  return (
    <div className="inspector">
      <div className="panel-title">{selectedId} rotation</div>
      {(['X', 'Y', 'Z'] as const).map((label, i) => (
        <label key={label} className="field-row">
          <span>{label}</span>
          <input
            type="range"
            min={-140}
            max={140}
            step={1}
            value={rot[i]}
            onChange={(e) => update(i as 0 | 1 | 2, parseFloat(e.target.value))}
          />
          <span className="field-val">{rot[i].toFixed(0)}°</span>
        </label>
      ))}
    </div>
  );
}

export default function Inspector() {
  const mode = useRigStore((s) => s.mode);
  if (mode === 'edit') return <EditInspector />;
  if (mode === 'pose') return <PoseInspector />;
  return <p className="hint">Switch to “Edit Joints” to start rigging this model.</p>;
}
