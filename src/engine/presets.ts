export type PresetId =
  | "brain-coral"
  | "ruffled-sea-fan"
  | "lichen-vessel"
  | "velvet-frond"
  | "spire-sponge";

export interface CoralPalette {
  core: [number, number, number];      // Deep mineral base RGB (0..1)
  mid: [number, number, number];       // Main body RGB (0..1)
  rim: [number, number, number];       // Growing living edge RGB (0..1)
  sss: [number, number, number];       // Backlit subsurface scattering glow RGB (0..1)
  causticTint: [number, number, number];
}

export interface CoralPreset {
  id: PresetId;
  name: string;
  latin: string;
  tagline: string;
  splitThreshold: number;
  repulsionRadius: number;
  repulsionStrength: number;
  springStrength: number;
  smoothStrength: number;
  growthRate: number;
  curvatureBoost: number;
  noiseScale: number;
  noiseStrength: number;
  currentSensitivity: number;
  defaultCurrent: [number, number, number];
  anisotropy: [number, number, number]; // Scales directional growth on X, Y, Z
  profileMode: "dome" | "fan" | "vessel" | "frond" | "spire";
  baseFloorY: number;
  maxFacesDefault: number;
  palette: CoralPalette;
}

export const CORAL_PRESETS: Record<PresetId, CoralPreset> = {
  "brain-coral": {
    id: "brain-coral",
    name: "Brain Coral",
    latin: "Diploria labyrinthiformis",
    tagline: "Dense labyrinthine ridges & tight hydraulic buckling",
    splitThreshold: 0.145,
    repulsionRadius: 0.27,
    repulsionStrength: 0.42,
    springStrength: 0.34,
    smoothStrength: 0.14,
    growthRate: 0.024,
    curvatureBoost: 0.55,
    noiseScale: 1.9,
    noiseStrength: 0.35,
    currentSensitivity: 0.32,
    defaultCurrent: [0.35, 0.72, 0.22],
    anisotropy: [1.08, 0.86, 1.08],
    profileMode: "dome",
    baseFloorY: -0.78,
    maxFacesDefault: 28000,
    palette: {
      core: [0.34, 0.14, 0.16],
      mid: [0.76, 0.33, 0.29],
      rim: [0.99, 0.73, 0.52],
      sss: [1.0, 0.48, 0.26],
      causticTint: [0.58, 0.94, 0.98]
    }
  },
  "ruffled-sea-fan": {
    id: "ruffled-sea-fan",
    name: "Ruffled Sea Fan",
    latin: "Gorgonia flabellum",
    tagline: "Planar ruffled lattice bending into ocean currents",
    splitThreshold: 0.15,
    repulsionRadius: 0.28,
    repulsionStrength: 0.44,
    springStrength: 0.32,
    smoothStrength: 0.15,
    growthRate: 0.028,
    curvatureBoost: 0.45,
    noiseScale: 1.45,
    noiseStrength: 0.42,
    currentSensitivity: 0.65,
    defaultCurrent: [0.58, 0.68, 0.15],
    anisotropy: [1.38, 1.18, 0.52],
    profileMode: "fan",
    baseFloorY: -0.82,
    maxFacesDefault: 28000,
    palette: {
      core: [0.32, 0.08, 0.19],
      mid: [0.85, 0.22, 0.36],
      rim: [1.0, 0.76, 0.42],
      sss: [1.0, 0.34, 0.44],
      causticTint: [0.62, 0.96, 1.0]
    }
  },
  "lichen-vessel": {
    id: "lichen-vessel",
    name: "Lichen Vessel",
    latin: "Turbinaria mesenterina",
    tagline: "Upward-cupping chalice with folded translucent rim",
    splitThreshold: 0.15,
    repulsionRadius: 0.285,
    repulsionStrength: 0.45,
    springStrength: 0.33,
    smoothStrength: 0.16,
    growthRate: 0.026,
    curvatureBoost: 0.48,
    noiseScale: 1.35,
    noiseStrength: 0.38,
    currentSensitivity: 0.45,
    defaultCurrent: [0.18, 0.88, 0.25],
    anisotropy: [1.18, 1.12, 1.18],
    profileMode: "vessel",
    baseFloorY: -0.82,
    maxFacesDefault: 28000,
    palette: {
      core: [0.09, 0.24, 0.24],
      mid: [0.22, 0.64, 0.56],
      rim: [0.76, 0.97, 0.82],
      sss: [0.34, 0.94, 0.76],
      causticTint: [0.68, 1.0, 0.94]
    }
  },
  "velvet-frond": {
    id: "velvet-frond",
    name: "Velvet Frond",
    latin: "Montipora foliosa",
    tagline: "Broad undulating lobes drifting in slow abyssal flow",
    splitThreshold: 0.155,
    repulsionRadius: 0.30,
    repulsionStrength: 0.44,
    springStrength: 0.30,
    smoothStrength: 0.19,
    growthRate: 0.026,
    curvatureBoost: 0.36,
    noiseScale: 1.1,
    noiseStrength: 0.48,
    currentSensitivity: 0.58,
    defaultCurrent: [0.62, 0.52, -0.35],
    anisotropy: [1.26, 0.98, 1.14],
    profileMode: "frond",
    baseFloorY: -0.80,
    maxFacesDefault: 26000,
    palette: {
      core: [0.19, 0.11, 0.33],
      mid: [0.58, 0.24, 0.66],
      rim: [0.52, 0.94, 0.92],
      sss: [0.88, 0.36, 0.88],
      causticTint: [0.64, 0.95, 1.0]
    }
  },
  "spire-sponge": {
    id: "spire-sponge",
    name: "Spire Sponge",
    latin: "Aplysina fistularis",
    tagline: "Fluted cathedral columns rising toward sunlit caustics",
    splitThreshold: 0.15,
    repulsionRadius: 0.275,
    repulsionStrength: 0.43,
    springStrength: 0.34,
    smoothStrength: 0.15,
    growthRate: 0.028,
    curvatureBoost: 0.52,
    noiseScale: 1.6,
    noiseStrength: 0.42,
    currentSensitivity: 0.52,
    defaultCurrent: [0.12, 0.96, 0.12],
    anisotropy: [0.86, 1.48, 0.86],
    profileMode: "spire",
    baseFloorY: -0.84,
    maxFacesDefault: 28000,
    palette: {
      core: [0.30, 0.21, 0.12],
      mid: [0.82, 0.58, 0.26],
      rim: [1.0, 0.93, 0.66],
      sss: [1.0, 0.72, 0.28],
      causticTint: [0.74, 0.97, 1.0]
    }
  }
};

export const PRESET_LIST: CoralPreset[] = [
  CORAL_PRESETS["ruffled-sea-fan"],
  CORAL_PRESETS["brain-coral"],
  CORAL_PRESETS["lichen-vessel"],
  CORAL_PRESETS["velvet-frond"],
  CORAL_PRESETS["spire-sponge"]
];
