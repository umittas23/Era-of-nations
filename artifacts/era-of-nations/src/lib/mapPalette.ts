// ── Grand-strategy matte palette ────────────────────────────────────────────
// Shared color/geometry constants for the map's non-country layers (sea,
// lakes, rivers, borders). Deliberately muted — no pure/neon hues — to read
// as an aged parchment atlas rather than a flat political map.

/** Sea & ocean fill — deep petrol-blue gradient with subtle depth. */
export const SEA_COLOR_TOP    = "#1c3347";  // shallow/polar — slightly lighter
export const SEA_COLOR_MID    = "#112234";  // mid-ocean
export const SEA_COLOR_BOTTOM = "#080f18";  // deep/equatorial dark

/** Inland lakes and enclosed seas share the same ocean gradient. */
export const LAKE_STROKE = "rgba(6, 12, 22, 0.50)";

/** Graticule (lat/lon grid) — faint nautical-chart lines, fade in at low zoom. */
export const GRATICULE_COLOR = "rgba(100, 150, 185, 0.13)";

/** Country borders — near-black with a stronger luminous edge.
 *  Rendered in two passes: wide faded shadow + thin crisp line. */
export const COUNTRY_BORDER_COLOR       = "#000000";
export const COUNTRY_BORDER_GLOW_COLOR  = "rgba(0, 0, 0, 0.88)";

/** Province borders — bright outline on top of any country fill.
 *  Pass 1: thick warm-white line. Pass 2: thin dark core for crispness. */
export const PROVINCE_BORDER_COLOR      = "rgba(255, 248, 210, 0.97)";
export const PROVINCE_BORDER_HI_COLOR   = "rgba(0, 0, 0, 0.95)";

/** Sea zone borders — not drawn (transparent). */
export const SEA_ZONE_BORDER_COLOR = "rgba(0, 0, 0, 0)";

/** River stroke colours — layered steel-blue for an atlas-like water effect. */
export const RIVER_COLOR_SHADOW = "rgba(8, 28, 48, 0.82)";
export const RIVER_COLOR_MAJOR = "rgba(88, 158, 211, 0.96)";
export const RIVER_COLOR_MINOR = "rgba(65, 126, 178, 0.86)";
export const CANAL_COLOR_SHADOW = "rgba(5, 24, 42, 0.94)";
export const CANAL_COLOR = "rgba(106, 201, 231, 0.98)";

/** Screen-pixel stroke widths (world units / d3K at draw time). */
export const STROKE_WIDTH = {
  countryBorder:      3.4,   // crisp pass — clearly separates neighbouring countries
  countryBorderGlow:  8.5,   // high-contrast outer keyline for every zoom level
  provinceBorder:     3.2,   // thick warm-white outer line (pass 1) — sharper/bolder
  provinceBorderHi:   1.1,   // thin dark core on top (pass 2) — crisp edge
  riverMajorGlow:     4.2,   // dark outer keyline
  riverMinorGlow:     2.3,
  riverMajor:         2.35,  // bright inner water line
  riverMinor:         1.15,
  suezCanalGlow:      7.2,
  suezCanal:          3.1,
  lakeBorder:         0.45,
  coastline:          1.2,
} as const;
