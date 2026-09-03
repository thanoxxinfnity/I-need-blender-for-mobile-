import * as THREE from 'three';

/**
 * Surface-aware skin weights.
 *
 * Weighting a vertex by straight-line distance to the nearest bones is what
 * makes shoulders and hips smear: a point on the chest sits physically close to
 * the upper-arm bone even though the two are only connected the long way round,
 * through the armpit. So when the arm swings down from the T-pose, chest
 * vertices follow it and the mesh stretches into sheets.
 *
 * Here distance is measured *along the mesh surface* instead. Each bone claims
 * the vertices nearest to it, then grows outward over the mesh's own edges, so
 * influence can only travel where the model is actually connected.
 */

export interface WeightSegment {
  boneId: string;
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  /** Squared straight-line limit for capped bones (eyes, jaw). Infinity = none. */
  maxDistSq: number;
  /** How far this bone may spread over the surface. */
  spread: number;
}

export const MAX_INFLUENCES = 4;

function sqDistToSegment(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
): number {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let t = abLenSq > 1e-10 ? (apx * abx + apy * aby + apz * abz) / abLenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const dx = px - (ax + abx * t), dy = py - (ay + aby * t), dz = pz - (az + abz * t);
  return dx * dx + dy * dy + dz * dz;
}

interface Graph {
  /** Which welded group each original vertex belongs to. */
  groupOf: Int32Array;
  count: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** CSR adjacency. */
  offset: Int32Array;
  neighbor: Int32Array;
  edgeLen: Float32Array;
}

/**
 * Welds vertices that share a position (glTF splits them at UV/material seams,
 * which would otherwise cut the surface graph into disconnected islands) and
 * builds the edge graph from the triangles.
 */
