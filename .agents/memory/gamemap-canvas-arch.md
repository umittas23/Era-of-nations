---
name: GameMap Canvas Architecture
description: Three-canvas layered architecture replacing SVG in artifacts/era-of-nations/src/components/GameMap.tsx
---

## The rule
GameMap uses three stacked canvases: baseCanvas (static, redrawn on zoom/ownership change),
dynamicCanvas (rAF loop, pointer-events:none), pickingCanvas (hidden 1000×500 world-space
color-ID buffer for O(1) hover detection).

**Why:** SVG province paths were being redrawn on every mouse move, making hover expensive at
30+ provinces. Canvas layers decouple static rendering from dynamic overlays.

## How to apply
- d3-zoom attaches to the outer `containerRef` div; zoom events call `drawBase()` imperatively
  (no React setState round-trip) for immediate visual response.
- Canvas world→physical pixel transform: `ctx.setTransform(d3K*cssScale*dpr, 0, 0, d3K*cssScale*dpr, (d3X+letterboxX)*dpr, (d3Y+letterboxY)*dpr)` where d3X/d3Y are CSS-px from d3-zoom.
- Coordinate math: `cssX = d3X + letterboxX + worldX * d3K * cssScale` (d3X in CSS px space).
- Army token world size = 52/d3K × 30/d3K → constant CSS size = 52*cssScale × 30*cssScale.
- Path2D objects cached in a ref Map keyed by path string key; getP2D(key, d) for lazy creation.
- `drawSnapshotRef.current` is updated in the render body each frame so canvas drawing functions
  always see the latest React state without closure staleness.
- All data pipeline (merge map, features, centroids, army positions) stays identical to SVG version.
