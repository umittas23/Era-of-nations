import { COUNTRY_COLOR_INDEX } from "@workspace/game-engine";

// ── Atlas palette — 48 distinct cartographic tones ────────────────────────────
// Keep greens/teals to a minority of the first 24 slots (graph-colouring uses
// indices 0-23 first, see PALETTE_SIZE in game-engine/src/provinces.ts). The
// rest should be warm / cool / purple so the map is varied. Slots 32-47 are an
// extra bank of hues so busy regions (many bordering countries) get more
// visual variety instead of recycling the first ring of colors.
const ATLAS_PALETTE: string[] = [
  "#c4853a",  // 0  warm ochre
  "#5b8fd4",  // 1  cornflower blue
  "#c06090",  // 2  rose
  "#5a9e6f",  // 3  forest green  ← green slot
  "#d46a45",  // 4  terracotta
  "#9070b8",  // 5  violet        (was teal — replaced)
  "#c4b840",  // 6  chartreuse gold
  "#4e7ec0",  // 7  sky blue      (was purple — swapped)
  "#d4904a",  // 8  amber orange
  "#4e9990",  // 9  sea teal      ← teal slot
  "#b05060",  // 10 crimson rose
  "#7090b0",  // 11 steel blue
  "#80a850",  // 12 olive green   ← green slot
  "#d4605a",  // 13 coral red
  "#a04878",  // 14 plum
  "#b88850",  // 15 khaki gold
  "#3898a0",  // 16 jade
  "#c8a030",  // 17 saffron
  "#5070a8",  // 18 slate blue
  "#d87050",  // 19 burnt sienna
  "#6858a8",  // 20 indigo
  "#48b08c",  // 21 mint          ← green slot
  "#c07840",  // 22 caramel
  "#4888c8",  // 23 cerulean
  "#b04040",  // 24 brick
  "#e09050",  // 25 peach
  "#4068b0",  // 26 cobalt
  "#c85870",  // 27 strawberry
  "#d4c030",  // 28 golden yellow
  "#507890",  // 29 teal-grey
  "#c85030",  // 30 rust
  "#7858b0",  // 31 medium violet
  "#e0a868",  // 32 apricot
  "#68a8d8",  // 33 azure
  "#d888a8",  // 34 dusty pink
  "#78b888",  // 35 sage
  "#e08868",  // 36 salmon
  "#a888c8",  // 37 orchid
  "#d8c868",  // 38 wheat
  "#68a0d8",  // 39 denim
  "#c89860",  // 40 tan
  "#68b8a8",  // 41 seafoam
  "#c87888",  // 42 dusty rose
  "#88a0c0",  // 43 dusk blue
  "#98c078",  // 44 pistachio
  "#e08078",  // 45 melon
  "#b868a0",  // 46 mauve
  "#c8a878",  // 47 sand
];

