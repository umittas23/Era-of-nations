---
name: World Wrap Architecture
description: Infinite horizontal map scrolling in GameMap.tsx — implementation details and pitfalls
---

## Rule
The map uses a single rendered world copy. Horizontal dragging wraps the camera
translation instead of drawing repeated world copies, so country/province labels
and gameplay overlays stay attached to the one visible map.

## Implementation (GameMap.tsx)

### Helpers
- `xInWrappedRange(px, x0, x1)` — is world-x inside viewport on any copy?
- `xRangeWrappedIntersects(bx0, bx1, x0, x1)` — does a feature bbox intersect viewport on any copy?
- `visibleWrapOffsets()` — always returns one logical copy for both canvas layers
- `normalizeMapTranslation(...)` — wraps camera x inside the single map span
- `wrapCssX(csx, period, containerW)` — nearest-copy CSS x for overlays

### drawBase and drawDynamic
Both retain their existing loops for shared drawing code, but the offset list has
exactly one entry. No duplicate world copies are painted.

**Critical:** The army-simulation block remains guarded by
`if (wOff === dynWrapOffs[0])`, so it runs exactly once per frame.

### Hit-testing (army click/context-menu/box-select)
Hit-tests remain wrap-aware for camera movement and overlay positioning:
```
const dx = e.clientX - screenCx;
const wrappedDx = dx - Math.round(dx / period) * period;
```
where `period = WIDTH * d3K * cssScale`.

### screenToWorld
Normalises worldX: `((raw % WIDTH) + WIDTH) % WIDTH` — always returns [0, WIDTH).

### translateExtent
The zoom behavior remains horizontally unbounded so dragging does not hit a
hard wall; the zoom handler normalizes the stored canvas translation into the
single map span.

### zoom-to-country (centerOnIso3)
Uses circular-arc seam fix: if raw spanX > WIDTH/2, shift left-half centroids by +WIDTH before computing weighted centroid and span. The resulting camera position is normalized by the zoom handler.

### Culling
`culledFeatures`, `culledPoints`, `visibleArmyBase`, `visibleArmyPathLines`, `collectProvincesInBox` all use `xInWrappedRange` / `xRangeWrappedIntersects`.

### Liberation overlay
`csx` is wrapped via `wrapCssX(rawCsx, WIDTH*d3K*cssScale, containerW)` so
screen overlays stay on the nearest position of the single rendered map.

**Why:** Rendering repeated maps made only the first map carry the full labels and
caused unlabeled duplicate maps. Wrapping the camera instead preserves the
transition while keeping one coherent map and label layer.
