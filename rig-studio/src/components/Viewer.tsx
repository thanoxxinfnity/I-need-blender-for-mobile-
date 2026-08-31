import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, Grid, Html } from '@react-three/drei';
import * as THREE from 'three';
import { useRigStore } from '../store/rigStore';
import ModelLoader from './ModelLoader';
import Skeleton3D from './Skeleton3D';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';

function CameraRig() {
  const bounds = useRigStore((s) => s.bounds);
  const modelKey = useRigStore((s) => s.modelKey);
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const fitted = useRef(false);
  const fittedKey = useRef(-1);

  useEffect(() => {
    if (fittedKey.current !== modelKey) fitted.current = false;
  }, [modelKey]);

  useEffect(() => {
    if (!bounds || fitted.current) return;
    fitted.current = true;
    fittedKey.current = modelKey;
    const [cx, cy, cz] = bounds.center;
    const diag = Math.hypot(bounds.size[0], bounds.size[1], bounds.size[2]);
    camera.position.set(cx + diag * 0.9, cy + diag * 0.35, cz + diag * 0.9);
    controlsRef.current?.target.set(cx, cy, cz);
    controlsRef.current?.update();
  }, [bounds, camera]);

  const isDragging = useRigStore((s) => s.isDragging);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={!isDragging}
      enableDamping
      dampingFactor={0.12}
      minDistance={0.05}
      maxDistance={50}
    />
  );
}

function SkeletonHelperView() {
  const riggedGroup = useRigStore((s) => s.riggedGroup);
  const helper = useMemo(() => {
    if (!riggedGroup) return null;
    const h = new THREE.SkeletonHelper(riggedGroup);
    (h.material as THREE.LineBasicMaterial).linewidth = 2;
    return h;
  }, [riggedGroup]);
  if (!helper) return null;
  return <primitive object={helper} />;
}

export default function Viewer() {
  const modelUrl = useRigStore((s) => s.modelUrl);
  const modelKey = useRigStore((s) => s.modelKey);
  const mode = useRigStore((s) => s.mode);
  const skinned = useRigStore((s) => s.skinned);
  const riggedGroup = useRigStore((s) => s.riggedGroup);
  const bounds = useRigStore((s) => s.bounds);

  const gridSize = bounds ? Math.max(bounds.size[0], bounds.size[2]) * 4 + 2 : 10;
  const floorY = bounds ? bounds.min[1] : 0;

  return (
    <Canvas
      shadows
      camera={{ fov: 45, near: 0.01, far: 1000 }}
      style={{ touchAction: 'none' }}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
    >
      <color attach="background" args={['#1b1d23']} />
      <hemisphereLight args={['#ffffff', '#3a3f4a', 0.9]} />
      <ambientLight intensity={0.25} />
      <directionalLight
        position={[3, 6, 4]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
      />
      <directionalLight position={[-4, 2, -3]} intensity={0.4} />
      <Suspense
        fallback={
          <Html center>
            <div style={{ color: '#fff', fontFamily: 'sans-serif' }}>Loading model…</div>
          </Html>
        }
      >
        {modelUrl && (!skinned || !riggedGroup) && <ModelLoader key={modelKey} url={modelUrl} />}
        {skinned && riggedGroup && <primitive object={riggedGroup} />}
        {mode === 'edit' && !skinned && <Skeleton3D />}
        {mode === 'pose' && skinned && <SkeletonHelperView />}
      </Suspense>
      {!modelUrl && (
        <Html center>
          <div
            style={{
              color: '#cfcfd8',
              fontFamily: 'sans-serif',
              textAlign: 'center',
              width: 260,
              lineHeight: 1.5,
            }}
          >
            <div style={{ fontSize: 32, marginBottom: 8 }}>🦴</div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>No model loaded</div>
            <div style={{ fontSize: 13, opacity: 0.8 }}>
              Tap “📂 Load Model” above and pick a .glb or .gltf file to start rigging it.
            </div>
          </div>
        </Html>
      )}
      <Grid
        position={[0, floorY, 0]}
        args={[gridSize, gridSize]}
        cellColor="#3a3f4a"
        sectionColor="#565c6b"
        fadeDistance={gridSize * 1.5}
        infiniteGrid
      />
      <CameraRig />
    </Canvas>
  );
}
