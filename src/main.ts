import "./styles.css";
import { DifferentialGrowthEngine } from "./engine/growthEngine";
import { CORAL_PRESETS, PRESET_LIST, type PresetId } from "./engine/presets";
import { exportMeshToBinarySTL } from "./engine/stlExporter";
import { CoralCathedralScene } from "./scene/CoralScene";

const isMobile = window.innerWidth <= 680;
const defaultMaxFaces = isMobile ? 20000 : 28000;

const viewportEl = document.getElementById("viewport") as HTMLElement;
const engine = new DifferentialGrowthEngine("ruffled-sea-fan", defaultMaxFaces);
const scene = new CoralCathedralScene(viewportEl, engine.preset.palette);

let mode: "specimen" | "live" = "specimen";
let isGrowing = false;
let activeSpecimen: "ruffled-sea-fan" | "brain-coral" | null = "ruffled-sea-fan";
let flattenBase = true;
let drawerOpen = !isMobile;

// DOM elements
const statMode = document.getElementById("stat-mode") as HTMLElement;
const statFaces = document.getElementById("stat-faces") as HTMLElement;
const statVerts = document.getElementById("stat-verts") as HTMLElement;
const statStep = document.getElementById("stat-step") as HTMLElement;
const presetGrid = document.getElementById("preset-grid") as HTMLElement;
const presetTagline = document.getElementById("preset-tagline") as HTMLElement;
const btnGrow = document.getElementById("btn-grow") as HTMLButtonElement;
const btnReset = document.getElementById("btn-reset") as HTMLButtonElement;
const chkAutoOrbit = document.getElementById("chk-auto-orbit") as HTMLInputElement;
const chkCurrentMode = document.getElementById("chk-current-mode") as HTMLInputElement;
const chkFlattenBase = document.getElementById("chk-flatten-base") as HTMLInputElement;
const btnExportStl = document.getElementById("btn-export-stl") as HTMLButtonElement;
const exportStatus = document.getElementById("export-status") as HTMLElement;
const currentPad = document.getElementById("current-pad") as HTMLElement;
const currentPuck = document.getElementById("current-puck") as HTMLElement;
const currentLift = document.getElementById("current-lift") as HTMLInputElement;
const currentReadout = document.getElementById("current-readout") as HTMLElement;
const drawer = document.getElementById("studio-drawer") as HTMLElement;
const drawerToggle = document.getElementById("drawer-toggle") as HTMLButtonElement;
const drawerToggleLabel = document.getElementById("drawer-toggle-label") as HTMLElement;

const mobGrow = document.getElementById("mob-grow") as HTMLButtonElement;
const mobCurrent = document.getElementById("mob-current") as HTMLButtonElement;
const mobStl = document.getElementById("mob-stl") as HTMLButtonElement;

function updateDrawerUI(): void {
  drawer.classList.toggle("collapsed", !drawerOpen);
  drawerToggle.setAttribute("aria-expanded", String(drawerOpen));
  drawerToggleLabel.textContent = drawerOpen ? "Hide Controls" : "Studio Controls";
}

function updateTelemetry(): void {
  statMode.textContent =
    mode === "specimen"
      ? `Specimen · ${engine.preset.name}`
      : isGrowing || engine.stepCount > 0
        ? `Growing · ${engine.preset.name}`
        : `Ready · ${engine.preset.name}`;
  statFaces.textContent = engine.mesh.faceCount.toLocaleString();
  statVerts.textContent = engine.mesh.vertexCount.toLocaleString();
  statStep.textContent = String(engine.stepCount);

  btnGrow.textContent =
    mode === "specimen"
      ? "Grow Live from Seed"
      : isGrowing
        ? "Pause Growth"
        : "Resume Growth";
  mobGrow.textContent = isGrowing ? "Pause" : "Grow Live";
}

function updateCurrentUI(): void {
  const [cx, cy, cz] = engine.currentVector;
  currentReadout.textContent = `X ${cx.toFixed(2)} · Y ${cy.toFixed(2)} · Z ${cz.toFixed(2)}`;
  const px = 50 + Math.max(-1, Math.min(1, cx)) * 38;
  const py = 50 + Math.max(-1, Math.min(1, cz)) * 38;
  currentPuck.style.left = `${px}%`;
  currentPuck.style.top = `${py}%`;
  currentLift.value = String(cy.toFixed(2));
  scene.setCurrentVector(cx, cy, cz);
}

