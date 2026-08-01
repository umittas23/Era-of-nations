---
name: Grand Strategy Map Visual System
description: Canvas rendering pipeline for professional HOI4-style map visuals — palette, terrain, borders, labels
---

## Rule
The map visual system is complete infrastructure. Most "missing features" (real borders, zoom, labels, culling) already exist. New visual requests should target mapPalette.ts constants + drawBase enhancements.

## Architecture
Three stacked canvases in `GameMap.tsx`:
- `baseCanvasRef` — static: redrawn on zoom/pan/state change. Contains terrain, ocean, country fills, province shade, province borders, lakes/rivers, coastline, vignette.
- `dynCanvasRef` — 60fps rAF loop. Contains hover, armies, labels, liberation overlay.
- `pickingCanvasRef` — 1000×500 world-space, province ID color buffer for O(1) hover.

## drawBase rendering order
1. Background fill (#06080f)
2. **Graticule** (fades in zoom 0.8–2.0, GRATICULE_COLOR constant)
3. Terrain hillshade texture (terrain-hillshade.jpg at world 0,0,1000,500)
4. Ocean gradient (evenodd mask over sphere+fullLandPath)
5. Sea zone labels
6. Country fills — with `multiply` blend if `flags.landRelief` (enabled on medium+high)
7. **Per-province shade variation** (FNV hash, ±12% brightness, only zoom ≥ 1.5, only land provinces)
8. Occupation stripes
9. Province borders — two-pass: dark shadow + warm highlight (bevel)
10. Lakes, rivers
11. Coastline
12. Vignette

## Key constants (src/lib/mapPalette.ts)
- `SEA_COLOR_TOP/MID/BOTTOM` — deep petrol-blue gradient
- `GRATICULE_COLOR` — faint nautical lines
- `PROVINCE_BORDER_COLOR` + `PROVINCE_BORDER_HI_COLOR` — two-pass bevel
- Country boundary strokes are intentionally not rendered.

Country boundary strokes are intentionally disabled; countries are separated
visually by their distinct fills and the existing terrain treatment.
**Why:** Admin1 and admin0 boundary sources both produced unwanted internal
**How to apply:** Keep country paths for fills/masks only; reserve strokes for
province borders, rivers, lakes, and the outer coastline.

Akrotiri and Dhekelia are exceptions in the country-selection screen: their
separate province outlines must render even at world zoom so both tiny regions
remain visibly selectable.
**Why:** Their small size makes the normal close-zoom province-border threshold
hide them from the initial country-selection view.
**How to apply:** Use the dedicated special-province border path only when
`countrySelectMode` is active, without applying the normal province zoom gate.

The base map should use source admin1 land paths and source lake data without
extra interior-ring stripping, country-level mask unioning, or minor-lake
filters unless explicitly requested.
**Why:** Those cleanup passes changed inland-water appearance and caused
unexpected holes or missing lakes during the Cyprus/Hungary map work.
**How to apply:** Keep `fullLandPath` as the concatenated source province paths;
leave lakes/rivers sourced and rendered by their existing zoom opacity settings.

## landRelief flag
`graphicsFlags()` in graphicsSettings.tsx: enabled for quality !== "low" (medium + high). Uses `ctx.globalCompositeOperation = "multiply"` over the terrain texture — cheap in canvas renderer.

## Per-province shade variation
FNV-1a hash of province ID → ±12% brightness via white/black rgba overlay. Guards: `isSeaZone(pid)` skipped, amplitude = `min(0.12, (d3K - 1.5) * 0.025)`. Cached via `getP2D`.

**Why:** Flat solid fills look like an SVG political map. Per-province variation gives the natural atlas depth of HOI4/Victoria 3 without terrain data per province.
