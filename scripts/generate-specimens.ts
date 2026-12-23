import fs from "node:fs";
import path from "node:path";
import { DifferentialGrowthEngine } from "../src/engine/growthEngine";
import { exportMeshToBinarySTL } from "../src/engine/stlExporter";
import type { PresetId } from "../src/engine/presets";

interface TargetSpecimen {
  presetId: PresetId;
  outBin: string;
  targetFaces: number;
  maxSteps: number;
  exportStlPath?: string;
}

const root = path.resolve(import.meta.dirname, "..");

const targets: TargetSpecimen[] = [
  {
    presetId: "ruffled-sea-fan",
    outBin: path.join(root, "public/specimens/ruffled-sea-fan.bin"),
    targetFaces: 18500,
    maxSteps: 190,
    exportStlPath: path.join(root, "artifacts/living-cathedral-coral-specimen.stl")
  },
  {
    presetId: "brain-coral",
    outBin: path.join(root, "public/specimens/brain-coral.bin"),
    targetFaces: 18500,
    maxSteps: 190
  }
];

for (const t of targets) {
  const t0 = performance.now();
  const engine = new DifferentialGrowthEngine(t.presetId, t.targetFaces);
  for (let s = 0; s < t.maxSteps; s++) {
    if (t.presetId === "ruffled-sea-fan" && s === 90) {
      engine.setCurrentVector(-0.35, 0.78, 0.35);
    }
    engine.step();
    if (engine.mesh.faceCount >= t.targetFaces && s >= 120) {
      for (let settle = 0; settle < 10; settle++) engine.step();
      break;
    }
  }

  const bin = engine.mesh.toSpecimenBinary(t.presetId);
  fs.mkdirSync(path.dirname(t.outBin), { recursive: true });
  fs.writeFileSync(t.outBin, bin);

  const dt = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(
    `Generated ${t.presetId}: ${engine.mesh.vertexCount} verts, ${engine.mesh.faceCount} faces, ${engine.stepCount} steps (${(bin.byteLength / 1024).toFixed(1)} KB) in ${dt}s`
  );

  if (t.exportStlPath) {
    const stl = exportMeshToBinarySTL(engine.mesh, {
      flattenBase: true,
      targetMaxDimensionMm: 100,
      headerText: `Living Cathedral of Coral - ${t.presetId} (watertight mm)`
    });
    fs.mkdirSync(path.dirname(t.exportStlPath), { recursive: true });
    fs.writeFileSync(t.exportStlPath, stl);
    console.log(`Exported STL: ${t.exportStlPath} (${(stl.byteLength / 1024).toFixed(1)} KB)`);
  }
}
