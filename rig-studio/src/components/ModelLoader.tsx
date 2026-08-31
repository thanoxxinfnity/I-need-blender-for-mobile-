import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { useRigStore } from '../store/rigStore';
import type { MeshBounds } from '../types';

interface Props {
  url: string;
}

export default function ModelLoader({ url }: Props) {
  const { scene } = useGLTF(url);
  const setBounds = useRigStore((s) => s.setBounds);
  const setMeshObject = useRigStore((s) => s.setMeshObject);
  const initedFor = useRef<THREE.Object3D | null>(null);

  useEffect(() => {
    scene.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if ((mesh as THREE.Mesh).isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const bounds: MeshBounds = {
      min: [box.min.x, box.min.y, box.min.z],
      max: [box.max.x, box.max.y, box.max.z],
      center: [center.x, center.y, center.z],
      size: [size.x || 0.001, size.y || 0.001, size.z || 0.001],
    };
    setBounds(bounds);
    setMeshObject(scene);
    if (initedFor.current !== scene) {
      initedFor.current = scene;
      useRigStore.setState({ positions: {} });
      setTimeout(() => useRigStore.getState().autoFit(), 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  return <primitive object={scene} />;
}

useGLTF.preload('/models/sample.glb');
