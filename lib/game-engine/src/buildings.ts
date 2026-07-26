/**
 * Economy and Research building system.
 * Pattern mirrors military.ts (FACTORY_DEFS / enqueueFactory) but for
 * civilian infrastructure and research institutions.
 */

import type { GameState } from "./engine";

// ── ID generator ─────────────────────────────────────────────────────────────
let _bid = 1;
function nextId(prefix: string): string {
  return `${prefix}-${Date.now()}-${_bid++}`;
}

// ── Economy buildings ─────────────────────────────────────────────────────────

export type EconomyBuildingType = "farm" | "marketplace" | "port" | "infrastructure";

export interface EconomyBuildingDef {
  id: EconomyBuildingType;
  labelTr: string;
  descriptionTr: string;
  baseCost: number;
  buildTicks: number;
  /** Fraction of agriculture income added per level (e.g. 0.10 = +10 %). */
  agriBonus: number;
  /** Fraction of trade income added per level. */
  tradeBonus: number;
  /** Fraction of management cost REDUCED per level. */
  mgmtReduction: number;
}

export const ECONOMY_BUILDING_DEFS: Record<EconomyBuildingType, EconomyBuildingDef> = {
  farm:           { id: "farm",           labelTr: "Çiftlik",    descriptionTr: "+%10 tarım geliri / seviye",    baseCost:  8,  buildTicks: 15, agriBonus: 0.10, tradeBonus: 0,    mgmtReduction: 0    },
  marketplace:    { id: "marketplace",    labelTr: "Pazar Yeri", descriptionTr: "+%10 ticaret geliri / seviye",  baseCost:  12, buildTicks: 20, agriBonus: 0,    tradeBonus: 0.10, mgmtReduction: 0    },
  port:           { id: "port",           labelTr: "Liman",      descriptionTr: "+%12 ticaret geliri / seviye",  baseCost:  21, buildTicks: 30, agriBonus: 0,    tradeBonus: 0.12, mgmtReduction: 0    },
  infrastructure: { id: "infrastructure", labelTr: "Altyapı",    descriptionTr: "-%8 yönetim maliyeti / seviye", baseCost:  13, buildTicks: 25, agriBonus: 0,    tradeBonus: 0,    mgmtReduction: 0.08 },
};

export const ECONOMY_BUILDING_IDS = Object.keys(ECONOMY_BUILDING_DEFS) as EconomyBuildingType[];

export function economyBuildingCostForLevel(type: EconomyBuildingType, currentLevel: number): number {
  return Math.round(ECONOMY_BUILDING_DEFS[type].baseCost * Math.pow(1.5, currentLevel));
}

// ── Research buildings ────────────────────────────────────────────────────────

export type ResearchBuildingType = "library" | "university" | "laboratory";

export interface ResearchBuildingDef {
  id: ResearchBuildingType;
  labelTr: string;
  descriptionTr: string;
  baseCost: number;
  buildTicks: number;
  /** Research points gained per simulation tick, per level. */
  researchPerTick: number;
}

export const RESEARCH_BUILDING_DEFS: Record<ResearchBuildingType, ResearchBuildingDef> = {
  library:    { id: "library",    labelTr: "Kütüphane",   descriptionTr: "+5 araştırma puanı / tur / seviye",  baseCost: 16, buildTicks: 25, researchPerTick:  5 },
  university: { id: "university", labelTr: "Üniversite",  descriptionTr: "+20 araştırma puanı / tur / seviye", baseCost: 39, buildTicks: 50, researchPerTick: 20 },
  laboratory: { id: "laboratory", labelTr: "Laboratuvar", descriptionTr: "+50 araştırma puanı / tur / seviye", baseCost: 78, buildTicks: 80, researchPerTick: 50 },
};

export const RESEARCH_BUILDING_IDS = Object.keys(RESEARCH_BUILDING_DEFS) as ResearchBuildingType[];

export function researchBuildingCostForLevel(type: ResearchBuildingType, currentLevel: number): number {
  return Math.round(RESEARCH_BUILDING_DEFS[type].baseCost * Math.pow(1.5, currentLevel));
}

// ── Queue item type ───────────────────────────────────────────────────────────

export interface BuildingQueueItem {
  id: string;
  countryIso3: string;
  category: "economy" | "research" | "port";
  buildingType: EconomyBuildingType | ResearchBuildingType | "port";
  ticksRemaining: number;
  /** For per-province buildings (e.g. port), which province the building is at. */
  provinceId?: string;
}

// ── Enqueue helpers ───────────────────────────────────────────────────────────

export function enqueueEconomyBuilding(
  state: GameState,
  countryIso3: string,
  buildingType: EconomyBuildingType,
): { ok: true; cost: number } | { ok: false; reason: string } {
  if (!state.buildingQueue) state.buildingQueue = [];
  const currentLevel = state.economyBuildings?.[countryIso3]?.[buildingType] ?? 0;
  const cost = economyBuildingCostForLevel(buildingType, currentLevel);
  state.buildingQueue.push({
    id: nextId("bq"),
    countryIso3,
    category: "economy",
    buildingType,
    ticksRemaining: ECONOMY_BUILDING_DEFS[buildingType].buildTicks,
  });
  return { ok: true, cost };
}

export function enqueueResearchBuilding(
  state: GameState,
  countryIso3: string,
  buildingType: ResearchBuildingType,
): { ok: true; cost: number } | { ok: false; reason: string } {
  if (!state.buildingQueue) state.buildingQueue = [];
  const currentLevel = state.researchBuildings?.[countryIso3]?.[buildingType] ?? 0;
  const cost = researchBuildingCostForLevel(buildingType, currentLevel);
  state.buildingQueue.push({
    id: nextId("bq"),
    countryIso3,
    category: "research",
    buildingType,
    ticksRemaining: RESEARCH_BUILDING_DEFS[buildingType].buildTicks,
  });
  return { ok: true, cost };
}

