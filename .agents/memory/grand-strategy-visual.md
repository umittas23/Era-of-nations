---
name: Grand Strategy Map Visual System
description: Canvas rendering pipeline for professional HOI4-style map visuals — palette, terrain, borders, labels
---

## Rule
The map visual system is complete infrastructure. Most "missing features" (real borders, zoom, labels, culling) already exist. New visual requests should target mapPalette.ts constants + drawBase enhancements.

## Architecture
Three stacked canvases in `GameMap.tsx`:
- `baseCanvasRef` — static: redrawn on zoom/pan/state change. Contains terrain, ocean, country fills, province shade, borders, lakes/rivers, vignette.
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
11. Country borders — two-pass: wide glow + crisp dark line
12. Coastline
13. Vignette

## Key constants (src/lib/mapPalette.ts)
- `SEA_COLOR_TOP/MID/BOTTOM` — deep petrol-blue gradient
- `GRATICULE_COLOR` — faint nautical lines
- `COUNTRY_BORDER_COLOR` + `COUNTRY_BORDER_GLOW_COLOR` — two-pass
- `PROVINCE_BORDER_COLOR` + `PROVINCE_BORDER_HI_COLOR` — two-pass bevel
- `STROKE_WIDTH.countryBorderGlow` — wide faded pass width

Country borders should remain visibly stronger than province borders at world
zoom: use a black high-opacity keyline and black outer pass.
**Why:** Warm or light border colours became indistinguishable from province
lines and neighbouring land fills in the country-selection/world view.
**How to apply:** Adjust `COUNTRY_BORDER_*` and `STROKE_WIDTH.countryBorder*`
before changing province border rendering or hiding country borders at low zoom.

Country borders should be rendered from an explicit list of TopoJSON arcs whose
full geometry membership contains more than one country; do not rely on a
`topojson.mesh` first/last-geometry filter or a synthetic merged-country mesh.
**Why:** Multi-province junctions and merged TopoJSON geometries caused some
international borders to be dropped or appear half-drawn.
**How to apply:** Collect every geometry's normalized country membership per arc,
then convert all arcs with multiple countries into the border path.

The visible country outline should follow the detailed admin1 province shapes:
collect every admin1 arc's complete country membership and draw arcs shared by
different countries. Do not replace it with the simplified admin0 outline.
**Why:** The requested map style follows real province contours, while admin0
outlines look too simplified and lose the desired shape detail.
**How to apply:** Keep admin1 for both province fills/picking and the shaped
country-boundary path; reserve admin0 geometry for reference only.

Admin1 interior rings can render as stray blue holes inside country fills.
**Why:** The ocean mask uses the land path with even-odd fill, while actual
inland lakes/rivers are drawn from dedicated water data.
**How to apply:** Strip interior rings from display province geometries and keep
the dedicated lakes/rivers layers for intentional inland water.

The ocean mask must stay in the same admin1 coordinate space as the visible
province fills.
**Why:** Replacing it with admin0 country geometry creates coastline slivers
that expose the terrain layer as white wedges behind countries.
**How to apply:** Use the cleaned, concatenated admin1 land paths for both the
visible fills and the even-odd ocean mask; do not mix admin0 into that mask.

For the map's world-view water layer, only major named lakes should be rendered;
the ocean mask must use cleaned province paths without country-level unioning.
**Why:** Minor lake fragments read as stray ocean-coloured holes, while merging
raw province geometries can make entire provinces appear as water.
**How to apply:** Filter lake data to named major features, keep rivers separate,
and build fullLandPath from the same cleaned province paths used for fills.

Country interiors use a separate solid mask built per country from admin1
exterior rings.
**Why:** Concatenated province paths can expose their interior rings to the
evenodd ocean mask, making holes inside otherwise land provinces look like sea.
**How to apply:** Strip raw admin1 interior rings before country-level mask
unioning; use this mask only for ocean exclusion, not visible province fills.

Country borders combine admin1 shared-country land arcs with the admin0
exterior coastline mesh.
**Why:** The map needs both international land borders and sea-facing country
boundaries, while inland water fragments must not become boundary lines.
**How to apply:** Use admin1 only for arcs shared by different countries and use
admin0 only for the visible coastline stroke; keep both out of fills/masks.

Country coastlines must use the cleaned admin1 exterior mesh, not admin0.
**Why:** Admin0 coastlines can be simplified into visibly straight segments,
while admin1 follows the province geometry the user expects.
**How to apply:** Strip admin1 interior rings, mesh its exterior arcs with
`a === b`, and combine that path with cross-country shared land arcs.

Admin1 coastline candidates must be checked against admin0 land on both sides.
**Why:** An admin1 exterior ring can represent a small inland water fragment;
rendering every exterior arc adds a false border inside the country.
**How to apply:** Keep an exterior arc only when offset samples on its two sides
have different admin0 containment (land versus sea); retain admin1 arc geometry.

## landRelief flag
`graphicsFlags()` in graphicsSettings.tsx: enabled for quality !== "low" (medium + high). Uses `ctx.globalCompositeOperation = "multiply"` over the terrain texture — cheap in canvas renderer.

## Per-province shade variation
FNV-1a hash of province ID → ±12% brightness via white/black rgba overlay. Guards: `isSeaZone(pid)` skipped, amplitude = `min(0.12, (d3K - 1.5) * 0.025)`. Cached via `getP2D`.

**Why:** Flat solid fills look like an SVG political map. Per-province variation gives the natural atlas depth of HOI4/Victoria 3 without terrain data per province.
