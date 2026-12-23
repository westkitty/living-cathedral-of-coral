import { ManifoldCoralMesh } from "./mesh";
import { CORAL_PRESETS, type CoralPreset, type PresetId } from "./presets";
import { SpatialHash3D } from "./spatialHash";

function flowNoise3(x: number, y: number, z: number, seed: number): number {
  const s1 = Math.sin(x * 1.7 + y * 1.3 + seed) * Math.cos(z * 1.9 - x * 0.8);
  const s2 = Math.sin(y * 2.3 - z * 1.5 + seed * 1.7) * Math.cos(x * 2.1 + y * 0.9);
  const s3 = Math.sin(z * 2.9 + x * 1.6 - seed * 0.6) * Math.cos(y * 1.8 - z * 1.1);
  return (s1 + s2 * 0.65 + s3 * 0.4) * 0.5;
}

export class DifferentialGrowthEngine {
  public readonly mesh: ManifoldCoralMesh;
  public preset: CoralPreset;
  public stepCount = 0;
  public maxFaces: number;
  public currentVector: [number, number, number];

  private hash: SpatialHash3D;
  private scratchDisp: Float32Array;
  private scratchLap: Float32Array;
  private scratchDeg: Int32Array;
  private repForce = new Float32Array(3);
  private seedPhase = 1.37;

  constructor(presetId: PresetId = "ruffled-sea-fan", maxFacesOverride?: number) {
    this.mesh = new ManifoldCoralMesh(20000, 40000);
    this.preset = CORAL_PRESETS[presetId];
    this.maxFaces = maxFacesOverride ?? this.preset.maxFacesDefault;
    this.currentVector = [...this.preset.defaultCurrent];
    this.hash = new SpatialHash3D(this.preset.repulsionRadius * 1.25);
    this.scratchDisp = new Float32Array(20000 * 3);
    this.scratchLap = new Float32Array(20000 * 3);
    this.scratchDeg = new Int32Array(20000);
    this.reset(presetId, maxFacesOverride);
  }

  public reset(presetId: PresetId, maxFacesOverride?: number): void {
    this.preset = CORAL_PRESETS[presetId];
    this.maxFaces = maxFacesOverride ?? this.preset.maxFacesDefault;
    this.currentVector = [...this.preset.defaultCurrent];
    this.stepCount = 0;
    this.seedPhase =
      presetId === "brain-coral" ? 1.15 :
      presetId === "ruffled-sea-fan" ? 2.41 :
      presetId === "lichen-vessel" ? 3.73 :
      presetId === "velvet-frond" ? 4.89 : 6.12;

    this.hash.setCellSize(this.preset.repulsionRadius * 1.25);
    this.mesh.initIcosphere(0.84, 2);

    const p = this.mesh.positions;
    const vCount = this.mesh.vertexCount;
    const floorY = this.preset.baseFloorY;
    for (let i = 0; i < vCount; i++) {
      const i3 = i * 3;
      let x = p[i3];
      let y = p[i3 + 1];
      let z = p[i3 + 2];

      if (this.preset.profileMode === "fan") {
        z *= 0.72;
        x *= 1.10;
      } else if (this.preset.profileMode === "spire") {
        y *= 1.16;
        x *= 0.88;
        z *= 0.88;
      } else if (this.preset.profileMode === "vessel") {
        if (y > 0.35) {
          const r = Math.hypot(x, z);
          if (r < 0.45) y -= (0.45 - r) * 0.35;
        }
      }

      if (y < floorY) y = floorY;
      p[i3] = x;
      p[i3 + 1] = y;
      p[i3 + 2] = z;
    }

    this.mesh.computeNormals();
  }

  public setCurrentVector(x: number, y: number, z: number): void {
    const len = Math.hypot(x, y, z);
    if (len < 1e-4) {
      this.currentVector = [0, 1, 0];
      return;
    }
    const scale = Math.min(len, 1.25) / len;
    this.currentVector = [x * scale, y * scale, z * scale];
  }

  private ensureScratch(vCount: number): void {
    if (vCount <= this.scratchDeg.length) return;
    const cap = Math.max(vCount * 2, 16384);
    this.scratchDisp = new Float32Array(cap * 3);
    this.scratchLap = new Float32Array(cap * 3);
    this.scratchDeg = new Int32Array(cap);
  }

