/**
 * Static religion & sect data for every country in the game.
 * Used by:
 *  - The engine to apply initial relation bonuses between same-faith neighbors.
 *  - The frontend to display religion info in panels.
 */

export interface ReligionInfo {
  /** Main religion (e.g. "İslam", "Hristiyanlık") */
  religion: string;
  /** Denomination / sect (e.g. "Sünni", "Şii", "Katolik") */
  sect: string;
  /** Unicode emoji representing the religion */
  icon: string;
}

// ── Helper constants ──────────────────────────────────────────────────────────

const SUNNI    = (r: string = "İslam"): ReligionInfo => ({ religion: r, sect: "Sünni", icon: "☪️" });
const SHIA     = (): ReligionInfo => ({ religion: "İslam", sect: "Şii", icon: "☪️" });
const IBADI    = (): ReligionInfo => ({ religion: "İslam", sect: "İbadi", icon: "☪️" });
const CATHOLIC = (r: string = "Hristiyanlık"): ReligionInfo => ({ religion: r, sect: "Katolik", icon: "✝️" });
const PROTESTANT = (): ReligionInfo => ({ religion: "Hristiyanlık", sect: "Protestan", icon: "✝️" });
const ORTHODOX  = (): ReligionInfo => ({ religion: "Hristiyanlık", sect: "Ortodoks", icon: "☦️" });
const COPTIC    = (): ReligionInfo => ({ religion: "Hristiyanlık", sect: "Kıpti Ortodoks", icon: "☦️" });
const ETHIOPIAN_ORTHODOX = (): ReligionInfo => ({ religion: "Hristiyanlık", sect: "Etiyopya Ortodoks", icon: "☦️" });
const ANGLICAN  = (): ReligionInfo => ({ religion: "Hristiyanlık", sect: "Anglikan", icon: "✝️" });
const MIXED_CHRISTIAN = (sect: string): ReligionInfo => ({ religion: "Hristiyanlık", sect, icon: "✝️" });
const HINDU     = (): ReligionInfo => ({ religion: "Hinduizm", sect: "Hindu", icon: "🕉️" });
const THERAVADA = (): ReligionInfo => ({ religion: "Budizm", sect: "Theravada", icon: "☸️" });
const MAHAYANA  = (): ReligionInfo => ({ religion: "Budizm", sect: "Mahayana", icon: "☸️" });
const VAJRAYANA = (): ReligionInfo => ({ religion: "Budizm", sect: "Vajrayana (Tibet)", icon: "☸️" });
const JEWISH    = (): ReligionInfo => ({ religion: "Yahudilik", sect: "Yahudi", icon: "✡️" });
const SIKH      = (): ReligionInfo => ({ religion: "Sihizm", sect: "Sih", icon: "🪯" });
const SECULAR   = (label: string = "Laik / Çoğulcu"): ReligionInfo => ({ religion: "Laik", sect: label, icon: "🌐" });
const ANIMIST   = (): ReligionInfo => ({ religion: "Geleneksel / Animist", sect: "Animist", icon: "🌿" });
const SHINTO    = (): ReligionInfo => ({ religion: "Şinto / Budizm", sect: "Şinto & Budist", icon: "⛩️" });

// ── Full country → religion map ──────────────────────────────────────────────

