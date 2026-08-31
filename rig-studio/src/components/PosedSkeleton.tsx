import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useRigStore } from '../store/rigStore';
import { BONE_GROUP_COLORS } from '../data/humanoidTemplate';
import { BONE_UP, UNIT_BONE_GEOMETRY, boneWidth } from './boneGeometry';

interface Pair {
  id: string;
  parent: THREE.Bone;
  child: THREE.Bone;
  color: string;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();

/**
 * Draws the live skeleton with the same octahedral bones used while editing,
 * so a posed rig looks like a real armature instead of a wireframe.
 */
export default function PosedSkeleton() {
  const skeletonBones = useRigStore((s) => s.skeletonBones);
  const template = useRigStore((s) => s.template);
  const bounds = useRigStore((s) => s.bounds);
  const selectedId = useRigStore((s) => s.selectedId);
  const select = useRigStore((s) => s.select);
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);

  const pairs = useMemo<Pair[]>(() => {
    if (!skeletonBones) return [];
    const out: Pair[] = [];
    for (const bone of template) {
      if (!bone.parentId) continue;
      const parent = skeletonBones[bone.parentId];
      const child = skeletonBones[bone.id];
      if (parent && child) {
        out.push({ id: bone.parentId, parent, child, color: BONE_GROUP_COLORS[bone.group] });
      }
    }
    return out;
  }, [skeletonBones, template]);

  const minWidth = useMemo(() => {
    if (!bounds) return 0.01;
    return Math.max(Math.hypot(...bounds.size) * 0.01, 0.004);
  }, [bounds]);

  useFrame(() => {
    pairs.forEach((pair, i) => {
      const mesh = meshRefs.current[i];
      if (!mesh) return;
      pair.parent.getWorldPosition(_a);
      pair.child.getWorldPosition(_b);
      _dir.subVectors(_b, _a);
      const length = Math.max(_dir.length(), 1e-5);
      _quat.setFromUnitVectors(BONE_UP, _dir.normalize());
      const width = boneWidth(length, minWidth);
      mesh.position.copy(_a);
      mesh.quaternion.copy(_quat);
      mesh.scale.set(width, length, width);
    });
  });

  if (!pairs.length) return null;

  return (
    <group>
      {pairs.map((pair, i) => (
        <mesh
          key={`${pair.id}-${i}`}
          ref={(m) => {
            meshRefs.current[i] = m;
          }}
          geometry={UNIT_BONE_GEOMETRY}
          renderOrder={2}
          onPointerDown={(e) => {
            e.stopPropagation();
            select(pair.id);
          }}
        >
          <meshStandardMaterial
            color={selectedId === pair.id ? '#ffffff' : pair.color}
            emissive={selectedId === pair.id ? new THREE.Color(pair.color) : new THREE.Color(0, 0, 0)}
            emissiveIntensity={selectedId === pair.id ? 0.7 : 0}
            roughness={0.4}
            metalness={0.1}
            transparent
            opacity={0.92}
            depthTest={false}
          />
        </mesh>
      ))}
    </group>
  );
}
