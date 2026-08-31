import { useMemo } from 'react';
import * as THREE from 'three';
import { BONE_UP, UNIT_BONE_GEOMETRY, boneWidth } from './boneGeometry';

interface Props {
  from: [number, number, number];
  to: [number, number, number];
  color: string;
  selected?: boolean;
  minWidth: number;
}

export default function BoneMesh({ from, to, color, selected, minWidth }: Props) {
  const { position, quaternion, scale } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const length = Math.max(dir.length(), 1e-5);
    const quat = new THREE.Quaternion().setFromUnitVectors(BONE_UP, dir.clone().normalize());
    const width = boneWidth(length, minWidth);
    return { position: a, quaternion: quat, scale: new THREE.Vector3(width, length, width) };
  }, [from, to, minWidth]);

  return (
    <mesh
      geometry={UNIT_BONE_GEOMETRY}
      position={position}
      quaternion={quaternion}
      scale={scale}
      renderOrder={1}
    >
      <meshStandardMaterial
        color={selected ? '#ffffff' : color}
        emissive={selected ? new THREE.Color(color) : new THREE.Color(0, 0, 0)}
        emissiveIntensity={selected ? 0.6 : 0}
        roughness={0.4}
        metalness={0.1}
        transparent
        opacity={0.92}
        depthTest
      />
    </mesh>
  );
}
