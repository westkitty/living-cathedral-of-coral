import type { ManifoldCoralMesh } from "./mesh";

export interface STLExportOptions {
  flattenBase?: boolean;
  targetMaxDimensionMm?: number;
  headerText?: string;
}

/**
 * Exports a ManifoldCoralMesh as a watertight binary STL (Z-up, millimeter scale)
 * ready for 3D printing.
 *
 * Orientation mapping from Three.js Y-up to 3D-printer Z-up:
 *   (x, y, z) -> (x, -z, y)
 * Determinant is +1, preserving outward triangle winding.
 */
export function exportMeshToBinarySTL(
  mesh: ManifoldCoralMesh,
  options: STLExportOptions = {}
): Uint8Array {
  const flattenBase = options.flattenBase ?? true;
  const targetMaxMm = options.targetMaxDimensionMm ?? 100;
  const vCount = mesh.vertexCount;
  const fCount = mesh.faceCount;

  mesh.computeNormals();
  const pts = new Float32Array(vCount * 3);
  pts.set(mesh.positions.subarray(0, vCount * 3));
  const norm = mesh.normals;

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < vCount; i++) {
    const i3 = i * 3;
    const x = pts[i3], y = pts[i3 + 1], z = pts[i3 + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  const sizeX = maxX - minX;
  const sizeY = maxY - minY;
  const sizeZ = maxZ - minZ;
  const maxExtent = Math.max(sizeX, sizeY, sizeZ, 1e-4);
  const scale = targetMaxMm / maxExtent;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  // Automatic base flattening: only seat downward-facing holdfast vertices near minY
  // onto the flat print-bed plane so overhanging ruffles never fold into z = 0.
  if (flattenBase) {
    const contactBand = sizeY * 0.015;
    for (let i = 0; i < vCount; i++) {
      const i3 = i * 3;
      const dy = pts[i3 + 1] - minY;
      if (dy <= contactBand && norm[i3 + 1] < -0.25) {
        pts[i3 + 1] = minY;
      }
    }
  }

  // Transform to centered, Z-up millimeter print-bed coordinates (z >= 0)
  for (let i = 0; i < vCount; i++) {
    const i3 = i * 3;
    const x = (pts[i3] - cx) * scale;
    const y = (pts[i3 + 1] - minY) * scale;
    const z = (pts[i3 + 2] - cz) * scale;
    pts[i3] = x;
    pts[i3 + 1] = -z;
    pts[i3 + 2] = y;
  }

  const buffer = new ArrayBuffer(84 + fCount * 50);
  const bytes = new Uint8Array(buffer);
  const header = options.headerText ?? "Living Cathedral of Coral - Watertight Binary STL (mm)";
  for (let i = 0; i < Math.min(header.length, 79); i++) {
    bytes[i] = header.charCodeAt(i);
  }

  const view = new DataView(buffer);
  view.setUint32(80, fCount, true);

  const faces = mesh.faces;
  let offset = 84;
  for (let fi = 0; fi < fCount; fi++) {
    const f3 = fi * 3;
    const a3 = faces[f3] * 3;
    const b3 = faces[f3 + 1] * 3;
    const c3 = faces[f3 + 2] * 3;

    const ax = pts[a3], ay = pts[a3 + 1], az = pts[a3 + 2];
    const bx = pts[b3], by = pts[b3 + 1], bz = pts[b3 + 2];
    const cxp = pts[c3], cyp = pts[c3 + 1], czp = pts[c3 + 2];

    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cxp - ax, acy = cyp - ay, acz = czp - az;
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-12) {
      nx /= len;
      ny /= len;
      nz /= len;
    } else {
      nx = 0;
      ny = 0;
      nz = 1;
    }

    view.setFloat32(offset, nx, true); offset += 4;
    view.setFloat32(offset, ny, true); offset += 4;
    view.setFloat32(offset, nz, true); offset += 4;

    view.setFloat32(offset, ax, true); offset += 4;
    view.setFloat32(offset, ay, true); offset += 4;
    view.setFloat32(offset, az, true); offset += 4;

    view.setFloat32(offset, bx, true); offset += 4;
    view.setFloat32(offset, by, true); offset += 4;
    view.setFloat32(offset, bz, true); offset += 4;

    view.setFloat32(offset, cxp, true); offset += 4;
    view.setFloat32(offset, cyp, true); offset += 4;
    view.setFloat32(offset, czp, true); offset += 4;

    view.setUint16(offset, 0, true); offset += 2;
  }

  return bytes;
}
