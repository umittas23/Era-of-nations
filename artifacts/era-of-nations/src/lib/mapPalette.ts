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

/** Country borders — dark anthracite with a subtle luminous edge.
 *  Rendered in two passes: wide faded shadow + thin crisp line. */
export const COUNTRY_BORDER_COLOR       = "#0d0d10";
export const COUNTRY_BORDER_GLOW_COLOR  = "rgba(220, 210, 185, 0.18)";

/** Province borders — clearly darker than the country fill, visible at zoom ≥ SOLID_ZOOM.
 *  Two-pass: thin dark shadow then hair-line highlight gives a subtle bevel. */
export const PROVINCE_BORDER_COLOR      = "rgba(8, 8, 16, 0.78)";
export const PROVINCE_BORDER_HI_COLOR   = "rgba(255, 245, 220, 0.09)";

/** Sea zone borders — not drawn (transparent). */
export const SEA_ZONE_BORDER_COLOR = "rgba(0, 0, 0, 0)";

/** River stroke colours — steel-blue so they never read as land borders. */
export const RIVER_COLOR_MAJOR = "rgba(68, 128, 182, 0.90)";
export const RIVER_COLOR_MINOR = "rgba(52, 102, 152, 0.72)";

/** Screen-pixel stroke widths (world units / d3K at draw time). */
export const STROKE_WIDTH = {
  countryBorder:      1.8,   // crisp pass
  countryBorderGlow:  4.5,   // soft glow pass (wider, transparent)
  provinceBorder:     0.70,
  provinceBorderHi:   0.35,  // highlight hair-line
  riverMajor:         1.4,
  riverMinor:         0.75,
  lakeBorder:         0.45,
  coastline:          1.0,
} as const;
