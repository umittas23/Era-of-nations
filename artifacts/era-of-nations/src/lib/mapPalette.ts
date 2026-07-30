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
export const COUNTRY_BORDER_COLOR       = "#05050a";
export const COUNTRY_BORDER_GLOW_COLOR  = "rgba(220, 210, 185, 0.32)";

/** Province borders — sharp dark line, clearly visible at zoom ≥ SOLID_ZOOM.
 *  Two-pass: dark shadow then bright hair-line highlight for a crisp bevel. */
export const PROVINCE_BORDER_COLOR      = "rgba(0, 0, 10, 0.96)";
export const PROVINCE_BORDER_HI_COLOR   = "rgba(255, 248, 225, 0.22)";

/** Sea zone borders — not drawn (transparent). */
export const SEA_ZONE_BORDER_COLOR = "rgba(0, 0, 0, 0)";

/** River stroke colours — steel-blue so they never read as land borders. */
export const RIVER_COLOR_MAJOR = "rgba(68, 128, 182, 0.90)";
export const RIVER_COLOR_MINOR = "rgba(52, 102, 152, 0.72)";

/** Screen-pixel stroke widths (world units / d3K at draw time). */
export const STROKE_WIDTH = {
  countryBorder:      2.4,   // crisp pass — thicker for a bold political boundary
  countryBorderGlow:  6.0,   // soft glow pass (wider, transparent)
  provinceBorder:     1.1,   // sharper province lines (was 0.70)
  provinceBorderHi:   0.55,  // highlight hair-line (was 0.35)
  riverMajor:         1.4,
  riverMinor:         0.75,
  lakeBorder:         0.45,
  coastline:          1.2,
} as const;
