// Historical / alternate flags a player can pick for a country instead of its
// current default (rendered elsewhere via the `flag-icons` package). Assets
// live in /public/flags/historical and are served as static files, so the
// paths below must be prefixed with the app's BASE_URL at render time.
export interface HistoricalFlagOption {
  id: string;
  /** Turkish label shown in the flag picker. */
  label: string;
  /** File name under /flags/historical/. */
  file: string;
  /**
   * When true, this flag is shown as the country's default even when the
   * player hasn't explicitly picked it (used for unrecognised states that
   * have no ISO 3166-1 alpha-2 code, e.g. Northern Cyprus / TRNC).
   */
  isDefault?: boolean;
}

export const HISTORICAL_FLAGS: Record<string, HistoricalFlagOption[]> = {
  // ── Kuzey Kıbrıs (KKTC) — ISO2 kodu yok; isDefault ile her zaman gösterilir ──
  CYN: [
    { id: "trnc", label: "Kuzey Kıbrıs Türk Cumhuriyeti", file: "cyn.svg", isDefault: true },
  ],

  // ── Türkiye ──────────────────────────────────────────────────────────────
  TUR: [
    { id: "ottoman",       label: "Osmanlı İmparatorluğu",     file: "tur.svg" },
    { id: "ottoman-naval", label: "Osmanlı Deniz Bayrağı",     file: "ottoman_naval.svg" },
    { id: "uc-hilal",      label: "Osmanlı Üç Hilal Bayrağı",  file: "uc_hilal.svg" },
    { id: "gokturk",       label: "Göktürk Kağanlığı",         file: "gokturk.svg" },
  ],

  // ── Rusya ─────────────────────────────────────────────────────────────────
  RUS: [
    { id: "ussr",          label: "Sovyetler Birliği (SSCB)",  file: "rus.svg" },
    { id: "empire",        label: "Rus İmparatorluğu",         file: "rus2.svg" },
  ],

  // ── Almanya ───────────────────────────────────────────────────────────────
  DEU: [
    { id: "empire",        label: "Alman İmparatorluğu",       file: "deu.svg" },
    { id: "ddr",           label: "Doğu Almanya (DDR)",        file: "ddr.svg" },
  ],

  // ── İtalya ────────────────────────────────────────────────────────────────
  ITA: [
    { id: "kingdom",       label: "İtalya Krallığı",           file: "ita.svg" },
  ],

  // ── Çin ───────────────────────────────────────────────────────────────────
  CHN: [
    { id: "qing",          label: "Çing Hanedanlığı",          file: "chn.svg" },
    { id: "republic",      label: "Çin Cumhuriyeti (1912)",    file: "qing2.svg" },
  ],

  // ── İran ──────────────────────────────────────────────────────────────────
  IRN: [
    { id: "pahlavi",       label: "Pehlevi İran'ı",            file: "irn.svg" },
    { id: "imperial",      label: "İran İmparatorluğu (Aslan)", file: "pahlavi2.svg" },
  ],

  // ── Hindistan ─────────────────────────────────────────────────────────────
  IND: [
    { id: "raj",           label: "Britanya Hindistanı",       file: "ind.jpg" },
    { id: "mughal",        label: "Babür İmparatorluğu",       file: "mughal.svg" },
  ],

  // ── Birleşik Krallık ──────────────────────────────────────────────────────
  GBR: [
    { id: "great-britain", label: "Büyük Britanya Krallığı",   file: "gbr.svg" },
    { id: "england",       label: "İngiltere (Aziz George)",   file: "eng.svg" },
  ],

  // ── ABD ───────────────────────────────────────────────────────────────────
  USA: [
    { id: "betsy-ross",    label: "Betsy Ross Bayrağı (1777)", file: "usa.svg" },
  ],

  // ── Fransa ────────────────────────────────────────────────────────────────
  FRA: [
    { id: "royal",         label: "Fransa Krallığı",           file: "fra.svg" },
    { id: "napoleon",      label: "Napolyon İmparatorluğu",    file: "fra2.svg" },
  ],

  // ── Avusturya ─────────────────────────────────────────────────────────────
  AUT: [
    { id: "austro-hungary", label: "Avusturya-Macaristan",     file: "aut.svg" },
    { id: "empire",        label: "Avusturya İmparatorluğu",   file: "austrian_empire.svg" },
  ],

  // ── Mısır ─────────────────────────────────────────────────────────────────
  EGY: [
    { id: "kingdom",       label: "Mısır Krallığı",            file: "egy.svg" },
    { id: "modern-kingdom", label: "Mısır Krallığı (1922)",   file: "egypt_kingdom.svg" },
  ],

  // ── Yunanistan ────────────────────────────────────────────────────────────
  GRC: [
    { id: "kingdom",       label: "Yunanistan Krallığı",       file: "grc.svg" },
    { id: "byzantine",     label: "Bizans İmparatorluğu",      file: "byz.svg" },
    { id: "modern-stripes", label: "Yunan Krallığı Çizgili",   file: "greek_kingdom.svg" },
  ],

  // ── Polonya ───────────────────────────────────────────────────────────────
  POL: [
    { id: "second-republic", label: "II. Polonya Cumhuriyeti", file: "pol.svg" },
  ],

  // ── Brezilya ──────────────────────────────────────────────────────────────
  BRA: [
    { id: "empire",        label: "Brezilya İmparatorluğu",    file: "bra.svg" },
    { id: "confederation", label: "Brezilya Konfederasyonu",   file: "empire_brazil2.svg" },
  ],

  // ── Kore ──────────────────────────────────────────────────────────────────
  KOR: [
    { id: "empire",        label: "Kore İmparatorluğu",        file: "kor.svg" },
    { id: "joseon",        label: "Joseon Hanedanlığı",        file: "joseon.svg" },
  ],

  // ── Etiyopya ──────────────────────────────────────────────────────────────
  ETH: [
    { id: "empire",        label: "Etiyopya İmparatorluğu",    file: "eth.svg" },
    { id: "abyssinia",     label: "Habeş İmparatorluğu",       file: "abyssinia.svg" },
  ],

  // ── Japonya ───────────────────────────────────────────────────────────────
  JPN: [
    { id: "imperial",      label: "İmparatorluk Japonya (Kyokujitsu)", file: "jap.svg" },
  ],

  // ── İspanya ───────────────────────────────────────────────────────────────
  ESP: [
    { id: "burgundy",      label: "Burgunya Çarpı (İspanyol İmparatorluğu)", file: "esp.svg" },
  ],

  // ── Hollanda ──────────────────────────────────────────────────────────────
  NLD: [
    { id: "dutch-republic", label: "Hollanda Cumhuriyeti (Prinsenvlag)", file: "nld.svg" },
  ],

  // ── Portekiz ──────────────────────────────────────────────────────────────
  PRT: [
    { id: "kingdom",       label: "Portekiz Krallığı",         file: "prt.svg" },
  ],

  // ── Moğolistan ────────────────────────────────────────────────────────────
  MNG: [
    { id: "empire",        label: "Moğol İmparatorluğu",       file: "mng.svg" },
  ],

  // ── İsveç ─────────────────────────────────────────────────────────────────
  SWE: [
    { id: "empire",        label: "İsveç İmparatorluğu",       file: "swe.svg" },
  ],

  // ── Arjantin ──────────────────────────────────────────────────────────────
  ARG: [
    { id: "historical",    label: "Arjantin Tarihi Bayrağı",   file: "arg.svg" },
  ],

  // ── Meksika ───────────────────────────────────────────────────────────────
  MEX: [
    { id: "empire",        label: "Meksika İmparatorluğu",     file: "mex.svg" },
  ],

  // ── Vietnam ───────────────────────────────────────────────────────────────
  VNM: [
    { id: "republic",      label: "Güney Vietnam Cumhuriyeti", file: "vnm.svg" },
  ],
};

/** All alternate flag options available for a country (empty array if none). */
export function historicalFlagsFor(iso3: string): HistoricalFlagOption[] {
  return HISTORICAL_FLAGS[iso3] ?? [];
}

/** Resolves a chosen flagId back to its option, or the default flag if none chosen. */
export function findHistoricalFlag(iso3: string, flagId: string | undefined | null): HistoricalFlagOption | null {
  const options = historicalFlagsFor(iso3);
  if (flagId) return options.find((f) => f.id === flagId) ?? null;
  // No explicit choice — return the entry marked isDefault (for states with no iso2 code).
  return options.find((f) => f.isDefault) ?? null;
}

/** Public URL for a historical flag asset, honoring the app's base path. */
export function historicalFlagSrc(file: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base}flags/historical/${file}`;
}
