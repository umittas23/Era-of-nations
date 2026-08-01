---
name: World Wrap Architecture
description: Infinite horizontal map scrolling in GameMap.tsx — implementation details and pitfalls
---

## Rule
The map renders the visible world plus at most one adjacent copy. Horizontal
dragging remains unbounded, and the renderer caps the repeated copies at two so
country/province labels and gameplay overlays never produce a third map.

## Implementation (GameMap.tsx)

### Helpers
- `xInWrappedRange(px, x0, x1)` — is world-x inside viewport on any copy?
- `xRangeWrappedIntersects(bx0, bx1, x0, x1)` — does a feature bbox intersect viewport on any copy?
- `visibleWrapOffsets(...)` — selects visible consecutive offsets, capped at two
- `wrapCssX(csx, period, containerW)` — nearest-copy CSS x for overlays

### drawBase and drawDynamic
Both retain their existing loops for shared drawing code, and use the same
maximum-two offset list. No third duplicate world copy is painted.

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
hard wall; the renderer selects no more than two adjacent copies for the
current viewport.

### zoom-to-country (centerOnIso3)
Uses circular-arc seam fix: if raw spanX > WIDTH/2, shift left-half centroids by +WIDTH before computing weighted centroid and span. The resulting camera position is normalized by the zoom handler.

### Culling
`culledFeatures`, `culledPoints`, `visibleArmyBase`, `visibleArmyPathLines`, `collectProvincesInBox` all use `xInWrappedRange` / `xRangeWrappedIntersects`.

### Liberation overlay
`csx` is wrapped via `wrapCssX(rawCsx, WIDTH*d3K*cssScale, containerW)` so
screen overlays stay on the nearest position of the single rendered map.

**Why:** Rendering an unbounded row of repeated maps caused clutter and
unlabeled duplicates. A capped adjacent copy preserves the date-line transition
while keeping the map and label layers coherent.
