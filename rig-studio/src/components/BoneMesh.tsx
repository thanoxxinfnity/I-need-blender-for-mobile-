import { useMemo } from 'react';
import * as THREE from 'three';

/** Unit-length Blender-style bone shape: pyramid base -> waist -> tip, along +Y. */
function makeUnitBoneGeometry() {
  const w = 0.09;
  const waistY = 0.12;
  const verts = new Float32Array([
    0, 0, 0, // 0 base
    0, 1, 0, // 1 tip
    w, waistY, 0, // 2
    0, waistY, w, // 3
    -w, waistY, 0, // 4
    0, waistY, -w, // 5
  ]);
  const idx = [
    0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 2,
    1, 3, 2, 1, 4, 3, 1, 5, 4, 1, 2, 5,
  ];
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  return geom;
}

const unitGeom = makeUnitBoneGeometry();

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
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );
    const width = THREE.MathUtils.clamp(length * 0.22, minWidth * 0.6, minWidth * 3);
    return { position: a, quaternion: quat, scale: new THREE.Vector3(width, length, width) };
  }, [from, to, minWidth]);

  return (
    <mesh
      geometry={unitGeom}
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
