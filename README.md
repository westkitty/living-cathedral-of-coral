# The Living Cathedral of Coral

A browser-based **3D differential mesh-growth studio** where organic coral and sea-fan sculptures blossom in real time under simulated nutrient currents and export as watertight, 3D-printable binary STLs.

**Live Studio:** https://westkitty.github.io/living-cathedral-of-coral/

## Features
- **Manifold Differential Growth Engine (`src/engine/`):**
  - Starts from a closed, outward-wound genus-0 icosphere seed (`V - E + F = 2`).
  - **Adaptive manifold edge splitting** splits both adjacent faces simultaneously so T-junctions and non-manifold edges are never created.
  - **Valence-aware edge flipping** preserves triangle quality without inverting normals.
  - **3D uniform-grid spatial hash** computes smooth normal-aware steric repulsion and shadowing inhibition so growing coral ruffles curl cleanly with **0 self-intersections**.
  - **Simulated 3D nutrient/current flow field** steered live by the **Redirect Current** compass.
- **5 Biological Presets:** *Ruffled Sea Fan*, *Brain Coral*, *Lichen Vessel*, *Velvet Frond*, and *Spire Sponge*.
- **2 Pre-Computed Gallery Specimens:** Instant inspection of finished ~18.5k-face sculptures on load (`public/specimens/`), or switch to live growth from a seed with one tap.
- **Underwater Cathedral Renderer (`src/scene/`):** Custom GLSL subsurface-scattering coral shader, animated underwater caustics, volumetric light beams, basalt seabed plinth, drifting marine snow, and touch-friendly OrbitControls.
- **Watertight Binary STL Exporter:** Exports millimeter-scaled Z-up binary STLs with automatic print-bed base flattening. Verified headlessly with Python `trimesh` — see [docs/MESH_QUALITY_REPORT.md](docs/MESH_QUALITY_REPORT.md).

## Development
```bash
npm install
npm run dev
npm run build
```