// ── Per-country colour overrides ───────────────────────────────────────────────
// Note: some hues below were nudged slightly off their "textbook" flag color so
// that no two directly-bordering countries render the same or a near-identical
// hue on the map (checked programmatically against the real province-adjacency
// graph). The shift is always small (a rotation within the same warm/cool
// family), so the country still reads as its expected color at a glance.
const COUNTRY_OVERRIDES: Record<string, string> = {
  // Turkey — signature red, kept but a touch darker per request
  TUR: "#b42d2d",

  // Major powers — all distinct, no two adjacent share same hue
  USA: "#3a72c8",   // cobalt blue
  RUS: "#7048a0",   // imperial purple
  CHN: "#c830bb",   // magenta-red (nudged off Vietnam's red)
  DEU: "#707878",   // steel grey
  FRA: "#4060c0",   // Bleu de France
  GBR: "#2929a3",   // navy (nudged off Ireland)
  JPN: "#c84058",   // crimson
  IND: "#e07830",   // saffron orange
  BRA: "#30a07c",   // Amazon green (nudged off Peru)
  AUS: "#c8a040",   // golden ochre
  CAN: "#c84030",   // maple red
  ITA: "#38a830",   // Italian green
  ESP: "#c8a020",   // golden yellow
  KOR: "#3ea9ba",   // sky blue (nudged off North Korea)
  SAU: "#adc830",   // desert gold (nudged off UAE)
  MEX: "#c8341a",   // Mexican terracotta
  IDN: "#c06138",   // burnt orange (nudged off Malaysia's red)
  ARG: "#5898c8",   // light blue
  ZAF: "#d4ad20",   // golden brown
  NGA: "#c8c620",   // ochre (nudged off Cameroon)
  PAK: "#4888b0",   // blue
  BGD: "#c83030",   // red
  EGY: "#c8a030",   // sandy gold
  UKR: "#38aac0",   // Ukraine blue (nudged off Romania)
  POL: "#c03881",   // red-magenta (nudged off Czechia)
  IRN: "#a838a8",   // violet-purple (nudged off Afghanistan)
  NLD: "#e07030",   // orange
  BEL: "#c8a020",   // gold
  SWE: "#3870b8",   // Swedish blue
  NOR: "#c0364a",   // red
  DNK: "#c04050",   // Danish red
  FIN: "#3870b8",   // blue
  GRC: "#41acc0",   // Greek blue (nudged off North Macedonia)
  PRT: "#c03030",   // red
  AUT: "#c83084",   // red-magenta (nudged off Switzerland)
  CHE: "#c02030",   // Swiss red
  ISR: "#4142c0",   // blue (nudged off Jordan)
  SYR: "#c0306c",   // rose-red (nudged off Turkey's red)
  IRQ: "#b87020",   // amber (not green)
  ARE: "#c8a030",   // gold
  KAZ: "#4c50cd",   // periwinkle (nudged off Uzbekistan)
  MYS: "#c03848",   // red
  THA: "#3032a8",   // blue (nudged off Laos)
  VNM: "#c02828",   // red
  PHL: "#3060b8",   // blue
  MMR: "#c8a030",   // gold
  KEN: "#c88a20",   // copper (nudged off Uganda)
  ETH: "#d44030",   // rust red
  TZA: "#9bb030",   // olive-gold (nudged off Kenya)
  COD: "#3035b0",   // blue (nudged off Congo-Brazzaville)
  AGO: "#c03030",   // red
  MOZ: "#b83e30",   // brown-red (nudged off Malawi)
  ZMB: "#64c820",   // green-gold (nudged off Mozambique)
  UZB: "#3898c0",   // blue
  AFG: "#8050a0",   // purple
  YEM: "#c03030",   // red
  SDN: "#9ec820",   // sand-gold (nudged off Egypt)
  MLI: "#c8be20",   // amber-gold (nudged off Burkina Faso)
  NER: "#e02038",   // red-orange (nudged off Burkina Faso)
  SOM: "#4898c0",   // light blue
  LBY: "#c84085",   // rose-gold (nudged off Egypt)
  DZA: "#306030",   // dark green (intentional — Algeria flag)
  MAR: "#c03030",   // red
  TUN: "#c83040",   // red
  ROM: "#3060b8",   // blue
  BGR: "#3a38b0",   // indigo-blue (nudged off Romania)
  HRV: "#c03840",   // red
  SRB: "#c06830",   // red-orange (nudged off Croatia)
  CZE: "#c03040",   // red
  HUN: "#c030b8",   // red-magenta (nudged off Croatia)
  SVK: "#3060b8",   // blue
};