export const COUNTRY_RELIGIONS: Record<string, ReligionInfo> = {

  // ── A ────────────────────────────────────────────────────────────────────
  AFG: SUNNI(),
  AGO: CATHOLIC(),
  ALB: SUNNI(),
  AND: CATHOLIC(),
  ARE: SUNNI(),
  ARG: CATHOLIC(),
  ARM: ORTHODOX(),
  AUS: PROTESTANT(),
  AUT: CATHOLIC(),
  AZE: SUNNI(),

  // ── B ────────────────────────────────────────────────────────────────────
  BDI: CATHOLIC(),
  BEL: CATHOLIC(),
  BEN: MIXED_CHRISTIAN("Karma (Hristiyan/İslam)"),
  BFA: SUNNI(),
  BGD: SUNNI(),
  BGR: ORTHODOX(),
  BHR: SHIA(),
  BHS: PROTESTANT(),
  BIH: SUNNI(),   // Muslim plurality; Serbs Orthodox, Croats Catholic
  BLR: ORTHODOX(),
  BLZ: CATHOLIC(),
  BOL: CATHOLIC(),
  BRA: CATHOLIC(),
  BRN: SUNNI(),
  BTN: VAJRAYANA(),
  BWA: MIXED_CHRISTIAN("Karma (Hristiyan/Geleneksel)"),

  // ── C ────────────────────────────────────────────────────────────────────
  CAF: MIXED_CHRISTIAN("Karma (Hristiyan/İslam)"),
  CAN: MIXED_CHRISTIAN("Karma (Katolik/Protestan)"),
  CHE: MIXED_CHRISTIAN("Karma (Katolik/Protestan)"),
  CHL: CATHOLIC(),
  CHN: MAHAYANA(),
  CIV: SUNNI(),
  CMR: MIXED_CHRISTIAN("Karma (Hristiyan/İslam)"),
  COD: CATHOLIC(),
  COG: CATHOLIC(),
  COL: CATHOLIC(),
  COM: SUNNI(),
  CRI: CATHOLIC(),
  CUB: CATHOLIC(),
  CYN: SUNNI(),
  CYP: ORTHODOX(),
  CZE: MIXED_CHRISTIAN("Karma (Katolik/Ateist)"),

  // ── D ────────────────────────────────────────────────────────────────────
  DEU: MIXED_CHRISTIAN("Karma (Katolik/Protestan)"),
  DJI: SUNNI(),
  DNK: PROTESTANT(),
  DOM: CATHOLIC(),
  DZA: SUNNI(),

  // ── E ────────────────────────────────────────────────────────────────────
  ECU: CATHOLIC(),
  EGY: SUNNI(),
  ERI: MIXED_CHRISTIAN("Karma (Ortodoks/İslam)"),
  ESP: CATHOLIC(),
  EST: PROTESTANT(),
  ETH: ETHIOPIAN_ORTHODOX(),

  // ── F ────────────────────────────────────────────────────────────────────
  FIN: PROTESTANT(),
  FJI: MIXED_CHRISTIAN("Karma (Hristiyan/Hindu)"),
  FLK: PROTESTANT(),
  FRA: CATHOLIC(),

  // ── G ────────────────────────────────────────────────────────────────────
  GAB: CATHOLIC(),
  GBR: ANGLICAN(),
  GEO: ORTHODOX(),
  GHA: MIXED_CHRISTIAN("Karma (Hristiyan/İslam)"),
  GIN: SUNNI(),
  GMB: SUNNI(),
  GNB: SUNNI(),
  GNQ: CATHOLIC(),
  GRC: ORTHODOX(),
  GRL: PROTESTANT(),
  GTM: CATHOLIC(),
  GUF: CATHOLIC(),
  GUY: MIXED_CHRISTIAN("Karma (Hristiyan/Hindu)"),

  // ── H ────────────────────────────────────────────────────────────────────
  HND: CATHOLIC(),
  HRV: CATHOLIC(),
  HTI: CATHOLIC(),
  HUN: CATHOLIC(),

  // ── I ────────────────────────────────────────────────────────────────────
  IDN: SUNNI(),
  IND: HINDU(),
  IRL: CATHOLIC(),
  IRN: SHIA(),
  IRQ: SHIA(),
  ISL: PROTESTANT(),
  ISR: JEWISH(),
  ITA: CATHOLIC(),

  // ── J ────────────────────────────────────────────────────────────────────
  JAM: PROTESTANT(),
  JOR: SUNNI(),
  JPN: SHINTO(),

  // ── K ────────────────────────────────────────────────────────────────────
  KAZ: SUNNI(),
  KEN: MIXED_CHRISTIAN("Karma (Hristiyan/İslam)"),
  KGZ: SUNNI(),
  KHM: THERAVADA(),
  KOR: MIXED_CHRISTIAN("Karma (Hristiyan/Budist/Laik)"),
  "CS-KM": SUNNI(),   // Kosovo
  KWT: SUNNI(),

  // ── L ────────────────────────────────────────────────────────────────────
  LAO: THERAVADA(),
  LBN: MIXED_CHRISTIAN("Karma (Marunî/Sünni/Şii)"),
  LBR: MIXED_CHRISTIAN("Karma (Hristiyan/Müslüman)"),
  LBY: SUNNI(),
  LKA: THERAVADA(),
  LSO: CATHOLIC(),
  LTU: CATHOLIC(),
  LUX: CATHOLIC(),
  LVA: MIXED_CHRISTIAN("Karma (Protestan/Katolik)"),

  // ── M ────────────────────────────────────────────────────────────────────
  MAR: SUNNI(),
  MDA: ORTHODOX(),
  MDG: MIXED_CHRISTIAN("Karma (Hristiyan/Geleneksel)"),
  MEX: CATHOLIC(),
  MKD: ORTHODOX(),
  MLI: SUNNI(),
  MLT: CATHOLIC(),
  MMR: THERAVADA(),
  MNE: ORTHODOX(),
  MNG: VAJRAYANA(),
  MOZ: CATHOLIC(),
  MRT: SUNNI(),
  MWI: MIXED_CHRISTIAN("Karma (Hristiyan/İslam)"),
  MYS: SUNNI(),

  // ── N ────────────────────────────────────────────────────────────────────
  NAM: MIXED_CHRISTIAN("Karma (Lüteran/Katolik)"),
  NCL: MIXED_CHRISTIAN("Karma (Hristiyan/Animist)"),
  NER: SUNNI(),
  NGA: MIXED_CHRISTIAN("Karma (Hristiyan/Sünni)"),
  NIC: CATHOLIC(),
  NLD: MIXED_CHRISTIAN("Karma (Protestan/Katolik)"),
  NOR: PROTESTANT(),
  NPL: HINDU(),
  NZL: PROTESTANT(),

  // ── O ────────────────────────────────────────────────────────────────────
  OMN: IBADI(),

  // ── P ────────────────────────────────────────────────────────────────────
  PAK: SUNNI(),
  PAN: CATHOLIC(),
  PER: CATHOLIC(),
  PHL: CATHOLIC(),
  PNG: MIXED_CHRISTIAN("Karma (Protestan/Katolik)"),
  POL: CATHOLIC(),
  PRK: SECULAR("Laik / Juche"),
  PRT: CATHOLIC(),
  PRY: CATHOLIC(),
  PSX: SUNNI(),   // Palestine

  // ── Q ────────────────────────────────────────────────────────────────────
  QAT: SUNNI(),

  // ── R ────────────────────────────────────────────────────────────────────
  ROU: ORTHODOX(),
  RUS: ORTHODOX(),
  RWA: CATHOLIC(),

  // ── S ────────────────────────────────────────────────────────────────────
  SAU: SUNNI(),
  SDN: SUNNI(),
  SEN: SUNNI(),
  ESH: SUNNI(),   // Western Sahara
  SLB: MIXED_CHRISTIAN("Karma (Anglican/Evangelist)"),
  SLE: MIXED_CHRISTIAN("Karma (İslam/Hristiyan)"),
  SLV: CATHOLIC(),
  SOM: SUNNI(),
  SRB: ORTHODOX(),
  SSD: MIXED_CHRISTIAN("Karma (Hristiyan/Animist)"),
  SUR: MIXED_CHRISTIAN("Karma (Hristiyan/Hindu)"),
  SVK: CATHOLIC(),
  SVN: CATHOLIC(),
  SWE: PROTESTANT(),
  SWZ: MIXED_CHRISTIAN("Karma (Zion/Hristiyan)"),
  SYR: SUNNI(),

  // ── T ────────────────────────────────────────────────────────────────────
  TCD: MIXED_CHRISTIAN("Karma (İslam/Hristiyan)"),
  TGO: MIXED_CHRISTIAN("Karma (Hristiyan/Geleneksel)"),
  THA: THERAVADA(),
  TJK: SUNNI(),
  TKM: SUNNI(),
  TLS: CATHOLIC(),
  TTO: MIXED_CHRISTIAN("Karma (Hristiyan/Hindu)"),
  TUN: SUNNI(),
  TUR: SUNNI(),
  TWN: MAHAYANA(),
  TZA: MIXED_CHRISTIAN("Karma (Hristiyan/İslam)"),

  // ── U ────────────────────────────────────────────────────────────────────
  UGA: MIXED_CHRISTIAN("Karma (Katolik/Protestan/İslam)"),
  UKR: ORTHODOX(),
  URY: SECULAR("Laik / Çoğulcu"),
  USA: PROTESTANT(),
  UZB: SUNNI(),

  // ── V ────────────────────────────────────────────────────────────────────
  VEN: CATHOLIC(),
  VNM: MAHAYANA(),
  VUT: MIXED_CHRISTIAN("Karma (Presbytarian/Katolik)"),

  // ── Y ────────────────────────────────────────────────────────────────────
  YEM: SUNNI(),   // North Sunni, South Shia minority

  // ── Z ────────────────────────────────────────────────────────────────────
  ZAF: MIXED_CHRISTIAN("Karma (Protestan/Katolik)"),
  ZMB: MIXED_CHRISTIAN("Karma (Hristiyan/Geleneksel)"),
  ZWE: MIXED_CHRISTIAN("Karma (Hristiyan/Geleneksel)"),
};

