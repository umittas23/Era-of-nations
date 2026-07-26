/**
 * Government type system for Era of Nations.
 * Each government type provides unique economic, military and research bonuses/maluses.
 */

export type GovernmentTypeId =
  | "cumhuriyet"    // Republic — balanced
  | "demokrasi"     // Democracy — trade & research
  | "monars"        // Monarchy — agriculture & morale
  | "komunizm"      // Communism — military production
  | "teokrasi"      // Theocracy — agriculture & loyalty
  | "askeri_dikta"  // Military Dictatorship — raw military power
  | "oligarsi";     // Oligarchy — trade focus

export interface GovernmentBonuses {
  /** Multiplier on agriculture income (1.0 = no change, 1.2 = +20%) */
  agriMult: number;
  /** Multiplier on trade income */
  tradeMult: number;
  /** Multiplier on management (administrative) costs — lower = cheaper */
  mgmtMult: number;
  /** Multiplier on army upkeep costs */
  upkeepMult: number;
  /** Multiplier on research point generation per tick */
  researchMult: number;
}

export interface GovernmentTypeDef {
  id: GovernmentTypeId;
  name: string;
  description: string;
  color: string;   // accent color for UI
  bonuses: GovernmentBonuses;
  changeCost: number;  // gold cost to switch to this type
}

/** Cost in game ticks before player can switch government again (= 1 in-game year at speed 1). */
export const GOVERNMENT_CHANGE_COOLDOWN_TICKS = 365;

/** Gold cost base for changing government type. */
export const GOVERNMENT_CHANGE_BASE_COST = 1500;

export const GOVERNMENT_DEFS: Record<GovernmentTypeId, GovernmentTypeDef> = {
  cumhuriyet: {
    id: "cumhuriyet",
    name: "Cumhuriyet",
    description: "Dengeli yönetim biçimi. Herhangi bir alanda büyük avantaj ya da dezavantaj yoktur.",
    color: "#60a5fa",
    changeCost: GOVERNMENT_CHANGE_BASE_COST,
    bonuses: {
      agriMult: 1.0,
      tradeMult: 1.0,
      mgmtMult: 1.0,
      upkeepMult: 1.0,
      researchMult: 1.0,
    },
  },
  demokrasi: {
    id: "demokrasi",
    name: "Demokrasi",
    description: "Açık pazarlar ve özgür araştırmayla ticaret geliri ve bilim üretimi artar.",
    color: "#34d399",
    changeCost: GOVERNMENT_CHANGE_BASE_COST,
    bonuses: {
      agriMult: 1.0,
      tradeMult: 1.25,   // +25% ticaret geliri
      mgmtMult: 1.05,    // +5% yönetim maliyeti
      upkeepMult: 0.95,  // -5% ordu bakım
      researchMult: 1.20, // +20% araştırma
    },
  },
  monars: {
    id: "monars",
    name: "Monarşi",
    description: "Toprak bütünlüğü ve tarım verimliliği yüksektir. Ordu morali güçlüdür.",
    color: "#f59e0b",
    changeCost: GOVERNMENT_CHANGE_BASE_COST,
    bonuses: {
      agriMult: 1.20,    // +20% tarım geliri
      tradeMult: 1.0,
      mgmtMult: 0.90,    // -10% yönetim maliyeti
      upkeepMult: 0.90,  // -10% ordu bakım
      researchMult: 0.90, // -10% araştırma
    },
  },
  komunizm: {
    id: "komunizm",
    name: "Komünizm",
    description: "Merkezi planlama ile askeri üretim doruk noktasına ulaşır, ancak ticaret sekteye uğrar.",
    color: "#ef4444",
    changeCost: GOVERNMENT_CHANGE_BASE_COST,
    bonuses: {
      agriMult: 1.10,    // +10% tarım (kolektif çiftlikler)
      tradeMult: 0.75,   // -25% ticaret
      mgmtMult: 1.15,    // +15% yönetim maliyeti (bürokratik)
      upkeepMult: 0.80,  // -20% ordu bakım
      researchMult: 1.10, // +10% araştırma (devlet yatırımı)
    },
  },
  teokrasi: {
    id: "teokrasi",
    name: "Teokrasi",
    description: "Dini birlik tarımı ve nüfus sadakatini artırır; bilimsel araştırma yavaşlar.",
    color: "#a78bfa",
    changeCost: GOVERNMENT_CHANGE_BASE_COST,
    bonuses: {
      agriMult: 1.15,    // +15% tarım
      tradeMult: 0.90,   // -10% ticaret
      mgmtMult: 0.85,    // -15% yönetim (toplumsal uyum)
      upkeepMult: 0.95,  // -5% ordu bakım
      researchMult: 0.75, // -25% araştırma
    },
  },
  askeri_dikta: {
    id: "askeri_dikta",
    name: "Askeri Diktatörlük",
    description: "Tüm kaynaklar orduya yönlendirilir. Savaş gücü zirvede, ekonomi zayıflar.",
    color: "#f97316",
    changeCost: GOVERNMENT_CHANGE_BASE_COST,
    bonuses: {
      agriMult: 0.85,    // -15% tarım (kaynaklar askere aktarıldı)
      tradeMult: 0.70,   // -30% ticaret (kapalı ekonomi)
      mgmtMult: 0.75,    // -25% yönetim (askeri verimlilik)
      upkeepMult: 0.65,  // -35% ordu bakım (en büyük avantaj)
      researchMult: 0.85, // -15% araştırma
    },
  },
  oligarsi: {
    id: "oligarsi",
    name: "Oligarşi",
    description: "Zengin seçkinlerin kontrolünde ticaret sektörü güçlüdür; tarım ve araştırma ihmal edilir.",
    color: "#fb7185",
    changeCost: GOVERNMENT_CHANGE_BASE_COST,
    bonuses: {
      agriMult: 0.85,    // -15% tarım
      tradeMult: 1.35,   // +35% ticaret (en yüksek ticaret bonusu)
      mgmtMult: 1.10,    // +10% yönetim (korunan çıkarlar)
      upkeepMult: 1.05,  // +5% ordu bakım
      researchMult: 0.85, // -15% araştırma
    },
  },
};

export const ALL_GOVERNMENT_TYPES: GovernmentTypeId[] = [
  "cumhuriyet", "demokrasi", "monars", "komunizm", "teokrasi", "askeri_dikta", "oligarsi",
];

/** Get the bonuses for a country's current government type (defaults to cumhuriyet). */
export function getGovernmentBonuses(governmentType?: GovernmentTypeId): GovernmentBonuses {
  const typeId = governmentType ?? "cumhuriyet";
  return GOVERNMENT_DEFS[typeId]?.bonuses ?? GOVERNMENT_DEFS.cumhuriyet.bonuses;
}
