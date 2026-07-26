---
name: Percentage-height children inside flex-1 wrappers can silently collapse to 0
description: A canvas/map container using width/height 100% went to 0 height inside a flex-1 chain, producing a black screen with no console error.
---

A div styled with `height: "100%"` (inline style) as a direct child of a
`flex-1` flex item did not reliably resolve to the parent's actual
`clientHeight` in this project's layout (Game.tsx's `flex-1 relative
overflow-hidden` wrapper) — `clientWidth` resolved fine via `width: 100%`,
but `clientHeight` measured 0, even though the parent's own `clientHeight`
was a definite non-zero value. This is a known class of flexbox
percentage-height-resolution quirk: a flex item's height coming purely from
flex-grow is not always treated as "definite" for percentage children to
resolve against, depending on flex-basis and layout pass ordering.

**Why:** The bug was invisible — no exception, no console error. Canvas
elements silently kept the browser's default 300×150 size, all draw
coordinates were computed against a 0-height viewport, so nothing meaningful
painted and only the canvas's manually-drawn dark/near-black background fill
showed — reading to the user exactly like "the whole screen turned pitch
black". It only reproduced in one route (nested inside a `flex-1` chain) and
not in a sibling route that happened to carry an explicit `min-h-[...]`
fallback class alongside the same `height: 100%`, which is why it looked
route-specific rather than a general layout bug.

**How to apply:** Prefer `position: absolute; inset: 0` (filling the nearest
`position: relative` ancestor) over `width/height: 100%` for a child that
must fill a flex-grow (`flex-1`) area — absolute-inset-fill does not depend
on percentage-height resolution and is robust regardless of how the
ancestor's size was established. When a rendering surface (canvas/map/video)
appears fully black or blank with zero console errors, check actual
`clientWidth`/`clientHeight` of the render container directly (via a
temporary debug log) before assuming a data/shader/draw-logic bug — a
collapsed 0-height container is a common, silent root cause.