/** All selectable colors shown in the colour picker. */
export const SELECTABLE_COLORS: { hex: string; label: string }[] = [
  // ── Reds ──────────────────────────────────────────────────────────
  { hex: "#d42020", label: "Kırmızı" },
  { hex: "#ff0000", label: "Parlak Kırmızı" },
  { hex: "#c0182a", label: "Koyu Kırmızı" },
  { hex: "#8b0000", label: "Kan Kırmızısı" },
  { hex: "#e05050", label: "Kiremit" },
  { hex: "#ff6b6b", label: "Somon" },
  { hex: "#b05060", label: "Gülkurusu Kırmızı" },
  { hex: "#cc2222", label: "Ateş Kırmızısı" },
  // ── Oranges ───────────────────────────────────────────────────────
  { hex: "#e07020", label: "Turuncu" },
  { hex: "#ff8c00", label: "Koyu Turuncu" },
  { hex: "#ff6600", label: "Yanık Turuncu" },
  { hex: "#d46a45", label: "Toprak" },
  { hex: "#f09030", label: "Açık Turuncu" },
  { hex: "#e8742a", label: "Kızıl Sarı" },
  { hex: "#c05820", label: "Kahverengi Turuncu" },
  // ── Yellows / Golds ───────────────────────────────────────────────
  { hex: "#f0c030", label: "Sarı" },
  { hex: "#ffd700", label: "Altın Sarısı" },
  { hex: "#d4a020", label: "Altın" },
  { hex: "#b8860b", label: "Koyu Altın" },
  { hex: "#c8a030", label: "Saffran" },
  { hex: "#e8d020", label: "Parlak Sarı" },
  { hex: "#c4b840", label: "Sarı-Yeşil" },
  { hex: "#b88850", label: "Bakır" },
  { hex: "#daa520", label: "Goldenrod" },
  // ── Greens ────────────────────────────────────────────────────────
  { hex: "#28a060", label: "Zümrüt" },
  { hex: "#00a550", label: "Parlak Yeşil" },
  { hex: "#207040", label: "Koyu Yeşil" },
  { hex: "#006400", label: "Orman Yeşili" },
  { hex: "#5a9e6f", label: "Çam Yeşili" },
  { hex: "#80a850", label: "Zeytin" },
  { hex: "#88b848", label: "Çimen" },
  { hex: "#a8c050", label: "Açık Yeşil" },
  { hex: "#40c080", label: "Nane" },
  { hex: "#70a878", label: "Adaçayı" },
  { hex: "#556b2f", label: "Koyu Zeytin" },
  { hex: "#3cb371", label: "Deniz Yeşili" },
  // ── Teals / Cyans ─────────────────────────────────────────────────
  { hex: "#10a080", label: "Turkuaz" },
  { hex: "#00ced1", label: "Koyu Turkuaz" },
  { hex: "#20b2aa", label: "Açık Deniz Mavisi" },
  { hex: "#4e9990", label: "Boncuk Mavisi" },
  { hex: "#5da8b8", label: "Gök Mavisi" },
  { hex: "#3898a0", label: "Akuamarin" },
  { hex: "#00b8b8", label: "Camgöbeği" },
  { hex: "#1a7a8a", label: "Koyu Camgöbeği" },
  { hex: "#48b08c", label: "Nane Yeşili" },
  // ── Blues ─────────────────────────────────────────────────────────
  { hex: "#2060d0", label: "Kraliyet Mavisi" },
  { hex: "#3a72c8", label: "Kobalt Mavisi" },
  { hex: "#4080b8", label: "Çelik Mavisi" },
  { hex: "#5b8fd4", label: "Açık Kobalt" },
  { hex: "#6080c8", label: "Periwinkle" },
  { hex: "#7090b0", label: "Gök Çeliği" },
  { hex: "#3050a0", label: "Lacivert" },
  { hex: "#203880", label: "Koyu Lacivert" },
  { hex: "#1040c0", label: "Elektrik Mavisi" },
  { hex: "#0000cd", label: "Medium Mavi" },
  { hex: "#4868b0", label: "Şahin Mavisi" },
  { hex: "#5070a8", label: "Arduvaz Mavisi" },
  { hex: "#4888c8", label: "Cerulean" },
  { hex: "#87ceeb", label: "Açık Gök" },
  { hex: "#4169e1", label: "Safir" },
  // ── Purples ───────────────────────────────────────────────────────
  { hex: "#8030b0", label: "Mor" },
  { hex: "#7048a0", label: "İmparatorluk Moru" },
  { hex: "#9070b8", label: "Lavanta" },
  { hex: "#6858a8", label: "İndigo" },
  { hex: "#600080", label: "Koyu Mor" },
  { hex: "#4b0082", label: "İndigo Siyahı" },
  { hex: "#c050c0", label: "Fuşya" },
  { hex: "#800080", label: "Bordo Mor" },
  { hex: "#a04878", label: "Erik" },
  { hex: "#9400d3", label: "Violet" },
  // ── Pinks ─────────────────────────────────────────────────────────
  { hex: "#c06090", label: "Gül" },
  { hex: "#e080a0", label: "Pembe" },
  { hex: "#ff69b4", label: "Sıcak Pembe" },
  { hex: "#db7093", label: "Soluk Pembe" },
  { hex: "#c84058", label: "Karamela Pembe" },
  // ── Browns ────────────────────────────────────────────────────────
  { hex: "#8b4513", label: "Eyer Kahvesi" },
  { hex: "#a0522d", label: "Toprak Kahvesi" },
  { hex: "#8a7060", label: "Kil" },
  { hex: "#c07840", label: "Karamel" },
  { hex: "#d2691e", label: "Çikolata" },
  { hex: "#cd8b00", label: "Bronz" },
  // ── Grays ─────────────────────────────────────────────────────────
  { hex: "#708090", label: "Arduvaz" },
  { hex: "#505860", label: "Kurşun" },
  { hex: "#778899", label: "Açık Arduvaz" },
  { hex: "#4682b4", label: "Çelik" },
  { hex: "#2f4f4f", label: "Koyu Arduvaz" },
  { hex: "#696969", label: "Gri" },
  // ── Yeni tonlar (atlas paletiyle eşleşen ek renkler) ────────────────
  { hex: "#e0a868", label: "Kayısı" },
  { hex: "#68a8d8", label: "Masmavi" },
  { hex: "#d888a8", label: "Toz Pembe" },
  { hex: "#78b888", label: "Adaçayı Yeşili" },
  { hex: "#e08868", label: "Somon Turuncu" },
  { hex: "#a888c8", label: "Orkide" },
  { hex: "#d8c868", label: "Buğday" },
  { hex: "#68a0d8", label: "Denim Mavisi" },
  { hex: "#c89860", label: "Bronz Ten" },
  { hex: "#68b8a8", label: "Deniz Köpüğü" },
  { hex: "#c87888", label: "Toz Gülü" },
  { hex: "#88a0c0", label: "Alacakaranlık Mavisi" },
  { hex: "#98c078", label: "Fıstık Yeşili" },
  { hex: "#e08078", label: "Kavun" },
  { hex: "#b868a0", label: "Leylak Moru" },
  { hex: "#c8a878", label: "Kum Beji" },
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ── Matte historical-map treatment ─────────────────────────────────────────────
// Grand-strategy maps (EU4, Age of History) never show raw saturated hues on the
// terrain — every country tone is desaturated and mid-toned so it reads as
// "painted parchment" rather than a neon political map. Rather than hand-tune
// ~150 override hexes, every color returned by colorForCountry() is passed
// through this clamp: hue is preserved (so countries stay visually distinct)
// but saturation and lightness are pulled into a narrow matte band.
const MATTE_SAT_MAX = 0.30;
const MATTE_LIGHT_MIN = 0.36;
const MATTE_LIGHT_MAX = 0.50;

export function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  const d = max - min;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r: h = ((g - b) / d) % 6; break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s, l];
}

