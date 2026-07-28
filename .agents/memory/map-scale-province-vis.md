---
name: Map Scale & Province Visibility
description: World canvas is 3000×1500 (3× base); all zoom thresholds scale accordingly; province auto-merge is fully disabled.
---

## Rule
WIDTH=3000, HEIGHT=1500. scaleExtent=[0.34, 600]. All zoom-dependent constants are ×3 versus the old 1000×500 base.

## Key constants (GameMap.tsx)
- SOLID_ZOOM=4.0 — province borders hidden below this; country-only view at world zoom
- PROV_LBL_ZOOM=15.0
- COUNTRY_MIN_AREA=1620, PROV_MIN_AREA=1350 (×9, area scales quadratically)
- River fades: major 3.9–7.2, minor 8.4–13.8
- Lake fades: major 0–1.8, minor 4.8–9.0
- In-code checks: d3K≥1.5→4.5, d3K≥2.0→6.0, d3K≥2.5→7.5, d3K≥3→9, d3K≥4→12
- centerOnIso3 targetK: `WIDTH*0.40/(span+90)`, min=7.5, max=36

## Province merge — fully disabled
- OVERLOAD_THRESHOLD=9999 (no country gets merged down)
- SMALL_COUNTRY_AREA_THRESH=0, SMALL_COUNTRY_MAX_PROVS=9999 (small countries keep all provinces)
- All 4594 Natural Earth admin1 features render as individual provinces
- FORCED_MERGES_VERSION="v7-3x" (cache key; bump when any merge constant changes)

**Why:** User wanted all real-world admin1 provinces visible for every country (incl. small Balkan states like Slovenia/Macedonia), and the map to feel large like HOI4 — provinces visible only when zoomed in, country-level overview when far away.

**How to apply:** If adding new zoom-dependent thresholds, multiply the "natural" value by 3 to match the 3× world scale. If reverting scale, revert all constants together and bump FORCED_MERGES_VERSION.
