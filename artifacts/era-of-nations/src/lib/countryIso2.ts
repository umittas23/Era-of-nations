// ISO 3166-1 alpha-3 → alpha-2 lookup, used to render national flags via the
// `flag-icons` package (CSS classes like `fi-tr`). Only sovereign states and
// commonly recognised territories are listed — Natural Earth's cartographic
// "claim/dispute" codes (e.g. KAS, SAH border-claim polygons) have no ISO2
// equivalent and are intentionally omitted; callers should handle a missing
// entry gracefully (no flag shown).
export const ISO3_TO_ISO2: Record<string, string> = {
  ABW: "aw", AFG: "af", AGO: "ao", AIA: "ai", ALB: "al", AND: "ad", ARE: "ae",
  ARG: "ar", ARM: "am", ASM: "as", ATA: "aq", ATF: "tf", ATG: "ag", AUS: "au",
  AUT: "at", AZE: "az", BDI: "bi", BEL: "be", BEN: "bj", BFA: "bf", BGD: "bd",
  BGR: "bg", BHR: "bh", BHS: "bs", BIH: "ba", BLM: "bl", BLR: "by", BLZ: "bz",
  BMU: "bm", BOL: "bo", BRA: "br", BRB: "bb", BRN: "bn", BTN: "bt", BWA: "bw",
  CAF: "cf", CAN: "ca", CHE: "ch", CHL: "cl", CHN: "cn", CIV: "ci", CMR: "cm",
  COD: "cd", ZAR: "cd", COG: "cg", COK: "ck", COL: "co", COM: "km", CPV: "cv",
  CRI: "cr", CUB: "cu", CUW: "cw", CYM: "ky", CYP: "cy", CZE: "cz", DEU: "de",
  DJI: "dj", DMA: "dm", DNK: "dk", DOM: "do", DZA: "dz", ECU: "ec", EGY: "eg",
  ERI: "er", ESP: "es", EST: "ee", ETH: "et", FIN: "fi", FJI: "fj", FLK: "fk",
  FRA: "fr", FRO: "fo", FSM: "fm", GAB: "ga", GBR: "gb", GEO: "ge", GGY: "gg",
  GHA: "gh", GIB: "gi", GIN: "gn", GMB: "gm", GNB: "gw", GNQ: "gq", GRC: "gr",
  GRD: "gd", GRL: "gl", GTM: "gt", GUF: "gf", GUM: "gu", GUY: "gy", HKG: "hk",
  HND: "hn", HRV: "hr", HTI: "ht", HUN: "hu", IDN: "id", IMN: "im", IND: "in",
  IRL: "ie", IRN: "ir", IRQ: "iq", ISL: "is", ISR: "il", ITA: "it", JAM: "jm",
  JEY: "je", JOR: "jo", JPN: "jp", KAZ: "kz", KEN: "ke", KGZ: "kg", KHM: "kh",
  KIR: "ki", KNA: "kn", KOR: "kr", KOS: "xk", XKX: "xk", KWT: "kw", LAO: "la",
  LBN: "lb", LBR: "lr", LBY: "ly", LCA: "lc", LIE: "li", LKA: "lk", LSO: "ls",
  LTU: "lt", LUX: "lu", LVA: "lv", MAC: "mo", MAF: "mf", MAR: "ma", MCO: "mc",
  MDA: "md", MDG: "mg", MDV: "mv", MEX: "mx", MHL: "mh", MKD: "mk", MLI: "ml",
  MLT: "mt", MMR: "mm", MNE: "me", MNG: "mn", MNP: "mp", MOZ: "mz", MRT: "mr",
  MSR: "ms", MUS: "mu", MWI: "mw", MYS: "my", NAM: "na", NCL: "nc", NER: "ne",
  NFK: "nf", NGA: "ng", NIC: "ni", NIU: "nu", NLD: "nl", NOR: "no", NPL: "np",
  NRU: "nr", NZL: "nz", OMN: "om", PAK: "pk", PAN: "pa", PCN: "pn", PER: "pe",
  PHL: "ph", PLW: "pw", PNG: "pg", POL: "pl", PRI: "pr", PRK: "kp", PRT: "pt",
  PRY: "py", PSE: "ps", PSX: "ps", PYF: "pf", QAT: "qa", ROU: "ro", RUS: "ru",
  RWA: "rw", SAH: "eh", SAU: "sa", SDN: "sd", SDS: "ss", SSD: "ss", SEN: "sn",
  SGP: "sg", SGS: "gs", SHN: "sh", SLB: "sb", SOL: "sb", SLE: "sl", SLV: "sv",
  SMR: "sm", SOM: "so", SPM: "pm", SRB: "rs", STP: "st", SUR: "sr", SVK: "sk",
  SVN: "si", SWE: "se", SWZ: "sz", SXM: "sx", SYC: "sc", SYR: "sy", TCA: "tc",
  TCD: "td", TGO: "tg", THA: "th", TJK: "tj", TKM: "tm", TLS: "tl", TON: "to",
  TTO: "tt", TUN: "tn", TUR: "tr", TUV: "tv", TWN: "tw", TZA: "tz", UGA: "ug",
  UKR: "ua", URY: "uy", USA: "us", UZB: "uz", VCT: "vc", VEN: "ve",
  VGB: "vg", VIR: "vi", VNM: "vn", VUT: "vu", WLF: "wf", WSM: "ws", YEM: "ye",
  ZAF: "za", ZMB: "zm", ZWE: "zw", ALD: "ax",
};

export function iso2ForCountry(iso3: string): string | null {
  return ISO3_TO_ISO2[iso3] ?? null;
}