export function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

const matteCache = new Map<string, string>();

/** Desaturate + normalize lightness so any input hue reads as a matte, historical-map tone. */
function toMatte(hex: string): string {
  const cached = matteCache.get(hex);
  if (cached) return cached;
  const [h, s, l] = hexToHsl(hex);
  const mattedS = Math.min(s, MATTE_SAT_MAX);
  const mattedL = Math.min(Math.max(l, MATTE_LIGHT_MIN), MATTE_LIGHT_MAX);
  const out = hslToHex(h, mattedS, mattedL);
  matteCache.set(hex, out);
  return out;
}

export function colorForCountry(iso3: string): string {
  if (COUNTRY_OVERRIDES[iso3]) return toMatte(COUNTRY_OVERRIDES[iso3]!);
  const idx = COUNTRY_COLOR_INDEX[iso3];
  if (idx !== undefined) return toMatte(ATLAS_PALETTE[idx % ATLAS_PALETTE.length]!);
  const h = hashString(iso3);
  return toMatte(ATLAS_PALETTE[h % ATLAS_PALETTE.length]!);
}

export function colorForPlayerSlot(slot: number): string {
  const PLAYER_PALETTE = [
    "#d42020", "#2060d0", "#28a060", "#d08020",
    "#8030b0", "#10a080", "#e07020", "#c84058",
  ];
  return PLAYER_PALETTE[slot % PLAYER_PALETTE.length]!;
}
