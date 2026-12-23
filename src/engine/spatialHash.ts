/**
 * Fast zero-allocation-per-step 3D uniform grid spatial hash for vertex repulsion.
 * Uses smooth quadratic repulsion with normal-aware sheet separation so coral lobes
 * ruffle organically without violent local pinching or self-intersection.
 */
export class SpatialHash3D {
  private invCellSize: number;
  private tableSize: number;
  private tableMask: number;
  private head: Int32Array;
  private next: Int32Array;
  private cellX: Int32Array;
  private cellY: Int32Array;
  private cellZ: Int32Array;

  constructor(cellSize: number, initialCapacity = 32768) {
    this.invCellSize = 1 / Math.max(cellSize, 1e-4);
    this.tableSize = 1 << 16;
    this.tableMask = this.tableSize - 1;
    this.head = new Int32Array(this.tableSize);
    this.next = new Int32Array(initialCapacity);
    this.cellX = new Int32Array(initialCapacity);
    this.cellY = new Int32Array(initialCapacity);
    this.cellZ = new Int32Array(initialCapacity);
  }

  public setCellSize(cellSize: number): void {
    this.invCellSize = 1 / Math.max(cellSize, 1e-4);
  }

  private hash(cx: number, cy: number, cz: number): number {
    return ((cx * 73856093) ^ (cy * 19349663) ^ (cz * 83492791)) & this.tableMask;
  }

  public build(positions: Float32Array, vertexCount: number): void {
    if (vertexCount > this.next.length) {
      const cap = Math.max(vertexCount * 2, 16384);
      this.next = new Int32Array(cap);
      this.cellX = new Int32Array(cap);
      this.cellY = new Int32Array(cap);
      this.cellZ = new Int32Array(cap);
    }

    this.head.fill(-1);
    const inv = this.invCellSize;

    for (let i = 0; i < vertexCount; i++) {
      const i3 = i * 3;
      const cx = Math.floor(positions[i3] * inv);
      const cy = Math.floor(positions[i3 + 1] * inv);
      const cz = Math.floor(positions[i3 + 2] * inv);
      this.cellX[i] = cx;
      this.cellY[i] = cy;
      this.cellZ[i] = cz;
      const h = this.hash(cx, cy, cz);
      this.next[i] = this.head[h];
      this.head[h] = i;
    }
  }

  /**
   * Accumulates smooth repulsion on vertex i.
   * Normal-aligned local neighbors get gentle spacing; opposing/separate sheets
   * (dot(n_i, n_j) < 0.25) receive stronger steric separation and crowding inhibition.
   */
  public accumulateRepulsion(
    i: number,
    positions: Float32Array,
    normals: Float32Array,
    radius: number,
    outForce: Float32Array
  ): number {
    const i3 = i * 3;
    const px = positions[i3];
    const py = positions[i3 + 1];
    const pz = positions[i3 + 2];
    const nix = normals[i3];
    const niy = normals[i3 + 1];
    const niz = normals[i3 + 2];

    const cx0 = this.cellX[i];
    const cy0 = this.cellY[i];
    const cz0 = this.cellZ[i];
    const r2 = radius * radius;
    const invR = 1 / radius;

    let fx = 0;
    let fy = 0;
    let fz = 0;
    let sheetCrowding = 0;

    for (let dx = -1; dx <= 1; dx++) {
      const cx = cx0 + dx;
      for (let dy = -1; dy <= 1; dy++) {
        const cy = cy0 + dy;
        for (let dz = -1; dz <= 1; dz++) {
          const cz = cz0 + dz;
          let j = this.head[this.hash(cx, cy, cz)];
          while (j !== -1) {
            if (j !== i && this.cellX[j] === cx && this.cellY[j] === cy && this.cellZ[j] === cz) {
              const j3 = j * 3;
              const vx = px - positions[j3];
              const vy = py - positions[j3 + 1];
              const vz = pz - positions[j3 + 2];
              const d2 = vx * vx + vy * vy + vz * vz;
              if (d2 < r2 && d2 > 1e-10) {
                const d = Math.sqrt(d2);
                const t = 1 - d * invR;
                const ndot = nix * normals[j3] + niy * normals[j3 + 1] + niz * normals[j3 + 2];
                // Separate sheets (opposing or orthogonal normals) repel more strongly than co-planar neighbors
                const sheetBoost = ndot < 0.4 ? 3.2 - ndot * 2.0 : 0.4;
                const mag = (t * t * sheetBoost) / d;
                fx += vx * mag;
                fy += vy * mag;
                fz += vz * mag;
                if (ndot < 0.25) {
                  sheetCrowding += t;
                }
              }
            }
            j = this.next[j];
          }
        }
      }
    }

    outForce[0] = fx;
    outForce[1] = fy;
    outForce[2] = fz;
    return sheetCrowding;
  }
}