  public step(): void {
    const preset = this.preset;
    const mesh = this.mesh;

    // 1. Adaptive manifold topology growth
    if (mesh.faceCount < this.maxFaces) {
      mesh.splitLongEdges(preset.splitThreshold, this.maxFaces, this.stepCount, 340);
      if (this.stepCount % 5 === 4) {
        mesh.flipEdgesForQuality(140);
      }
    }

    const vCount = mesh.vertexCount;
    const fCount = mesh.faceCount;
    this.ensureScratch(vCount);
    mesh.computeNormals();

    const pos = mesh.positions;
    const norm = mesh.normals;
    const nutr = mesh.nutrient;
    const faces = mesh.faces;
    const disp = this.scratchDisp;
    const lap = this.scratchLap;
    const deg = this.scratchDeg;

    disp.fill(0, 0, vCount * 3);
    lap.fill(0, 0, vCount * 3);
    deg.fill(0, 0, vCount);

    // 2. Edge springs & Laplacian neighbor centroids
    const targetEdge = preset.splitThreshold * 0.68;
    const kSpring = preset.springStrength * 0.65;

    for (let fi = 0; fi < fCount; fi++) {
      const f3 = fi * 3;
      const i0 = faces[f3];
      const i1 = faces[f3 + 1];
      const i2 = faces[f3 + 2];

      const pairs: [number, number][] = [[i0, i1], [i1, i2], [i2, i0]];
      for (let k = 0; k < 3; k++) {
        const a = pairs[k][0];
        const b = pairs[k][1];
        const a3 = a * 3;
        const b3 = b * 3;
        const dx = pos[b3] - pos[a3];
        const dy = pos[b3 + 1] - pos[a3 + 1];
        const dz = pos[b3 + 2] - pos[a3 + 2];
        const d = Math.hypot(dx, dy, dz) + 1e-8;

        lap[a3] += pos[b3];
        lap[a3 + 1] += pos[b3 + 1];
        lap[a3 + 2] += pos[b3 + 2];
        deg[a]++;

        const diff = (d - targetEdge) / d;
        const sf = diff * kSpring * 0.35;
        disp[a3] += dx * sf;
        disp[a3 + 1] += dy * sf;
        disp[a3 + 2] += dz * sf;
      }
    }

    // 3. Spatial hash vertex repulsion (smooth, non-oscillatory)
    const repR = preset.repulsionRadius * 1.42;
    this.hash.setCellSize(repR);
    this.hash.build(pos, vCount);

    const repK = preset.repulsionStrength * 0.22;
    const smoothK = preset.smoothStrength * 2.0;
    const growRate = preset.growthRate * (mesh.faceCount >= this.maxFaces ? 0.0 : 0.92);
    const [curX, curY, curZ] = this.currentVector;
    const curMag = Math.hypot(curX, curY, curZ) + 1e-6;
    const cnx = curX / curMag;
    const cny = curY / curMag;
    const cnz = curZ / curMag;
    const [ax, ay, az] = preset.anisotropy;
    const floorY = preset.baseFloorY;
    const maxStep = preset.splitThreshold * 0.075;

    for (let i = 0; i < vCount; i++) {
      const i3 = i * 3;
      const px = pos[i3];
      const py = pos[i3 + 1];
      const pz = pos[i3 + 2];
      const nx = norm[i3];
      const ny = norm[i3 + 1];
      const nz = norm[i3 + 2];

      const dCount = deg[i] || 1;
      const lx = lap[i3] / dCount - px;
      const ly = lap[i3 + 1] / dCount - py;
      const lz = lap[i3 + 2] / dCount - pz;
      const meanCurv = -(lx * nx + ly * ny + lz * nz);

      // Strong tangential regularization + gentle curvature smoothing prevent local triangle folds
      const lDotN = lx * nx + ly * ny + lz * nz;
      const tx = lx - lDotN * nx;
      const ty = ly - lDotN * ny;
      const tz = lz - lDotN * nz;
      disp[i3] += tx * (smoothK * 1.65) + lDotN * nx * (smoothK * 0.72);
      disp[i3 + 1] += ty * (smoothK * 1.65) + lDotN * ny * (smoothK * 0.72);
      disp[i3 + 2] += tz * (smoothK * 1.65) + lDotN * nz * (smoothK * 0.72);

      // Normal-aware spatial-hash repulsion
      const sheetCrowding = this.hash.accumulateRepulsion(i, pos, norm, repR, this.repForce);
      // Clamp repulsion contribution smoothly so dense areas never oscillate
      const rLen = Math.hypot(this.repForce[0], this.repForce[1], this.repForce[2]);
      const rScale = rLen > 1e-6 ? Math.min(rLen * repK, maxStep * 0.75) / rLen : 0;
      disp[i3] += this.repForce[0] * rScale;
      disp[i3 + 1] += this.repForce[1] * rScale;
      disp[i3 + 2] += this.repForce[2] * rScale;

      const stericFactor = Math.max(0, 1 - sheetCrowding * 2.4);

      // 4. Nutrient & Current 3D Flow Field
      const nVal = flowNoise3(
        px * preset.noiseScale + this.stepCount * 0.008,
        py * preset.noiseScale,
        pz * preset.noiseScale,
        this.seedPhase
      );
      const currentAlign = Math.max(0, nx * cnx + ny * cny + nz * cnz);
      const heightFactor = Math.max(0.05, Math.min(1.35, (py - floorY) * 0.55 + 0.35));

      let profileFactor = 1.0;
      const horizR = Math.hypot(px, pz);
      if (preset.profileMode === "fan") {
        profileFactor = (0.45 + 0.85 * Math.abs(nx) + 0.55 * Math.max(0, ny)) * (1.0 - 0.30 * Math.abs(nz));
      } else if (preset.profileMode === "vessel") {
        const rimWeight = Math.min(1.4, 0.35 + horizR * 0.85);
        profileFactor = rimWeight * (py > floorY + 0.35 ? 1.15 : 0.45);
      } else if (preset.profileMode === "spire") {
        const flute = 0.65 + 0.55 * Math.sin(Math.atan2(pz, px) * 5.0 + py * 1.8);
        profileFactor = flute * (0.45 + 0.95 * Math.max(0, ny) + 0.3 * heightFactor);
      } else if (preset.profileMode === "frond") {
        profileFactor = 0.6 + 0.7 * Math.abs(nVal) + 0.4 * currentAlign;
      } else {
        profileFactor = 0.55 + 0.65 * Math.max(0, ny + 0.4);
      }

      const floorDist = py - floorY;
      const floorBand = Math.max(0, Math.min(1, floorDist / 0.35));
      const baseAnchor = ny < -0.35 ? 0.04 : 0.14 + 0.86 * floorBand;

      if (ny > -0.35 && floorDist < 0.28) {
        disp[i3 + 1] += (0.28 - floorDist) * 0.14;
      }

      const localNutrient = Math.max(
        0.04,
        Math.min(
          1.35,
          (0.45 +
            0.48 * currentAlign * preset.currentSensitivity +
            preset.noiseStrength * (nVal + 0.5) +
            preset.curvatureBoost * Math.max(-0.18, Math.min(0.35, meanCurv * 3.5))) *
            profileFactor *
            baseAnchor
        )
      );

      nutr[i] = nutr[i] * 0.86 + localNutrient * 0.14;

      const g = growRate * localNutrient * stericFactor;
      const bend = g * preset.currentSensitivity * 0.42 * floorBand;
      disp[i3] += (nx * g + curX * bend) * ax;
      disp[i3 + 1] += (ny * g + curY * bend) * ay;
      disp[i3 + 2] += (nz * g + curZ * bend) * az;
    }

    // 5. Clamped integration & seabed floor constraint
    for (let i = 0; i < vCount; i++) {
      const i3 = i * 3;
      let dx = disp[i3];
      let dy = disp[i3 + 1];
      let dz = disp[i3 + 2];

      if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(dz)) {
        continue;
      }

      const len = Math.hypot(dx, dy, dz);
      if (len > maxStep) {
        const s = maxStep / len;
        dx *= s;
        dy *= s;
        dz *= s;
      }

      pos[i3] += dx;
      pos[i3 + 1] += dy;
      pos[i3 + 2] += dz;

      if (pos[i3 + 1] < floorY) {
        pos[i3 + 1] = floorY;
      }

      const r = Math.hypot(pos[i3], pos[i3 + 1], pos[i3 + 2]);
      if (r > 4.2) {
        const clamp = 4.2 / r;
        pos[i3] *= clamp;
        pos[i3 + 1] *= clamp;
        pos[i3 + 2] *= clamp;
      }
    }

    mesh.computeNormals();
    this.stepCount++;
  }
}
