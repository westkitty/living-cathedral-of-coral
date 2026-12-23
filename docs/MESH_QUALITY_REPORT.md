# Mesh Quality Report - The Living Cathedral of Coral

Verified headlessly using **Python trimesh 5.2.6** and exact triangle-triangle intersection testing on the exported binary STL specimen.

## Specimen Summary
- **File:** `living-cathedral-coral-specimen.stl` (914,484 bytes)
- **Vertices:** 9,146
- **Faces (Triangles):** 18,288
- **Unique Edges:** 27,432
- **Dimensions (X x Y x Z):** 100.00 x 60.81 x 68.95 mm
- **Bounding Box Min (mm):** (-50.00, -30.41, 0.00)
- **Bounding Box Max (mm):** (50.00, 30.41, 68.95)
- **Enclosed Volume:** 154,965.70 mm^3 (154.97 cm^3)
- **Surface Area:** 28,568.79 mm^2

## Manifold & Watertightness Checks
| Check | Result | Status |
| --- | --- | --- |
| Watertight (`is_watertight`) | `True` | PASS |
| Consistent Outward Winding (`is_winding_consistent`) | `True` | PASS |
| Valid Enclosed Volume (`is_volume`) | `True` | PASS |
| Euler Characteristic (`V - E + F`) | `2` (closed genus-0 manifold = 2) | PASS |
| Non-Finite / NaN Vertices | `0` | PASS |
| Degenerate Zero-Area Faces | `0` | PASS |
| Flat Print-Bed Base (`z <= 0.05 mm`) | 298 vertices (3.26%) | PASS |

## Self-Intersection Check
- **Method:** Exact 3D spatial-grid AABB broadphase + Moller-Trumbore triangle-triangle narrowphase over all non-adjacent triangle pairs
- **Non-Adjacent AABB Candidate Pairs Tested:** 1,910
- **Exact Intersecting Triangle Pairs:** `0`
- **Verification Time:** 1.33s
- **Status:** PASS (zero self-intersections)
