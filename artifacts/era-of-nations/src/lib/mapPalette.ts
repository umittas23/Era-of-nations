// ── Grand-strategy matte palette ────────────────────────────────────────────
// Shared color/geometry constants for the map's non-country layers (sea,
// lakes, rivers, borders). Deliberately muted — no pure/neon hues — to read
// as an aged parchment atlas rather than a flat political map.

/** Sea & ocean fill — matte, aged petrol-blue, anchored on the requested
 *  "parşömen laciverti" #15283c tone (the gradient's middle stop) with a
 *  touch of highlight/depth toward the top/bottom so it doesn't read flat. */
export const SEA_COLOR_TOP = "#1e3448";
export const SEA_COLOR_MID = "#15283c";
export const SEA_COLOR_BOTTOM = "#0a141d";

/** Inland lakes and enclosed seas (Van Gölü, Tuz Gölü, Karadeniz, Akdeniz…)
 *  are literally rendered with the same gradient fill/stroke as the ocean
 *  (see `ocean-grad`/`water-grad` in GameMap.tsx) — they ARE water, so they
 *  must read as exactly the same matte petrol-blue as the sea. */
export const LAKE_STROKE = "rgba(8, 14, 24, 0.55)";

/** Thin, semi-transparent shoreline glow used for the breathing
 *  wave-on-coast pulse (coastlines + lake/inland-sea edges only). */

/** Country borders — dark anthracite, clearly the strongest line on the map. */
export const COUNTRY_BORDER_COLOR = "#1a1a1a";

/** Province borders — visible dark line at all zoom levels, clearly demarcating each province. */
export const PROVINCE_BORDER_COLOR = "rgba(15, 15, 25, 0.82)";

/** Sea zone borders — subtle nautical-chart style lines between sea zone polygons.
 *  Lighter than province borders so they read as maritime markings, not land borders. */
export const SEA_ZONE_BORDER_COLOR = "rgba(0, 0, 0, 0)";

/** River stroke colours — distinct from the dark border lines so rivers never
 *  read as province/country edges. Major = brighter steel-blue, minor = muted. */
export const RIVER_COLOR_MAJOR = "rgba(72, 130, 185, 0.88)";
export const RIVER_COLOR_MINOR = "rgba(55, 105, 155, 0.70)";

/** Screen-pixel stroke widths. Province borders are now deliberately bolder so
 *  every province edge is legible even at low zoom; country borders stay the
 *  thickest line to preserve the visual hierarchy. */
export const STROKE_WIDTH = {
  countryBorder: 1.4,
  provinceBorder: 0.72,
  riverMajor: 1.4,
  riverMinor: 0.75,
  lakeBorder: 0.45,
  coastline: 0.9,
} as const;
