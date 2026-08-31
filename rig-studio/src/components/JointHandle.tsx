import { useRef, useState } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useRigStore } from '../store/rigStore';

interface Props {
  id: string;
  name: string;
  position: [number, number, number];
  color: string;
  radius: number;
}

export default function JointHandle({ id, name, position, color, radius }: Props) {
  const { camera } = useThree();
  const mode = useRigStore((s) => s.mode);
  const selectedId = useRigStore((s) => s.selectedId);
  const select = useRigStore((s) => s.select);
  const hover = useRigStore((s) => s.hover);
  const setPosition = useRigStore((s) => s.setPosition);
  const setDragging = useRigStore((s) => s.setDragging);

  const dragging = useRef(false);
  const dragPlane = useRef(new THREE.Plane());
  const [hovered, setHovered] = useState(false);

  const selected = selectedId === id;
  const editable = mode === 'edit';

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!editable) {
      select(id);
      return;
    }
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    select(id);
    dragging.current = true;
    setDragging(true);
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    dragPlane.current.setFromNormalAndCoplanarPoint(camDir, new THREE.Vector3(...position));
  };

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!editable || !dragging.current) return;
    e.stopPropagation();
    const pt = new THREE.Vector3();
    if (e.ray.intersectPlane(dragPlane.current, pt)) {
      setPosition(id, [pt.x, pt.y, pt.z]);
    }
  };

  const endDrag = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging.current) return;
    (e.target as Element).releasePointerCapture?.(e.pointerId);
    dragging.current = false;
    setDragging(false);
  };

  const r = hovered || selected ? radius * 1.5 : radius;

  return (
    <mesh
      position={position}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        hover(id);
        document.body.style.cursor = editable ? 'grab' : 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        hover(null);
        document.body.style.cursor = 'auto';
      }}
      renderOrder={2}
      name={name}
    >
      <sphereGeometry args={[r, 16, 16]} />
      <meshStandardMaterial
        color={selected ? '#ffffff' : color}
        emissive={selected ? '#ffffff' : hovered ? color : '#000000'}
        emissiveIntensity={selected ? 0.9 : hovered ? 0.5 : 0}
        depthTest={false}
      />
    </mesh>
  );
}