/** Returns the religion info for a country ISO3, or a neutral fallback. */
export function getReligionForCountry(iso3: string): ReligionInfo {
  return COUNTRY_RELIGIONS[iso3] ?? { religion: "Bilinmiyor", sect: "—", icon: "🌐" };
}

/** Returns the effective religion, checking a game-state override map first. */
export function getEffectiveReligion(countryReligions: Record<string, ReligionInfo> | undefined, iso3: string): ReligionInfo {
  return countryReligions?.[iso3] ?? getReligionForCountry(iso3);
}

// ── Religion change constants ─────────────────────────────────────────────────

/** Gold cost to change state religion. */
export const RELIGION_CHANGE_COST = 800;
/** Tick cooldown after a religion change (≈ 1 year at speed 1). */
export const RELIGION_CHANGE_COOLDOWN_TICKS = 365;

/** Canonical religion options available in the religion-change picker. */
export const SELECTABLE_RELIGIONS: ReligionInfo[] = [
  { religion: "İslam",                 sect: "Sünni",             icon: "☪️" },
  { religion: "İslam",                 sect: "Şii",               icon: "☪️" },
  { religion: "İslam",                 sect: "İbadi",             icon: "☪️" },
  { religion: "Hristiyanlık",          sect: "Katolik",           icon: "✝️" },
  { religion: "Hristiyanlık",          sect: "Protestan",         icon: "✝️" },
  { religion: "Hristiyanlık",          sect: "Ortodoks",          icon: "☦️" },
  { religion: "Hristiyanlık",          sect: "Anglikan",          icon: "✝️" },
  { religion: "Yahudilik",             sect: "Yahudi",            icon: "✡️" },
  { religion: "Hinduizm",              sect: "Hindu",             icon: "🕉️" },
  { religion: "Budizm",                sect: "Theravada",         icon: "☸️" },
  { religion: "Budizm",                sect: "Mahayana",          icon: "☸️" },
  { religion: "Budizm",                sect: "Vajrayana",         icon: "☸️" },
  { religion: "Şinto / Budizm",        sect: "Şinto & Budist",    icon: "⛩️" },
  { religion: "Sihizm",                sect: "Sih",               icon: "🪯" },
  { religion: "Laik",                  sect: "Laik / Çoğulcu",   icon: "🌐" },
  { religion: "Geleneksel / Animist",  sect: "Animist",           icon: "🌿" },
];

/**
 * Returns a relation bonus (−10..+20) between two countries based on shared
 * religion / sect.
 *   Same sect:     +15
 *   Same religion: +8
 *   Different:     0
 */
export function religionRelationBonus(iso3A: string, iso3B: string): number {
  const a = COUNTRY_RELIGIONS[iso3A];
  const b = COUNTRY_RELIGIONS[iso3B];
  if (!a || !b) return 0;
  if (a.sect === b.sect && a.religion === b.religion) return 15;
  if (a.religion === b.religion) return 8;
  return 0;
}