function renderPresetChips(): void {
  presetGrid.innerHTML = "";
  for (const preset of PRESET_LIST) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-chip" + (engine.preset.id === preset.id ? " active" : "");
    btn.dataset.preset = preset.id;
    const [r, g, b] = preset.palette.rim.map((c) => Math.round(c * 255));
    btn.innerHTML = `<span class="chip-dot" style="background: rgb(${r},${g},${b})"></span>${preset.name}`;
    btn.addEventListener("click", () => {
      startLiveGrowth(preset.id);
    });
    presetGrid.appendChild(btn);
  }
  presetTagline.textContent = `${engine.preset.latin} — ${engine.preset.tagline}`;
}

function highlightSpecimenButtons(): void {
  document.querySelectorAll<HTMLButtonElement>(".specimen-btn").forEach((b) => {
    b.classList.toggle("active", mode === "specimen" && b.dataset.specimen === activeSpecimen);
  });
}

async function loadSpecimen(name: "ruffled-sea-fan" | "brain-coral"): Promise<void> {
  isGrowing = false;
  mode = "specimen";
  activeSpecimen = name;
  const base = import.meta.env.BASE_URL;
  const res = await fetch(`${base}specimens/${name}.bin`);
  if (!res.ok) {
    throw new Error(`Failed to load specimen ${name}: ${res.status}`);
  }
  const buf = await res.arrayBuffer();
  const presetId = engine.mesh.loadSpecimenBinary(buf);
  engine.preset = CORAL_PRESETS[presetId];
  engine.currentVector = [...engine.preset.defaultCurrent];
  engine.stepCount = 190;
  scene.setPalette(engine.preset.palette);
  scene.syncMesh(engine.mesh);
  renderPresetChips();
  highlightSpecimenButtons();
  updateCurrentUI();
  updateTelemetry();
}

function startLiveGrowth(presetId: PresetId, maxFacesOverride?: number): void {
  mode = "live";
  activeSpecimen = null;
  engine.reset(presetId, maxFacesOverride ?? defaultMaxFaces);
  scene.setPalette(engine.preset.palette);
  scene.syncMesh(engine.mesh);
  isGrowing = true;
  renderPresetChips();
  highlightSpecimenButtons();
  updateCurrentUI();
  updateTelemetry();
}

function triggerStlDownload(): Uint8Array {
  const bytes = exportMeshToBinarySTL(engine.mesh, {
    flattenBase,
    targetMaxDimensionMm: 100,
    headerText: `Living Cathedral of Coral - ${engine.preset.id} (watertight mm)`
  });
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `living-cathedral-${engine.preset.id}.stl`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  exportStatus.textContent = `Exported ${engine.mesh.faceCount.toLocaleString()} faces (${(bytes.byteLength / 1024).toFixed(0)} KB)`;
  return bytes;
}

// Wire controls
document.querySelectorAll<HTMLButtonElement>(".specimen-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const spec = btn.dataset.specimen as "ruffled-sea-fan" | "brain-coral";
    void loadSpecimen(spec);
  });
});

btnGrow.addEventListener("click", () => {
  if (mode === "specimen") {
    startLiveGrowth(engine.preset.id);
  } else {
    isGrowing = !isGrowing;
    updateTelemetry();
  }
});

btnReset.addEventListener("click", () => {
  startLiveGrowth(engine.preset.id);
});

chkAutoOrbit.addEventListener("change", () => {
  scene.setAutoOrbit(chkAutoOrbit.checked);
});

chkCurrentMode.addEventListener("change", () => {
  scene.setCurrentHighlight(chkCurrentMode.checked);
});

chkFlattenBase.addEventListener("change", () => {
  flattenBase = chkFlattenBase.checked;
});

btnExportStl.addEventListener("click", () => {
  triggerStlDownload();
});

drawerToggle.addEventListener("click", () => {
  drawerOpen = !drawerOpen;
  updateDrawerUI();
});

mobGrow.addEventListener("click", () => {
  if (mode === "specimen") {
    startLiveGrowth(engine.preset.id);
  } else {
    isGrowing = !isGrowing;
    updateTelemetry();
  }
});

mobCurrent.addEventListener("click", () => {
  drawerOpen = true;
  chkCurrentMode.checked = true;
  scene.setCurrentHighlight(true);
  updateDrawerUI();
});

mobStl.addEventListener("click", () => {
  triggerStlDownload();
});

// Interactive Redirect Current compass pad
let draggingPad = false;
function updateCurrentFromPointer(clientX: number, clientY: number): void {
  const rect = currentPad.getBoundingClientRect();
  const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width - 0.5) * 2.2));
  const nz = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height - 0.5) * 2.2));
  const ny = parseFloat(currentLift.value);
  engine.setCurrentVector(nx, ny, nz);
  chkCurrentMode.checked = true;
  scene.setCurrentHighlight(true);
  updateCurrentUI();
}