// ── Per-province Port (Liman) building ────────────────────────────────────────

import { getCoastalSeaZones, isCoastalProvince } from "./provinces";

/** Base cost for the first port; scales ×1.5 per existing level at that province. */
const PORT_BASE_COST = 30;
/** Build time in ticks. */
const PORT_BUILD_TICKS = 40;

export function portCostForLevel(currentLevel: number): number {
  return Math.round(PORT_BASE_COST * Math.pow(1.5, currentLevel));
}

/**
 * Begin constructing (or upgrading) a port at the given province.
 * Requirements:
 *  - Province owned by countryIso3
 *  - Country has at least one coastal sea zone
 *  - Sufficient treasury
 */
export function buildPortAtProvince(
  state: GameState,
  countryIso3: string,
  provinceId: string,
): { ok: true } | { ok: false; reason: string } {
  const prov = state.provinces[provinceId];
  if (!prov || prov.ownerCountryIso3 !== countryIso3) {
    return { ok: false, reason: "Bu il size ait değil" };
  }
  const coastalZones = getCoastalSeaZones(countryIso3);
  if (coastalZones.length === 0) {
    return { ok: false, reason: "Ülkenizin deniz kıyısı yok" };
  }
  // Province must itself be coastal (on the sea border) — not an inland province
  if (!isCoastalProvince(provinceId)) {
    return { ok: false, reason: "Liman yalnızca denize kıyısı olan illere inşa edilebilir" };
  }
  const currentLevel = (state.provincePorts as Record<string, number> | undefined)?.[provinceId] ?? 0;
  const cost = portCostForLevel(currentLevel);
  const treasury = state.treasury?.[countryIso3] ?? 0;
  if (treasury < cost) {
    return { ok: false, reason: `Yetersiz hazine (gerekli: ${cost} ₺)` };
  }
  if (!state.treasury) state.treasury = {};
  state.treasury[countryIso3] = treasury - cost;
  if (!state.buildingQueue) state.buildingQueue = [];
  state.buildingQueue.push({
    id: `port-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    countryIso3,
    category: "port",
    buildingType: "port",
    provinceId,
    ticksRemaining: PORT_BUILD_TICKS,
  });
  return { ok: true };
}

// ── Tick helper — called from engine.ts tickState ─────────────────────────────

/**
 * Advance the building construction queue by one tick.
 * Completed items are removed and the relevant level counter incremented.
 */
export function tickBuildings(state: GameState): void {
  if (!state.buildingQueue || state.buildingQueue.length === 0) return;

  const toRemove = new Set<string>();

  for (const item of state.buildingQueue) {
    // Tick-Multiplier architecture: ticks fire at a fixed real-time rate now,
    // so speed must scale how much progress one tick makes instead of relying
    // on extra tick calls per second.
    item.ticksRemaining -= state.speed;
    if (item.ticksRemaining > 0) continue;

    toRemove.add(item.id);

    if (item.category === "port" && item.provinceId) {
      // Per-province port: increment provincePorts[provinceId]
      if (!state.provincePorts) state.provincePorts = {};
      (state.provincePorts as Record<string, number>)[item.provinceId] =
        ((state.provincePorts as Record<string, number>)[item.provinceId] ?? 0) + 1;
      // Also grant the trade bonus at country level
      if (!state.economyBuildings) state.economyBuildings = {};
      if (!state.economyBuildings[item.countryIso3]) state.economyBuildings[item.countryIso3] = {};
      state.economyBuildings[item.countryIso3]!["port"] =
        (state.economyBuildings[item.countryIso3]!["port"] ?? 0) + 1;
    } else if (item.category === "economy") {
      if (!state.economyBuildings) state.economyBuildings = {};
      if (!state.economyBuildings[item.countryIso3]) state.economyBuildings[item.countryIso3] = {};
      const type = item.buildingType as EconomyBuildingType;
      state.economyBuildings[item.countryIso3]![type] =
        (state.economyBuildings[item.countryIso3]![type] ?? 0) + 1;
    } else {
      if (!state.researchBuildings) state.researchBuildings = {};
      if (!state.researchBuildings[item.countryIso3]) state.researchBuildings[item.countryIso3] = {};
      const type = item.buildingType as ResearchBuildingType;
      state.researchBuildings[item.countryIso3]![type] =
        (state.researchBuildings[item.countryIso3]![type] ?? 0) + 1;
    }
  }

  if (toRemove.size > 0) {
    state.buildingQueue = state.buildingQueue.filter((q) => !toRemove.has(q.id));
  }
}

/**
 * Accumulate research points for all countries based on their research buildings.
 * Scaled by state.speed so the effective rate per second stays constant.
 */
export function tickResearchPoints(state: GameState): void {
  if (!state.researchBuildings) return;
  if (!state.researchPoints) state.researchPoints = {};

  for (const [iso3, builds] of Object.entries(state.researchBuildings)) {
    if (!builds) continue;
    const gain =
      (builds.library    ?? 0) * RESEARCH_BUILDING_DEFS.library.researchPerTick +
      (builds.university ?? 0) * RESEARCH_BUILDING_DEFS.university.researchPerTick +
      (builds.laboratory ?? 0) * RESEARCH_BUILDING_DEFS.laboratory.researchPerTick;
    if (gain > 0) {
      state.researchPoints[iso3] = (state.researchPoints[iso3] ?? 0) + gain * state.speed;
    }
  }
}