function buildGraph(geometry: THREE.BufferGeometry, tolerance: number): Graph | null {
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  if (!count) return null;

  const map = new Map<string, number>();
  const groupOf = new Int32Array(count);
  const gx: number[] = [];
  const gy: number[] = [];
  const gz: number[] = [];
  const inv = 1 / tolerance;
  for (let i = 0; i < count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${Math.round(x * inv)}|${Math.round(y * inv)}|${Math.round(z * inv)}`;
    let g = map.get(key);
    if (g === undefined) {
      g = gx.length;
      map.set(key, g);
      gx.push(x); gy.push(y); gz.push(z);
    }
    groupOf[i] = g;
  }

  const groups = gx.length;
  const index = geometry.index;
  const triCount = index ? index.count : count;
  if (triCount < 3) return null;

  const edges = new Set<number>();
  const addEdge = (a: number, b: number) => {
    if (a === b) return;
    const lo = Math.min(a, b), hi = Math.max(a, b);
    edges.add(lo * groups + hi);
  };
  const at = (i: number) => groupOf[index ? index.getX(i) : i];
  for (let i = 0; i + 2 < triCount; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2);
    addEdge(a, b); addEdge(b, c); addEdge(c, a);
  }
  if (!edges.size) return null;

  const degree = new Int32Array(groups);
  for (const e of edges) {
    const lo = Math.floor(e / groups);
    const hi = e - lo * groups;
    degree[lo]++; degree[hi]++;
  }
  const offset = new Int32Array(groups + 1);
  for (let i = 0; i < groups; i++) offset[i + 1] = offset[i] + degree[i];
  const neighbor = new Int32Array(offset[groups]);
  const edgeLen = new Float32Array(offset[groups]);
  const cursor = Int32Array.from(offset.subarray(0, groups));
  for (const e of edges) {
    const lo = Math.floor(e / groups);
    const hi = e - lo * groups;
    const d = Math.hypot(gx[lo] - gx[hi], gy[lo] - gy[hi], gz[lo] - gz[hi]);
    neighbor[cursor[lo]] = hi; edgeLen[cursor[lo]] = d; cursor[lo]++;
    neighbor[cursor[hi]] = lo; edgeLen[cursor[hi]] = d; cursor[hi]++;
  }

  return {
    groupOf,
    count: groups,
    x: Float32Array.from(gx),
    y: Float32Array.from(gy),
    z: Float32Array.from(gz),
    offset,
    neighbor,
    edgeLen,
  };
}

/** Minimal binary heap of (distance, node) pairs. */
class Heap {
  private dist: Float64Array;
  private node: Int32Array;
  private size = 0;

  constructor(capacity: number) {
    this.dist = new Float64Array(capacity);
    this.node = new Int32Array(capacity);
  }

  clear() { this.size = 0; }
  get length() { return this.size; }

  push(d: number, n: number) {
    if (this.size === this.dist.length) {
      const dist = new Float64Array(this.size * 2);
      const node = new Int32Array(this.size * 2);
      dist.set(this.dist); node.set(this.node);
      this.dist = dist; this.node = node;
    }
    let i = this.size++;
    this.dist[i] = d; this.node[i] = n;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.dist[p] <= this.dist[i]) break;
      this.swap(p, i);
      i = p;
    }
  }

  pop(): { d: number; n: number } {
    const d = this.dist[0], n = this.node[0];
    this.size--;
    if (this.size > 0) {
      this.dist[0] = this.dist[this.size];
      this.node[0] = this.node[this.size];
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let s = i;
        if (l < this.size && this.dist[l] < this.dist[s]) s = l;
        if (r < this.size && this.dist[r] < this.dist[s]) s = r;
        if (s === i) break;
        this.swap(s, i);
        i = s;
      }
    }
    return { d, n };
  }

  private swap(a: number, b: number) {
    const d = this.dist[a]; this.dist[a] = this.dist[b]; this.dist[b] = d;
    const n = this.node[a]; this.node[a] = this.node[b]; this.node[b] = n;
  }
}

export interface WeightResult {
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
}

export function computeGeodesicWeights(
  geometry: THREE.BufferGeometry,
  segments: WeightSegment[],
  boneIndex: Record<string, number>,
  modelHeight: number,
): WeightResult | null {
  const graph = buildGraph(geometry, Math.max(modelHeight * 1e-5, 1e-7));
  if (!graph) return null;

  const groups = graph.count;
  const segCount = segments.length;

  // Straight-line distance from every welded vertex to every bone, and which
  // bone owns it. Owners become the seeds each bone grows from.
  const nearestSeg = new Int32Array(groups).fill(-1);
  const nearestDist = new Float64Array(groups).fill(Infinity);
  for (let g = 0; g < groups; g++) {
    const px = graph.x[g], py = graph.y[g], pz = graph.z[g];
    for (let s = 0; s < segCount; s++) {
      const seg = segments[s];
      const d = sqDistToSegment(px, py, pz, seg.ax, seg.ay, seg.az, seg.bx, seg.by, seg.bz);
      if (d > seg.maxDistSq) continue;
      if (d < nearestDist[g]) { nearestDist[g] = d; nearestSeg[g] = s; }
    }
  }

  // Per-vertex shortlist of the closest bones by surface distance.
  const bestSeg = new Int32Array(groups * MAX_INFLUENCES).fill(-1);
  const bestDist = new Float64Array(groups * MAX_INFLUENCES).fill(Infinity);
  const consider = (g: number, seg: number, d: number) => {
    const base = g * MAX_INFLUENCES;
    if (d >= bestDist[base + MAX_INFLUENCES - 1]) return;
    let k = MAX_INFLUENCES - 1;
    while (k > 0 && bestDist[base + k - 1] > d) {
      bestDist[base + k] = bestDist[base + k - 1];
      bestSeg[base + k] = bestSeg[base + k - 1];
      k--;
    }
    bestDist[base + k] = d;
    bestSeg[base + k] = seg;
  };

  const dist = new Float64Array(groups);
  const stamp = new Int32Array(groups);
  const heap = new Heap(Math.max(64, Math.min(groups, 4096)));

  for (let s = 0; s < segCount; s++) {
    const seg = segments[s];
    heap.clear();
    let seeded = false;
    for (let g = 0; g < groups; g++) {
      if (nearestSeg[g] !== s) continue;
      dist[g] = Math.sqrt(nearestDist[g]);
      stamp[g] = s + 1;
      heap.push(dist[g], g);
      seeded = true;
    }
    if (!seeded) continue;

    while (heap.length) {
      const { d, n } = heap.pop();
      if (stamp[n] === s + 1 && d > dist[n]) continue;
      consider(n, s, d);
      const end = graph.offset[n + 1];
      for (let e = graph.offset[n]; e < end; e++) {
        const m = graph.neighbor[e];
        const nd = d + graph.edgeLen[e];
        if (nd > seg.spread) continue;
        if (stamp[m] === s + 1 && dist[m] <= nd) continue;
        dist[m] = nd;
        stamp[m] = s + 1;
        heap.push(nd, m);
      }
    }
  }

  // Turn distances into weights, then hand them back to the original vertices.
  const groupWeight = new Float32Array(groups * MAX_INFLUENCES);
  const groupIndex = new Uint16Array(groups * MAX_INFLUENCES);
  for (let g = 0; g < groups; g++) {
    const base = g * MAX_INFLUENCES;
    let sum = 0;
    const w = [0, 0, 0, 0];
    for (let k = 0; k < MAX_INFLUENCES; k++) {
      const s = bestSeg[base + k];
      if (s < 0) continue;
      const seg = segments[s];
      const d = bestDist[base + k];
      let scale = 1;
      if (seg.maxDistSq !== Infinity) {
        const limit = Math.sqrt(seg.maxDistSq);
        scale = Math.max(0, 1 - d / limit) ** 2;
      }
      w[k] = scale / (d * d + 1e-9);
      sum += w[k];
    }
    if (sum <= 0) {
      // Nothing reached this vertex (a detached prop, say): fall back to the
      // closest bone in a straight line so it still rides along with the rig.
      const s = nearestSeg[g] >= 0 ? nearestSeg[g] : 0;
      groupIndex[base] = boneIndex[segments[s]?.boneId] ?? 0;
      groupWeight[base] = 1;
      continue;
    }
    for (let k = 0; k < MAX_INFLUENCES; k++) {
      const s = bestSeg[base + k];
      groupIndex[base + k] = s >= 0 ? boneIndex[segments[s].boneId] : 0;
      groupWeight[base + k] = w[k] / sum;
    }
  }

  const vertexCount = (geometry.attributes.position as THREE.BufferAttribute).count;
  const skinIndex = new Uint16Array(vertexCount * MAX_INFLUENCES);
  const skinWeight = new Float32Array(vertexCount * MAX_INFLUENCES);
  for (let i = 0; i < vertexCount; i++) {
    const g = graph.groupOf[i];
    for (let k = 0; k < MAX_INFLUENCES; k++) {
      skinIndex[i * MAX_INFLUENCES + k] = groupIndex[g * MAX_INFLUENCES + k];
      skinWeight[i * MAX_INFLUENCES + k] = groupWeight[g * MAX_INFLUENCES + k];
    }
  }
  return { skinIndex, skinWeight };
}