currentPad.addEventListener("pointerdown", (e) => {
  draggingPad = true;
  currentPad.setPointerCapture(e.pointerId);
  updateCurrentFromPointer(e.clientX, e.clientY);
});

currentPad.addEventListener("pointermove", (e) => {
  if (!draggingPad) return;
  updateCurrentFromPointer(e.clientX, e.clientY);
});

currentPad.addEventListener("pointerup", () => {
  draggingPad = false;
});

currentLift.addEventListener("input", () => {
  const [cx, , cz] = engine.currentVector;
  engine.setCurrentVector(cx, parseFloat(currentLift.value), cz);
  chkCurrentMode.checked = true;
  scene.setCurrentHighlight(true);
  updateCurrentUI();
});

window.addEventListener("resize", () => {
  scene.resize(window.innerWidth, window.innerHeight);
});

// Expose telemetry & verification API for Playwright
interface CoralStudioAPI {
  getState: () => {
    preset: PresetId;
    mode: "specimen" | "live";
    faceCount: number;
    vertexCount: number;
    stepCount: number;
    isGrowing: boolean;
    currentVector: [number, number, number];
    flattenBase: boolean;
    hasNaN: boolean;
    boundsExtent: [number, number, number];
  };
  startLiveGrowth: (presetId: PresetId, maxFaces?: number) => void;
  setGrowing: (growing: boolean) => void;
  stepSimulation: (steps: number) => void;
  setCurrent: (x: number, y: number, z: number) => void;
  setCameraOrbit: (azimuth: number, polar: number, distance: number, targetY?: number) => void;
  setAutoOrbit: (enabled: boolean) => void;
  setDrawerOpen: (open: boolean) => void;
  loadSpecimen: (name: "ruffled-sea-fan" | "brain-coral") => Promise<void>;
  exportSTLBytes: () => Uint8Array;
}

declare global {
  interface Window {
    __CORAL_STUDIO__: CoralStudioAPI;
  }
}

window.__CORAL_STUDIO__ = {
  getState: () => {
    const p = engine.mesh.positions;
    const vCount = engine.mesh.vertexCount;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    let hasNaN = false;
    for (let i = 0; i < vCount; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) hasNaN = true;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    return {
      preset: engine.preset.id,
      mode,
      faceCount: engine.mesh.faceCount,
      vertexCount: engine.mesh.vertexCount,
      stepCount: engine.stepCount,
      isGrowing,
      currentVector: [...engine.currentVector] as [number, number, number],
      flattenBase,
      hasNaN,
      boundsExtent: [maxX - minX, maxY - minY, maxZ - minZ]
    };
  },
  startLiveGrowth: (presetId, maxFaces) => startLiveGrowth(presetId, maxFaces),
  setGrowing: (g) => {
    isGrowing = g;
    updateTelemetry();
  },
  stepSimulation: (steps) => {
    for (let i = 0; i < steps; i++) engine.step();
    scene.syncMesh(engine.mesh);
    updateTelemetry();
  },
  setCurrent: (x, y, z) => {
    engine.setCurrentVector(x, y, z);
    chkCurrentMode.checked = true;
    scene.setCurrentHighlight(true);
    updateCurrentUI();
  },
  setCameraOrbit: (az, pol, dist, targetY) => scene.setCameraOrbit(az, pol, dist, targetY),
  setAutoOrbit: (en) => {
    chkAutoOrbit.checked = en;
    scene.setAutoOrbit(en);
  },
  setDrawerOpen: (open) => {
    drawerOpen = open;
    updateDrawerUI();
  },
  loadSpecimen: (name) => loadSpecimen(name),
  exportSTLBytes: () =>
    exportMeshToBinarySTL(engine.mesh, {
      flattenBase,
      targetMaxDimensionMm: 100
    })
};

// Main render + live differential growth loop
let lastStepTime = 0;
function animate(now: number): void {
  requestAnimationFrame(animate);
  if (isGrowing && now - lastStepTime > 28) {
    lastStepTime = now;
    engine.step();
    scene.syncMesh(engine.mesh);
    updateTelemetry();
    if (engine.mesh.faceCount >= engine.maxFaces && engine.stepCount > 195) {
      isGrowing = false;
      updateTelemetry();
    }
  }
  scene.renderFrame();
}

// Initialize app with the pre-computed Ruffled Sea Fan specimen
updateDrawerUI();
renderPresetChips();
updateCurrentUI();
if (isMobile) scene.setCameraOrbit(0.45, 1.18, 10.6, 0.95);
void loadSpecimen("ruffled-sea-fan").catch(() => {
  startLiveGrowth("ruffled-sea-fan");
});
requestAnimationFrame(animate);
