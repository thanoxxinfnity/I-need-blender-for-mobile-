import { useEffect, useMemo, useRef, useState } from 'react';
import { useRigStore } from '../store/rigStore';
import { findFaceTargets, liveFace, setMorph } from '../utils/faceRuntime';

export default function FacePanel() {
  const riggedGroup = useRigStore((s) => s.riggedGroup);
  const lipSync = useRigStore((s) => s.lipSync);
  const autoBlink = useRigStore((s) => s.autoBlink);
  const eyeLook = useRigStore((s) => s.eyeLook);
  const setLipSync = useRigStore((s) => s.setLipSync);
  const setAutoBlink = useRigStore((s) => s.setAutoBlink);
  const setEyeLook = useRigStore((s) => s.setEyeLook);
  const meterRef = useRef<HTMLDivElement>(null);
  const jawRef = useRef<HTMLSpanElement>(null);
  const [manual, setManual] = useState<Record<string, number>>({});

  const targets = useMemo(() => (riggedGroup ? findFaceTargets(riggedGroup) : null), [riggedGroup]);
  const shapes = targets?.all ?? [];

  useEffect(() => {
    if (!lipSync) {
      if (meterRef.current) meterRef.current.style.width = '0%';
      return;
    }
    let raf = 0;
    const tick = () => {
      if (meterRef.current) meterRef.current.style.width = `${Math.round(liveFace.level * 100)}%`;
      if (jawRef.current) jawRef.current.textContent = `jaw ${liveFace.jawDegrees.toFixed(1)}°`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lipSync]);

  if (!riggedGroup) return null;

  return (
    <div className="inspector">
      <div className="panel-title">Face</div>

      <label className="toggle-row">
        <input type="checkbox" checked={lipSync} onChange={(e) => setLipSync(e.target.checked)} />
        <span>🎤 Lip sync from mic</span>
      </label>
      <div className="meter">
        <div className="meter-fill" ref={meterRef} />
      </div>
      <div className="meter-label" data-testid="jaw-readout">
        <span ref={jawRef}>jaw 0.0°</span>
      </div>

      <label className="toggle-row">
        <input type="checkbox" checked={autoBlink} onChange={(e) => setAutoBlink(e.target.checked)} />
        <span>😌 Auto blink</span>
      </label>
      <label className="toggle-row">
        <input type="checkbox" checked={eyeLook} onChange={(e) => setEyeLook(e.target.checked)} />
        <span>👀 Idle eye movement</span>
      </label>

      {shapes.length > 0 ? (
        <>
          <div className="panel-title">Expression shapes ({shapes.length})</div>
          {shapes.slice(0, 16).map((s) => (
            <label key={`${s.mesh.uuid}-${s.index}`} className="field-row">
              <span className="shape-name">{s.name}</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={manual[`${s.mesh.uuid}-${s.index}`] ?? 0}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setManual((m) => ({ ...m, [`${s.mesh.uuid}-${s.index}`]: v }));
                  setMorph(s, v);
                }}
              />
            </label>
          ))}
        </>
      ) : (
        <p className="hint">
          This model has no expression shapes, so lip sync drives the Jaw bone instead. For full
          mouth shapes the model needs blend shapes (A/I/U/E/O) — then they show up here.
        </p>
      )}
    </div>
  );
}
