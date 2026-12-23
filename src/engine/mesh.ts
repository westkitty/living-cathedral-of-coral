import type { PresetId } from "./presets";

export interface EdgeRecord {
  u: number;
  v: number;
  f1: number;
  f2: number;
  opp1: number; // opposite vertex in f1 (where f1 has directed edge u -> v)
  opp2: number; // opposite vertex in f2 (where f2 has directed edge v -> u)
}

const SPECIMEN_MAGIC = 0x434f5241; // "CORA"
const PRESET_ORDER: PresetId[] = [
  "brain-coral",
  "ruffled-sea-fan",
  "lichen-vessel",
  "velvet-frond",
  "spire-sponge"
];

/**
 * Closed, outward-wound manifold triangle mesh designed for differential growth.
 * Every edge split mutates both adjacent triangles simultaneously so Euler characteristic
 * V - E + F = 2 and watertightness are strictly preserved at every step.
 */
export class ManifoldCoralMesh {
  public positions: Float32Array;
  public normals: Float32Array;
  public nutrient: Float32Array;
  public birthStep: Float32Array;
  public faces: Int32Array;

  public vertexCount = 0;
  public faceCount = 0;
  private vertexCap: number;
  private faceCap: number;

  constructor(initialVertexCap = 24000, initialFaceCap = 48000) {
    this.vertexCap = initialVertexCap;
    this.faceCap = initialFaceCap;
    this.positions = new Float32Array(this.vertexCap * 3);
    this.normals = new Float32Array(this.vertexCap * 3);
    this.nutrient = new Float32Array(this.vertexCap);
    this.birthStep = new Float32Array(this.vertexCap);
    this.faces = new Int32Array(this.faceCap * 3);
  }

  private ensureVertexCapacity(needed: number): void {
    if (needed <= this.vertexCap) return;
    let newCap = this.vertexCap;
    while (newCap < needed) newCap *= 2;
    const grow3 = (arr: Float32Array): Float32Array => {
      const next = new Float32Array(newCap * 3);
      next.set(arr);
      return next;
    };
    const grow1 = (arr: Float32Array): Float32Array => {
      const next = new Float32Array(newCap);
      next.set(arr);
      return next;
    };
    this.positions = grow3(this.positions);
    this.normals = grow3(this.normals);
    this.nutrient = grow1(this.nutrient);
    this.birthStep = grow1(this.birthStep);
    this.vertexCap = newCap;
  }

  private ensureFaceCapacity(needed: number): void {
    if (needed <= this.faceCap) return;
    let newCap = this.faceCap;
    while (newCap < needed) newCap *= 2;
    const next = new Int32Array(newCap * 3);
    next.set(this.faces);
    this.faces = next;
    this.faceCap = newCap;
  }

  public addVertex(x: number, y: number, z: number, nutr = 0.5, birth = 0): number {
    const idx = this.vertexCount++;
    this.ensureVertexCapacity(this.vertexCount);
    const i3 = idx * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;
    this.nutrient[idx] = nutr;
    this.birthStep[idx] = birth;
    return idx;
  }

  public addFace(a: number, b: number, c: number): number {
    const idx = this.faceCount++;
    this.ensureFaceCapacity(this.faceCount);
    const f3 = idx * 3;
    this.faces[f3] = a;
    this.faces[f3 + 1] = b;
    this.faces[f3 + 2] = c;
    return idx;
  }

  /**
   * Initializes a closed, outward-wound subdivided icosphere seed.
   * subdivisions = 2 -> 162 vertices, 320 faces, 480 edges (V - E + F = 2).
   */
  public initIcosphere(radius = 0.85, subdivisions = 2): void {
    this.vertexCount = 0;
    this.faceCount = 0;

    const t = (1 + Math.sqrt(5)) / 2;
    const rawVerts: [number, number, number][] = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
    ];

    for (const [x, y, z] of rawVerts) {
      const len = Math.hypot(x, y, z);
      this.addVertex((x / len) * radius, (y / len) * radius, (z / len) * radius, 0.5, 0);
    }

