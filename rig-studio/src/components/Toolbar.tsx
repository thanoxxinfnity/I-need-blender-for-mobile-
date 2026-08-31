import { useRef } from 'react';
import { useRigStore } from '../store/rigStore';
import { bindSkin } from '../utils/skinning';
import { exportGlb } from '../utils/exportGlb';
import type { Mode } from '../types';

const MODE_TABS: { id: Mode; label: string }[] = [
  { id: 'view', label: 'View' },
  { id: 'edit', label: 'Edit Joints' },
  { id: 'pose', label: 'Skin & Pose' },
];

export default function Toolbar({ onToggleSidebar }: { onToggleSidebar: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const mode = useRigStore((s) => s.mode);
  const setMode = useRigStore((s) => s.setMode);
  const modelName = useRigStore((s) => s.modelName);
  const skinned = useRigStore((s) => s.skinned);
  const bounds = useRigStore((s) => s.bounds);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      alert(`"${file.name}" doesn't look like a .glb or .gltf file. Pick a 3D model in one of those formats.`);
      return;
    }
    const url = URL.createObjectURL(file);
    useRigStore.getState().loadModel(url, file.name);
  };

  const goToMode = (m: Mode) => {
    const state = useRigStore.getState();
    if (m === 'pose' && !state.skinned) {
      if (!state.meshObject || !state.bounds || Object.keys(state.positions).length === 0) {
        alert('Load a model and fit the joints first (Edit Joints tab).');
        return;
      }
      try {
        const result = bindSkin(state.meshObject, state.template, state.positions);
        state.setRiggedGroup(result.group);
        state.setSkeletonBones(result.bones);
        state.setSkinned(true);
      } catch (err) {
        console.error(err);
        alert('Could not bind skeleton to the mesh: ' + (err as Error).message);
        return;
      }
    }
    setMode(m);
  };

  const doExport = () => {
    const state = useRigStore.getState();
    if (!state.bounds) return;

    let group = state.riggedGroup;
    if (!group) {
      // Not bound yet: bind automatically so Export always works in one tap.
      if (!state.meshObject || Object.keys(state.positions).length === 0) {
        alert('Load a model first, then adjust the joints (Edit Joints tab) before exporting.');
        return;
      }
      try {
        const result = bindSkin(state.meshObject, state.template, state.positions);
        state.setRiggedGroup(result.group);
        state.setSkeletonBones(result.bones);
        state.setSkinned(true);
        state.setMode('pose');
        group = result.group;
      } catch (err) {
        console.error(err);
        alert('Could not bind skeleton to the mesh: ' + (err as Error).message);
        return;
      }
    }

    const base = state.modelName.replace(/\.(glb|gltf)$/i, '');
    exportGlb(group, `${base}-rigged.glb`);
  };

  return (
    <div className="toolbar">
      <div className="toolbar-brand">
        <button className="icon-btn mobile-only" onClick={onToggleSidebar} aria-label="Toggle panel">
          ☰
        </button>
        <span className="brand-title">🦴 Rig Studio</span>
      </div>

      <div className="toolbar-tabs">
        {MODE_TABS.map((t) => (
          <button
            key={t.id}
            className={`tab-btn${mode === t.id ? ' tab-btn-active' : ''}`}
            onClick={() => goToMode(t.id)}
            disabled={!bounds}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="toolbar-actions">
        {mode === 'edit' && (
          <button className="btn" onClick={() => useRigStore.getState().autoFit()} disabled={!bounds}>
            ⟳ Auto-Fit
          </button>
        )}
        {mode === 'pose' && skinned && (
          <button className="btn" onClick={() => useRigStore.getState().resetPose()}>
            Reset Pose
          </button>
        )}
        <button className="btn" onClick={() => fileRef.current?.click()}>
          📂 Load Model
        </button>
        <button
          className="btn btn-accent"
          onClick={doExport}
          disabled={!bounds}
          title={skinned ? 'Download the rigged model' : 'Binds the skeleton automatically, then downloads'}
        >
          ⬇ Export GLB
        </button>
        <input ref={fileRef} type="file" accept="*/*" hidden onChange={onFile} />
      </div>
      <div className="toolbar-filename mobile-hide">{modelName}</div>
    </div>
  );
}
