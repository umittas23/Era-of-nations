---
name: Map Scale & Province Visibility
description: World canvas is 6000×3000 (6× base); all zoom thresholds scale accordingly; province auto-merge is fully disabled.
---

## Rule
WIDTH=6000, HEIGHT=3000. Viewport uses cover scale (`max(width/WIDTH, height/HEIGHT)`) with `scaleExtent` starting at 1.0. All zoom-dependent constants are ×6 versus the old 1000×500 base (×2 vs previous 3000×1500 step).

## Key constants (GameMap.tsx)
- Province borders and labels use one shared `SOLID_ZOOM=15` threshold for every country
- Army and naval unit tokens use `UNIT_ZOOM=5`, independently of province visibility
- The last complete map frame, including province borders, is bitmap-transformed during zoom gestures; one exact redraw runs after settling
- CNT_LBL_MIN_ZOOM=0.2 — nothing rendered below this
- COUNTRY_MIN_AREA=60, PROV_MIN_AREA=150 (these are invariant across coordinate-system changes due to the area×k² filter)
- River fades: major 0.65–1.2, minor 1.4–2.3
- Lake fades: major 0–0.3, minor 0.8–1.5
- Centroid overrides formula: x=(lon+180)/360*6000, y=(90-lat)/180*3000

## Province merge — fully disabled
- OVERLOAD_THRESHOLD=9999 (no country gets merged down)
- SMALL_COUNTRY_AREA_THRESH=0, SMALL_COUNTRY_MAX_PROVS=9999 (small countries keep all provinces)
- All 4594 Natural Earth admin1 features render as individual provinces
- FORCED_MERGES_VERSION="v7-3x" (cache key; bump when any merge constant changes)

**Why:** User wanted all real-world admin1 provinces visible for every country (incl. small Balkan states like Slovenia/Macedonia), and the map to feel large like HOI4 — provinces visible only when zoomed in, country-level overview when far away. Map doubled again (3000→6000) so provinces appear physically larger.

**How to apply:** If adding new zoom-dependent thresholds (k values), they should match the 6000×3000 space — i.e. the same physical zoom level corresponds to k values that are ×6 the natural value on a 1000×500 base. If centroid overrides are needed: x=(lon+180)/360*6000, y=(90-lat)/180*3000. If reverting scale, revert all constants together and bump FORCED_MERGES_VERSION.

## Viewport framing
- Use the same cover-scale calculation in rendering, screen-to-world conversion, wrap periods, and hit testing.
- Keep vertical camera translation constrained to the covered map bounds; horizontal translation remains unbounded for world wrap.
- Do not stroke the outer sphere path: its vertical edges appear as unwanted seam lines between wrapped copies.
- Fill the projected world rectangle for ocean continuity; use the land path only as a clip for terrain texture.
- Omit the antimeridian lines from the graticule because they become visible seams at wrapped-copy boundaries.