    let tris: [number, number, number][] = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
      [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
      [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
    ];

    for (let s = 0; s < subdivisions; s++) {
      const midCache = new Map<number, number>();
      const getMid = (u: number, v: number): number => {
        const a = Math.min(u, v);
        const b = Math.max(u, v);
        const key = a * 100000 + b;
        const cached = midCache.get(key);
        if (cached !== undefined) return cached;
        const mx = (this.positions[a * 3] + this.positions[b * 3]) * 0.5;
        const my = (this.positions[a * 3 + 1] + this.positions[b * 3 + 1]) * 0.5;
        const mz = (this.positions[a * 3 + 2] + this.positions[b * 3 + 2]) * 0.5;
        const len = Math.hypot(mx, my, mz);
        const idx = this.addVertex((mx / len) * radius, (my / len) * radius, (mz / len) * radius, 0.5, 0);
        midCache.set(key, idx);
        return idx;
      };

      const nextTris: [number, number, number][] = [];
      for (const [a, b, c] of tris) {
        const ab = getMid(a, b);
        const bc = getMid(b, c);
        const ca = getMid(c, a);
        nextTris.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      tris = nextTris;
    }

    for (const [a, b, c] of tris) {
      this.addFace(a, b, c);
    }

    // Verify outward orientation against origin
    this.ensureOutwardWinding();
    this.computeNormals();
  }

  private ensureOutwardWinding(): void {
    let signedVol = 0;
    const p = this.positions;
    const f = this.faces;
    for (let i = 0; i < this.faceCount; i++) {
      const a = f[i * 3] * 3;
      const b = f[i * 3 + 1] * 3;
      const c = f[i * 3 + 2] * 3;
      const ax = p[a], ay = p[a + 1], az = p[a + 2];
      const bx = p[b], by = p[b + 1], bz = p[b + 2];
      const cx = p[c], cy = p[c + 1], cz = p[c + 2];
      signedVol += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    }
    if (signedVol < 0) {
      for (let i = 0; i < this.faceCount; i++) {
        const tmp = f[i * 3 + 1];
        f[i * 3 + 1] = f[i * 3 + 2];
        f[i * 3 + 2] = tmp;
      }
    }
  }

  public computeNormals(): void {
    const n = this.normals;
    const p = this.positions;
    const f = this.faces;
    n.fill(0, 0, this.vertexCount * 3);

    for (let i = 0; i < this.faceCount; i++) {
      const ia = f[i * 3];
      const ib = f[i * 3 + 1];
      const ic = f[i * 3 + 2];
      const a3 = ia * 3, b3 = ib * 3, c3 = ic * 3;
      const abx = p[b3] - p[a3];
      const aby = p[b3 + 1] - p[a3 + 1];
      const abz = p[b3 + 2] - p[a3 + 2];
      const acx = p[c3] - p[a3];
      const acy = p[c3 + 1] - p[a3 + 1];
      const acz = p[c3 + 2] - p[a3 + 2];
      const nx = aby * acz - abz * acy;
      const ny = abz * acx - abx * acz;
      const nz = abx * acy - aby * acx;
      n[a3] += nx; n[a3 + 1] += ny; n[a3 + 2] += nz;
      n[b3] += nx; n[b3 + 1] += ny; n[b3 + 2] += nz;
      n[c3] += nx; n[c3 + 1] += ny; n[c3 + 2] += nz;
    }

    for (let i = 0; i < this.vertexCount; i++) {
      const i3 = i * 3;
      const len = Math.hypot(n[i3], n[i3 + 1], n[i3 + 2]);
      if (len > 1e-10) {
        const inv = 1 / len;
        n[i3] *= inv;
        n[i3 + 1] *= inv;
        n[i3 + 2] *= inv;
      } else {
        n[i3] = 0;
        n[i3 + 1] = 1;
        n[i3 + 2] = 0;
      }
    }
  }

  /**
   * Builds the undirected manifold edge table.
   * For a closed manifold mesh, every edge has exactly f1 >= 0 and f2 >= 0.
   */
  public buildEdgeMap(): Map<number, EdgeRecord> {
    const edges = new Map<number, EdgeRecord>();
    const f = this.faces;
    const stride = Math.max(this.vertexCount + 1, 65536);

    for (let fi = 0; fi < this.faceCount; fi++) {
      const base = fi * 3;
      const v0 = f[base];
      const v1 = f[base + 1];
      const v2 = f[base + 2];

      const pairs: [number, number, number][] = [
        [v0, v1, v2],
        [v1, v2, v0],
        [v2, v0, v1]
      ];

      for (let k = 0; k < 3; k++) {
        const a = pairs[k][0];
        const b = pairs[k][1];
        const opp = pairs[k][2];
        const lo = a < b ? a : b;
        const hi = a < b ? b : a;
        const key = lo * stride + hi;
        const rec = edges.get(key);
        if (!rec) {
          edges.set(key, {
            u: a,
            v: b,
            f1: fi,
            f2: -1,
            opp1: opp,
            opp2: -1
          });
        } else if (rec.f2 === -1) {
          rec.f2 = fi;
          rec.opp2 = opp;
        }
      }
    }

    return edges;
  }

  /**
   * Splits edges longer than splitThreshold while strictly preserving closed manifold topology.
   * Returns number of edges split.
   */
  public splitLongEdges(
    splitThreshold: number,
    maxFaces: number,
    currentStep: number,
    maxSplitsPerPass = 640
  ): number {
    if (this.faceCount + 2 > maxFaces) return 0;

    const edges = this.buildEdgeMap();
    const p = this.positions;
    const thresh2 = splitThreshold * splitThreshold;

    const candidates: { rec: EdgeRecord; len2: number }[] = [];
    for (const rec of edges.values()) {
      if (rec.f2 === -1) continue; // safety: only split interior manifold edges
      const u3 = rec.u * 3;
      const v3 = rec.v * 3;
      const dx = p[u3] - p[v3];
      const dy = p[u3 + 1] - p[v3 + 1];
      const dz = p[u3 + 2] - p[v3 + 2];
      const len2 = dx * dx + dy * dy + dz * dz;
      if (len2 > thresh2) {
        candidates.push({ rec, len2 });
      }
    }

    if (candidates.length === 0) return 0;
    candidates.sort((a, b) => b.len2 - a.len2);

    const touched = new Uint8Array(this.faceCount);
    let splits = 0;

    for (let i = 0; i < candidates.length; i++) {
      if (splits >= maxSplitsPerPass || this.faceCount + 2 > maxFaces) break;
      const { u, v, f1, f2, opp1, opp2 } = candidates[i].rec;
      if (touched[f1] || touched[f2]) continue;

      touched[f1] = 1;
      touched[f2] = 1;

      const u3 = u * 3;
      const v3 = v * 3;
      const mx = (this.positions[u3] + this.positions[v3]) * 0.5;
      const my = (this.positions[u3 + 1] + this.positions[v3 + 1]) * 0.5;
      const mz = (this.positions[u3 + 2] + this.positions[v3 + 2]) * 0.5;
      const mNutr = (this.nutrient[u] + this.nutrient[v]) * 0.5;

      const m = this.addVertex(mx, my, mz, mNutr, currentStep);

      // f1 originally had directed edge u -> v with opposite vertex opp1: (u, v, opp1)
      // Split into (u, m, opp1) and (m, v, opp1)
      const f1Base = f1 * 3;
      this.faces[f1Base] = u;
      this.faces[f1Base + 1] = m;
      this.faces[f1Base + 2] = opp1;
      this.addFace(m, v, opp1);

      // f2 originally had directed edge v -> u with opposite vertex opp2: (v, u, opp2)
      // Split into (v, m, opp2) and (m, u, opp2)
      const f2Base = f2 * 3;
      this.faces[f2Base] = v;
      this.faces[f2Base + 1] = m;
      this.faces[f2Base + 2] = opp2;
      this.addFace(m, u, opp2);

      splits++;
    }

    return splits;
  }

  /**
   * Safe valence/aspect-ratio edge flipping pass.
   * Only flips an edge if the new diagonal doesn't exist, preserves outward normals,
   * and strictly improves vertex valence balance.
   */
  public flipEdgesForQuality(maxFlips = 240): number {
    const edges = this.buildEdgeMap();
    const valence = new Int32Array(this.vertexCount);
    const stride = Math.max(this.vertexCount + 1, 65536);

    for (const rec of edges.values()) {
      valence[rec.u]++;
      valence[rec.v]++;
    }

    const touched = new Uint8Array(this.faceCount);
    const p = this.positions;
    let flips = 0;

    for (const rec of edges.values()) {
      if (flips >= maxFlips) break;
      const { u, v, f1, f2, opp1: a, opp2: b } = rec;
      if (f2 === -1 || touched[f1] || touched[f2]) continue;
      if (a === b) continue;

      // Only flip when it improves valence balance toward 6
      const devBefore =
        Math.abs(valence[u] - 6) +
        Math.abs(valence[v] - 6) +
        Math.abs(valence[a] - 6) +
        Math.abs(valence[b] - 6);
      const devAfter =
        Math.abs(valence[u] - 1 - 6) +
        Math.abs(valence[v] - 1 - 6) +
        Math.abs(valence[a] + 1 - 6) +
        Math.abs(valence[b] + 1 - 6);
      if (devAfter >= devBefore) continue;

      // Prevent duplicate edge (a, b) which would break manifoldness
      const lo = a < b ? a : b;
      const hi = a < b ? b : a;
      if (edges.has(lo * stride + hi)) continue;

      // Check normal alignment & positive area of new triangles (u, b, a) and (v, a, b)
      // Old faces: f1 = (u, v, a), f2 = (v, u, b)
      // New faces: f1' = (u, b, a), f2' = (v, a, b)
      const nOld1 = this.faceNormal(u, v, a, p);
      const nOld2 = this.faceNormal(v, u, b, p);
      const oldDot = nOld1[0] * nOld2[0] + nOld1[1] * nOld2[1] + nOld1[2] * nOld2[2];
      if (oldDot < 0.88) continue; // don't flip across sharp ridges

      const nNew1 = this.faceNormal(u, b, a, p);
      const nNew2 = this.faceNormal(v, a, b, p);
      if (nNew1[3] < 1e-7 || nNew2[3] < 1e-7) continue;

      const avgX = nOld1[0] + nOld2[0];
      const avgY = nOld1[1] + nOld2[1];
      const avgZ = nOld1[2] + nOld2[2];
      const align1 = nNew1[0] * avgX + nNew1[1] * avgY + nNew1[2] * avgZ;
      const align2 = nNew2[0] * avgX + nNew2[1] * avgY + nNew2[2] * avgZ;
      if (align1 < 0.65 || align2 < 0.65) continue;

      // Apply flip
      touched[f1] = 1;
      touched[f2] = 1;
      const f1Base = f1 * 3;
      this.faces[f1Base] = u;
      this.faces[f1Base + 1] = b;
      this.faces[f1Base + 2] = a;
      const f2Base = f2 * 3;
      this.faces[f2Base] = v;
      this.faces[f2Base + 1] = a;
      this.faces[f2Base + 2] = b;

      valence[u]--;
      valence[v]--;
      valence[a]++;
      valence[b]++;
      edges.set(lo * stride + hi, { u: a, v: b, f1, f2, opp1: u, opp2: v });
      flips++;
    }

    return flips;
  }

  private faceNormal(
    ia: number,
    ib: number,
    ic: number,
    p: Float32Array
  ): [number, number, number, number] {
    const a3 = ia * 3, b3 = ib * 3, c3 = ic * 3;
    const abx = p[b3] - p[a3];
    const aby = p[b3 + 1] - p[a3 + 1];
    const abz = p[b3 + 2] - p[a3 + 2];
    const acx = p[c3] - p[a3];
    const acy = p[c3 + 1] - p[a3 + 1];
    const acz = p[c3 + 2] - p[a3 + 2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-10) return [0, 0, 0, 0];
    return [nx / len, ny / len, nz / len, len * 0.5];
  }

  /**
   * Serializes mesh to a compact binary specimen buffer.
   */
  public toSpecimenBinary(presetId: PresetId): Uint8Array {
    const presetIdx = Math.max(0, PRESET_ORDER.indexOf(presetId));
    const headerBytes = 16;
    const posBytes = this.vertexCount * 3 * 4;
    const nutrBytes = this.vertexCount * 4;
    const birthBytes = this.vertexCount * 4;
    const faceBytes = this.faceCount * 3 * 4;
    const total = headerBytes + posBytes + nutrBytes + birthBytes + faceBytes;

    const buf = new ArrayBuffer(total);
    const view = new DataView(buf);
    view.setUint32(0, SPECIMEN_MAGIC, true);
    view.setUint32(4, this.vertexCount, true);
    view.setUint32(8, this.faceCount, true);
    view.setUint32(12, presetIdx, true);

    let offset = headerBytes;
    new Float32Array(buf, offset, this.vertexCount * 3).set(
      this.positions.subarray(0, this.vertexCount * 3)
    );
    offset += posBytes;
    new Float32Array(buf, offset, this.vertexCount).set(
      this.nutrient.subarray(0, this.vertexCount)
    );
    offset += nutrBytes;
    new Float32Array(buf, offset, this.vertexCount).set(
      this.birthStep.subarray(0, this.vertexCount)
    );
    offset += birthBytes;
    new Uint32Array(buf, offset, this.faceCount * 3).set(
      this.faces.subarray(0, this.faceCount * 3)
    );

    return new Uint8Array(buf);
  }

  /**
   * Loads mesh from a compact binary specimen buffer. Returns presetId.
   */
  public loadSpecimenBinary(buffer: ArrayBuffer): PresetId {
    const view = new DataView(buffer);
    const magic = view.getUint32(0, true);
    if (magic !== SPECIMEN_MAGIC) {
      throw new Error("Invalid specimen binary header");
    }
    const vCount = view.getUint32(4, true);
    const fCount = view.getUint32(8, true);
    const presetIdx = view.getUint32(12, true);

    this.ensureVertexCapacity(vCount);
    this.ensureFaceCapacity(fCount);
    this.vertexCount = vCount;
    this.faceCount = fCount;

    let offset = 16;
    const posSlice = new Float32Array(buffer, offset, vCount * 3);
    this.positions.set(posSlice);
    offset += vCount * 3 * 4;

    const nutrSlice = new Float32Array(buffer, offset, vCount);
    this.nutrient.set(nutrSlice);
    offset += vCount * 4;

    const birthSlice = new Float32Array(buffer, offset, vCount);
    this.birthStep.set(birthSlice);
    offset += vCount * 4;

    const faceSlice = new Uint32Array(buffer, offset, fCount * 3);
    for (let i = 0; i < fCount * 3; i++) {
      this.faces[i] = faceSlice[i];
    }

    this.computeNormals();
    return PRESET_ORDER[presetIdx] ?? "ruffled-sea-fan";
  }
}
