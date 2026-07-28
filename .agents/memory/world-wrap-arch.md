---
name: World Wrap Architecture
description: Infinite horizontal map scrolling in GameMap.tsx — implementation details and pitfalls
---

## Rule
The map world (1000×500 world units) repeats infinitely on the x axis. The camera's d3X is unbounded. All rendering, hit-testing, and culling must be wrap-aware.

## Implementation (GameMap.tsx)

### Helpers (near line 663)
- `xInWrappedRange(px, x0, x1)` — is world-x inside viewport on any copy?
- `xRangeWrappedIntersects(bx0, bx1, x0, x1)` — does a feature bbox intersect viewport on any copy?
- `visibleWrapOffsets(d3X, d3K, cssScale, letterboxX, containerW)` — integer copy offsets to render
- `wrapCssX(csx, period, containerW)` — nearest-copy CSS x for overlays

### drawBase and drawDynamic
Both use `for (const wOff of wrapOffs)` with per-copy `ctx.setTransform(... d3X + wOff*WIDTH*d3K*cssScale ...)`.

**Critical:** The army-simulation block (lastDrawTimeRef, armyDisplayRef, armyRenderDataRef) is inside a `if (wOff === dynWrapOffs[0])` guard — runs exactly once per frame, not once per world copy.

### Hit-testing (army click/context-menu/box-select)
`armyHitBoundsRef` stores the LAST-rendered copy's csx per army (later copies overwrite earlier). This is intentional — the hit tests use wrap-aware dx:
```
const dx = e.clientX - screenCx;
const wrappedDx = dx - Math.round(dx / period) * period;
```
where `period = WIDTH * d3K * cssScale`. This maps the click to whichever copy is nearest.

### screenToWorld
Normalises worldX: `((raw % WIDTH) + WIDTH) % WIDTH` — always returns [0, WIDTH).

### translateExtent
Both the initial zoom setup AND the zoom-to-country restore call use `[[-Infinity, 0], [Infinity, HEIGHT]]` (x unbounded, y clamped).

### zoom-to-country (centerOnIso3)
Uses circular-arc seam fix: if raw spanX > WIDTH/2, shift left-half centroids by +WIDTH before computing weighted centroid and span. Camera can target cx > WIDTH.

### Culling
`culledFeatures`, `culledPoints`, `visibleArmyBase`, `visibleArmyPathLines`, `collectProvincesInBox` all use `xInWrappedRange` / `xRangeWrappedIntersects`.

### Liberation overlay
`csx` is wrapped via `wrapCssX(rawCsx, WIDTH*d3K*cssScale, containerW)` — shows on the nearest visible copy.

**Why:** d3-zoom's translateExtent with x=0..WIDTH creates a hard wall. Removing the x clamp lets the camera drift freely; rendering copies fill the gaps visually.
