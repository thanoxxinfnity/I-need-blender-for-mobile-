import { create } from 'zustand';
import * as THREE from 'three';
import { HUMANOID_TEMPLATE } from '../data/humanoidTemplate';
import { autoFitPositions } from '../utils/autoFit';
import type { MeshBounds, Mode, Vec3 } from '../types';

interface RigState {
  template: typeof HUMANOID_TEMPLATE;
  positions: Record<string, Vec3>;
  selectedId: string | null;
  hoveredId: string | null;
  mode: Mode;
  bounds: MeshBounds | null;
  modelUrl: string;
  modelName: string;
  modelKey: number;
  isDragging: boolean;
  skinned: boolean;
  skeletonBones: Record<string, THREE.Bone> | null;
  riggedGroup: THREE.Group | null;
  poseRotations: Record<string, Vec3>;
  meshObject: THREE.Object3D | null;

  loadModel: (url: string, name: string) => void;
  setBounds: (bounds: MeshBounds) => void;
  setMeshObject: (obj: THREE.Object3D | null) => void;
  autoFit: () => void;
  setPosition: (id: string, pos: Vec3) => void;
  select: (id: string | null) => void;
  hover: (id: string | null) => void;
  setMode: (mode: Mode) => void;
  setDragging: (d: boolean) => void;
  setSkinned: (v: boolean) => void;
  setSkeletonBones: (bones: Record<string, THREE.Bone> | null) => void;
  setRiggedGroup: (group: THREE.Group | null) => void;
  setPoseRotation: (id: string, rot: Vec3) => void;
  resetPose: () => void;
}

export const useRigStore = create<RigState>((set, get) => ({
  template: HUMANOID_TEMPLATE,
  positions: {},
  selectedId: null,
  hoveredId: null,
  mode: 'view',
  bounds: null,
  modelUrl: '/models/sample.glb',
  modelName: 'sample.glb',
  modelKey: 0,
  isDragging: false,
  skinned: false,
  skeletonBones: null,
  riggedGroup: null,
  poseRotations: {},
  meshObject: null,

  loadModel: (url, name) =>
    set((s) => ({
      modelUrl: url,
      modelName: name,
      modelKey: s.modelKey + 1,
      skinned: false,
      skeletonBones: null,
      riggedGroup: null,
      selectedId: null,
      mode: 'view',
      poseRotations: {},
      bounds: null,
    })),

  setBounds: (bounds) => set({ bounds }),
  setMeshObject: (obj) => set({ meshObject: obj }),

  autoFit: () => {
    const { template, bounds } = get();
    if (!bounds) return;
    set({
      positions: autoFitPositions(template, bounds),
      skinned: false,
      skeletonBones: null,
      riggedGroup: null,
    });
  },

  setPosition: (id, pos) =>
    set((s) => ({ positions: { ...s.positions, [id]: pos } })),

  select: (id) => set({ selectedId: id }),
  hover: (id) => set({ hoveredId: id }),
  setMode: (mode) => set({ mode }),
  setDragging: (d) => set({ isDragging: d }),
  setSkinned: (v) => set({ skinned: v }),
  setSkeletonBones: (bones) => set({ skeletonBones: bones }),
  setRiggedGroup: (group) => set({ riggedGroup: group }),

  setPoseRotation: (id, rot) =>
    set((s) => ({ poseRotations: { ...s.poseRotations, [id]: rot } })),

  resetPose: () => {
    const { skeletonBones } = get();
    if (skeletonBones) {
      for (const bone of Object.values(skeletonBones)) bone.rotation.set(0, 0, 0);
    }
    set({ poseRotations: {} });
  },
}));
