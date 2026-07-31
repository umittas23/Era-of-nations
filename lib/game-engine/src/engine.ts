import { PROVINCES, PROVINCES_BY_ID, realWorldPopulationFor, COUNTRY_POPULATIONS, getCoastalSeaZones, isCoastalProvince, PROVINCE_IDS_BY_COUNTRY, PROVINCE_SEA_ZONES, type ProvinceStatic } from "./provinces";
import { religionRelationBonus, RELIGION_CHANGE_COST, RELIGION_CHANGE_COOLDOWN_TICKS, type ReligionInfo } from "./religions";
export { RELIGION_CHANGE_COST, RELIGION_CHANGE_COOLDOWN_TICKS, SELECTABLE_RELIGIONS, getEffectiveReligion } from "./religions";
import { getGovernmentBonuses, GOVERNMENT_CHANGE_COOLDOWN_TICKS, GOVERNMENT_CHANGE_BASE_COST, type GovernmentTypeId } from "./government";
export type { GovernmentTypeId } from "./government";
export { GOVERNMENT_DEFS, ALL_GOVERNMENT_TYPES, getGovernmentBonuses, GOVERNMENT_CHANGE_COOLDOWN_TICKS, GOVERNMENT_CHANGE_BASE_COST } from "./government";
import CAPITAL_PROVINCES from "../data/capital-provinces.json";
import OIL_PROVINCES_DATA from "../data/oil-provinces.json";
import type { ArmyState, CommanderState, FactoryType, FactoryQueueItem, UnitTypeId } from "./military";
import { tickMilitary, advanceArmyMovement, garrisonArmyAt, armyHeadcount, resolveArmyAttack, armyUpkeepPerTick, moveArmy, mergeArmies, armiesOf, recruitUnits, findLandPath, FACTORY_DEFS, factoryCostForLevel, enqueueFactory, UNIT_TYPES } from "./military";
import type { EconomyBuildingType, ResearchBuildingType, BuildingQueueItem } from "./buildings";
import { tickBuildings, tickResearchPoints, ECONOMY_BUILDING_DEFS, RESEARCH_BUILDING_DEFS, enqueueEconomyBuilding, enqueueResearchBuilding, economyBuildingCostForLevel, researchBuildingCostForLevel, buildPortAtProvince, portCostForLevel } from "./buildings";
import { tickArsenals, tickWastelands, MISSILE_DEFS, countryMissileStock, type MissileTypeId } from "./missiles";

export interface ProvinceState {
  ownerCountryIso3: string;
  population: number;
  army: number;
}

export type CountryController =
  | { type: "ai" }
  | { type: "player"; playerId: string };

export type Difficulty = "easy" | "normal" | "hard" | "very_hard";

export interface CountryOverride {
  /** Custom display name chosen by whoever controls this country. Absent = use the default name. */
  name?: string;
  /** Id of a historical/alternate flag (see historicalFlags.ts in the app). Absent = default flag. */
  flagId?: string;
}

export interface GameState {
  tick: number;
  /** Accumulated game-calendar days (tick × speed). Used for month-boundary detection
   *  so that treasury / population fire on the correct in-game date regardless of speed. */
  gameDays?: number;
  speed: number; // 1-5
  paused: boolean;
  difficulty?: Difficulty;
  provinces: Record<string, ProvinceState>;
  countries: Record<string, CountryController>;
  /** Player-chosen customizations (rename / historical flag) keyed by country iso3. */
  countryOverrides: Record<string, CountryOverride>;
  log: GameLogEntry[];
  /**
   * ISO3 codes of countries the *player* has formally declared war on.
   * The player may only attack provinces belonging to countries in this list.
   * Used for single-player mode only.
   */
  atWarWith: string[];
  /**
   * Per-country war lists for multiplayer. Key: attacker country iso3 → list of enemy iso3s.
   * Both sides are added when war is declared so either side can attack the other.
   */
  warsByCountry?: Record<string, string[]>;
  /**
   * Bilateral border pass agreements. Key: iso3 → list of iso3s that may freely move armies through this country.
   * Granted via diplomacy; revoked when war is declared between the two parties.
   */
  borderPassAgreements?: Record<string, string[]>;
  /**
   * Bilateral relation scores between AI countries (and between AI and the player's country).
   * Key: iso3 of country A → iso3 of country B → score (-100..+100).
   * Score < -40 means the pair is hostile enough for the AI to start attacking.
   */
  countryRelations: Record<string, Record<string, number>>;
  /** Standing armies, keyed by army id. See military.ts for the full model. */
  armies?: Record<string, ArmyState>;
  /** Recruitable commanders, keyed by commander id. */
  commanders?: Record<string, CommanderState>;
  /** Built military factory levels, keyed by countryIso3 → factory type → level. */
  militaryFactories?: Record<string, Partial<Record<FactoryType, number>>>;
  /** In-progress factory construction. */
  factoryQueue?: FactoryQueueItem[];
  /** Spendable treasury balance per country iso3 (real currency — decremented by recruitment/factories). */
  treasury?: Record<string, number>;
  /** Accumulated oil balance per country iso3 (barrels — grows from owned oil-producing provinces). */
  oil?: Record<string, number>;
  /** Oil well levels per province id. Only oil-producing provinces can have wells; each level boosts that province's output. */
  oilWells?: Record<string, number>;
  /**
   * Fog of war (single-player). When true, the player cannot see other
   * countries' armies on the map unless those countries are in `atWarWith`
   * (i.e. actively fighting the player). Chosen at game start, in
   * CountrySelect's settings section.
   */
  fogOfWar?: boolean;
  /** Built economy building levels: countryIso3 → building type → level. */
  economyBuildings?: Record<string, Partial<Record<EconomyBuildingType, number>>>;
  /** Built research building levels: countryIso3 → building type → level. */
  researchBuildings?: Record<string, Partial<Record<ResearchBuildingType, number>>>;
  /** Pending economy/research building constructions. */
  buildingQueue?: BuildingQueueItem[];
  /** Accumulated research points per country iso3. */
  researchPoints?: Record<string, number>;
  /**
   * Recent missile strikes — used by clients to trigger explosion animations.
   * Each entry is one launchMissile call. Capped at 30 entries to bound memory.
   */
  missileStrikes?: Array<{ id: string; provinceId: string; byIso3: string; type: string; tick: number; launchProvinceId?: string }>;
  /**
   * Per-province missile stockpile: provinceId → missileType → count.
   * Missiles are produced by arsenals and stored at the arsenal province.
   * When a province changes hands (peace treaty), its missiles automatically
   * belong to the new owner because ownership is looked up dynamically.
   */
  missileInventory?: Record<string, Partial<Record<string, number>>>;
  /**
   * Arsenal (missile silo) building level per province.
   * Arsenals produce missiles over time; higher levels = faster production.
   */
  arsenals?: Record<string, number>;
  /**
   * Per-province port (liman) building level.
   * Ships can only be deployed from provinces that have a port (level ≥ 1).
   * Also contributes to the country-level trade bonus via tickBuildings.
   */
  provincePorts?: Record<string, number>;
  /**
   * Active missile production queue.
   * Each item ticks down independently; completion adds one missile to the province inventory.
   */
  arsenalQueue?: Array<{ id: string; provinceId: string; missileType: string; ticksRemaining: number }>;
  /**
   * Nuclear wasteland provinces: provinceId → { ticksRemaining }.
   * Wasteland provinces cannot be targeted by missiles or occupied by armies.
   */
  wastelands?: Record<string, { ticksRemaining: number }>;
  /**
   * Provinces physically occupied by a foreign army (but not permanently annexed).
   * Key: provinceId → { byCountry: iso3 of occupier, originalOwner: iso3 }.
   * Visually shown with diagonal red stripes. Permanently annexed via peace treaty.
   */
  occupiedProvinces?: Record<string, { byCountry: string; originalOwner: string }>;
  /**
   * Active occupation timers — provinces being taken over by a foreign army.
   * Key: provinceId → { byCountry, progress (0-1) }.
   * When progress reaches 1, province is added to occupiedProvinces.
   */
  occupationTimers?: Record<string, { byCountry: string; progress: number }>;
  /**
   * Active liberation timers — occupied provinces being reclaimed by the original owner.
   * Key: provinceId → { byCountry (original owner), progress (0-1) }.
   * When progress reaches 1, the occupation is removed.
   */
  liberationTimers?: Record<string, { byCountry: string; progress: number }>;
  /**
   * War score accumulated per country-pair during a war.
   * warScores[attackerIso3][defenderIso3] = 0-100.
   * Earned by winning battles (+1-5) and occupying provinces (+10).
   * Used to demand territory at the peace table.
   */
  warScores?: Record<string, Record<string, number>>;
  /** Pending and recently resolved bilateral trade offers. */
  tradeOffers?: TradeOffer[];
  /**
   * Global military equipment market listings.
   * Countries can post infantry, tanks, aircraft, ships, or missiles for sale.
   * Listings expire after 300 ticks; unsold items are returned to the seller.
   */
  militaryMarket?: MilitaryMarketListing[];
  /**
   * Weapon stockpile depot per country: countryIso3 → unitTypeId → count.
   * Factories auto-produce into this stockpile each tick.
   * Independent from deployed armies — shows what the country has in reserve.
   */
  weaponStockpile?: Record<string, Partial<Record<string, number>>>;
  /**
   * Fractional production accumulator: countryIso3 → unitTypeId → fractional amount.
   * When accumulator crosses 1.0, a whole unit is added to weaponStockpile.
   */
  weaponStockpileAccum?: Record<string, Partial<Record<string, number>>>;
  /** Active bilateral alliances. Key: iso3 → list of allied iso3s (symmetric). */
  alliancesWith?: Record<string, string[]>;
  /** Pending alliance offers waiting for the target to respond. */
  allianceOffers?: Array<{ id: string; fromIso3: string; toIso3: string; offeredAtTick: number }>;
  /**
   * Active government type per country iso3.
   * Absent = "cumhuriyet" (Republic) — the default balanced type.
   * Set via changeGovernmentType(); applies economic/military bonuses each tick.
   */
  governmentTypes?: Record<string, GovernmentTypeId>;
  /**
   * Tick-based cooldown for government type changes per country.
   * Value = tick at which this country may next change government.
   * Absent or <= current tick = can change now.
   */
  governmentCooldowns?: Record<string, number>;
  /**
   * Player-overridden state religion per country iso3.
   * Absent = use static COUNTRY_RELIGIONS map.
   * Set via changeReligion().
   */
  countryReligions?: Record<string, ReligionInfo>;
  /**
   * Tick-based cooldown for religion changes per country.
   * Value = tick at which this country may next change religion.
   */
  religionCooldowns?: Record<string, number>;
  /** Game event notifications for the human player. Newest-first. Capped at 50. */
  gameNotifications?: Array<{
    id: string;
    type: 'war_declared' | 'alliance_offer' | 'alliance_accepted' | 'alliance_rejected' | 'alliance_broken' | 'ally_called' | 'ally_joined' | 'border_pass_granted' | 'border_pass_request' | 'border_pass_denied' | 'foreign_factory_proposal' | 'foreign_factory_accepted' | 'foreign_factory_rejected' | 'foreign_factory_built' | 'military_trade_offer';
    fromIso3: string;
    toIso3?: string;
    /** In multiplayer, only this country's client should display the notification. */
    recipientIso3?: string;
    tick: number;
    read: boolean;
    /** For foreign_factory_* notifications: which factory type was proposed/built. */
    factoryType?: string;
    /** For foreign_factory_proposal: id of the proposal (to accept/reject). */
    proposalId?: string;
    /** For military_trade_offer: item type being sold. */
    militaryItemType?: string;
    /** For military_trade_offer: quantity offered. */
    militaryQuantity?: number;
    /** For military_trade_offer: price per unit. */
    militaryPricePerUnit?: number;
    /** For military_trade_offer: the trade offer ID so player can accept/reject. */
    militaryTradeOfferId?: string;
  }>;
  /**
   * Pending foreign factory construction proposals.
   * investorIso3 proposes to build a factory on hostIso3's territory.
   * The host must accept; construction then starts.
   */
  foreignFactoryProposals?: Array<{
    id: string;
    investorIso3: string;
    hostIso3: string;
    factoryType: import("./military").FactoryType;
    offeredAtTick: number;
  }>;
  /**
   * Built foreign military factories.
   * foreignFactories[investorIso3][hostIso3][factoryType] = level.
   * Production goes to the investor's weaponStockpile.
   */
  foreignFactories?: Record<string, Record<string, Partial<Record<import("./military").FactoryType, number>>>>;
  /**
   * In-progress foreign factory construction queue.
   */
  foreignFactoryQueue?: Array<{
    id: string;
    investorIso3: string;
    hostIso3: string;
    factoryType: import("./military").FactoryType;
    ticksRemaining: number;
  }>;
}

// ── Military Market ───────────────────────────────────────────────────────────

export type MilitaryMarketItemType =
  | "weapon"
  | "tanks"
  | "armored_vehicle"
  | "attack_helicopter"
  | "aircraft"
  | "warships"
  | "aircraft_carrier"
  | "missile_short_range"
  | "missile_cruise"
  | "missile_icbm"
  | "missile_nuclear";

export interface MilitaryMarketListing {
  id: string;
  sellerIso3: string;
  itemType: MilitaryMarketItemType;
  quantity: number;
  pricePerUnit: number; // gold per item
  createdTick: number;
}

/** Map market item type → the stockpile key used in weaponStockpile (for non-missile items). */
const MARKET_UNIT_MAP: Partial<Record<MilitaryMarketItemType, string>> = {
  weapon:           "weapon",
  tanks:            "tank",
  armored_vehicle:  "armored_vehicle",
  attack_helicopter:"attack_helicopter",
  aircraft:         "fighter_jet",
  warships:         "destroyer",
  aircraft_carrier: "aircraft_carrier",
};

const MARKET_MISSILE_MAP: Partial<Record<MilitaryMarketItemType, MissileTypeId>> = {
  missile_short_range: "short_range",
  missile_cruise: "cruise",
  missile_icbm: "icbm",
  missile_nuclear: "nuclear",
};

/** Check how many of a given market item type a country currently has. */
export function countryMarketStock(state: GameState, iso3: string, itemType: MilitaryMarketItemType): number {
  const unitType = MARKET_UNIT_MAP[itemType];
  if (unitType) {
    // Read from weapon stockpile depot (not from deployed armies)
    return (state.weaponStockpile?.[iso3] as Record<string, number> | undefined)?.[unitType] ?? 0;
  }
  const missileType = MARKET_MISSILE_MAP[itemType];
  if (missileType) return countryMissileStock(state, iso3, missileType);
  return 0;
}

function deductMarketItems(state: GameState, iso3: string, itemType: MilitaryMarketItemType, qty: number): boolean {
  const unitType = MARKET_UNIT_MAP[itemType];
  if (unitType) {
    // Deduct from weapon stockpile depot (not from deployed armies)
    if (!state.weaponStockpile) state.weaponStockpile = {};
    if (!state.weaponStockpile[iso3]) state.weaponStockpile[iso3] = {};
    const stockpile = state.weaponStockpile[iso3] as Record<string, number>;
    const have = stockpile[unitType] ?? 0;
    if (have < qty) return false;
    stockpile[unitType] = have - qty;
    if (stockpile[unitType] === 0) delete stockpile[unitType];
    return true;
  }
  const missileType = MARKET_MISSILE_MAP[itemType];
  if (missileType && state.missileInventory) {
    let remaining = qty;
    for (const [pid, inv] of Object.entries(state.missileInventory)) {
      if (state.provinces[pid]?.ownerCountryIso3 !== iso3) continue;
      const invTyped = inv as Record<string, number>;
      const have = invTyped[missileType] ?? 0;
      if (have <= 0) continue;
      const take = Math.min(have, remaining);
      invTyped[missileType] = have - take;
      remaining -= take;
      if (remaining <= 0) return true;
    }
    return remaining <= 0;
  }
  return false;
}

function grantMarketItems(state: GameState, iso3: string, itemType: MilitaryMarketItemType, qty: number): void {
  const unitType = MARKET_UNIT_MAP[itemType];
  if (unitType) {
    // Add to weapon stockpile depot (not directly to armies)
    if (!state.weaponStockpile) state.weaponStockpile = {};
    if (!state.weaponStockpile[iso3]) state.weaponStockpile[iso3] = {};
    const stockpile = state.weaponStockpile[iso3] as Record<string, number>;
    stockpile[unitType] = (stockpile[unitType] ?? 0) + qty;
    return;
  }
  const missileType = MARKET_MISSILE_MAP[itemType];
  if (missileType) {
    if (!state.missileInventory) state.missileInventory = {};
    // Prefer an arsenal province; fallback to most-populated
    const arsenalProvinces = Object.entries((state.arsenals ?? {}) as Record<string, number>)
      .filter(([pid]) => state.provinces[pid]?.ownerCountryIso3 === iso3)
      .sort(([, a], [, b]) => b - a);
    let targetPid: string | null = arsenalProvinces[0]?.[0] ?? null;
    if (!targetPid) {
      const ownedProvs = Object.entries(state.provinces)
        .filter(([, p]) => p.ownerCountryIso3 === iso3)
        .sort(([, a], [, b]) => b.population - a.population);
      targetPid = ownedProvs[0]?.[0] ?? null;
    }
    if (!targetPid) return;
    if (!state.missileInventory[targetPid]) state.missileInventory[targetPid] = {};
    const inv = state.missileInventory[targetPid] as Record<string, number>;
    inv[missileType] = (inv[missileType] ?? 0) + qty;
  }
}

let _mlid = 1;
function nextMarketId(): string { return `ml-${Date.now()}-${_mlid++}`; }

/**
 * Post a military equipment listing on the global market.
 * Items are deducted from the seller immediately; they are returned if the listing expires unsold.
 */
export function postMilitaryListing(
  state: GameState,
  sellerIso3: string,
  itemType: MilitaryMarketItemType,
  quantity: number,
  pricePerUnit: number,
): { ok: boolean; reason?: string } {
  if (quantity <= 0 || pricePerUnit <= 0) return { ok: false, reason: "invalid_params" };
  const available = countryMarketStock(state, sellerIso3, itemType);
  if (available < quantity) return { ok: false, reason: "insufficient_stock" };
  if (!deductMarketItems(state, sellerIso3, itemType, quantity)) return { ok: false, reason: "deduction_failed" };
  if (!state.militaryMarket) state.militaryMarket = [];
  if (state.militaryMarket.length >= 60) return { ok: false, reason: "market_full" };
  state.militaryMarket.push({ id: nextMarketId(), sellerIso3, itemType, quantity, pricePerUnit, createdTick: state.tick });
  return { ok: true };
}

/** Cancel your own listing and get the items back. */
export function cancelMilitaryListing(
  state: GameState,
  sellerIso3: string,
  listingId: string,
): { ok: boolean; reason?: string } {
  const idx = (state.militaryMarket ?? []).findIndex((l) => l.id === listingId && l.sellerIso3 === sellerIso3);
  if (idx === -1) return { ok: false, reason: "not_found" };
  const [listing] = state.militaryMarket!.splice(idx, 1);
  grantMarketItems(state, sellerIso3, listing!.itemType, listing!.quantity);
  return { ok: true };
}

/** Buy some or all of a listing. Gold is deducted from buyer and given to seller. */
export function buyMilitaryListing(
  state: GameState,
  buyerIso3: string,
  listingId: string,
  quantity: number,
): { ok: boolean; reason?: string } {
  const listing = (state.militaryMarket ?? []).find((l) => l.id === listingId);
  if (!listing) return { ok: false, reason: "not_found" };
  if (listing.sellerIso3 === buyerIso3) return { ok: false, reason: "own_listing" };
  const qty = Math.min(quantity, listing.quantity);
  if (qty <= 0) return { ok: false, reason: "invalid_quantity" };
  const totalCost = qty * listing.pricePerUnit;
  const buyerGold = state.treasury?.[buyerIso3] ?? 0;
  if (buyerGold < totalCost) return { ok: false, reason: "insufficient_gold" };
  if (!state.treasury) state.treasury = {};
  state.treasury[buyerIso3] = buyerGold - totalCost;
  state.treasury[listing.sellerIso3] = (state.treasury[listing.sellerIso3] ?? 0) + totalCost;
  grantMarketItems(state, buyerIso3, listing.itemType, qty);
  listing.quantity -= qty;
  if (listing.quantity <= 0) {
    state.militaryMarket = state.militaryMarket!.filter((l) => l.id !== listingId);
  }
  return { ok: true };
}

// ── Weapon Stockpile Production ───────────────────────────────────────────────

/** Units produced per factory level per tick. */
const WEAPON_PRODUCTION_RATES: Partial<Record<import("./military").FactoryType, Partial<Record<string, number>>>> = {
  weapon_factory:          { weapon: 0.8 },
  tank_factory:            { tank: 0.1 },
  armored_vehicle_factory: { armored_vehicle: 0.15 },
  aircraft_factory:        { fighter_jet: 0.04, bomber: 0.015, drone: 0.10 },
  helicopter_factory:      { attack_helicopter: 0.08 },
  shipyard:                { destroyer: 0.02, frigate: 0.03, submarine: 0.015, aircraft_carrier: 0.003, landing_ship: 0.02 },
  missile_factory:         { air_defense: 0.15 },
};

/**
 * Auto-produce weapons into each country's weapon stockpile based on built factories.
 * Fractional amounts accumulate in weaponStockpileAccum; whole units move to weaponStockpile.
 */
function tickWeaponProduction(state: GameState): void {
  if (!state.weaponStockpile)      state.weaponStockpile      = {};
  if (!state.weaponStockpileAccum) state.weaponStockpileAccum = {};

  // ── Domestic factories ──────────────────────────────────────────────────────
  if (state.militaryFactories) {
    for (const [iso3, factories] of Object.entries(state.militaryFactories)) {
      if (!state.weaponStockpile[iso3])      state.weaponStockpile[iso3]      = {};
      if (!state.weaponStockpileAccum[iso3]) state.weaponStockpileAccum[iso3] = {};

      const stockpile = state.weaponStockpile[iso3]!;
      const accum     = state.weaponStockpileAccum[iso3]!;

      for (const [fType, level] of Object.entries(factories) as [string, number][]) {
        if (!level || level <= 0) continue;
        const rates = WEAPON_PRODUCTION_RATES[fType as import("./military").FactoryType];
        if (!rates) continue;
        for (const [unitId, ratePerLevel] of Object.entries(rates)) {
          if (ratePerLevel == null) continue;
          accum[unitId] = (accum[unitId] ?? 0) + ratePerLevel * level;
          const whole = Math.floor(accum[unitId]!);
          if (whole > 0) {
            stockpile[unitId] = (stockpile[unitId] ?? 0) + whole;
            accum[unitId]! -= whole;
          }
        }
      }
    }
  }

  // ── Foreign factories: production goes to the INVESTOR's stockpile ──────────
  if (state.foreignFactories) {
    for (const [investorIso3, hostMap] of Object.entries(state.foreignFactories)) {
      if (!state.weaponStockpile[investorIso3])      state.weaponStockpile[investorIso3]      = {};
      if (!state.weaponStockpileAccum[investorIso3]) state.weaponStockpileAccum[investorIso3] = {};
      const stockpile = state.weaponStockpile[investorIso3]!;
      const accum     = state.weaponStockpileAccum[investorIso3]!;

      for (const [, factoryMap] of Object.entries(hostMap)) {
        for (const [fType, level] of Object.entries(factoryMap) as [string, number][]) {
          if (!level || level <= 0) continue;
          const rates = WEAPON_PRODUCTION_RATES[fType as import("./military").FactoryType];
          if (!rates) continue;
          for (const [unitId, ratePerLevel] of Object.entries(rates)) {
            if (ratePerLevel == null) continue;
            accum[unitId] = (accum[unitId] ?? 0) + ratePerLevel * level * state.speed;
            const whole = Math.floor(accum[unitId]!);
            if (whole > 0) {
              stockpile[unitId] = (stockpile[unitId] ?? 0) + whole;
              accum[unitId]! -= whole;
            }
          }
        }
      }
    }
  }
}

/** Advance foreign factory construction queue. */
function tickForeignFactoryQueue(state: GameState): void {
  if (!state.foreignFactoryQueue || state.foreignFactoryQueue.length === 0) return;
  const toRemove = new Set<string>();

  for (const item of state.foreignFactoryQueue) {
    item.ticksRemaining -= state.speed;
    if (item.ticksRemaining > 0) continue;
    toRemove.add(item.id);

    // Mark factory as built
    if (!state.foreignFactories) state.foreignFactories = {};
    if (!state.foreignFactories[item.investorIso3]) state.foreignFactories[item.investorIso3] = {};
    if (!state.foreignFactories[item.investorIso3]![item.hostIso3]) state.foreignFactories[item.investorIso3]![item.hostIso3] = {};
    const current = state.foreignFactories[item.investorIso3]![item.hostIso3]![item.factoryType] ?? 0;
    state.foreignFactories[item.investorIso3]![item.hostIso3]![item.factoryType] = current + 1;

    // Notify investor
    if (!state.gameNotifications) state.gameNotifications = [];
    state.gameNotifications.unshift({
      id: `notif_ff_built_${state.tick}_${item.investorIso3}_${item.hostIso3}`,
      type: 'foreign_factory_built',
      fromIso3: item.hostIso3,
      toIso3: item.investorIso3,
      recipientIso3: item.investorIso3,
      tick: state.tick,
      read: false,
      factoryType: item.factoryType,
    });
    state.gameNotifications = state.gameNotifications.slice(0, 50);
  }

  if (toRemove.size > 0) {
    state.foreignFactoryQueue = state.foreignFactoryQueue.filter((q) => !toRemove.has(q.id));
  }

  // AI auto-accept foreign factory proposals
  if (!state.foreignFactoryProposals) state.foreignFactoryProposals = [];
  const stillPending: typeof state.foreignFactoryProposals = [];
  for (const proposal of state.foreignFactoryProposals) {
    // Expire after 400 ticks
    if (state.tick - proposal.offeredAtTick > 400) {
      // Refund investor
      if (!state.treasury) state.treasury = {};
      const refundCost = factoryCostForLevel(proposal.factoryType, 0);
      state.treasury[proposal.investorIso3] = (state.treasury[proposal.investorIso3] ?? 0) + refundCost;
      continue;
    }
    // AI host: auto-accept based on relations
    if (state.countries[proposal.hostIso3]?.type !== 'player') {
      const rel = state.countryRelations?.[proposal.hostIso3]?.[proposal.investorIso3] ?? 0;
      const accepted = rel >= 30;
      if (accepted) {
        // Start construction
        if (!state.foreignFactoryQueue) state.foreignFactoryQueue = [];
        state.foreignFactoryQueue.push({
          id: `ffq_${Date.now()}_${Math.random().toString(36).slice(2)}`,
          investorIso3: proposal.investorIso3,
          hostIso3: proposal.hostIso3,
          factoryType: proposal.factoryType,
          ticksRemaining: FACTORY_DEFS[proposal.factoryType].buildTicks,
        });
        // Notify investor
        if (!state.gameNotifications) state.gameNotifications = [];
        state.gameNotifications.unshift({
          id: `notif_ff_acc_${state.tick}_${proposal.investorIso3}`,
          type: 'foreign_factory_accepted',
          fromIso3: proposal.hostIso3,
          toIso3: proposal.investorIso3,
          recipientIso3: proposal.investorIso3,
          tick: state.tick,
          read: false,
          factoryType: proposal.factoryType,
        });
        state.gameNotifications = state.gameNotifications.slice(0, 50);
        // Boost relation slightly
        if (!state.countryRelations) state.countryRelations = {};
        if (!state.countryRelations[proposal.hostIso3]) state.countryRelations[proposal.hostIso3] = {};
        if (!state.countryRelations[proposal.investorIso3]) state.countryRelations[proposal.investorIso3] = {};
        const curRel = state.countryRelations[proposal.hostIso3]![proposal.investorIso3] ?? 0;
        state.countryRelations[proposal.hostIso3]![proposal.investorIso3] = Math.min(100, curRel + 5);
        state.countryRelations[proposal.investorIso3]![proposal.hostIso3] = Math.min(100, curRel + 5);
      } else {
        // Reject and refund
        if (!state.treasury) state.treasury = {};
        const refundCost = factoryCostForLevel(proposal.factoryType, 0);
        state.treasury[proposal.investorIso3] = (state.treasury[proposal.investorIso3] ?? 0) + refundCost;
        if (!state.gameNotifications) state.gameNotifications = [];
        state.gameNotifications.unshift({
          id: `notif_ff_rej_${state.tick}_${proposal.investorIso3}`,
          type: 'foreign_factory_rejected',
          fromIso3: proposal.hostIso3,
          toIso3: proposal.investorIso3,
          recipientIso3: proposal.investorIso3,
          tick: state.tick,
          read: false,
          factoryType: proposal.factoryType,
        });
        state.gameNotifications = state.gameNotifications.slice(0, 50);
      }
      continue;
    }
    // Human host: keep pending
    stillPending.push(proposal);
  }
  state.foreignFactoryProposals = stillPending;
}

/**
 * Expire old listings (>300 ticks) and return unsold items to sellers.
 * AI ülkeler artık marketten doğrudan silah satın almaz — fabrika kurarak üretirler.
 * Piyasada sadece oyuncuların listelediği satışlar kalır ve onlar da marketten alıp satar.
 */
function tickMilitaryMarket(state: GameState): void {
  if (!state.militaryMarket?.length) return;
  const now = state.tick;
  const expired: MilitaryMarketListing[] = [];
  state.militaryMarket = state.militaryMarket.filter((l) => {
    if (now - l.createdTick > 300) { expired.push(l); return false; }
    return true;
  });
  for (const l of expired) grantMarketItems(state, l.sellerIso3, l.itemType, l.quantity);
}

/** A bilateral oil-for-gold trade offer between two countries. */
export interface TradeOffer {
  id: string;
  /** ISO3 of the country that proposed this offer. */
  fromIso3: string;
  /** ISO3 of the country that received this offer. */
  toIso3: string;
  /** Oil fromIso3 gives to toIso3. 0 = not selling oil. */
  sellOil: number;
  /** Gold fromIso3 receives for oil sold. */
  goldReceived: number;
  /** Oil fromIso3 receives from toIso3. 0 = not buying oil. */
  buyOil: number;
  /** Gold fromIso3 pays for oil bought. */
  goldPaid: number;
  createdTick: number;
  status: "pending" | "accepted" | "rejected";
  respondedTick?: number;
  /** Offer category. Missing on old saves means an oil offer. */
  kind?: "oil" | "military";
  /** Military offer payload. The seller and buyer are explicit because the
   * proposer can either be the buyer or the seller. */
  militarySellerIso3?: string;
  militaryBuyerIso3?: string;
  militaryItemType?: MilitaryMarketItemType;
  militaryQuantity?: number;
  militaryPricePerUnit?: number;
}

export interface NewGameOptions {
  /** See `GameState.fogOfWar`. Defaults to false (all armies visible). */
  fogOfWar?: boolean;
  /** AI aggression level. Defaults to "normal". */
  difficulty?: Difficulty;
}

export interface GameLogEntry {
  tick: number;
  message: string;
}

export type AttackResult =
  | { ok: true; captured: boolean; state: GameState }
  | { ok: false; reason: string };

// ── Build country adjacency from province neighbour data ───────────────────
function buildCountryAdjacency(): Map<string, Set<string>> {
  const adj = new Map<string, Set<string>>();
  for (const p of PROVINCES) {
    for (const nid of p.neighbors) {
      const np = PROVINCES_BY_ID.get(nid);
      if (!np || np.countryIso3 === p.countryIso3) continue;
      if (!adj.has(p.countryIso3)) adj.set(p.countryIso3, new Set());
      adj.get(p.countryIso3)!.add(np.countryIso3);
    }
  }
  return adj;
}

// ── Realistic active-duty military personnel in UNITS (1 unit = 1 000 soldiers)
// Active military personnel in thousands (1 unit = 1 000 soldiers).
// Source: IISS Military Balance 2024, Global Firepower 2024, Wikipedia.
// Countries not listed fall back to: max(5, round(population × 0.004 / 1 000)).
const COUNTRY_MILITARY_PERSONNEL: Record<string, number> = {
  // ── Major powers ──────────────────────────────────────────────────────────
  CHN: 2_035, // People's Liberation Army — world's largest standing force
  USA: 1_328, // US Armed Forces (active duty)
  IND: 1_445, // Indian Armed Forces
  RUS: 1_330, // Russian Armed Forces (expanded since 2022)
  PRK: 1_280, // Korean People's Army
  PAK:   654, // Pakistan Armed Forces
  KOR:   555, // Republic of Korea Armed Forces
  IRN:   610, // Islamic Republic of Iran Army
  VNM:   482, // Vietnam People's Army
  EGY:   439, // Egyptian Armed Forces
  IDN:   395, // Indonesian National Armed Forces
  THA:   361, // Royal Thai Armed Forces
  TUR:   355, // Turkish Armed Forces
  BRA:   334, // Brazilian Armed Forces
  MMR:   406, // Tatmadaw (Myanmar)
  DZA:   317, // Algerian People's National Army
  MEX:   278, // Mexican Armed Forces
  COL:   295, // Colombian Military Forces
  SAU:   257, // Saudi Arabian Armed Forces
  JPN:   247, // Japan Self-Defense Forces
  TWN:   163, // Republic of China Armed Forces (active)
  UKR:   900, // Armed Forces of Ukraine (wartime mobilisation)
  POL:   186, // Polish Armed Forces (growing rapidly)
  FRA:   205, // French Armed Forces
  DEU:   182, // Bundeswehr
  GBR:   149, // British Armed Forces
  ITA:   165, // Italian Armed Forces
  ESP:   121, // Spanish Armed Forces
  ISR:   170, // Israel Defense Forces
  SYR:   142, // Syrian Arab Army
  MAR:   195, // Royal Moroccan Armed Forces
  NGA:   135, // Nigerian Armed Forces
  ETH:   162, // Ethiopian National Defense Force
  SDN:   109, // Sudanese Armed Forces
  ZAF:    78, // South African National Defence Force
  CAN:    92, // Canadian Armed Forces
  AUS:    58, // Australian Defence Force
  ARG:    75, // Argentine Armed Forces
  PHL:   143, // Armed Forces of the Philippines
  MYS:   110, // Malaysian Armed Forces
  SGP:    72, // Singapore Armed Forces
  GRC:   142, // Hellenic Armed Forces
  AZE:    66, // Azerbaijan Armed Forces
  BLR:    65, // Belarusian Armed Forces
  KAZ:    39, // Kazakhstan Armed Forces
  CHL:    80, // Chilean Armed Forces
  PER:    95, // Peruvian Armed Forces
  VEN:   123, // Bolivarian Armed Forces
  CUB:    49, // Revolutionary Armed Forces of Cuba
  IRQ:   193, // Iraqi Armed Forces
  AFG:   300, // Taliban-led Afghan military forces
  // ── Europe ────────────────────────────────────────────────────────────────
  SWE:    82, // Swedish Armed Forces (NATO member since 2024)
  NLD:    41, // Royal Netherlands Armed Forces
  ROU:    70, // Romanian Armed Forces
  BGR:    30, // Bulgarian Armed Forces
  HUN:    26, // Hungarian Defence Forces (growing)
  CZE:    28, // Czech Armed Forces
  PRT:    30, // Portuguese Armed Forces
  BEL:    29, // Belgian Armed Forces
  NOR:    23, // Norwegian Armed Forces
  FIN:    22, // Finnish Defence Forces (NATO 2023)
  DNK:    17, // Royal Danish Armed Forces
  CHE:    21, // Swiss Armed Forces
  AUT:    22, // Austrian Armed Forces
  HRV:    15, // Croatian Armed Forces
  SRB:    28, // Serbian Armed Forces
  SVN:     7, // Slovenian Armed Forces
  SVK:    13, // Slovak Armed Forces
  MKD:     8, // Army of North Macedonia
  BIH:    10, // Armed Forces of Bosnia and Herzegovina
  ALB:     8, // Albanian Armed Forces
  MDA:     7, // National Army of Moldova
  GEO:    37, // Georgian Armed Forces
  ARM:    45, // Armenian Armed Forces
  LTU:    17, // Lithuanian Armed Forces
  LVA:     9, // National Armed Forces of Latvia
  EST:     7, // Estonian Defence Forces
  MNE:     2, // Montenegro Armed Forces
  // ── Middle East & Central Asia ────────────────────────────────────────────
  LBN:    72, // Lebanese Armed Forces
  JOR:   100, // Jordan Armed Forces
  KWT:    18, // Kuwait Armed Forces
  QAT:    12, // Qatar Armed Forces
  BHR:     8, // Bahrain Defence Force
  ARE:    63, // UAE Armed Forces
  OMN:    43, // Sultan's Armed Forces of Oman
  YEM:    70, // Yemeni armed factions
  LBY:    76, // Libyan National Army + GNU forces
  UZB:    48, // Uzbekistan Armed Forces
  TKM:    37, // Turkmen Armed Forces
  TJK:    10, // Tajikistan Armed Forces
  KGZ:    11, // Kyrgyz Armed Forces
  MNG:     9, // Mongolian Armed Forces
  // ── South/Southeast Asia ──────────────────────────────────────────────────
  LKA:   256, // Sri Lanka Armed Forces
  BGD:   160, // Bangladesh Armed Forces
  NPL:    96, // Nepal Army
  KHM:   124, // Royal Cambodian Armed Forces
  LAO:    29, // Lao People's Armed Forces
  // ── Africa ────────────────────────────────────────────────────────────────
  TUN:    35, // Tunisian Armed Forces
  CMR:    14, // Cameroonian Armed Forces
  MLI:    21, // Malian Armed Forces
  BFA:    11, // Armed Forces of Burkina Faso
  NER:    10, // Niger Armed Forces
  TCD:    30, // Chadian Armed Forces
  SEN:    18, // Senegalese Armed Forces
  GHA:    16, // Ghana Armed Forces
  CIV:    22, // Armed Forces of Ivory Coast
  COD:   134, // Armed Forces of the DRC
  AGO:   107, // Angolan Armed Forces
  MOZ:    12, // Mozambican Armed Forces
  ZMB:    16, // Zambia Army
  ZWE:    30, // Zimbabwe Defence Forces
  BWA:     9, // Botswana Defence Force
  TZA:    25, // Tanzania People's Defence Force
  KEN:    24, // Kenya Defence Forces
  UGA:    46, // Uganda People's Defence Force
  RWA:    33, // Rwanda Defence Force
  BDI:    25, // National Defence Force of Burundi
  SOM:    20, // Somali National Army
  DJI:    11, // Djibouti Armed Forces
  ERI:   200, // Eritrean Defence Forces
  MDG:    14, // Madagascar Armed Forces
  MWI:     8, // Malawi Defence Force
  NAM:     9, // Namibian Defence Force
  // ── Americas ──────────────────────────────────────────────────────────────
  PRY:    16, // Armed Forces of Paraguay
  BOL:    46, // Bolivian Armed Forces
  ECU:    40, // Ecuadorian Armed Forces
  URY:    25, // Uruguayan Armed Forces
  GTM:    18, // Guatemalan Army
  HND:    16, // Honduras Armed Forces
  SLV:    25, // El Salvador Armed Forces
  NIC:    12, // Nicaraguan Army
  DOM:    56, // Dominican Republic Armed Forces
  JAM:     3, // Jamaica Defence Force
  TTO:     5, // Trinidad and Tobago Defence Force
  HTI:     2, // Haitian National Police / Armed Forces (reformed 2017)
  // ── Kıbrıs ────────────────────────────────────────────────────────────────
  CYP:    12, // Kıbrıs Ulusal Muhafızları (Republic of Cyprus National Guard)
  CYN:     5, // KKTC Güvenlik Kuvvetleri (Turkish Republic of Northern Cyprus)
  // ── Zero / Near-zero ──────────────────────────────────────────────────────
  PAN:     0, // Panama has no military (abolished 1990)
  CRI:     0, // Costa Rica has no military (abolished 1948)
  HKG:     0, // Hong Kong — PLA garrison counted under CHN
  ISL:     1, // Iceland has no military (NATO, Coast Guard only)
  NZL:    10, // New Zealand Defence Force
};

/**
 * Build a realistic unit composition from a total-personnel count.
 * personnel is in UNITS (1 unit = 1 000 soldiers).
 * Heavy equipment counts are capped at realistic maxima; infantry absorbs
 * the remainder (the bulk of any real military).
 */
function buildStartingComposition(personnel: number): Partial<Record<string, number>> {
  const comp: Record<string, number> = {};
  if (personnel <= 0) return comp;
  if (personnel < 3) { comp.infantry = personnel; return comp; }

  const tanks   = Math.min(Math.floor(personnel / 200),   8);
  const apc     = Math.min(Math.floor(personnel / 100),  15);
  const arty    = Math.min(Math.floor(personnel / 500),   5);
  const airdef  = Math.min(Math.floor(personnel / 700),   3);
  const jets    = Math.min(Math.floor(personnel / 800),   4);
  const helos   = Math.min(Math.floor(personnel / 1_000), 2);
  const special = Math.min(Math.floor(personnel * 0.004), 6);

  // manpower consumed by heavy units (per unit)
  const heavyMp = tanks*3 + apc*2 + arty*3 + airdef*4 + jets*3 + helos*3 + special*1;
  const infantry = Math.max(1, personnel - heavyMp);

  comp.infantry = infantry;
  if (special > 0) comp.special_forces = special;
  if (tanks   > 0) comp.tank            = tanks;
  if (apc     > 0) comp.armored_vehicle = apc;
  if (arty    > 0) comp.artillery       = arty;
  if (airdef  > 0) comp.air_defense     = airdef;
  if (jets    > 0) comp.fighter_jet     = jets;
  if (helos   > 0) comp.attack_helicopter = helos;

  return comp;
}

// ── Starting treasury per country (gold) — based on real-world economic power ─
// Approximate tiers: superpower ~4000-5000, major economy ~1500-2500,
// regional power ~700-1400, developing ~350-650. Default fallback: 350.
const STARTING_TREASURY: Record<string, number> = {
  // Superpowers
  USA: 5000, CHN: 4500,
  // Major economies
  DEU: 2500, JPN: 2400, GBR: 2200, FRA: 2200, IND: 2000,
  ITA: 1800, KOR: 1800, CAN: 1800, AUS: 1800, RUS: 1500, BRA: 1500,
  // Upper-middle economies
  ESP: 1200, NLD: 1200, CHE: 1300, SWE: 1100, NOR: 1100,
  SAU: 1400, ARE: 1300, TWN: 1200, ISR: 1000, DNK: 1000,
  IRL: 1000, AUT: 1000, BEL: 1000, FIN: 900, POL: 900,
  SGP: 1100, HKG: 1000, MEX: 1000,
  // Regional economies
  MYS: 800, THA: 750, CHL: 750, PRT: 800, CZE: 850, IDN: 900,
  GRC: 700, HUN: 700, KAZ: 700, ARG: 650, COL: 600, ZAF: 700,
  IRN: 700, EGY: 600, DZA: 550, UKR: 500, ROU: 600, VNM: 550,
  PHL: 550, NGA: 500, PAK: 500, TUR: 900, BGD: 400, IRQ: 450,
  LBN: 400, SYR: 250, MNG: 350, UZB: 350, TWN_PLACEHOLDER: 1200,
  // Small European states
  LUX: 900, MLT: 450, ISL: 500, ALB: 350, SVN: 500, HRV: 500,
  SVK: 550, BGR: 500, SRB: 450, MNE: 350, BIH: 350, MDA: 300,
  BLR: 450, LTU: 500, LVA: 450, EST: 550, MKD: 350,
  // Others
  XKX: 280, KOS: 280, DOM: 380, GTM: 340, OMN: 700,
};

export function createInitialState(
  playerAssignments: Record<string, string>, // countryIso3 -> playerId
  options?: NewGameOptions,
): GameState {
  const provinces: Record<string, ProvinceState> = {};
  const armies: Record<string, ArmyState> = {};

  // ── First pass: initialise provinces ─────────────────────────────────────
  for (const p of PROVINCES) {
    const population = realWorldPopulationFor(p.id);
    provinces[p.id] = {
      ownerCountryIso3: p.countryIso3,
      population,
      army: 0, // synced below after army creation
    };
  }

  // ── Find capital per country (curated province map → population fallback) ──
  // CAPITAL_PROVINCES maps ISO3 → the province ID that corresponds to the real
  // capital city region (e.g. NOR-16 = Oslo, FRA-76 = Paris, MKD-6 = Skopje).
  // This is also the province protected from visual merging on the map, so the
  // capital region is always visible as its own display province.
  const capitalByCountry = new Map<string, string>();
  const capitalData = CAPITAL_PROVINCES as Record<string, string>;
  for (const [iso3, capitalId] of Object.entries(capitalData)) {
    if (PROVINCES_BY_ID.has(capitalId)) capitalByCountry.set(iso3, capitalId);
  }
  // Fallback for any country not in the curated map: pick most-populated province.
  const provPopCache = new Map<string, number>();
  for (const p of PROVINCES) {
    const pop = realWorldPopulationFor(p.id);
    provPopCache.set(p.id, pop);
    if (capitalByCountry.has(p.countryIso3)) continue;
    const existing    = capitalByCountry.get(p.countryIso3);
    const existingPop = existing ? (provPopCache.get(existing) ?? 0) : 0;
    if (!existing || pop > existingPop) capitalByCountry.set(p.countryIso3, p.id);
  }

  // ── Create one realistic army per country at its capital ──────────────────
  for (const [iso3, capitalId] of capitalByCountry) {
    const countryPop  = COUNTRY_POPULATIONS[iso3] ?? 1_000_000;
    const personnel   = COUNTRY_MILITARY_PERSONNEL[iso3] ?? Math.max(5, Math.round(countryPop * 0.004 / 1_000));
    const composition = buildStartingComposition(personnel);
    let hc = 0;
    for (const v of Object.values(composition)) hc += v ?? 0;
    if (hc === 0) continue;

    const armyId      = `army_start_${iso3}`;
    armies[armyId]    = {
      id: armyId,
      countryIso3: iso3,
      provinceId: capitalId,
      composition,
      morale: 75,
      fatigue: 0,
      supply: 100,
      order: { type: "hold" },
    };
    const prov = provinces[capitalId];
    if (prov) prov.army = hc ?? 0;
  }

  // ── All countries (players and bots) start with no factories ────────────
  // Bots build their own factories during the game via the AI factory logic.
  const militaryFactories: Record<string, Partial<Record<FactoryType, number>>> = {};

  const countries: Record<string, CountryController> = {};
  const countryIso3s = new Set(PROVINCES.map((p) => p.countryIso3));
  const treasury: Record<string, number> = {};
  for (const iso3 of countryIso3s) {
    const playerId = playerAssignments[iso3];
    countries[iso3] = playerId
      ? { type: "player", playerId }
      : { type: "ai" };
    treasury[iso3] = STARTING_TREASURY[iso3] ?? 350;
  }

  // ── Initialise bilateral relations ────────────────────────────────────────
  // Each neighbouring country pair gets a random starting score:
  //   -80..+30 so some borders start hot, others stay cold.
  // Non-neighbours have no entry (treated as 0 / neutral, AI won't cross
  // a non-border anyway so it doesn't matter).
  const countryRelations: Record<string, Record<string, number>> = {};
  const adj = buildCountryAdjacency();

  const seenPairs = new Set<string>();
  for (const [iso3, neighbors] of adj) {
    for (const niso3 of neighbors) {
      const pairKey = iso3 < niso3 ? `${iso3}|${niso3}` : `${niso3}|${iso3}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      // Deterministically seeded-ish random so different runs feel different
      const base = Math.floor(Math.random() * 120) - 50; // -50..+70
      // Religion bonus: same sect +15, same religion +8
      const relBonus = religionRelationBonus(iso3, niso3);
      const score = Math.max(-100, Math.min(100, base + relBonus));
      if (!countryRelations[iso3]) countryRelations[iso3] = {};
      if (!countryRelations[niso3]) countryRelations[niso3] = {};
      countryRelations[iso3][niso3] = score;
      countryRelations[niso3][iso3] = score;
    }
  }

  // ── Pre-build 1 oil well per oil-producing country (first oil province) ──
  const oilWells: Record<string, number> = {};
  const seenOilCountry = new Set<string>();
  for (const pid of OIL_PROVINCES) {
    const staticProv = PROVINCES_BY_ID.get(pid);
    if (!staticProv) continue;
    const iso3 = staticProv.countryIso3;
    if (seenOilCountry.has(iso3)) continue;
    if (provinces[pid]) {
      oilWells[pid] = 1;
      seenOilCountry.add(iso3);
    }
  }

  // ── Pre-build 1 port for EVERY country with a coastline (players included) ──
  // All coastal countries start with a level-1 port so naval recruitment is
  // available from day one without needing to build a port first.
  // Pick the capital province if it is coastal; otherwise pick the first
  // coastal province belonging to that country.
  const provincePorts: Record<string, number> = {};
  const allCountryIso3s = new Set(PROVINCES.map((p) => p.countryIso3));
  for (const iso3 of allCountryIso3s) {
    if (iso3 === "POL") {
      for (const provinceId of ["POL-0", "POL-1", "POL-3"]) {
        if (provinces[provinceId]) provincePorts[provinceId] = 1;
      }
      continue;
    }
    if (iso3 === "ALB") {
      for (const provinceId of ["ALB-0", "ALB-1", "ALB-2", "ALB-10", "ALB-11", "ALB-4"]) {
        if (provinces[provinceId]) provincePorts[provinceId] = 1;
      }
      continue;
    }
    if (iso3 === "MNE") {
      for (const provinceId of ["MNE-6", "MNE-7", "MNE-18", "MNE-2", "MNE-0", "MNE-1", "MNE-3"]) {
        if (provinces[provinceId]) provincePorts[provinceId] = 1;
      }
      continue;
    }
    if (iso3 === "SVN") {
      if (provinces["SVN-31"]) provincePorts["SVN-31"] = 1;
      continue;
    }
    if (iso3 === "BIH") {
      if (provinces["BIH-4"]) provincePorts["BIH-4"] = 1;
      continue;
    }
    if (["ISL", "MLT", "CYP", "CYN", "MCO"].includes(iso3)) {
      for (const provinceId of PROVINCE_IDS_BY_COUNTRY.get(iso3) ?? []) {
        if (provinces[provinceId]) provincePorts[provinceId] = 1;
      }
      continue;
    }
    // Lithuania's designated harbour is Klaipėda County.
    if (iso3 === "LTU" && provinces["LTU-8"]) {
      provincePorts["LTU-8"] = 1;
      continue;
    }
    const capId = capitalByCountry.get(iso3);
    // Prefer the capital if it is a coastal land province
    if (capId && isCoastalProvince(capId) && provinces[capId]) {
      provincePorts[capId] = 1;
      continue;
    }
    // Fall back to the first coastal province owned by this country
    const countryProvIds = PROVINCE_IDS_BY_COUNTRY.get(iso3) ?? [];
    const coastalPid = countryProvIds.find((pid) => isCoastalProvince(pid) && provinces[pid]);
    if (coastalPid) {
      provincePorts[coastalPid] = 1;
    }
  }

  return {
    tick: 0,
    gameDays: 0,
    speed: 1,
    paused: false,
    provinces,
    countries,
    countryOverrides: {},
    log: [],
    atWarWith: [],
    warsByCountry: {},
    borderPassAgreements: {},
    countryRelations,
    armies,
    commanders: {},
    militaryFactories,
    factoryQueue: [],
    treasury,
    oilWells,
    provincePorts,
    fogOfWar: options?.fogOfWar ?? false,
    difficulty: options?.difficulty ?? "normal",
  };
}

/** Rename a country. Pass an empty/whitespace-only name to clear the override (revert to default). */
export function setCountryName(state: GameState, iso3: string, name: string): GameState {
  if (!state.countryOverrides) state.countryOverrides = {};
  const trimmed = name.trim().slice(0, 40);
  const existing = state.countryOverrides[iso3] ?? {};
  if (trimmed) {
    state.countryOverrides[iso3] = { ...existing, name: trimmed };
  } else {
    const { name: _drop, ...rest } = existing;
    if (Object.keys(rest).length > 0) state.countryOverrides[iso3] = rest;
    else delete state.countryOverrides[iso3];
  }
  return state;
}

/** Choose a historical/alternate flag for a country. Pass null/undefined to revert to the default flag. */
export function setCountryFlag(state: GameState, iso3: string, flagId: string | null | undefined): GameState {
  if (!state.countryOverrides) state.countryOverrides = {};
  const existing = state.countryOverrides[iso3] ?? {};
  if (flagId) {
    state.countryOverrides[iso3] = { ...existing, flagId };
  } else {
    const { flagId: _drop, ...rest } = existing;
    if (Object.keys(rest).length > 0) state.countryOverrides[iso3] = rest;
    else delete state.countryOverrides[iso3];
  }
  return state;
}

/**
 * Formally declare war on a country (player action).
 * - Adds the target to state.atWarWith
 * - Sets bilateral relation to -100
 */
export function declareWar(state: GameState, targetIso3: string): GameState {
  if (!state.atWarWith) state.atWarWith = [];
  if (!state.atWarWith.includes(targetIso3)) {
    state.atWarWith.push(targetIso3);
  }
  // Also update warsByCountry so border-crossing checks (advanceArmyMovement)
  // work uniformly for both single-player and multiplayer.
  const playerIso3 = Object.entries(state.countries).find(
    ([, c]) => c.type === "player",
  )?.[0];
  if (playerIso3) {
    declareWarForCountry(state, playerIso3, targetIso3);
  } else {
    if (!state.countryRelations) state.countryRelations = {};
    if (!state.countryRelations[targetIso3]) state.countryRelations[targetIso3] = {};
    // fallback — update relations directly
    state.countryRelations[targetIso3][targetIso3] = -100;
  }
  return state;
}

const MAX_LOG = 30;

function pushLog(state: GameState, message: string): void {
  if (!Array.isArray(state.log)) state.log = [];
  state.log.push({ tick: state.tick, message });
  if (state.log.length > MAX_LOG) {
    state.log.splice(0, state.log.length - MAX_LOG);
  }
}

export interface TickStateOptions {
  /**
   * Skip army-movement stepping inside this tick. Used by the multiplayer
   * host, which advances movement itself on a separate, higher-frequency
   * cadence (see military.ts advanceArmyMovement) so army tokens glide
   * smoothly instead of jumping once per (fixed 1 Hz) simulation tick.
   * Single-player leaves this unset — movement stays folded into the
   * worker's own tick cadence as before.
   */
  skipMovement?: boolean;
  /**
   * Skip province population growth and treasury update.
   * Multiplayer host uses this to defer those O(4000) loops to a
   * setTimeout(0) macrotask so they don't block the current paint frame.
   * Call tickProvincePopulation() + tickTreasury() shortly after.
   */
  skipEconomy?: boolean;
  /**
   * Skip the AI decision pass entirely.
   * Multiplayer host uses this and instead calls tickAIBatch() on a
   * staggered schedule (one batch per 100 ms) so ~200 AI countries are
   * spread across ten 100 ms windows instead of all running at once
   * on the exact millisecond a new day begins.
   */
  skipAI?: boolean;
}

// ── Extracted helpers — exported so the multiplayer host can call them on
// its own schedule (deferred economy, staggered AI batches). ──────────────

/**
 * Apply monthly population growth to every province.
 * Fires only on the 1st of each in-game month (month-boundary tick).
 * Growth is ~0.2% per month (≈2.4% per year).
 */
export function tickProvincePopulation(state: GameState): void {
  const days = state.gameDays ?? state.tick;
  const today     = tickToGameDate(Math.floor(days));
  const yesterday = tickToGameDate(Math.floor(days) - (state.speed ?? 1));
  if (today.month === yesterday.month && today.year === yesterday.year) return;

  const growth = 1.002; // 0.2% per month
  for (const id in state.provinces) {
    const prov = state.provinces[id]!;
    prov.population = Math.min(500_000_000, Math.round(prov.population * growth));
  }
}

/**
 * Real-world oil production per country ISO3 (barrels/day — game-scaled units).
 * Only major producers are listed; unlisted countries produce 0.
 */
export const OIL_WELL_BASE_COST = 50;
const OIL_WELL_PRODUCTION_BONUS = 0.5; // +50% oil output per well level

/** Gold value per unit of oil in bilateral trades. */
export const OIL_GOLD_RATE = 5;

const OIL_PRODUCTION: Record<string, number> = {
  USA: 7, RUS: 4, SAU: 4, IRN: 2, IRQ: 2, ARE: 2, KWT: 1, BRA: 1,
  NOR: 1, KAZ: 1, QAT: 1, NGA: 1, MEX: 1, GBR: 0.4, DZA: 0.4, AZE: 0.4,
  LBY: 0.4, AGO: 0.4, EGY: 0.4, IDN: 0.4, OMN: 0.4, VEN: 0.4, COL: 0.4, ECU: 0.4,
  GAB: 0.4, CMR: 0.4, COD: 0.4, GNQ: 0.4, TCD: 0.4, SSD: 0.4, SDN: 0.4, YEM: 0.4,
  SYR: 0.4, TKM: 0.4, UZB: 0.4, MYS: 0.4, BRN: 0.4, TTO: 0.4, ARG: 0.4, PER: 0.4,
};

/** ISO3 codes of all oil-producing countries (for UI checks and oil-well validation). */
export const OIL_PRODUCING_COUNTRIES: ReadonlySet<string> = new Set(Object.keys(OIL_PRODUCTION));

/**
 * Set of province IDs that have real-world oil deposits.
 * Only these provinces can host oil wells or generate oil income.
 */
export const OIL_PROVINCES: ReadonlySet<string> = new Set(OIL_PROVINCES_DATA as string[]);

/** Pre-computed count of oil provinces per original country (for production distribution). */
const OIL_PROVINCE_COUNT_BY_COUNTRY: Record<string, number> = {};
for (const pid of OIL_PROVINCES) {
  const sp = PROVINCES_BY_ID.get(pid);
  if (sp) OIL_PROVINCE_COUNT_BY_COUNTRY[sp.countryIso3] = (OIL_PROVINCE_COUNT_BY_COUNTRY[sp.countryIso3] ?? 0) + 1;
}

/**
 * Accumulate oil for each country based on the oil-bearing provinces they currently own.
 * Only provinces in OIL_PROVINCES contribute oil. Production is split equally among a
 * country's original oil provinces (so capturing one oil province gives a fraction of that
 * country's total output). Well bonuses multiply the per-province share.
 */
export function tickOil(state: GameState): void {
  if (!state.oil) state.oil = {};
  const ownerOilAccum: Record<string, number> = {};
  for (const pid of OIL_PROVINCES) {
    const prov = state.provinces[pid];
    if (!prov) continue;
    const staticProv = PROVINCES_BY_ID.get(pid);
    if (!staticProv) continue;
    const prod = OIL_PRODUCTION[staticProv.countryIso3];
    if (!prod) continue;
    const oilProvCount = OIL_PROVINCE_COUNT_BY_COUNTRY[staticProv.countryIso3] ?? 1;
    const wellLevel = state.oilWells?.[pid] ?? 0;
    const wellBonus = 1 + wellLevel * OIL_WELL_PRODUCTION_BONUS;
    ownerOilAccum[prov.ownerCountryIso3] = (ownerOilAccum[prov.ownerCountryIso3] ?? 0) + (prod / oilProvCount) * wellBonus;
  }
  for (const [iso3, rate] of Object.entries(ownerOilAccum)) {
    state.oil[iso3] = (state.oil[iso3] ?? 0) + rate * state.speed;
  }
}

/**
 * Build an oil well on a specific province (province-level, instant build).
 * Only provinces in OIL_PROVINCES (real-world oil deposits) can have wells.
 * Each level boosts that province's oil output by +50%.
 */
export function buildOilWell(
  state: GameState,
  countryIso3: string,
  provinceId: string,
): { ok: true } | { ok: false; reason: string } {
  const prov = state.provinces[provinceId];
  if (!prov || prov.ownerCountryIso3 !== countryIso3) return { ok: false, reason: "not_owned" };
  if (!OIL_PROVINCES.has(provinceId)) return { ok: false, reason: "no_oil" };
  const currentLevel = state.oilWells?.[provinceId] ?? 0;
  const cost = Math.round(OIL_WELL_BASE_COST * Math.pow(1.5, currentLevel));
  if (!spendTreasury(state, countryIso3, cost)) return { ok: false, reason: "insufficient_funds" };
  if (!state.oilWells) state.oilWells = {};
  state.oilWells[provinceId] = currentLevel + 1;
  return { ok: true };
}

/**
 * Execute an immediate bilateral trade between two countries.
 * playerSellsOil / playerReceivesGold : player gives oil, receives gold (sell side).
 * playerBuysOil  / playerPaysGold     : player receives oil, gives gold (buy side).
 * Both amounts are set explicitly by the player — no fixed rate.
 */
export function tradeOil(
  state: GameState,
  playerIso3: string,
  targetIso3: string,
  playerSellsOil: number,
  playerReceivesGold: number,
  playerBuysOil: number,
  playerPaysGold: number,
): { ok: true } | { ok: false; reason: string } {
  if (!state.oil)      state.oil      = {};
  if (!state.treasury) state.treasury = {};
  const playerOil  = state.oil[playerIso3]       ?? 0;
  const targetOil  = state.oil[targetIso3]        ?? 0;
  const playerGold = state.treasury[playerIso3]   ?? 0;
  const targetGold = state.treasury[targetIso3]   ?? 650;
  if (playerSellsOil     > playerOil)   return { ok: false, reason: "insufficient_oil" };
  if (playerBuysOil      > targetOil)   return { ok: false, reason: "target_insufficient_oil" };
  if (playerPaysGold     > playerGold)  return { ok: false, reason: "insufficient_funds" };
  if (playerReceivesGold > targetGold)  return { ok: false, reason: "target_insufficient_funds" };
  state.oil[playerIso3]      = playerOil  - playerSellsOil  + playerBuysOil;
  state.oil[targetIso3]      = targetOil  + playerSellsOil  - playerBuysOil;
  state.treasury[playerIso3] = playerGold - playerPaysGold  + playerReceivesGold;
  state.treasury[targetIso3] = targetGold + playerPaysGold  - playerReceivesGold;
  return { ok: true };
}

// ── Trade offer system ────────────────────────────────────────────────────

/** Propose a new trade offer. Returns the generated offer id. */
export function proposeTradeOffer(
  state: GameState,
  fromIso3: string,
  toIso3: string,
  sellOil: number,
  goldReceived: number,
  buyOil: number,
  goldPaid: number,
): string {
  if (!state.tradeOffers) state.tradeOffers = [];
  const id = `to_${state.tick}_${fromIso3}_${Math.random().toString(36).slice(2, 6)}`;
  state.tradeOffers.push({ id, fromIso3, toIso3, sellOil, goldReceived, buyOil, goldPaid, createdTick: state.tick, status: "pending", kind: "oil" });
  return id;
}

/** Accept a pending trade offer, executing the bilateral transfer. */
export function acceptTradeOffer(state: GameState, offerId: string): { ok: boolean; reason?: string } {
  const offer = state.tradeOffers?.find((o) => o.id === offerId && o.status === "pending");
  if (!offer) return { ok: false, reason: "Teklif bulunamadı" };
  if (offer.kind === "military") {
    if (!offer.militarySellerIso3 || !offer.militaryBuyerIso3 || !offer.militaryItemType) {
      return { ok: false, reason: "Geçersiz askeri teklif" };
    }
    const result = executeMilitaryTrade(
      state,
      offer.militaryBuyerIso3,
      offer.militarySellerIso3,
      offer.militaryItemType,
      offer.militaryQuantity ?? 0,
      offer.militaryPricePerUnit ?? 0,
    );
    if (result.ok) { offer.status = "accepted"; offer.respondedTick = state.tick; }
    return result;
  }
  const result = tradeOil(state, offer.fromIso3, offer.toIso3, offer.sellOil, offer.goldReceived, offer.buyOil, offer.goldPaid);
  if (result.ok) { offer.status = "accepted"; offer.respondedTick = state.tick; }
  return result;
}

/** Reject a pending trade offer without executing any transfer. */
export function rejectTradeOffer(state: GameState, offerId: string): void {
  const offer = state.tradeOffers?.find((o) => o.id === offerId && o.status === "pending");
  if (offer) { offer.status = "rejected"; offer.respondedTick = state.tick; }
}

/**
 * Direct bilateral military equipment trade between two countries.
 * buyerIso3 pays gold; sellerIso3 delivers items immediately.
 * Used by the in-panel trade UI for both SP and MP.
 */
function executeMilitaryTrade(
  state: GameState,
  buyerIso3: string,
  sellerIso3: string,
  itemType: MilitaryMarketItemType,
  quantity: number,
  pricePerUnit: number,
): { ok: boolean; reason?: string } {
  if (quantity <= 0 || pricePerUnit < 0) return { ok: false, reason: "invalid_params" };
  const totalCost = Math.round(quantity * pricePerUnit);
  const buyerGold = state.treasury?.[buyerIso3] ?? 0;
  if (buyerGold < totalCost) return { ok: false, reason: "insufficient_gold" };
  const sellerStock = countryMarketStock(state, sellerIso3, itemType);
  if (sellerStock < quantity) return { ok: false, reason: "insufficient_stock" };
  if (!deductMarketItems(state, sellerIso3, itemType, quantity)) return { ok: false, reason: "deduction_failed" };
  if (!state.treasury) state.treasury = {};
  state.treasury[buyerIso3] = buyerGold - totalCost;
  state.treasury[sellerIso3] = (state.treasury[sellerIso3] ?? 0) + totalCost;
  grantMarketItems(state, buyerIso3, itemType, quantity);
  return { ok: true };
}

/** Create a pending military equipment offer. Nothing is transferred until
 * the recipient accepts, so both sides can reject or counter the proposal. */
export function proposeMilitaryTradeOffer(
  state: GameState,
  fromIso3: string,
  toIso3: string,
  sellerIso3: string,
  buyerIso3: string,
  itemType: MilitaryMarketItemType,
  quantity: number,
  pricePerUnit: number,
): string {
  if (fromIso3 === toIso3 || quantity <= 0 || pricePerUnit < 0) return "";
  if (sellerIso3 !== fromIso3 && sellerIso3 !== toIso3) return "";
  if (buyerIso3 !== fromIso3 && buyerIso3 !== toIso3) return "";
  if (sellerIso3 === buyerIso3) return "";
  if (countryMarketStock(state, sellerIso3, itemType) < quantity) return "";
  if ((state.treasury?.[buyerIso3] ?? 0) < Math.round(quantity * pricePerUnit)) return "";
  if (!state.tradeOffers) state.tradeOffers = [];
  const id = `mo_${state.tick}_${fromIso3}_${Math.random().toString(36).slice(2, 6)}`;
  state.tradeOffers.push({
    id,
    fromIso3,
    toIso3,
    sellOil: 0,
    goldReceived: 0,
    buyOil: 0,
    goldPaid: 0,
    createdTick: state.tick,
    status: "pending",
    kind: "military",
    militarySellerIso3: sellerIso3,
    militaryBuyerIso3: buyerIso3,
    militaryItemType: itemType,
    militaryQuantity: quantity,
    militaryPricePerUnit: pricePerUnit,
  });
  return id;
}

/** Reject a military offer and create a new offer with the sides reversed. */
export function counterMilitaryTradeOffer(
  state: GameState,
  originalOfferId: string,
  counterFromIso3: string,
  itemType: MilitaryMarketItemType,
  quantity: number,
  pricePerUnit: number,
): string {
  const original = state.tradeOffers?.find((o) => o.id === originalOfferId && o.kind === "military");
  if (!original || !original.militarySellerIso3 || !original.militaryBuyerIso3) return "";
  if (original.toIso3 !== counterFromIso3) return "";
  rejectTradeOffer(state, originalOfferId);
  return proposeMilitaryTradeOffer(
    state,
    counterFromIso3,
    original.fromIso3,
    original.militarySellerIso3,
    original.militaryBuyerIso3,
    itemType,
    quantity,
    pricePerUnit,
  );
}

/**
 * Reject the original offer and propose a counter-offer in the opposite direction.
 * Returns the id of the new counter-offer.
 */
export function counterTradeOffer(
  state: GameState,
  originalOfferId: string,
  counterFromIso3: string,
  sellOil: number,
  goldReceived: number,
  buyOil: number,
  goldPaid: number,
): string {
  const original = state.tradeOffers?.find((o) => o.id === originalOfferId);
  rejectTradeOffer(state, originalOfferId);
  const toIso3 = original?.fromIso3 ?? "";
  return proposeTradeOffer(state, counterFromIso3, toIso3, sellOil, goldReceived, buyOil, goldPaid);
}

/**
 * Tick trade offers:
 * - Clean up resolved offers older than 20 ticks (UI feedback window).
 * - Auto-expire pending offers after 60 ticks.
 * - AI auto-responds to offers addressed to AI countries after a 15-tick delay.
 * - AI countries independently decide whether to sell surplus oil or equipment.
 *
 * AI proposals deliberately do not use one global "has pending offer" flag.
 * Each country has its own stock, treasury, relation to the player and war
 * situation, so several sensible offers can coexist in the same inbox.
 */
export function tickTradeOffers(state: GameState): void {
  if (!state.tradeOffers) state.tradeOffers = [];
  const now = state.tick;

  // Remove fully resolved entries that are old enough to no longer need UI display
  state.tradeOffers = state.tradeOffers.filter(
    (o) => o.status === "pending" || now - (o.respondedTick ?? o.createdTick) < 20,
  );
  const allTradeOffers = state.tradeOffers;

  for (const offer of state.tradeOffers) {
    if (offer.status !== "pending") continue;

    // Auto-expire after 60 ticks
    if (now - offer.createdTick > 60) {
      offer.status = "rejected";
      offer.respondedTick = now;
      continue;
    }

    // Only auto-respond for offers addressed to AI-controlled countries
    if (state.countries[offer.toIso3]?.type === "player") continue;
    // 15-tick "deliberation" delay (~15 seconds at 1x speed)
    if (now - offer.createdTick < 15) continue;

    if (offer.kind === "military") {
      const quantity = offer.militaryQuantity ?? 0;
      const price = offer.militaryPricePerUnit ?? 0;
      const itemType = offer.militaryItemType;
      const seller = offer.militarySellerIso3;
      const buyer = offer.militaryBuyerIso3;
      const accepted = !!itemType && !!seller && !!buyer &&
        countryMarketStock(state, seller, itemType) >= quantity &&
        (state.treasury?.[buyer] ?? 0) >= Math.round(quantity * price) &&
        price >= 0;
      const result = accepted
        ? executeMilitaryTrade(state, buyer!, seller!, itemType!, quantity, price)
        : { ok: false as const };
      offer.status = result.ok ? "accepted" : "rejected";
      offer.respondedTick = now;
      continue;
    }

    const oilUnits = offer.sellOil + offer.buyOil;
    const goldUnits = offer.goldReceived + offer.goldPaid;
    const rate = oilUnits > 0 ? goldUnits / oilUnits : 0;
    // Accept if the price is within 40 %–300 % of the market rate
    const isReasonable = rate >= OIL_GOLD_RATE * 0.4 && rate <= OIL_GOLD_RATE * 3;
    const result = isReasonable
      ? tradeOil(state, offer.fromIso3, offer.toIso3, offer.sellOil, offer.goldReceived, offer.buyOil, offer.goldPaid)
      : { ok: false as const };
    offer.status = result.ok ? "accepted" : "rejected";
    offer.respondedTick = now;
  }

  const playerEntries = Object.entries(state.countries).filter(([, ctrl]) => ctrl?.type === "player");
  const aiEntries = Object.entries(state.countries).filter(([, ctrl]) => ctrl?.type !== "player");

  const relationBetween = (aIso3: string, bIso3: string): number =>
    state.countryRelations?.[aIso3]?.[bIso3] ?? state.countryRelations?.[bIso3]?.[aIso3] ?? 0;

  const isAtWar = (aIso3: string, bIso3: string): boolean =>
    (state.warsByCountry?.[aIso3] ?? []).includes(bIso3) ||
    (state.warsByCountry?.[bIso3] ?? []).includes(aIso3) ||
    (state.countries[aIso3]?.type === "player" && (state.atWarWith ?? []).includes(bIso3)) ||
    (state.countries[bIso3]?.type === "player" && (state.atWarWith ?? []).includes(aIso3));

  const pendingOilCommitted = (fromIso3: string, toIso3: string): number =>
    allTradeOffers.reduce(
      (sum, offer) => sum + (
        offer.status === "pending" &&
        offer.kind !== "military" &&
        offer.fromIso3 === fromIso3 &&
        offer.toIso3 === toIso3
          ? offer.sellOil
          : 0
      ),
      0,
    );

  const pendingMilitaryCommitted = (
    fromIso3: string,
    toIso3: string,
    itemType: MilitaryMarketItemType,
  ): number =>
    allTradeOffers.reduce(
      (sum, offer) => sum + (
        offer.status === "pending" &&
        offer.kind === "military" &&
        offer.fromIso3 === fromIso3 &&
        offer.toIso3 === toIso3 &&
        offer.militaryItemType === itemType
          ? offer.militaryQuantity ?? 0
          : 0
      ),
      0,
    );

  // ── AI petrol teklifleri (her 240 tick'te bir ≈ 4 dakika) ───────────────────
  // Kural 1: Sadece gerçek petrol üreticisi ülkeler (rawOil >= 50 VE surplus >= 20) satar.
  // Kural 2: Toplam bekleyen petrol teklifi sayısı 3'ü geçemez — inbox dolmaz.
  // Kural 3: Petrolü az olan ülke ucuz fiyat veremez; fiyat stok bolluğuna göre hesaplanır.
  // Kural 4: Her döngüde sadece en fazla 2 yeni teklif oluşturulur.
  if (now > 0 && now % 240 === 0) {
    for (const [playerIso3] of playerEntries) {
      const playerGold = state.treasury?.[playerIso3] ?? 0;
      const playerOil  = Math.floor(state.oil?.[playerIso3] ?? 0);
      if (playerGold <= 50) continue;

      // Oyuncuya gelen toplam bekleyen petrol teklifi sayısını sınırla
      const existingPendingOil = state.tradeOffers.filter(
        (o) => o.status === "pending" && o.kind !== "military" && o.toIso3 === playerIso3,
      ).length;
      if (existingPendingOil >= 3) continue;
      let oilSlots = 3 - existingPendingOil; // kaç tane daha eklenebilir

      const perOfferBudget = Math.floor(playerGold * 0.20);

      // ── Petrol SATMAK isteyen AI ülkeler ─────────────────────────────────
      const rankedOilSellers = aiEntries
        .map(([aiIso3]) => {
          const relation  = relationBetween(aiIso3, playerIso3);
          const treasury  = state.treasury?.[aiIso3] ?? 0;
          const rawOil    = Math.floor(state.oil?.[aiIso3] ?? 0);
          const committed = pendingOilCommitted(aiIso3, playerIso3);
          const available = rawOil - committed;
          const warCount  = (state.warsByCountry?.[aiIso3] ?? []).length;

          // Petrolü az olan ülke kesinlikle satamaz
          if (rawOil < 50) return null;

          // Düşman ilişkisi: ticaret teklifi yapmaz
          if (relation < -15 || isAtWar(aiIso3, playerIso3)) return null;

          // Rezerv: savaştayken daha fazla tutar; çok petrollü ülke daha az tutar
          const isOilRich = rawOil > 120;
          const reserve   = warCount > 0
            ? (isOilRich ? 80 : 130)
            : (isOilRich ? 25 : 45);
          const surplus   = Math.max(0, available - reserve);

          // Gerçek anlamlı bir fazla yoksa teklif yapmaz
          if (surplus < 20) return null;

          // İlgi skoru: ilişki etkisi arttırıldı — dost ülkeler çok daha istekli
          const treasuryNeed    = Math.max(0, 500 - treasury) * 0.4;
          const warIncomePush   = warCount > 0 ? 60 : 0;
          const relationBonus   = relation >= 50 ? 80 : relation >= 20 ? 40 : relation >= 0 ? 10 : 0;
          const interest        = surplus * 1.5 + treasuryNeed + warIncomePush + relationBonus;
          return { aiIso3, relation, treasury, surplus, isOilRich, interest };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null && x !== undefined)
        .sort((a, b) => b.interest - a.interest);

      // Her döngüde teklif sayısı ilişkilere ve rastgeleliğe göre 1-3 arasında değişir
      {
        const topRelations = rankedOilSellers.slice(0, 5).map((s) => s.relation);
        const avgRel = topRelations.length > 0
          ? topRelations.reduce((a, b) => a + b, 0) / topRelations.length : 0;
        const roll = Math.random();
        // İyi ilişkiler → 3 teklif olasılığı yüksek; kötü ilişkiler → genellikle 1
        const maxThisCycle = avgRel >= 40
          ? (roll < 0.25 ? 1 : roll < 0.55 ? 2 : 3)
          : avgRel >= 10
          ? (roll < 0.40 ? 1 : roll < 0.75 ? 2 : 3)
          : (roll < 0.65 ? 1 : roll < 0.90 ? 2 : 3);
        oilSlots = Math.min(maxThisCycle, oilSlots);
      }

      let oilSellCreated = 0;
      for (const seller of rankedOilSellers) {
        if (oilSellCreated >= oilSlots) break;

        const hasPending = state.tradeOffers.some(
          (o) => o.status === "pending" && o.kind !== "military" &&
                 o.fromIso3 === seller.aiIso3 && o.toIso3 === playerIso3 && o.sellOil > 0,
        );
        if (hasPending) continue;

        // Fiyat: stok bolluğuna göre belirlenir, yoksa ucuz veremez.
        // Çok petrollü ülke (isOilRich) ilişkiye göre indirim yapabilir.
        // Petrolü kıt ülke (surplus 20-40) hiç indirim yapmaz, aksine prim alır.
        const scarcityMult = seller.isOilRich
          ? (seller.relation >= 50 ? 0.88 : seller.relation >= 10 ? 0.95 : 1.0)
          : (seller.relation >= 50 ? 1.0  : 1.08); // az petrollü → prim ödetir
        const price       = Math.max(2, Math.round(OIL_GOLD_RATE * scarcityMult));

        // Ne kadar satar? Fazlasının küçük bir payı — piyasayı boğmaz
        const sellFraction = seller.treasury < 200 ? 0.30 : 0.18;
        const targetAmt   = Math.min(100, Math.max(20, Math.floor(seller.surplus * sellFraction)));
        const affordAmt   = Math.floor(perOfferBudget / price);
        const sellAmount  = Math.min(targetAmt, affordAmt);
        if (sellAmount < 15) continue;

        proposeTradeOffer(state, seller.aiIso3, playerIso3, sellAmount, sellAmount * price, 0, 0);
        oilSellCreated++;
      }

      // ── Petrol ALMAK isteyen AI ülkeler (oyuncunun petrol fazlası varsa) ─
      // Sadece gerçekten petrol açığı olan ülkeler ve ilişkisi iyi olanlar sorar.
      if (playerOil >= 40 && oilSlots - oilSellCreated > 0) {
        const oilBuyers = aiEntries
          .map(([aiIso3]) => {
            const relation = relationBetween(aiIso3, playerIso3);
            // Nötr veya dost ilişki şart; düşman/savaş hali → olmaz
            if (relation < 10 || isAtWar(aiIso3, playerIso3)) return null;
            const treasury = state.treasury?.[aiIso3] ?? 0;
            if (treasury < 100) return null;
            const aiOil    = Math.floor(state.oil?.[aiIso3] ?? 0);
            // Zaten çok petrolü olan ülkenin alım yapma gereği yok
            if (aiOil > 80) return null;
            const warCount = (state.warsByCountry?.[aiIso3] ?? []).length;
            const needLevel = warCount > 0 ? 100 : 50;
            const deficit   = Math.max(0, needLevel - aiOil);
            if (deficit < 15) return null; // gerçek bir ihtiyaç yoksa sormaz
            const score = deficit * 1.5 + (warCount > 0 ? 80 : 0) + relation * 0.8;
            return { aiIso3, relation, treasury, deficit, score };
          })
          .filter(Boolean)
          .sort((a, b) => b!.score - a!.score)
          .slice(0, 1) as Array<{ aiIso3: string; relation: number; treasury: number; deficit: number; score: number }>;

        for (const buyer of oilBuyers) {
          const hasPending = state.tradeOffers.some(
            (o) => o.status === "pending" && o.kind !== "military" &&
                   o.fromIso3 === buyer.aiIso3 && o.toIso3 === playerIso3 && o.buyOil > 0,
          );
          if (hasPending) continue;
          // Alıcı prim öder (satıcıya teşvik)
          const premium  = buyer.relation >= 50 ? 1.15 : 1.05;
          const price    = Math.max(3, Math.round(OIL_GOLD_RATE * premium));
          const buyAmt   = Math.min(
            Math.floor(playerOil * 0.25),
            Math.floor(buyer.deficit * 0.60),
            Math.floor(buyer.treasury * 0.25 / price),
          );
          if (buyAmt < 10) continue;
          proposeTradeOffer(state, buyer.aiIso3, playerIso3, 0, 0, buyAmt, buyAmt * price);
        }
      }
    }
  }

  // ── AI askeri SATMA teklifleri (her 200 tick'te bir ≈ 3.3 dakika) ─────────
  // Kural: Toplam bekleyen AI-satış askeri teklifi 4'ü geçemez.
  // Yalnızca gerçek fazlası olan ülkeler teklif yapar; küçük ülkeler
  // büyük miktarlar teklif etmez.
  if (now > 0 && now % 200 === 0) {
    const MILITARY_SELL_ITEMS: MilitaryMarketItemType[] = [
      "weapon", "tanks", "armored_vehicle", "aircraft", "attack_helicopter",
      "warships", "aircraft_carrier", "missile_short_range", "missile_cruise", "missile_icbm", "missile_nuclear",
    ];
    const DEFAULT_PRICES: Record<MilitaryMarketItemType, number> = {
      weapon: 2, tanks: 4, armored_vehicle: 3, attack_helicopter: 10,
      aircraft: 14, warships: 14, aircraft_carrier: 45, missile_short_range: 30, missile_cruise: 50,
      missile_icbm: 120, missile_nuclear: 200,
    };
    const PLAYER_NEED: Record<MilitaryMarketItemType, number> = {
      weapon: 60, tanks: 25, armored_vehicle: 28, attack_helicopter: 10,
      aircraft: 15, warships: 10, missile_short_range: 4,
      aircraft_carrier: 2,
      missile_cruise: 3, missile_icbm: 2, missile_nuclear: 1,
    };

    for (const [playerIso3] of playerEntries) {
      const playerGold  = state.treasury?.[playerIso3] ?? 0;
      if (playerGold <= 60) continue;

      // Bekleyen AI-satış askeri teklifleri 4'ü geçmesin
      const existingPendingMilSell = state.tradeOffers.filter(
        (o) => o.status === "pending" && o.kind === "military" &&
               o.toIso3 === playerIso3 && o.militarySellerIso3 !== playerIso3,
      ).length;
      if (existingPendingMilSell >= 4) continue;
      const milSellSlots = 4 - existingPendingMilSell;

      const perOfferBudget = Math.floor(playerGold * 0.18);
      const playerAtWar    = (state.warsByCountry?.[playerIso3] ?? []).length > 0 ||
        (state.countries[playerIso3]?.type === "player" && (state.atWarWith ?? []).length > 0);

      const candidates = aiEntries.flatMap(([aiIso3]) => {
        const relation   = relationBetween(aiIso3, playerIso3);
        const treasury   = state.treasury?.[aiIso3] ?? 0;
        const aiAtWar    = (state.warsByCountry?.[aiIso3] ?? []).length > 0;
        if (isAtWar(aiIso3, playerIso3) || relation < -20) return [];
        const isAlly     = relation >= 60;
        // Savaştaki ülke kendi silahlarını daha fazla saklar
        const reservePct = aiAtWar ? 0.65 : isAlly ? 0.25 : 0.40;

        return MILITARY_SELL_ITEMS.flatMap((itemType) => {
          const stock     = Math.floor(countryMarketStock(state, aiIso3, itemType));
          const committed = pendingMilitaryCommitted(aiIso3, playerIso3, itemType);
          const available = Math.max(0, stock - committed);
          const reserve   = Math.max(isAlly ? 3 : 4, Math.ceil(stock * reservePct));
          const surplus   = available - reserve;
          // Minimum anlamlı bir fazla şart; birkaç birimini oyuncuya sunmaz
          if (surplus < 3) return [];

          const playerStock = countryMarketStock(state, playerIso3, itemType);
          const demand      = Math.max(0, PLAYER_NEED[itemType] * (playerAtWar ? 1.4 : 1) - playerStock);
          const score       =
            surplus * (treasury < 200 ? 1.4 : 1.0) +
            demand * 0.5 +
            relation * 0.2 +
            (treasury < 150 ? 35 : treasury < 250 ? 15 : 0) +
            (isAlly ? 18 : 0) +
            (aiAtWar && playerAtWar ? 12 : 0);
          return [{ aiIso3, itemType, relation, treasury, surplus, score, isAlly, aiAtWar }];
        });
      }).sort((a, b) => b.score - a.score);

      // Her döngüde askerî teklif sayısı ilişkilere göre 1-3 arasında değişir
      const topCandRelations = candidates.slice(0, 6).map((c) => c.relation);
      const avgCandRel = topCandRelations.length > 0
        ? topCandRelations.reduce((a, b) => a + b, 0) / topCandRelations.length : 0;
      const milRoll = Math.random();
      const maxMilThisCycle = avgCandRel >= 40
        ? (milRoll < 0.20 ? 1 : milRoll < 0.55 ? 2 : 3)
        : avgCandRel >= 10
        ? (milRoll < 0.40 ? 1 : milRoll < 0.75 ? 2 : 3)
        : (milRoll < 0.65 ? 1 : milRoll < 0.92 ? 2 : 3);
      const effectiveMilSellSlots = Math.min(maxMilThisCycle, milSellSlots);

      let milSellCreated = 0;
      for (const c of candidates) {
        if (milSellCreated >= effectiveMilSellSlots) break;
        const duplicate = state.tradeOffers.some(
          (o) => o.status === "pending" && o.kind === "military" &&
                 o.fromIso3 === c.aiIso3 && o.toIso3 === playerIso3 &&
                 o.militaryItemType === c.itemType && o.militarySellerIso3 === c.aiIso3,
        );
        if (duplicate) continue;

        const relMult  = c.isAlly ? 0.82 : c.relation >= 30 ? 0.92 : c.relation >= 0 ? 0.98 : 1.10;
        const urgMult  = c.treasury < 150 ? 0.82 : c.treasury < 280 ? 0.93 : 1.0;
        const price    = Math.max(1, Math.round(DEFAULT_PRICES[c.itemType] * relMult * urgMult));
        const sellFrac = c.treasury < 200 ? 0.35 : 0.22;
        const targetQ  = Math.min(40, Math.max(1, Math.floor(c.surplus * sellFrac)));
        const affordQ  = Math.floor(perOfferBudget / price);
        const qty      = Math.min(targetQ, affordQ);
        if (qty < 1) continue;

        const id = proposeMilitaryTradeOffer(
          state, c.aiIso3, playerIso3, c.aiIso3, playerIso3, c.itemType, qty, price,
        );
        if (id) {
          milSellCreated++;
          // Ticaret teklifleri artık bildirim paneline gönderilmiyor;
          // oyuncu bunlara Ticaret modalındaki gelen kutusu üzerinden ulaşır.
        }
      }
    }
  }

  // AI ülkeler artık doğrudan silah satın almaz; üretim için fabrika kurar.
  // Silah edinimi: tickAIMilitaryFactoryConstruction (iç fabrika) + tickAIForeignFactory (yabancı fabrika)
}

/**
 * Apply per-tick treasury accrual (agriculture + trade − upkeep) to every country.
 * O(provinces) — kept separate so the host can defer it alongside tickProvincePopulation.
 * Must be called AFTER tickProvincePopulation so population totals are current.
 */
// ── Monthly treasury helpers ───────────────────────────────────────────────
// Game starts Jan 1 2026 (tick 0 = Jan 1). Same leap-year logic as formatGameDate in Game.tsx.

function _isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

const _DAYS_PER_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function tickToGameDate(tick: number): { year: number; month: number; day: number } {
  let year = 2026;
  let days = Math.max(0, tick);
  while (true) {
    const diy = _isLeapYear(year) ? 366 : 365;
    if (days < diy) break;
    days -= diy;
    year++;
  }
  const dpm = [..._DAYS_PER_MONTH];
  if (_isLeapYear(year)) dpm[1] = 29;
  let month = 0;
  while (month < 11 && days >= dpm[month]!) { days -= dpm[month]!; month++; }
  return { year, month: month + 1, day: days + 1 };
}

/**
 * Apply per-MONTH treasury accrual to every country.
 * Fires on the first tick of a new calendar month (when the month changes vs. the previous tick).
 * Amount equals exactly 1 day's worth of income (not scaled by days-in-month).
 */
export function tickTreasury(state: GameState): void {
  // Detect month boundary using speed-adjusted game days so the payout fires
  // on the correct in-game calendar date regardless of current speed setting.
  const days = state.gameDays ?? state.tick;
  const today     = tickToGameDate(Math.floor(days));
  const yesterday = tickToGameDate(Math.floor(days) - (state.speed ?? 1));
  if (today.month === yesterday.month && today.year === yesterday.year) return;

  if (!state.treasury) state.treasury = {};
  const perCountryPop = new Map<string, number>();
  for (const id in state.provinces) {
    const p = state.provinces[id]!;
    perCountryPop.set(p.ownerCountryIso3, (perCountryPop.get(p.ownerCountryIso3) ?? 0) + p.population);
  }
  for (const [iso3, pop] of perCountryPop) {
    const ecoBuilds = state.economyBuildings?.[iso3] ?? {};
    const agriMultiplier  = 1 + (ecoBuilds.farm           ?? 0) * ECONOMY_BUILDING_DEFS.farm.agriBonus;
    const tradeMultiplier = 1 + (ecoBuilds.marketplace    ?? 0) * ECONOMY_BUILDING_DEFS.marketplace.tradeBonus
                              + (ecoBuilds.port            ?? 0) * ECONOMY_BUILDING_DEFS.port.tradeBonus;
    const mgmtMultiplier  = Math.max(0.1, 1 - (ecoBuilds.infrastructure ?? 0) * ECONOMY_BUILDING_DEFS.infrastructure.mgmtReduction);
    // Government bonuses
    const govBonuses = getGovernmentBonuses(state.governmentTypes?.[iso3]);
    // Amount = exactly 1 day's worth of income (user's intent)
    const agriculture = pop * 0.00000068 * agriMultiplier * govBonuses.agriMult;
    const trade       = pop * 0.00000026 * tradeMultiplier * govBonuses.tradeMult;
    const management  = pop * 0.00000016 * mgmtMultiplier * govBonuses.mgmtMult;
    const upkeep      = armyUpkeepPerTick(state, iso3) * govBonuses.upkeepMult;
    state.treasury[iso3] = (state.treasury[iso3] ?? 650) + (agriculture + trade - management - upkeep);
  }
}

/**
 * Run AI decisions for a subset of AI countries.
 *
 * Multiplayer host calls this in staggered 100 ms slots so the ~200 AI
 * countries are spread across ten windows instead of all firing on the
 * exact millisecond a new game-day begins.
 *
 * @param batchIndex  Which slot to run (0 … totalBatches-1).
 * @param totalBatches  Number of slots the AI is split across.
 *   Pass totalBatches=1 to run ALL AI countries at once (single-player).
 */
export function tickAIBatch(state: GameState, batchIndex: number, totalBatches: number): void {
  // Collect AI iso3s with for...in to avoid Object.entries allocation.
  const aiIso3s: string[] = [];
  for (const iso3 in state.countries) {
    if (state.countries[iso3]?.type === "ai") aiIso3s.push(iso3);
  }
  // Distribute by position: country i runs in slot (i % totalBatches).
  const runningIso3s = aiIso3s.filter((_, i) => i % totalBatches === batchIndex % totalBatches);
  if (runningIso3s.length === 0) return;

  // Group provinces by owner once (O(provinces)) so each AI country
  // doesn't have to scan all provinces to find its own.
  const provincesByCountry = new Map<string, string[]>();
  for (const id in state.provinces) {
    const p = state.provinces[id]!;
    let list = provincesByCountry.get(p.ownerCountryIso3);
    if (!list) { list = []; provincesByCountry.set(p.ownerCountryIso3, list); }
    list.push(id);
  }
  for (const iso3 of runningIso3s) {
    runAiForCountry(state, iso3, provincesByCountry.get(iso3) ?? []);
  }
}

/**
 * Advance province occupation timers.
 * - Foreign armies in enemy provinces start a 3-second conquest bar.
 * - When full, the province is marked "occupied" (red stripes) and +10 war score is awarded.
 * - If the original owner's army returns with no occupiers, the province is liberated.
 */
/**
 * After a province changes hands, find the best adjacent province for the
 * losing country's armies to retreat to.
 * Priority: own province > border-pass province > any neighbour.
 */
function findForcedRetreatTarget(
  state: GameState,
  iso3: string,
  fromProvinceId: string,
): string | null {
  const neighbors = PROVINCES_BY_ID.get(fromProvinceId)?.neighbors ?? [];
  // 1. Adjacent own province
  for (const nid of neighbors) {
    if (state.provinces[nid]?.ownerCountryIso3 === iso3) return nid;
  }
  // 2. Adjacent province with border pass
  const passes = state.borderPassAgreements?.[iso3] ?? [];
  for (const nid of neighbors) {
    const nOwner = state.provinces[nid]?.ownerCountryIso3;
    if (!nOwner || nOwner === iso3) return nid;
    if (passes.includes(nOwner)) return nid;
  }
  // 3. Last resort: any neighbour (army is trapped, will stop at next border)
  return neighbors[0] ?? null;
}

/**
 * Force all armies of `iso3` still standing in `provinceId` to retreat.
 * Called immediately after the province is conquered so the old owner's
 * garrison cannot start an instant counter-conquest timer next tick.
 */
function forceRetreatFromConqueredProvince(
  state: GameState,
  iso3: string,
  provinceId: string,
): void {
  if (!state.armies) return;
  const target = findForcedRetreatTarget(state, iso3, provinceId);
  if (!target) return; // encircled — army will be cleaned up naturally
  for (const army of Object.values(state.armies)) {
    if (army.countryIso3 !== iso3 || army.provinceId !== provinceId) continue;
    // Apply a light morale hit; no troop loss (they lost the province, not the men)
    army.morale = Math.max(0, army.morale - 15);
    army.order = { type: "retreat", targetProvinceId: target };
  }
}

function tickOccupation(state: GameState): void {
  if (!state.armies) return;
  if (!state.occupiedProvinces) state.occupiedProvinces = {};
  if (!state.occupationTimers) state.occupationTimers = {};
  if (!state.liberationTimers) state.liberationTimers = {};

  // Group armies by province
  const armiesByProvince = new Map<string, import("./military").ArmyState[]>();
  for (const army of Object.values(state.armies)) {
    const arr = armiesByProvince.get(army.provinceId) ?? [];
    arr.push(army);
    armiesByProvince.set(army.provinceId, arr);
  }

  // Remove occupation timers for provinces with no armies at all
  for (const pid of Object.keys(state.occupationTimers)) {
    if (!armiesByProvince.has(pid)) delete state.occupationTimers![pid];
  }
  // Remove liberation timers for provinces with no armies at all
  for (const pid of Object.keys(state.liberationTimers!)) {
    if (!armiesByProvince.has(pid)) delete state.liberationTimers![pid];
  }

  for (const [provinceId, armies] of armiesByProvince) {
    const prov = state.provinces[provinceId];
    if (!prov) continue;
    const owner = prov.ownerCountryIso3;

    const ownerArmies    = armies.filter(a => a.countryIso3 === owner);
    const foreignArmies  = armies.filter(a => a.countryIso3 !== owner);

    const occInfo: { byCountry: string; originalOwner: string } | undefined = state.occupiedProvinces![provinceId];

    // ── LIBERATION: fully conquered province being reclaimed by original owner ──
    // After full conquest prov.ownerCountryIso3 === occInfo.byCountry.
    // The original owner's army returning is NOT a new occupation — it's liberation.
    // Handle this BEFORE the normal occupation logic so we don't mis-label them
    // as "foreign attackers".
    if (occInfo && owner === occInfo.byCountry && occInfo.originalOwner) {
      const liberator = occInfo.originalOwner;
      const liberatorArmies = armies.filter(a => a.countryIso3 === liberator);
      const garrisonArmies  = armies.filter(a => a.countryIso3 === owner); // occupier's own armies

      if (liberatorArmies.length > 0 && garrisonArmies.length === 0) {
        // Original owner's army is here, occupier is absent → liberation timer
        const libTimer = state.liberationTimers![provinceId];
        if (!libTimer || libTimer.byCountry !== liberator) {
          state.liberationTimers![provinceId] = { byCountry: liberator, progress: 0 };
        } else {
          // 1/6 progress per tick → 6 real-seconds at speed 1
          libTimer.progress = Math.min(1, libTimer.progress + 1 / 6);
          if (libTimer.progress >= 1) {
            // Province reclaimed — restore to original owner, remove stripes
            prov.ownerCountryIso3 = liberator;
            delete state.occupiedProvinces![provinceId];
            delete state.occupationTimers![provinceId];
            delete state.liberationTimers![provinceId];
            pushLog(state, `${liberator} bölgeyi kurtardı: ${provinceId}`);
          }
        }
        continue;
      }

      // Garrison returned or liberator left — cancel liberation timer
      if (state.liberationTimers![provinceId]) {
        delete state.liberationTimers![provinceId];
      }

      // Both armies present → combat: fall through to normal combat/occupation
      // logic below (ownerArmies = garrison, foreignArmies = liberator army).
      // No `continue` here so the combat branch runs.
    }

    // Liberation: original owner has armies here and occupier does not.
    // This handles the PARTIAL occupation case (timer < 1, ownership not yet
    // transferred). After ownership transfers the block above handles it.
    if (occInfo && owner !== occInfo.byCountry && ownerArmies.length > 0 && !foreignArmies.some(a => a.countryIso3 === occInfo.byCountry)) {
      // Advance liberation timer: 1/6 progress per tick → 6 real-seconds at speed 1
      const libTimer = state.liberationTimers![provinceId];
      if (!libTimer || libTimer.byCountry !== owner) {
        state.liberationTimers![provinceId] = { byCountry: owner, progress: 0 };
      } else {
        libTimer.progress = Math.min(1, libTimer.progress + 1 / 6);
        if (libTimer.progress >= 1) {
          delete state.occupiedProvinces![provinceId];
          delete state.occupationTimers![provinceId];
          delete state.liberationTimers![provinceId];
          pushLog(state, `${owner} bölgeyi kurtardı: ${provinceId}`);
        }
      }
      continue;
    }
    // Cancel liberation timer if conditions no longer met
    if (state.liberationTimers![provinceId]) {
      delete state.liberationTimers![provinceId];
    }

    // ── Owner army present ───────────────────────────────────────────────────
    if (ownerArmies.length > 0) {
      // When BOTH owner armies AND foreign armies are in the province, active
      // auto-combat is ongoing.  The invading army is contesting the province,
      // so the occupation timer should advance at FULL speed (1/4 per tick).
      // The outcome of the battle — not an artificial slow-down — determines
      // who ultimately controls the province:
      //   • If the owner wins: foreignArmies will be gone next tick → timer
      //     drops into the "only owner" branch and is cancelled.
      //   • If the attacker wins: defender gone, timer continues at full speed.
      //   • If the timer reaches 1 while fighting: attacker wins the province
      //     mid-battle (they've secured enough of the ground to claim it).
      //
      // Also: create the timer here if it doesn't exist yet. This handles the
      // case where the invading army enters a province that already has a
      // defending army (the normal path below is never reached in that tick).
      if (foreignArmies.length > 0) {
        // Pick the attacking army: prefer the one already in the timer, or the
        // strongest foreign army at war with the owner.
        const existingTimer: { byCountry: string; progress: number } | undefined = state.occupationTimers![provinceId];
        const attackerIso3 = existingTimer?.byCountry
          ?? foreignArmies
              .filter(a => (state.warsByCountry?.[a.countryIso3] ?? []).includes(owner))
              .sort((a, b) => armyHeadcount(b) - armyHeadcount(a))[0]?.countryIso3;

        // Both sides present → active combat.  Province capture is BLOCKED while
      // defending armies remain — the outcome is decided by resolveArmyAttack,
      // not by the occupation timer.  Once the defender is eliminated this path
      // is no longer reached and the normal "foreign only" branch below runs.
        continue;
      }

      // Only owner army here (attacker was eliminated or retreated): defend.
      if (state.occupationTimers![provinceId]) {
        delete state.occupationTimers![provinceId];
        // Also clear any completed occupation marker
        if (occInfo?.byCountry !== owner) delete state.occupiedProvinces![provinceId];
        delete state.liberationTimers![provinceId];
        pushLog(state, `${owner} bölgeyi savundu: ${provinceId}`);
      }
      // Also clear stale occupied-province marker — but ONLY when the occupier
      // is NOT the province owner yet (i.e. not a permanently conquered province).
      // If owner === occInfo.byCountry the province was already conquered and the
      // stripes should stay until the original owner reclaims it.
      if (occInfo && !foreignArmies.some(a => a.countryIso3 === occInfo.byCountry)
          && owner !== occInfo.byCountry) {
        delete state.occupiedProvinces![provinceId];
        delete state.liberationTimers![provinceId];
      }
      continue;
    }

    // ── Occupation: foreign war army present, no owner defending ─────────────
    if (foreignArmies.length > 0) {
      const occupier = foreignArmies[0]!.countryIso3;
      // Occupier must be at war with the province owner
      const atWar = (state.warsByCountry?.[occupier] ?? []).includes(owner);
      if (!atWar) {
        delete state.occupationTimers![provinceId];
        continue;
      }
      // Already fully occupied by someone else — skip
      if (occInfo && occInfo.byCountry !== occupier) continue;
      // Already fully occupied by THIS occupier — timer is done, no need to restart
      if (occInfo && occInfo.byCountry === occupier) continue;

      const timer = state.occupationTimers![provinceId];
      if (!timer || timer.byCountry !== occupier) {
        // Initialize with first tick's advance so the bar is immediately visible
        state.occupationTimers![provinceId] = { byCountry: occupier, progress: 1 / 6 };
      } else {
        // Advance timer: 1/6 progress per tick → fills in ~6 real-seconds at speed 1
        timer.progress = Math.min(1, timer.progress + 1 / 6);
        if (timer.progress >= 1) {
          // Province fully occupied — but ownership only transfers OFFICIALLY
          // via the peace treaty so the map still shows the original owner's
          // name and color during the war (red stripes signal the occupation).
          delete state.occupationTimers![provinceId];
          delete state.liberationTimers![provinceId];
          // War score for capturing
          if (!state.warScores) state.warScores = {};
          if (!state.warScores[occupier]) state.warScores[occupier] = {};
          const prev = state.warScores[occupier]![owner] ?? 0;
          state.warScores[occupier]![owner] = Math.min(100, prev + 10);
          pushLog(state, `${occupier} bölgeyi işgal altına aldı: ${provinceId}`);
          // Red stripes: held by occupier, not yet officially transferred.
          state.occupiedProvinces![provinceId] = { byCountry: occupier, originalOwner: owner };
          // Force any remaining defender armies out.
          forceRetreatFromConqueredProvince(state, owner, provinceId);
        }
      }
    } else {
      // No armies present: clear any stale timers
      delete state.occupationTimers![provinceId];
    }
  }
}

/** Advance simulation by one tick (population growth, army recruitment, AI relations drift, AI combat). */
export function tickState(state: GameState, options?: TickStateOptions): GameState {
  if (state.paused) return state;
  state.tick += 1;
  state.gameDays = (state.gameDays ?? state.tick - 1) + (state.speed ?? 1);

  if (!options?.skipEconomy) {
    tickProvincePopulation(state);
  }

  // Advance factory construction, army movement/combat, morale, fatigue and logistics.
  tickMilitary(state);
  tickWeaponProduction(state);
  tickForeignFactoryQueue(state);
  if (!options?.skipMovement) advanceArmyMovement(state, state.speed);
  tickBuildings(state);
  tickResearchPoints(state);
  tickArsenals(state);
  tickWastelands(state);
  tickOccupation(state);

  if (!options?.skipEconomy) {
    tickTreasury(state);
    tickOil(state);
    tickTradeOffers(state);
    tickMilitaryMarket(state);
  }

  // ── Relation drift: frequency and magnitude depends on difficulty ──────────
  const diff = state.difficulty ?? "normal";
  const driftEvery = diff === "easy" ? 8 : diff === "hard" ? 3 : diff === "very_hard" ? 2 : 5;
  if (state.tick % driftEvery === 0 && state.countryRelations) {
    const isos = Object.keys(state.countryRelations);
    const picks = Math.max(1, Math.floor(isos.length * 0.05));
    // Hard/Very Hard: drift is more often negative (relations deteriorate faster)
    const negativeBias = diff === "hard" ? 1 : diff === "very_hard" ? 2 : 0;
    for (let i = 0; i < picks; i++) {
      const iso3 = isos[Math.floor(Math.random() * isos.length)];
      const neighbors = Object.keys(state.countryRelations[iso3] ?? {});
      if (!neighbors.length) continue;
      const niso3 = neighbors[Math.floor(Math.random() * neighbors.length)];
      const cur = state.countryRelations[iso3]![niso3] ?? 0;
      const delta = Math.floor(Math.random() * 4) - 2 - negativeBias;
      const next = Math.min(100, Math.max(-100, cur + delta));
      state.countryRelations[iso3]![niso3] = next;
      if (state.countryRelations[niso3]) state.countryRelations[niso3]![iso3] = next;
    }
  }

  if (!options?.skipAI) {
    // Single-player: run ALL AI in one pass (totalBatches=1 → batchIndex % 1 === 0 for everyone).
    tickAIBatch(state, 0, 1);
    tickAIAllianceOfferResponses(state);
    // Occasionally have AI countries with high relations propose alliance to player
    tickAllianceProposals(state);
    tickAllyCallsPlayerToWar(state);
    // AI economy building construction (farms, marketplaces, etc.)
    tickAIBuildingConstruction(state);
    // AI domestic military factory construction (weapon/aircraft/shipyard etc.)
    tickAIMilitaryFactoryConstruction(state);
    // AI port (liman) construction in coastal provinces
    tickAIPortConstruction(state);
    // AI foreign factory proposals to friendly countries
    tickAIForeignFactory(state);
  }

  return state;
}

// ── AI Border Pass Diplomacy ───────────────────────────────────────────────
/**
 * Review border pass agreements for an AI country (called every 30 ticks).
 *
 * Revokes passes that have become diplomatically invalid:
 *   • relation < 40  → revoke (relations cooled since pass was granted)
 *   • at war         → revocation already handled by declareWarForCountry
 */
function tickAIBorderPassDiplomacy(state: GameState, iso3: string): void {
  const relations = state.countryRelations?.[iso3];
  if (!relations) return;
  if (!state.borderPassAgreements) return;
  const warsOf = state.warsByCountry?.[iso3] ?? [];

  for (const niso3 of Object.keys(relations)) {
    if (warsOf.includes(niso3)) continue;

    const score = relations[niso3] ?? 0;
    const hasPass = state.borderPassAgreements[iso3]?.includes(niso3) ?? false;

    // Revoke pass if relations cooled below threshold
    if (score < 40 && hasPass) {
      state.borderPassAgreements[iso3] = state.borderPassAgreements[iso3]!.filter(x => x !== niso3);
      if (state.borderPassAgreements[niso3]) {
        state.borderPassAgreements[niso3] = state.borderPassAgreements[niso3].filter(x => x !== iso3);
      }
    }
  }
}

/**
 * AI-to-AI border pass negotiation.
 * When two AI (or AI+player) countries have relation >= 60, they automatically
 * grant each other military transit rights. This is the threshold the user set.
 */
function negotiateAIBorderPasses(state: GameState, iso3: string): void {
  const relations = state.countryRelations?.[iso3];
  if (!relations) return;
  if (!state.borderPassAgreements) state.borderPassAgreements = {};
  const warsOf = state.warsByCountry?.[iso3] ?? [];

  for (const niso3 of Object.keys(relations)) {
    if (warsOf.includes(niso3)) continue;

    const score = relations[niso3] ?? 0;
    const hasPass = state.borderPassAgreements[iso3]?.includes(niso3) ?? false;

    // Grant pass when relations are strong (>= 60)
    if (score >= 60 && !hasPass) {
      grantBorderPass(state, iso3, niso3);
    }
  }
}

/**
 * Player explicitly requests a border pass from an AI-controlled country.
 * The AI decides based on current bilateral relations:
 *   relation ≥ 60  → always grant (ally)
 *   relation ≥ 30  → 85% chance (friendly)
 *   relation ≥ 10  → 50% chance (warm neutral)
 *   relation ≥ 0   → 25% chance (cold neutral)
 *   relation ≥ -20 → 5% chance  (tense — almost never)
 *   relation < -20 → never      (hostile / war)
 *
 * Returns true if granted (pass was created), false if denied.
 */
export function requestBorderPassFromAI(state: GameState, playerIso3: string, targetIso3: string): boolean {
  const targetCountry = state.countries[targetIso3];
  if (!targetCountry || targetCountry.type !== "ai") return false;

  // Already at war — always deny
  const warsOf = state.warsByCountry?.[targetIso3] ?? [];
  if (warsOf.includes(playerIso3)) return false;

  // Already has a valid pass — nothing to do
  const existingPass = state.borderPassAgreements?.[targetIso3]?.includes(playerIso3) ?? false;
  if (existingPass) return true;

  const relation = state.countryRelations?.[playerIso3]?.[targetIso3] ?? 0;

  let grantProb: number;
  if (relation >= 60)       grantProb = 1.00;
  else if (relation >= 30)  grantProb = 0.85;
  else if (relation >= 10)  grantProb = 0.50;
  else if (relation >= 0)   grantProb = 0.25;
  else if (relation >= -20) grantProb = 0.05;
  else                      grantProb = 0.00;

  if (Math.random() < grantProb) {
    grantBorderPass(state, playerIso3, targetIso3);
    pushGameNotification(state, {
      id: `notif_${state.tick}_border_pass_granted_${targetIso3}`,
      type: 'border_pass_granted',
      fromIso3: targetIso3,
      toIso3: playerIso3,
      recipientIso3: playerIso3,
      tick: state.tick,
      read: false,
    });
    return true;
  }
  return false;
}

// ── AI Helpers ─────────────────────────────────────────────────────────────

/**
 * Estimate BFS hop-count from `fromId` to `toId` using static land adjacency.
 * Returns Infinity if no land route exists.
 * Used by AI to pick the NEAREST front province instead of a random one.
 */
function bfsDistance(fromId: string, toId: string): number {
  if (fromId === toId) return 0;
  const path = findLandPath(fromId, toId);
  return path ? path.length - 1 : Infinity;
}

/**
 * Recruit replacement infantry for an AI country when treasury allows.
 * Recruits at the province with the largest existing garrison (capital proxy).
 * Called every recruitInterval ticks during both peacetime and wartime.
 */
function runAiRecruitment(state: GameState, iso3: string, ownProvinceIds: string[], diff: string): void {
  if (!state.treasury || !state.militaryFactories) return;
  const treasury = state.treasury[iso3] ?? 0;

  // Minimum treasury reserve before AI starts recruiting (don't bankrupt itself)
  const minReserve = diff === "very_hard" ? 30 : diff === "hard" ? 50 : 80;
  if (treasury < minReserve) return;

  const factories = state.militaryFactories[iso3] ?? {};

  // AI fabrika yoksa üretim yapamaz — oyuncuyla aynı kural.
  if (Object.keys(factories).length === 0) return;

  // Kara/hava birimleri için en büyük garnizonlu ili bul (başkent proxy).
  let landProv: string | null = null;
  let maxArmy = -1;
  for (const pid of ownProvinceIds) {
    const p = state.provinces[pid];
    if (p && p.army > maxArmy) { maxArmy = p.army; landProv = pid; }
  }

  let budget = Math.floor(treasury - minReserve);
  if (budget <= 0) return;

  // ── Her fabrika tipi için üretim ─────────────────────────────────────────

  // 1) Silah Fabrikası → piyade (ucuz, toplu)
  if ((factories.weapon_factory ?? 0) >= 1 && landProv && budget >= 1) {
    const count = Math.min(5, budget);
    const r = recruitUnits(state, iso3, landProv, "infantry", count);
    if (r.ok && r.cost) { spendTreasury(state, iso3, r.cost); budget -= r.cost; }
  }

  // 2) Tank Fabrikası → tank (her seferinde 1 adet, pahalı)
  if ((factories.tank_factory ?? 0) >= 1 && landProv && budget >= 2) {
    const r = recruitUnits(state, iso3, landProv, "tank", 1);
    if (r.ok && r.cost) { spendTreasury(state, iso3, r.cost); budget -= r.cost; }
  }

  // 3) Zırhlı Araç Fabrikası → zırhlı araç
  if ((factories.armored_vehicle_factory ?? 0) >= 1 && landProv && budget >= 1) {
    const r = recruitUnits(state, iso3, landProv, "armored_vehicle", 1);
    if (r.ok && r.cost) { spendTreasury(state, iso3, r.cost); budget -= r.cost; }
  }

  // 4) Helikopter Fabrikası → savaş helikopteri
  if ((factories.helicopter_factory ?? 0) >= 1 && landProv && budget >= 3) {
    const r = recruitUnits(state, iso3, landProv, "attack_helicopter", 1);
    if (r.ok && r.cost) { spendTreasury(state, iso3, r.cost); budget -= r.cost; }
  }

  // 5) Uçak Fabrikası → önce drone (ucuz), sonra savaş uçağı (pahalı, eşik yüksek)
  if ((factories.aircraft_factory ?? 0) >= 1 && landProv && budget >= 1) {
    const unit = budget >= 7 ? "fighter_jet" : "drone";
    const r = recruitUnits(state, iso3, landProv, unit, 1);
    if (r.ok && r.cost) { spendTreasury(state, iso3, r.cost); budget -= r.cost; }
  }

  // 6) Tersane → deniz birimleri (limanlı kıyı iline konuşlandır)
  if ((factories.shipyard ?? 0) >= 1 && budget >= 2) {
    const ports = state.provincePorts as Record<string, number> | undefined;
    let portProv: string | null = null;
    if (ports) {
      for (const pid of ownProvinceIds) {
        if ((ports[pid] ?? 0) >= 1 && state.provinces[pid]?.ownerCountryIso3 === iso3) {
          portProv = pid;
          break;
        }
      }
    }
    if (portProv) {
      // Limanda kaç çıkarma gemisi var?
      const portArmy = garrisonArmyAt(state, iso3, portProv);
      const existingLanding = portArmy?.composition?.landing_ship ?? 0;

      // Düşman yoksa çıkarma gemisi stokla (max 5); varsa savaş gemisi üret
      const myWars: string[] = state.warsByCountry?.[iso3] ?? [];
      const atWar = myWars.length > 0;

      if (!atWar && existingLanding < 5 && budget >= 2) {
        // Barışta çıkarma gemisi stokla
        const r = recruitUnits(state, iso3, portProv, "landing_ship", 1);
        if (r.ok && r.cost) { spendTreasury(state, iso3, r.cost); budget -= r.cost; }
      } else if (budget >= 4) {
        // Savaşta veya gemiler doluysa fırkateyn üret
        const r = recruitUnits(state, iso3, portProv, "frigate", 1);
        if (r.ok && r.cost) { spendTreasury(state, iso3, r.cost); budget -= r.cost; }
      }
    }
  }
}

/**
 * AI deniz istila mantığı: karadan ulaşılamayan düşman kıyı illerine
 * çıkarma gemisiyle saldırı düzenler.
 *
 * Gereksinimler:
 *  - AI'nın limanlı kıyı ilinde çıkarma gemisi (landing_ship) olan ordusu olmalı
 *  - Ordunun kapasite doluluk oranı kara birlik sayısına yetmeli
 *  - Hedef il karadan ulaşılamayan bir düşman kıyı ili olmalı
 */
function runAiNavalInvasion(
  state: GameState,
  iso3: string,
  ownProvinceIds: string[],
  myWars: string[],
  committed: Set<string>,
): void {
  const ports = state.provincePorts as Record<string, number> | undefined;
  if (!ports) return;

  // Limanlı kıyı illeri
  const ownPortProvs = ownProvinceIds.filter(
    (pid) => (ports[pid] ?? 0) >= 1 && state.provinces[pid]?.ownerCountryIso3 === iso3,
  );
  if (ownPortProvs.length === 0) return;

  // Düşman ülkelerin LİMANLI kıyı illerini topla — çıkarma sadece limana olur
  for (const enemyIso3 of myWars) {
    const enemyPortProvs: string[] = [];
    for (const [pid, prov] of Object.entries(state.provinces)) {
      if (prov.ownerCountryIso3 !== enemyIso3) continue;
      if (!PROVINCE_SEA_ZONES[pid]) continue; // kıyı değil
      if ((ports[pid] ?? 0) < 1) continue;    // limanı yok
      enemyPortProvs.push(pid);
    }

    for (const targetPid of enemyPortProvs) {
      // Limanlı ilde çıkarma gemisi olan ordu ara
      for (const portPid of ownPortProvs) {
        const army = garrisonArmyAt(state, iso3, portPid);
        if (!army || committed.has(army.id)) continue;
        if (army.order.type !== "hold") continue;

        const landingShips = army.composition?.landing_ship ?? 0;
        if (landingShips === 0) continue; // çıkarma gemisi yok

        // Kapasite: her gemi 200 birim taşır
        const capacity = landingShips * 200;

        // Kara birlik sayısını hesapla
        const landTroops = Object.entries(army.composition ?? {}).reduce(
          (sum, [id, n]) => sum + (UNIT_TYPES[id as UnitTypeId]?.domain === 'land' && id !== 'landing_ship' ? (n ?? 0) : 0),
          0,
        );
        if (landTroops === 0) continue; // taşınacak asker yok
        if (landTroops > capacity) continue; // kapasite yetersiz

        // Saldırı gücü kontrolü (zayıf ordu boşuna ölmesin)
        const diff = state.difficulty ?? "normal";
        const minSize = diff === "easy" ? 8 : diff === "hard" ? 3 : diff === "very_hard" ? 2 : 5;
        if (armyHeadcount(army) < minSize) continue;

        // moveArmy deniz yolunu otomatik bulur (PROVINCE_SEA_ZONES üzerinden)
        const result = moveArmy(state, army.id, targetPid);
        if (result.ok) {
          committed.add(army.id);
          break; // Bu liman için bir hedef yeterli
        }
      }
    }
  }
}

/**
 * AI wartime peace logic:
 *  - Winning decisively (warScore >= 50): demand occupied provinces via peace offer.
 *  - Almost eliminated (≤2 provinces) or enemy score lead > 60: accept ceasefire.
 */
function runAiPeaceLogic(state: GameState, iso3: string, ownProvinceIds: string[], myWars: string[]): void {
  for (const enemyIso3 of [...myWars]) {
    // Never auto-end a war against a human player — only the player can decide
    // to make peace (via the peace table UI).  Without this guard the AI would
    // silently call makePeace() every 50 ticks whenever it was losing, which
    // yanked the war out from under the player with no warning.
    if (state.countries[enemyIso3]?.type === "player") continue;

    const myScore    = state.warScores?.[iso3]?.[enemyIso3]    ?? 0;
    const enemyScore = state.warScores?.[enemyIso3]?.[iso3]    ?? 0;

    // Losing badly → ceasefire (no demands)
    if (ownProvinceIds.length <= 2 || (enemyScore - myScore) > 60) {
      makePeace(state, iso3, enemyIso3);
      continue;
    }

    // Winning decisively → demand already-occupied provinces
    if (myScore >= 80) {
      const occupiedByMe: string[] = [];
      if (state.occupiedProvinces) {
        for (const [pid, occ] of Object.entries(state.occupiedProvinces)) {
          if (occ.byCountry === iso3 && occ.originalOwner === enemyIso3) {
            occupiedByMe.push(pid);
          }
        }
      }
      if (occupiedByMe.length > 0) {
        peaceOffer(state, iso3, enemyIso3, occupiedByMe);
      }
    }
  }
}

/**
 * Evaluate a single AI country with full strategic behaviour:
 *
 * PEACETIME:
 *   - Negotiate border passes with friendly neighbours (relation >= 60).
 *   - Consolidate scattered armies toward the capital / strongest province.
 *   - Recruit replacement troops periodically when treasury allows.
 *   - Declare war only when relations are very hostile AND the AI has a clear
 *     military advantage — never charge blindly into a superior enemy.
 *
 * WARTIME:
 *   - Move idle interior armies toward the NEAREST front province (BFS-guided).
 *   - Attack only with a meaningful advantage from the front line.
 *   - Demand territory via peace offer when war score is high.
 *   - Accept ceasefire if almost eliminated.
 *
 * All movement goes through the diplomacy-aware pathfinder, so no AI army can
 * ever transit neutral foreign territory without a border pass or active war.
 */
function runAiForCountry(state: GameState, iso3: string, ownProvinceIds: string[]): void {
  if (ownProvinceIds.length === 0) return;

  const diff = state.difficulty ?? "normal";

  // ── Diplomacy tick (every 30 ticks) ──────────────────────────────────────
  if (state.tick % 30 === 0) {
    tickAIBorderPassDiplomacy(state, iso3);
    negotiateAIBorderPasses(state, iso3);
  }

  // ── Recruitment tick ──────────────────────────────────────────────────────
  // Easy AI recruits less often; Very Hard recruits most aggressively.
  const recruitInterval = diff === "easy" ? 25 : diff === "hard" ? 10 : diff === "very_hard" ? 7 : 15;
  if (state.tick % recruitInterval === 0) {
    runAiRecruitment(state, iso3, ownProvinceIds, diff);
  }

  const myArmies = armiesOf(state, iso3);
  if (myArmies.length === 0) return;

  const myWars: string[] = state.warsByCountry?.[iso3] ?? [];

  // ── WARTIME strategy ─────────────────────────────────────────────────────
  if (myWars.length > 0) {
    const minAttackMargin = diff === "easy" ? 5 : diff === "hard" ? -3 : diff === "very_hard" ? -6 : 0;

    // Track which armies are already committed so later phases don't double-assign.
    const committed = new Set<string>();

    // Helper: is army currently in enemy territory?
    const inEnemyTerritory = (a: ArmyState) => {
      const o = state.provinces[a.provinceId]?.ownerCountryIso3;
      return !!o && myWars.includes(o);
    };

    // ══════════════════════════════════════════════════════════════════
    // PHASE 0 — EMERGENCY DEFENSE
    // Find own provinces that are threatened:
    //   (a) occupation timer active (enemy filling the bar)
    //   (b) enemy army physically present (battle in progress — timer
    //       is not created while both sides are fighting, so we check
    //       army presence directly)
    //   (c) province already fully occupied by enemy (needs liberation)
    // Rush the nearest idle friendly army to each threatened province.
    // ══════════════════════════════════════════════════════════════════
    const enemyArmyPids = new Set(
      Object.values(state.armies ?? {})
        .filter(a => myWars.includes(a.countryIso3))
        .map(a => a.provinceId),
    );
    const threatenedOwn: string[] = [];
    for (const pid of ownProvinceIds) {
      const timer    = state.occupationTimers?.[pid];
      const occupied = state.occupiedProvinces?.[pid];
      if (
        (timer    && myWars.includes(timer.byCountry))    ||
        enemyArmyPids.has(pid)                             ||
        (occupied && myWars.includes(occupied.byCountry))
      ) threatenedOwn.push(pid);
    }

    for (const threatPid of threatenedOwn) {
      // Already have a friendly army there fighting back? Commit it so later
      // phases (especially Phase 4 "Reinforce Front") cannot pull it away.
      const existingDefender = myArmies.find(
        a => a.provinceId === threatPid && armyHeadcount(a) >= 1,
      );
      if (existingDefender) {
        committed.add(existingDefender.id);
        continue;
      }

      // Find nearest idle army that's NOT currently occupying an enemy province
      // (pulling an occupying army would waste ongoing occupation progress).
      let bestDefender: ArmyState | null = null;
      let bestDist = Infinity;
      for (const army of myArmies) {
        if (army.order.type !== "hold") continue;
        if (committed.has(army.id)) continue;
        if (inEnemyTerritory(army)) continue; // don't abandon an ongoing occupation
        const d = bfsDistance(army.provinceId, threatPid);
        if (d < bestDist) { bestDist = d; bestDefender = army; }
      }
      if (bestDefender) {
        moveArmy(state, bestDefender.id, threatPid);
        committed.add(bestDefender.id);
      }
    }

    // ══════════════════════════════════════════════════════════════════
    // PHASE 1 — HOLD ONGOING OCCUPATION
    // Armies already in enemy territory:
    //   • Occupation timer still running (< 1) → HOLD. Leaving now would
    //     reset the timer and waste all progress already accumulated.
    //   • No active timer (province just captured or no one to conquer) →
    //     eligible to push deeper (handled in Phase 2).
    // ══════════════════════════════════════════════════════════════════
    for (const army of myArmies) {
      if (army.order.type !== "hold") continue;
      if (!inEnemyTerritory(army)) continue;
      const activeTimer = state.occupationTimers?.[army.provinceId];
      if (activeTimer && activeTimer.byCountry === iso3) {
        // Actively filling the occupation bar — stay put.
        committed.add(army.id);
      }
    }

    // ── Minimum army size before launching an attack (prevents single
    //    soldiers from charging enemy lines and dying in a loop).
    //    Kept low enough that a battle-worn army can still counter-attack.
    const minAttackSize = diff === "easy" ? 10 : diff === "hard" ? 4 : diff === "very_hard" ? 3 : 6;

    // ══════════════════════════════════════════════════════════════════
    // PHASE 2 — ADVANCE DEEPER INTO ENEMY TERRITORY
    // Armies in enemy provinces with NO active occupation timer
    // (the current province is contested but timer isn't ours, or
    //  there is simply no timer yet). Push into the next weakest
    // adjacent enemy province if we have the advantage.
    // Only fires every 3 ticks to avoid micro-oscillation.
    // ══════════════════════════════════════════════════════════════════
    if (state.tick % 3 === 0) {
      for (const army of myArmies) {
        if (army.order.type !== "hold") continue;
        if (committed.has(army.id)) continue;
        if (!inEnemyTerritory(army)) continue;
        // Don't advance with tiny armies — they'd die immediately.
        if (armyHeadcount(army) < minAttackSize) continue;

        const stat = PROVINCES_BY_ID.get(army.provinceId);
        if (!stat) continue;
        let deepTarget: string | null = null;
        let deepBestMargin = -Infinity;
        for (const nid of stat.neighbors) {
          const target = state.provinces[nid];
          if (!target || !myWars.includes(target.ownerCountryIso3)) continue;
          const margin = armyHeadcount(army) - target.army * 1.2;
          if (margin > deepBestMargin) { deepBestMargin = margin; deepTarget = nid; }
        }
        if (deepTarget && deepBestMargin > minAttackMargin) {
          moveArmy(state, army.id, deepTarget);
          committed.add(army.id);
        }
      }
    }

    // ══════════════════════════════════════════════════════════════════
    // PHASE 3 — ATTACK FROM OWN BORDER PROVINCES
    // Armies sitting in own border provinces push into the weakest
    // adjacent enemy province. This is the primary offensive move.
    // ══════════════════════════════════════════════════════════════════
    const frontProvinceIds = new Set<string>();
    for (const pid of ownProvinceIds) {
      const stat = PROVINCES_BY_ID.get(pid);
      if (!stat) continue;
      for (const nid of stat.neighbors) {
        const np = state.provinces[nid];
        if (np && myWars.includes(np.ownerCountryIso3)) { frontProvinceIds.add(pid); break; }
      }
    }

    for (const pid of frontProvinceIds) {
      const attackerArmy = garrisonArmyAt(state, iso3, pid);
      if (!attackerArmy || armyHeadcount(attackerArmy) < minAttackSize) continue;
      if (attackerArmy.order.type !== "hold") continue;
      if (committed.has(attackerArmy.id)) continue;

      // If this province is currently being liberated by us (enemy army was here
      // and we are pushing them out), the army must STAY to complete the liberation
      // bar — pulling it away would cancel the timer and waste all progress.
      const libTimer = state.liberationTimers?.[pid];
      if (libTimer && libTimer.byCountry === iso3) continue;

      // Similarly, if an enemy occupation timer is ticking on this province, our
      // army here is the emergency defender — don't pull it to attack.
      const occTimer = state.occupationTimers?.[pid];
      if (occTimer && myWars.includes(occTimer.byCountry)) continue;

      const stat = PROVINCES_BY_ID.get(pid);
      if (!stat) continue;

      // Find the weakest adjacent enemy province (fewest troops inside)
      let localBestTarget: string | null = null;
      let localBestMargin = -Infinity;
      for (const nid of stat.neighbors) {
        const target = state.provinces[nid];
        if (!target || !myWars.includes(target.ownerCountryIso3)) continue;
        const margin = armyHeadcount(attackerArmy) - target.army * 1.2;
        if (margin > localBestMargin) {
          localBestMargin = margin;
          localBestTarget = nid;
        }
      }

      if (localBestTarget && localBestMargin > minAttackMargin) {
        moveArmy(state, attackerArmy.id, localBestTarget);
        committed.add(attackerArmy.id);
      }
    }

    // ══════════════════════════════════════════════════════════════════
    // PHASE 4 — REINFORCE THE FRONT
    // Every 2 ticks: idle interior armies march toward the nearest
    // own front province so they're ready to attack or defend.
    // Never pulls armies that are already in enemy territory.
    // ══════════════════════════════════════════════════════════════════
    if (state.tick % 2 === 0 && frontProvinceIds.size > 0) {
      const frontArr = Array.from(frontProvinceIds);
      for (const army of myArmies) {
        if (army.order.type !== "hold") continue;
        if (committed.has(army.id)) continue;
        if (frontProvinceIds.has(army.provinceId)) continue; // already at front
        if (inEnemyTerritory(army)) continue; // don't recall occupying armies

        // Don't pull armies that are actively defending their province against
        // an enemy occupation timer — leaving resets the liberation bar.
        const libT = state.liberationTimers?.[army.provinceId];
        if (libT && libT.byCountry === iso3) continue;
        const occT = state.occupationTimers?.[army.provinceId];
        if (occT && myWars.includes(occT.byCountry)) continue;

        let nearestFront: string | null = null;
        let nearestDist = Infinity;
        for (const fp of frontArr) {
          const d = bfsDistance(army.provinceId, fp);
          if (d < nearestDist) { nearestDist = d; nearestFront = fp; }
        }
        if (nearestFront) {
          moveArmy(state, army.id, nearestFront);
          committed.add(army.id);
        }
      }
    }

    // ══════════════════════════════════════════════════════════════════
    // PHASE 5 — NAVAL INVASION
    // Savaş durumunda: limandaki gemi filosunu kara ordusuyla birleştir
    // (auto-embark), sonra her 8 tick'te bir düşman liman iline çıkarma yap.
    // ══════════════════════════════════════════════════════════════════
    {
      const ports = state.provincePorts as Record<string, number> | undefined;
      if (ports) {
        // Auto-embark: limanda hem saf gemi filosu hem kara ordusu varsa birleştir
        for (const portPid of ownProvinceIds) {
          if ((ports[portPid] ?? 0) < 1) continue;
          if (state.provinces[portPid]?.ownerCountryIso3 !== iso3) continue;
          const portArmies = Object.values(state.armies ?? {}).filter(
            (a) => a.countryIso3 === iso3 && a.provinceId === portPid && a.order.type === "hold",
          );
          const shipFleet = portArmies.find(
            (a) => (a.composition?.landing_ship ?? 0) > 0 && Object.entries(a.composition ?? {}).every(
              ([id]) => UNIT_TYPES[id as UnitTypeId]?.domain === "sea" || id === "landing_ship",
            ),
          );
          const landArmy = portArmies.find(
            (a) => !committed.has(a.id) && a.id !== shipFleet?.id && Object.entries(a.composition ?? {}).some(
              ([id, n]) => (n ?? 0) > 0 && UNIT_TYPES[id as UnitTypeId]?.domain === "land",
            ),
          );
          if (shipFleet && landArmy) {
            // Merge ships INTO land army — landArmy gets the landing_ship units,
            // shipFleet is deleted. Do NOT mark as committed so naval invasion
            // can immediately pick up the now-embarked army this same tick.
            mergeArmies(state, landArmy.id, shipFleet.id);
          }
        }
      }
    }
    if (state.tick % 8 === 0) {
      runAiNavalInvasion(state, iso3, ownProvinceIds, myWars, committed);
    }

    // ══════════════════════════════════════════════════════════════════
    // PHASE 6 — PEACE LOGIC
    // Every 50 ticks: demand territory when winning, accept ceasefire
    // when on the back foot.
    // ══════════════════════════════════════════════════════════════════
    if (state.tick % 50 === 0) {
      runAiPeaceLogic(state, iso3, ownProvinceIds, myWars);
    }

    return;
  }

  // ── PEACETIME strategy ────────────────────────────────────────────────────
  // Relations threshold before declaring war (more negative = more peaceful)
  const relationThreshold = diff === "easy" ? -65 : diff === "hard" ? -30 : diff === "very_hard" ? -20 : -50;
  // Minimum strength advantage required to declare war
  const minMargin = diff === "easy" ? 10 : diff === "hard" ? 2 : diff === "very_hard" ? -2 : 5;

  // Every 10 ticks: consolidate scattered idle armies toward the most-armed province
  if (state.tick % 10 === 0 && myArmies.length > 1) {
    let rallyProv: string | null = null;
    let maxArmy = 0;
    for (const pid of ownProvinceIds) {
      const p = state.provinces[pid]!;
      if (p.army > maxArmy) { maxArmy = p.army; rallyProv = pid; }
    }
    if (rallyProv) {
      for (const army of myArmies) {
        if (army.order.type !== "hold") continue;
        if (army.provinceId === rallyProv) continue;
        // Small armies rally to the main force
        if (armyHeadcount(army) < 5) {
          moveArmy(state, army.id, rallyProv);
        }
      }
    }
  }

  // Check neighbours for war-worthy targets
  let bestSource: string | null = null;
  let bestTarget: string | null = null;
  let bestTargetIso3: string | null = null;
  let bestMargin = -Infinity;

  // Compute total strength available (all held armies)
  const totalStrength = myArmies.reduce((s, a) => s + armyHeadcount(a), 0);

  for (const sourceId of ownProvinceIds) {
    const stat = PROVINCES_BY_ID.get(sourceId);
    if (!stat) continue;
    for (const neighborId of stat.neighbors) {
      const target = state.provinces[neighborId];
      if (!target || target.ownerCountryIso3 === iso3) continue;
      const targetIso3 = target.ownerCountryIso3;
      const relation = (state.countryRelations?.[iso3]?.[targetIso3]) ?? 0;
      if (relation >= relationThreshold) continue; // not hostile enough → skip
      // Use total country strength vs target province so the AI thinks strategically
      const margin = totalStrength - target.army * 1.3;
      if (margin > bestMargin) {
        bestMargin = margin;
        bestSource = sourceId;
        bestTarget = neighborId;
        bestTargetIso3 = targetIso3;
      }
    }
  }

  if (!bestSource || !bestTarget || !bestTargetIso3 || bestMargin <= minMargin) return;

  // Formal war declaration required — attack starts next tick
  if (!state.warsByCountry) state.warsByCountry = {};
  const alreadyAtWar = (state.warsByCountry[iso3] ?? []).includes(bestTargetIso3);
  if (!alreadyAtWar) {
    declareWarForCountry(state, iso3, bestTargetIso3);
  }
}

/**
 * AI turn — each AI country checks its neighbours and attacks only if:
 *  1. Relations with the target country are hostile (score < -40)
 *  2. It has a clear military advantage
 */
function runAiTurn(state: GameState): void {
  const aiIso3s = Object.entries(state.countries)
    .filter(([, c]) => c.type === "ai")
    .map(([iso3]) => iso3);

  for (const iso3 of aiIso3s) {
    const ownProvinceIds = Object.entries(state.provinces)
      .filter(([, s]) => s.ownerCountryIso3 === iso3)
      .map(([id]) => id);
    if (ownProvinceIds.length === 0) continue;

    let bestSource: string | null = null;
    let bestTarget: string | null = null;
    let bestMargin = -Infinity;

    for (const sourceId of ownProvinceIds) {
      const source = state.provinces[sourceId]!;
      const staticSource = PROVINCES_BY_ID.get(sourceId);
      if (!staticSource) continue;

      for (const neighborId of staticSource.neighbors) {
        const target = state.provinces[neighborId];
        if (!target || target.ownerCountryIso3 === iso3) continue;

        const targetIso3 = target.ownerCountryIso3;

        // ── Relation gate: only attack hostile neighbours ───────────────────
        const relation = (state.countryRelations?.[iso3]?.[targetIso3]) ?? 0;
        if (relation >= -40) continue; // not hostile enough

        const margin = source.army - target.army * 1.15;
        if (margin > bestMargin) {
          bestMargin = margin;
          bestSource = sourceId;
          bestTarget = neighborId;
        }
      }
    }

    // Only attack if there's both a hostile relation AND military advantage
    if (bestSource && bestTarget && bestMargin > 0) {
      const attackerArmy = garrisonArmyAt(state, iso3, bestSource);
      if (attackerArmy && armyHeadcount(attackerArmy) >= 2) {
        resolveArmyAttack(state, attackerArmy.id, bestTarget);
      }
    }
  }
}

/**
 * Attempt an attack from `sourceProvinceId` (owned by attacker) into `targetProvinceId`.
 * Uses whichever army the attacker has garrisoned at the source province — see
 * military.ts for the full unit-composition/morale/fatigue/commander combat model.
 */
export function attackProvince(
  state: GameState,
  attackerIso3: string,
  sourceProvinceId: string,
  targetProvinceId: string,
): AttackResult {
  const source = state.provinces[sourceProvinceId];
  const target = state.provinces[targetProvinceId];
  const staticSource = PROVINCES_BY_ID.get(sourceProvinceId);

  if (!source || !target || !staticSource) {
    return { ok: false, reason: "Bilinmeyen bölge" };
  }
  if (source.ownerCountryIso3 !== attackerIso3) {
    return { ok: false, reason: "Bu bölge size ait değil" };
  }
  if (target.ownerCountryIso3 === attackerIso3) {
    return { ok: false, reason: "Bu bölge zaten size ait" };
  }
  if (!staticSource.neighbors.includes(targetProvinceId)) {
    return { ok: false, reason: "Bu bölge komşu değil" };
  }
  const attackerArmy = garrisonArmyAt(state, attackerIso3, sourceProvinceId);
  if (!attackerArmy || armyHeadcount(attackerArmy) < 2) {
    return { ok: false, reason: "Yetersiz birim" };
  }

  const { captured } = resolveArmyAttack(state, attackerArmy.id, targetProvinceId);
  return { ok: true, captured, state };
}

/**
 * Declare war between two countries in multiplayer mode.
 * Adds both sides to each other's warsByCountry so either can attack.
 * Also sets bilateral relation to -100.
 */
export function declareWarForCountry(state: GameState, attackerIso3: string, targetIso3: string): GameState {
  if (!state.warsByCountry) state.warsByCountry = {};
  // Attacker can attack target
  if (!state.warsByCountry[attackerIso3]) state.warsByCountry[attackerIso3] = [];
  if (!state.warsByCountry[attackerIso3].includes(targetIso3)) {
    state.warsByCountry[attackerIso3].push(targetIso3);
  }
  // Target can also counter-attack attacker
  if (!state.warsByCountry[targetIso3]) state.warsByCountry[targetIso3] = [];
  if (!state.warsByCountry[targetIso3].includes(attackerIso3)) {
    state.warsByCountry[targetIso3].push(attackerIso3);
  }
  // Set bilateral relation to -100
  if (!state.countryRelations) state.countryRelations = {};
  if (!state.countryRelations[attackerIso3]) state.countryRelations[attackerIso3] = {};
  if (!state.countryRelations[targetIso3]) state.countryRelations[targetIso3] = {};
  state.countryRelations[attackerIso3][targetIso3] = -100;
  state.countryRelations[targetIso3][attackerIso3] = -100;
  // Revoke any border pass between the two parties — you can't have military access with an enemy
  revokeBorderPass(state, attackerIso3, targetIso3);
  // If either party is the human player, keep atWarWith in sync so the UI
  // shows the war even when the AI was the one who declared it.
  // Only do this in SINGLE-PLAYER (exactly one player-type country) — in
  // multiplayer each client derives their own war list from warsByCountry and
  // the shared atWarWith field must not reflect another player's wars.
  if (!state.atWarWith) state.atWarWith = [];
  const playerEntries = Object.entries(state.countries).filter(([, c]) => c.type === "player");
  if (playerEntries.length === 1) {
    const playerIso3 = playerEntries[0]![0];
    const enemy = attackerIso3 === playerIso3 ? targetIso3 : targetIso3 === playerIso3 ? attackerIso3 : null;
    if (enemy && !state.atWarWith.includes(enemy)) {
      state.atWarWith.push(enemy);
    }
  }
  // Break any existing alliance between the two warring parties
  removeAllianceBilateral(state, attackerIso3, targetIso3);
  // Notify player if an AI declared war on them.
  // In multiplayer, only notify the specific player being attacked.
  const isSinglePlayer = playerEntries.length === 1;
  const playerIso3dec = isSinglePlayer ? playerEntries[0]![0] : undefined;
  const notifyPlayer = playerIso3dec ?? (targetIso3 && Object.entries(state.countries).find(
    ([iso3, c]) => iso3 === targetIso3 && c.type === 'player',
  )?.[0]);
  if (notifyPlayer) {
    if (attackerIso3 !== notifyPlayer && targetIso3 === notifyPlayer) {
      pushGameNotification(state, {
        id: `notif_${state.tick}_war_${attackerIso3}`,
        type: 'war_declared',
        fromIso3: attackerIso3,
        tick: state.tick,
        read: false,
      });
    }
  }
  pushLog(state, `Savaş ilan edildi: ${attackerIso3} → ${targetIso3}`);
  return state;
}

/**
 * Grant a bilateral military border pass between two countries.
 * Either country's armies may freely move through the other's territory.
 */
export function grantBorderPass(state: GameState, iso3A: string, iso3B: string): GameState {
  if (!state.borderPassAgreements) state.borderPassAgreements = {};
  if (!state.borderPassAgreements[iso3A]) state.borderPassAgreements[iso3A] = [];
  if (!state.borderPassAgreements[iso3B]) state.borderPassAgreements[iso3B] = [];
  if (!state.borderPassAgreements[iso3A].includes(iso3B)) state.borderPassAgreements[iso3A].push(iso3B);
  if (!state.borderPassAgreements[iso3B].includes(iso3A)) state.borderPassAgreements[iso3B].push(iso3A);
  pushLog(state, `Sınır geçiş izni verildi: ${iso3A} ↔ ${iso3B}`);
  return state;
}

/** Remove border pass between two countries (called when war is declared). */
function revokeBorderPass(state: GameState, iso3A: string, iso3B: string): void {
  if (!state.borderPassAgreements) return;
  if (state.borderPassAgreements[iso3A]) {
    state.borderPassAgreements[iso3A] = state.borderPassAgreements[iso3A].filter((x) => x !== iso3B);
  }
  if (state.borderPassAgreements[iso3B]) {
    state.borderPassAgreements[iso3B] = state.borderPassAgreements[iso3B].filter((x) => x !== iso3A);
  }
}

/**
 * End an active war between two countries (ceasefire / peace treaty).
 * - Removes both parties from each other's warsByCountry lists.
 * - Resets bilateral relation to 0 (neutral) so they don't immediately re-declare.
 * - Revoking border passes is NOT done here — the countries may wish to restore
 *   transit rights via normal diplomacy after peace.
 */
export function makePeace(state: GameState, iso3A: string, iso3B: string): GameState {
  if (!state.warsByCountry) return state;
  if (state.warsByCountry[iso3A]) {
    state.warsByCountry[iso3A] = state.warsByCountry[iso3A].filter(x => x !== iso3B);
  }
  if (state.warsByCountry[iso3B]) {
    state.warsByCountry[iso3B] = state.warsByCountry[iso3B].filter(x => x !== iso3A);
  }
  // Also clear from single-player atWarWith list if applicable
  if (state.atWarWith) {
    state.atWarWith = state.atWarWith.filter(x => x !== iso3A && x !== iso3B);
  }
  // Reset relations to neutral so the pair doesn't instantly re-declare
  if (!state.countryRelations) state.countryRelations = {};
  if (!state.countryRelations[iso3A]) state.countryRelations[iso3A] = {};
  if (!state.countryRelations[iso3B]) state.countryRelations[iso3B] = {};
  const currentScore = state.countryRelations[iso3A][iso3B] ?? -100;
  // Bring relations back toward neutral (floor at -20 so it still feels tense)
  const postPeaceScore = Math.max(-20, Math.min(0, currentScore + 80));
  state.countryRelations[iso3A][iso3B] = postPeaceScore;
  state.countryRelations[iso3B][iso3A] = postPeaceScore;

  // ── Post-peace army cleanup ──────────────────────────────────────────────
  // Clear all pending "attack" orders that targeted the former enemy, and
  // halt armies that are still moving INTO enemy territory.  Without this
  // armies keep fighting for one more tick after peace is agreed, leaving
  // ghost battle animations and stuck "isFighting" states in the UI.
  if (state.armies) {
    const iso3AProvinces = new Set<string>();
    const iso3BProvinces = new Set<string>();
    for (const [pid, prov] of Object.entries(state.provinces)) {
      if (prov.ownerCountryIso3 === iso3A) iso3AProvinces.add(pid);
      if (prov.ownerCountryIso3 === iso3B) iso3BProvinces.add(pid);
    }
    for (const army of Object.values(state.armies)) {
      const isA = army.countryIso3 === iso3A;
      const isB = army.countryIso3 === iso3B;
      if (!isA && !isB) continue;

      // Halt attack orders aimed at the former enemy
      if (army.order.type === "attack") {
        const tgt = state.provinces[army.order.targetProvinceId]?.ownerCountryIso3;
        if ((isA && tgt === iso3B) || (isB && tgt === iso3A)) {
          army.order = { type: "hold" };
        }
      }
      // Halt move/retreat orders where the army is heading into former enemy territory
      if (army.order.type === "move" || army.order.type === "retreat") {
        const targetPid = army.order.type === "move"
          ? army.order.path[army.order.path.length - 1]
          : army.order.targetProvinceId;
        const targetOwner = targetPid ? state.provinces[targetPid]?.ownerCountryIso3 : undefined;
        if ((isA && targetOwner === iso3B) || (isB && targetOwner === iso3A)) {
          army.order = { type: "hold" };
        }
      }
    }
  }

  // Clear occupation/liberation timers between these two countries
  if (state.occupationTimers) {
    for (const [pid, timer] of Object.entries(state.occupationTimers)) {
      const provOwner = state.provinces[pid]?.ownerCountryIso3;
      if (
        (timer.byCountry === iso3A && provOwner === iso3B) ||
        (timer.byCountry === iso3B && provOwner === iso3A)
      ) {
        delete state.occupationTimers[pid];
      }
    }
  }
  if (state.liberationTimers) {
    for (const [pid, timer] of Object.entries(state.liberationTimers)) {
      const provOwner = state.provinces[pid]?.ownerCountryIso3;
      if (
        (timer.byCountry === iso3A && provOwner === iso3B) ||
        (timer.byCountry === iso3B && provOwner === iso3A)
      ) {
        delete state.liberationTimers[pid];
      }
    }
  }

  pushLog(state, `Ateşkes: ${iso3A} ↔ ${iso3B}`);
  return state;
}

/**
 * Offer peace and transfer occupied/demanded provinces.
 * offererIso3 must be at war with targetIso3 and have enough war score.
 *
 * Cost calculation:
 *   - Already-occupied provinces (occupiedProvinces[pid].byCountry === offererIso3): 0 extra cost
 *     (the +10 score was already spent when the province was occupied)
 *   - Additional non-occupied target provinces: 10 score each
 *
 * If the offerer has enough score, peace is concluded and provinces are transferred.
 * Returns { ok: true } on success, or { ok: false, reason } on failure.
 */
export function peaceOffer(
  state: GameState,
  offererIso3: string,
  targetIso3: string,
  demandedProvinceIds: string[],
): { ok: boolean; reason?: string } {
  if (!state.warsByCountry) return { ok: false, reason: "Savaş durumu bulunamadı" };
  const wars = state.warsByCountry[offererIso3] ?? [];
  if (!wars.includes(targetIso3)) return { ok: false, reason: "Bu ülkeyle savaş halinde değilsiniz" };

  const score = state.warScores?.[offererIso3]?.[targetIso3] ?? 0;

  // Cost = 10 per non-occupied demanded province
  let extraCost = 0;
  for (const pid of demandedProvinceIds) {
    const prov = state.provinces[pid];
    if (!prov) continue;
    if (prov.ownerCountryIso3 !== targetIso3) continue;
    const alreadyOccupied = state.occupiedProvinces?.[pid]?.byCountry === offererIso3;
    if (!alreadyOccupied) extraCost += 10;
  }

  if (score < extraCost) {
    return { ok: false, reason: `Yetersiz savaş skoru (${score}/${extraCost})` };
  }

  // Transfer demanded provinces to offerer.
  // Accept two states:
  //   (a) province still formally owned by target (new occupation system)
  //   (b) province already marked as offerer-owned mid-war (legacy / edge case)
  //       — identified by occupiedProvinces entry pointing from offerer to target
  for (const pid of demandedProvinceIds) {
    const prov = state.provinces[pid];
    if (!prov) continue;
    const occ = state.occupiedProvinces?.[pid];
    const isTargetOwned  = prov.ownerCountryIso3 === targetIso3;
    const isAlreadyMidWarCapture =
      prov.ownerCountryIso3 === offererIso3 &&
      occ?.byCountry === offererIso3 &&
      occ?.originalOwner === targetIso3;
    if (!isTargetOwned && !isAlreadyMidWarCapture) continue;
    prov.ownerCountryIso3 = offererIso3;
    if (state.occupiedProvinces?.[pid]) delete state.occupiedProvinces[pid];
    if (state.occupationTimers?.[pid])  delete state.occupationTimers[pid];
    if (state.liberationTimers?.[pid])  delete state.liberationTimers[pid];
  }

  // Clean up all remaining occupation markers between these two countries.
  if (state.occupiedProvinces) {
    for (const [pid, occ] of Object.entries(state.occupiedProvinces)) {
      // Case A: offerer occupied target's province but it wasn't demanded → revert
      if (occ.byCountry === offererIso3 && occ.originalOwner === targetIso3) {
        if (!demandedProvinceIds.includes(pid)) {
          if (state.provinces[pid]) state.provinces[pid]!.ownerCountryIso3 = targetIso3;
        }
        delete state.occupiedProvinces[pid];
        if (state.occupationTimers?.[pid]) delete state.occupationTimers[pid];
        if (state.liberationTimers?.[pid]) delete state.liberationTimers[pid];
      }
      // Case B: target occupied offerer's province → peace restores it to offerer
      else if (occ.byCountry === targetIso3 && occ.originalOwner === offererIso3) {
        if (state.provinces[pid]) state.provinces[pid]!.ownerCountryIso3 = offererIso3;
        delete state.occupiedProvinces[pid];
        if (state.occupationTimers?.[pid]) delete state.occupationTimers[pid];
        if (state.liberationTimers?.[pid]) delete state.liberationTimers[pid];
      }
    }
  }

  // ── Eliminate target country if fully annexed ─────────────────────────────
  // After province transfers, check if targetIso3 has any provinces left.
  // If not (complete annexation), delete all their armies immediately so the
  // eliminated country doesn't leave ghost forces on the map.
  const targetHasProvinces = Object.values(state.provinces).some(
    (p) => p.ownerCountryIso3 === targetIso3,
  );
  if (!targetHasProvinces && state.armies) {
    for (const [armyId, army] of Object.entries(state.armies)) {
      if (army.countryIso3 !== targetIso3) continue;
      // Free any assigned commander so they don't remain ghost-assigned.
      if (army.commanderId && state.commanders) {
        const cmdr = state.commanders[army.commanderId];
        if (cmdr && cmdr.assignedArmyId === armyId) cmdr.assignedArmyId = undefined;
      }
      delete state.armies[armyId];
    }
  }

  // End the war
  makePeace(state, offererIso3, targetIso3);

  // Reset war scores for this pair
  if (state.warScores?.[offererIso3]) delete state.warScores[offererIso3]![targetIso3];
  if (state.warScores?.[targetIso3])  delete state.warScores[targetIso3]![offererIso3];

  return { ok: true };
}

/**
 * Apply a diplomacy relation delta between two countries (multiplayer).
 * Updates bilateral relations symmetrically, clamped to -100..+100.
 */
// ── Alliance System ───────────────────────────────────────────────────────────

/** Push a game notification for the player. Newest-first. Capped at 50. */
function pushGameNotification(
  state: GameState,
  notif: Exclude<GameState['gameNotifications'], undefined>[number],
): void {
  if (!state.gameNotifications) state.gameNotifications = [];
  // Deduplicate: skip if same type+fromIso3 already unread
  const dup = state.gameNotifications.find(
    (n) => !n.read && n.type === notif.type && n.fromIso3 === notif.fromIso3 && n.toIso3 === notif.toIso3,
  );
  if (dup) return;
  state.gameNotifications.unshift(notif);
  if (state.gameNotifications.length > 50) state.gameNotifications.length = 50;
}

/** Internal: remove bilateral alliance. */
function removeAllianceBilateral(state: GameState, iso3A: string, iso3B: string): void {
  if (!state.alliancesWith) return;
  if (state.alliancesWith[iso3A]) {
    state.alliancesWith[iso3A] = state.alliancesWith[iso3A].filter((x) => x !== iso3B);
  }
  if (state.alliancesWith[iso3B]) {
    state.alliancesWith[iso3B] = state.alliancesWith[iso3B].filter((x) => x !== iso3A);
  }
}

/** Internal: form a bilateral alliance between two countries. */
function setAllianceBilateral(state: GameState, iso3A: string, iso3B: string): void {
  if (!state.alliancesWith) state.alliancesWith = {};
  if (!state.alliancesWith[iso3A]) state.alliancesWith[iso3A] = [];
  if (!state.alliancesWith[iso3B]) state.alliancesWith[iso3B] = [];
  if (!state.alliancesWith[iso3A].includes(iso3B)) state.alliancesWith[iso3A].push(iso3B);
  if (!state.alliancesWith[iso3B].includes(iso3A)) state.alliancesWith[iso3B].push(iso3A);
}

/** Check if two countries are currently allied. */
export function areAllied(state: GameState, iso3A: string, iso3B: string): boolean {
  return !!(state.alliancesWith?.[iso3A]?.includes(iso3B));
}

/** Get all countries allied with the given country. */
export function getCountryAllies(state: GameState, iso3: string): string[] {
  return state.alliancesWith?.[iso3] ? [...state.alliancesWith[iso3]] : [];
}

/**
 * Propose an alliance to an AI-controlled country (single-player).
 * The AI accepts/rejects based on the current relation score.
 */
export function proposeAllianceToAI(
  state: GameState,
  playerIso3: string,
  targetIso3: string,
): { accepted: boolean; pending?: boolean; reason?: string } {
  const targetCountry = state.countries[targetIso3];
  if (!targetCountry || targetCountry.type !== 'ai') return { accepted: false, reason: 'not_ai' };
  if (areAllied(state, playerIso3, targetIso3)) return { accepted: false, reason: 'already_allied' };
  const atWar = state.warsByCountry?.[playerIso3] ?? [];
  if (atWar.includes(targetIso3)) return { accepted: false, reason: 'at_war' };

  // A proposal is not an alliance. Keep it pending until the AI has had time
  // to respond during a later game tick. This is also used by multiplayer
  // rooms when the target country is AI-controlled.
  const alreadyPending = (state.allianceOffers ?? []).some(
    (offer) => offer.fromIso3 === playerIso3 && offer.toIso3 === targetIso3,
  );
  if (!alreadyPending) createAllianceOffer(state, playerIso3, targetIso3);
  return { accepted: false, pending: true, reason: 'pending' };
}

/**
 * Break an existing alliance between two countries (player action).
 */
export function breakAllianceBetween(state: GameState, iso3A: string, iso3B: string): GameState {
  removeAllianceBilateral(state, iso3A, iso3B);
  const playerIso3 = Object.entries(state.countries).find(([, c]) => c.type === 'player')?.[0];
  if (playerIso3 && (playerIso3 === iso3A || playerIso3 === iso3B)) {
    const other = playerIso3 === iso3A ? iso3B : iso3A;
    pushGameNotification(state, {
      id: `notif_${state.tick}_ally_broken_${other}`,
      type: 'alliance_broken',
      fromIso3: other,
      tick: state.tick,
      read: false,
    });
  }
  pushLog(state, `İttifak bozuldu: ${iso3A} ↔ ${iso3B}`);
  return state;
}

/**
 * Call an allied country into the player's war against a specific enemy.
 */
export function callAllyToWar(
  state: GameState,
  playerIso3: string,
  allyIso3: string,
  enemyIso3: string,
): { ok: boolean; reason?: string } {
  if (!areAllied(state, playerIso3, allyIso3)) return { ok: false, reason: 'not_allied' };
  const atWar = state.warsByCountry?.[playerIso3] ?? [];
  if (!atWar.includes(enemyIso3)) return { ok: false, reason: 'not_at_war_with_enemy' };
  if ((state.warsByCountry?.[allyIso3] ?? []).includes(enemyIso3)) return { ok: false, reason: 'already_at_war' };

  const allyRelWithEnemy  = state.countryRelations?.[allyIso3]?.[enemyIso3]  ?? 0;
  const allyRelWithPlayer = state.countryRelations?.[allyIso3]?.[playerIso3] ?? 0;
  // Base 50% + player-rel bonus − enemy-rel bonus
  let callProb = 0.5 + allyRelWithPlayer / 200 - allyRelWithEnemy / 200;
  callProb = Math.min(0.95, Math.max(0.05, callProb));

  if (Math.random() < callProb) {
    declareWarForCountry(state, allyIso3, enemyIso3);
    pushGameNotification(state, {
      id: `notif_${state.tick}_ally_joined_${allyIso3}_${enemyIso3}`,
      type: 'ally_joined',
      fromIso3: allyIso3,
      toIso3: enemyIso3,
      tick: state.tick,
      read: false,
    });
    pushLog(state, `${allyIso3} savaşa katıldı → ${enemyIso3}`);
    return { ok: true };
  }
  pushLog(state, `${allyIso3} savaşa katılmayı reddetti`);
  return { ok: false, reason: 'ally_declined' };
}

/**
 * Mark specific game notifications as read.
 */
export function markNotificationsRead(state: GameState, ids: string[]): GameState {
  if (!state.gameNotifications) return state;
  const idSet = new Set(ids);
  for (const n of state.gameNotifications) {
    if (idSet.has(n.id)) n.read = true;
  }
  return state;
}

/**
 * Create a pending alliance offer (used in multiplayer: sender side stores it).
 */
export function createAllianceOffer(
  state: GameState,
  fromIso3: string,
  toIso3: string,
  recipientIso3?: string,
): string {
  if (!state.allianceOffers) state.allianceOffers = [];
  const id = `ally_offer_${fromIso3}_${toIso3}_${state.tick}`;
  // Remove any existing offer between these two
  state.allianceOffers = state.allianceOffers.filter(
    (o) => !(o.fromIso3 === fromIso3 && o.toIso3 === toIso3),
  );
  state.allianceOffers.push({ id, fromIso3, toIso3, offeredAtTick: state.tick });
  // Notify the receiving human player only. Multiplayer has several player
  // countries in the same shared GameState, so the notification must carry
  // its recipient; otherwise every client would render the same offer.
  // The explicit recipient is used by multiplayer because the room's player
  // roster is authoritative for human ownership, even when a loaded/legacy
  // GameState still labels that country as AI.
  const humanRecipient = recipientIso3 ?? (
    state.countries[toIso3]?.type === 'player' ? toIso3 : undefined
  );
  if (humanRecipient === toIso3) {
    pushGameNotification(state, {
      id: `notif_${state.tick}_ally_offer_${fromIso3}`,
      type: 'alliance_offer',
      fromIso3,
      toIso3,
      recipientIso3: humanRecipient,
      tick: state.tick,
      read: false,
    });
  }
  pushLog(state, `İttifak teklifi: ${fromIso3} → ${toIso3}`);
  return id;
}

function allianceAcceptanceProbability(relation: number): number {
  if (relation >= 75) return 0.95;
  if (relation >= 50) return 0.80;
  if (relation >= 30) return 0.55;
  if (relation >= 10) return 0.30;
  if (relation >= 0) return 0.10;
  return 0.00;
}

function resolveAllianceOffer(
  state: GameState,
  offer: { id: string; fromIso3: string; toIso3: string; offeredAtTick: number },
  accept: boolean,
  playerIso3: string | undefined,
): void {
  state.allianceOffers = (state.allianceOffers ?? []).filter((o) => o.id !== offer.id);
  // Remove the corresponding offer notification, if the recipient is human.
  if (state.gameNotifications) {
    state.gameNotifications = state.gameNotifications.filter(
      (n) => !(
        n.type === 'alliance_offer' &&
        n.fromIso3 === offer.fromIso3 &&
        (n.toIso3 === undefined || n.toIso3 === offer.toIso3)
      ),
    );
  }
  if (accept) {
    setAllianceBilateral(state, offer.fromIso3, offer.toIso3);
    const cur = state.countryRelations?.[offer.fromIso3]?.[offer.toIso3] ?? 0;
    if (!state.countryRelations) state.countryRelations = {};
    if (!state.countryRelations[offer.fromIso3]) state.countryRelations[offer.fromIso3] = {};
    if (!state.countryRelations[offer.toIso3]) state.countryRelations[offer.toIso3] = {};
    const boosted = Math.min(100, cur + 10);
    state.countryRelations[offer.fromIso3][offer.toIso3] = boosted;
    state.countryRelations[offer.toIso3][offer.fromIso3] = boosted;
    if (playerIso3 && (offer.fromIso3 === playerIso3 || offer.toIso3 === playerIso3)) {
      const other = offer.fromIso3 === playerIso3 ? offer.toIso3 : offer.fromIso3;
      pushGameNotification(state, {
        id: `notif_${state.tick}_ally_accept_${other}`,
        type: 'alliance_accepted',
        fromIso3: other,
        recipientIso3: offer.fromIso3,
        tick: state.tick,
        read: false,
      });
    }
    pushLog(state, `İttifak kabul edildi: ${offer.fromIso3} ↔ ${offer.toIso3}`);
  } else {
    if (playerIso3 && (offer.fromIso3 === playerIso3 || offer.toIso3 === playerIso3)) {
      const other = offer.fromIso3 === playerIso3 ? offer.toIso3 : offer.fromIso3;
      pushGameNotification(state, {
        id: `notif_${state.tick}_ally_rejected_${other}`,
        type: 'alliance_rejected',
        fromIso3: other,
        recipientIso3: offer.fromIso3,
        tick: state.tick,
        read: false,
      });
    }
    pushLog(state, `İttifak reddedildi: ${offer.fromIso3} → ${offer.toIso3}`);
  }
}

/**
 * Accept or reject a pending alliance offer.
 */
export function respondToAllianceOffer(
  state: GameState,
  offerId: string,
  accept: boolean,
  playerIso3: string,
): GameState {
  if (!state.allianceOffers) return state;
  const offer = state.allianceOffers.find((o) => o.id === offerId);
  if (!offer) return state;
  // Only the country receiving the offer may answer it.
  if (offer.toIso3 !== playerIso3) return state;
  resolveAllianceOffer(state, offer, accept, playerIso3);
  return state;
}

export function tickAIAllianceOfferResponses(state: GameState): void {
  // Give the AI a short deliberation period instead of turning a sent offer
  // into an active alliance in the same click/tick.
  const pending = [...(state.allianceOffers ?? [])];
  for (const offer of pending) {
    if (state.countries[offer.toIso3]?.type !== 'ai') continue;
    if (state.tick - offer.offeredAtTick < 15) continue;

    const atWar = (state.warsByCountry?.[offer.fromIso3] ?? []).includes(offer.toIso3);
    const relation = state.countryRelations?.[offer.fromIso3]?.[offer.toIso3] ?? 0;
    const accepted = !atWar && Math.random() < allianceAcceptanceProbability(relation);
    const humanParticipant = [offer.fromIso3, offer.toIso3].find(
      (iso3) => state.countries[iso3]?.type === 'player',
    );
    resolveAllianceOffer(state, offer, accepted, humanParticipant);
  }
}

/**
 * Occasionally have AI countries with high relations propose alliance to the player.
 * Call once per game tick (inside tickState or AI batch).
 */
/**
 * Tick: AI allies occasionally call the player to join their war.
 * Pushes an 'ally_called' notification so the player can accept or reject.
 */
export function tickAllyCallsPlayerToWar(state: GameState): void {
  const playerEntry = Object.entries(state.countries).find(([, c]) => c.type === 'player');
  if (!playerEntry) return;
  const playerIso3 = playerEntry[0];
  if (Math.random() > 1 / 250) return;
  const playerAllies = state.alliancesWith?.[playerIso3] ?? [];
  if (playerAllies.length === 0) return;
  const playerWars = state.warsByCountry?.[playerIso3] ?? [];
  const candidates: { allyIso3: string; enemyIso3: string }[] = [];
  for (const allyIso3 of playerAllies) {
    const allyWars = state.warsByCountry?.[allyIso3] ?? [];
    for (const enemyIso3 of allyWars) {
      if (enemyIso3 === playerIso3) continue;
      if (playerWars.includes(enemyIso3)) continue;
      const alreadyPending = (state.gameNotifications ?? []).some(
        (n) => n.type === 'ally_called' && n.fromIso3 === allyIso3 && n.toIso3 === enemyIso3 && !n.read,
      );
      if (alreadyPending) continue;
      candidates.push({ allyIso3, enemyIso3 });
    }
  }
  if (candidates.length === 0) return;
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  if (!pick) return;
  pushGameNotification(state, {
    id: `notif_${state.tick}_ally_called_${pick.allyIso3}_${pick.enemyIso3}`,
    type: 'ally_called',
    fromIso3: pick.allyIso3,
    toIso3: pick.enemyIso3,
    tick: state.tick,
    read: false,
  });
}

/**
 * Player accepts an ally's call to war — declares war on the enemy.
 */
export function acceptAllyCall(state: GameState, allyIso3: string, enemyIso3: string): { ok: boolean; reason?: string } {
  const playerIso3 = Object.entries(state.countries).find(([, c]) => c.type === 'player')?.[0];
  if (!playerIso3) return { ok: false, reason: 'no_player' };
  if (!areAllied(state, playerIso3, allyIso3)) return { ok: false, reason: 'not_allied' };
  declareWarForCountry(state, playerIso3, enemyIso3);
  return { ok: true };
}

/**
 * Player rejects an ally's call to war — small relation penalty.
 */
export function rejectAllyCall(state: GameState, allyIso3: string): void {
  const playerIso3 = Object.entries(state.countries).find(([, c]) => c.type === 'player')?.[0];
  if (!playerIso3) return;
  applyDiplomacyDelta(state, allyIso3, playerIso3, -10);
}

// ── AI Economy Building Construction ──────────────────────────────────────
/**
 * Have AI countries build economy and research buildings periodically.
 * Each AI country is staggered across 200-tick windows by an iso3 hash.
 * Builds at most one building per window per country.
 */
export function tickAIBuildingConstruction(state: GameState): void {
  if (!state.treasury) return;
  const now = state.tick;

  for (const iso3 in state.countries) {
    if (state.countries[iso3]?.type === 'player') continue;

    // Stagger so not all AI build at the same tick
    const hash = (iso3.charCodeAt(0) * 3 + (iso3.charCodeAt(1) ?? 1) * 7 + (iso3.charCodeAt(2) ?? 1)) % 200;
    if ((now + hash) % 200 !== 0) continue;

    const treasury = state.treasury[iso3] ?? 0;
    if (treasury < 60) continue;

    // Skip if already has something in the queue for this country
    const hasQueue = (state.buildingQueue ?? []).some((q) => q.countryIso3 === iso3);
    if (hasQueue) continue;

    const eco = state.economyBuildings?.[iso3] ?? {} as Partial<Record<EconomyBuildingType, number>>;
    const res = state.researchBuildings?.[iso3] ?? {} as Partial<Record<ResearchBuildingType, number>>;
    const MAX_LVL = 3;

    // Priority order: farm → marketplace → infrastructure → library → university
    type EcoBuild = { kind: 'economy'; t: EconomyBuildingType };
    type ResBuild = { kind: 'research'; t: ResearchBuildingType };
    type AnyBuild = EcoBuild | ResBuild;

    const picks: AnyBuild[] = [
      { kind: 'economy', t: 'farm' },
      { kind: 'economy', t: 'marketplace' },
      { kind: 'economy', t: 'infrastructure' },
      { kind: 'research', t: 'library' },
      { kind: 'research', t: 'university' },
    ];

    for (const pick of picks) {
      if (pick.kind === 'economy') {
        const lvl = eco[pick.t] ?? 0;
        if (lvl >= MAX_LVL) continue;
        const cost = economyBuildingCostForLevel(pick.t, lvl);
        if (treasury < cost) continue;
        if (!spendTreasury(state, iso3, cost)) continue;
        enqueueEconomyBuilding(state, iso3, pick.t);
        break;
      } else {
        const lvl = res[pick.t] ?? 0;
        if (lvl >= MAX_LVL) continue;
        const cost = researchBuildingCostForLevel(pick.t, lvl);
        if (treasury < cost) continue;
        if (!spendTreasury(state, iso3, cost)) continue;
        enqueueResearchBuilding(state, iso3, pick.t);
        break;
      }
    }
  }
}

// ── AI Domestic Military Factory Construction ─────────────────────────────
/**
 * AI ülkeler kendi topraklarında askeri fabrika inşa eder.
 *
 * Her ülke 40 tick'te bir değerlendirilir. Fabrika seçimi puanlama sistemiyle
 * yapılır: ülkenin ekonomik gücü, kıyı/kara profili, savaş durumu ve mevcut
 * fabrika seviyeleri puanı etkiler. En yüksek puana sahip, karşılanabilir
 * fabrika seçilir ve treasury'den gerçek maliyet düşülür.
 */
export function tickAIMilitaryFactoryConstruction(state: GameState): void {
  if (!state.treasury) return;
  const now = state.tick;
  if (now < 10) return; // Kısa stabilizasyon

  for (const iso3 in state.countries) {
    if (state.countries[iso3]?.type === 'player') continue;

    // Stagger: her ülke 40 tick'lik pencerede farklı bir slotta değerlendirilir
    const hash = (iso3.charCodeAt(0) * 11 + (iso3.charCodeAt(1) ?? 1) * 17 + (iso3.charCodeAt(2) ?? 1) * 7) % 40;
    if ((now + hash) % 40 !== 0) continue;

    const treasury = state.treasury[iso3] ?? 0;
    if (treasury < 20) continue;

    // Aynı anda yalnızca 1 fabrika kuyruğa alınabilir
    const inQueue = (state.factoryQueue ?? []).filter((q) => q.countryIso3 === iso3).length;
    if (inQueue >= 1) continue;

    const existingFactories = state.militaryFactories?.[iso3] ?? {};
    const MAX_FACTORY_LEVEL = 3;

    // ── Ülke profili ──────────────────────────────────────────────────────
    const startingBudget  = STARTING_TREASURY[iso3] ?? 350;
    const isSuper         = startingBudget >= 3000; // ABD, Çin
    const isLarge         = startingBudget >= 1000; // Büyük güçler
    const isMedium        = startingBudget >= 500;  // Orta güçler
    const atWar           = (state.warsByCountry?.[iso3] ?? []).length > 0;

    // Kıyı profili: kaç deniz bölgesiyle sınır varsa o kadar denizci
    const coastalZoneCount = getCoastalSeaZones(iso3).length;
    const isCoastal        = coastalZoneCount > 0;
    const isNavalPower     = coastalZoneCount >= 3; // Ada ülkeleri, büyük deniz güçleri

    // ── Puanlama: temel puan × seviye düşüş çarpanı ───────────────────────
    // Seviye yükseldikçe puanı düşürüyoruz — çeşitlendirmeyi teşvik eder.
    // Seviye 0 → ×1.00 | Seviye 1 → ×0.55 | Seviye 2 → ×0.30
    const lvlDecay = (lvl: number) => Math.pow(0.55, lvl);

    type Candidate = { type: FactoryType; score: number };
    const candidates: Candidate[] = [];

    const add = (type: FactoryType, baseScore: number) => {
      const lvl = existingFactories[type] ?? 0;
      if (lvl >= MAX_FACTORY_LEVEL) return;
      candidates.push({ type, score: baseScore * lvlDecay(lvl) });
    };

    // ── Silah Fabrikası: her ülke, savaşta bonus ─────────────────────────
    add('weapon_factory', 100 + (atWar ? 60 : 0));

    // ── Zırhlı Araç: kara ülkeleri, savaş bonusu ─────────────────────────
    //   Kıyısız ülkeler için daha cazip (daha ucuz kara gücü)
    add('armored_vehicle_factory',
      (isCoastal ? 45 : 60) + (atWar ? 40 : 0) + (isMedium ? 10 : 0));

    // ── Tank: orta ve büyük kara güçleri ─────────────────────────────────
    if (isMedium || atWar) {
      add('tank_factory',
        (isLarge ? 65 : 40) + (atWar ? 35 : 0) + (!isCoastal ? 15 : 0));
    }

    // ── Uçak: orta ve büyük ülkeler ──────────────────────────────────────
    if (isMedium) {
      add('aircraft_factory', isSuper ? 90 : (isLarge ? 70 : 45));
    }

    // ── Helikopter: büyük ülkeler ─────────────────────────────────────────
    if (isLarge) {
      add('helicopter_factory', isSuper ? 70 : 55);
    }

    // ── Tersane (Shipyard): kıyı ülkeleri — kıyı sayısıyla orantılı ──────
    //   2 deniz bölgesi → 70, 3+ → 90; küçük kıyı ülkesi bile 50 alır
    if (isCoastal) {
      const navalBase = isNavalPower ? 90 : (coastalZoneCount === 2 ? 70 : 50);
      // Kıyı büyük ülkelerde tersane neredeyse uçak fabrikasıyla yarışır
      add('shipyard', navalBase + (isLarge ? 10 : 0));
    }

    // ── Füze: büyük güçler ve kıyı savunması gereken ülkeler ─────────────
    if (isLarge || (isCoastal && isMedium)) {
      add('missile_factory', isSuper ? 65 : (isLarge ? 50 : 30));
    }

    // En yüksek puanlıdan başla
    candidates.sort((a, b) => b.score - a.score);

    // Halihazırda kuyrukta olanları atla
    const alreadyQueued = new Set(
      (state.factoryQueue ?? []).filter((q) => q.countryIso3 === iso3).map((q) => q.factoryType),
    );

    // Karşılanabilir ilk fabrikayı kur ve treasury'den gerçek maliyeti düş
    for (const { type } of candidates) {
      if (alreadyQueued.has(type)) continue;
      const currentLevel = existingFactories[type] ?? 0;
      if (currentLevel >= MAX_FACTORY_LEVEL) continue;
      const cost = factoryCostForLevel(type, currentLevel);
      if (treasury < cost + 10) continue; // 10 altınlık küçük tampon
      if (!spendTreasury(state, iso3, cost)) continue;
      enqueueFactory(state, iso3, type);
      break;
    }
  }
}

// ── AI Port (Liman) Construction ───────────────────────────────────────────
/**
 * AI kıyı ülkeleri, kıyı illerine liman inşa eder.
 * Tersane inşa etmiş ülkelere öncelik verilir (deniz gücü stratejisi).
 * Her ülke 250 tick'te bir değerlendirilir.
 */
export function tickAIPortConstruction(state: GameState): void {
  if (!state.treasury) return;
  const now = state.tick;
  if (now < 200) return; // Stabilisation period

  for (const iso3 in state.countries) {
    if (state.countries[iso3]?.type === 'player') continue;

    // Stagger: her ülke farklı bir slotta çalışır
    const hash = (iso3.charCodeAt(0) * 13 + (iso3.charCodeAt(1) ?? 1) * 19 + (iso3.charCodeAt(2) ?? 1) * 5) % 250;
    if ((now + hash) % 250 !== 0) continue;

    const treasury = state.treasury[iso3] ?? 0;
    if (treasury < 35) continue; // Minimum bütçe (liman base cost 30 + buffer)

    // Zaten liman kuyruğunda olan ülkeleri atla
    const hasPortQueued = (state.buildingQueue ?? []).some(
      (q) => q.countryIso3 === iso3 && q.category === 'port',
    );
    if (hasPortQueued) continue;

    // Bu ülkenin kıyı bölgeleri var mı?
    const coastalZones = getCoastalSeaZones(iso3);
    if (coastalZones.length === 0) continue;

    // Ülkeye ait iller içinden kıyı illerini bul
    const countryProvIds = PROVINCE_IDS_BY_COUNTRY.get(iso3) ?? [];
    const ports = state.provincePorts as Record<string, number> | undefined;

    // Önce limansız kıyı ili bul; yoksa en düşük seviyeli limanlı kıyı ili
    let bestProv: string | null = null;
    let bestLevel = Infinity;
    const MAX_PORT_LEVEL = 3;

    for (const pid of countryProvIds) {
      const prov = state.provinces[pid];
      if (!prov || prov.ownerCountryIso3 !== iso3) continue;
      if (!isCoastalProvince(pid)) continue;

      const portLevel = (ports?.[pid] ?? 0);
      if (portLevel >= MAX_PORT_LEVEL) continue;

      if (portLevel < bestLevel) {
        bestLevel = portLevel;
        bestProv = pid;
      }
    }

    if (!bestProv) continue;

    buildPortAtProvince(state, iso3, bestProv);
  }
}

// ── AI Foreign Factory Proposals ───────────────────────────────────────────
/**
 * Have AI countries with surplus treasury propose military factories in friendly
 * countries (both other AI and the human player).
 *
 * Each AI country is staggered on a 400-tick cycle. Minimum relation: 40 for AI
 * host, 50 for human host. AI won't invest abroad while at war.
 */
export function tickAIForeignFactory(state: GameState): void {
  if (!state.treasury) return;
  const now = state.tick;
  if (now < 200) return; // Stabilisation period

  const playerEntry = Object.entries(state.countries).find(([, c]) => c?.type === 'player');
  const playerIso3 = playerEntry?.[0];

  for (const iso3 in state.countries) {
    if (state.countries[iso3]?.type === 'player') continue;

    // Stagger per country
    const hash = (iso3.charCodeAt(0) * 5 + (iso3.charCodeAt(1) ?? 1) * 11 + (iso3.charCodeAt(2) ?? 1) * 3) % 400;
    if ((now + hash) % 400 !== 0) continue;

    const treasury = state.treasury[iso3] ?? 0;
    if (treasury < 150) continue;

    // Don't invest abroad while fighting
    const myWars = state.warsByCountry?.[iso3] ?? [];
    if (myWars.length > 0) continue;

    // Cap pending proposals from this investor at 2
    const pendingCount = (state.foreignFactoryProposals ?? []).filter(
      (p) => p.investorIso3 === iso3,
    ).length;
    if (pendingCount >= 2) continue;

    // Gather candidate host countries by relation
    const relations = state.countryRelations?.[iso3] ?? {};
    const candidates: string[] = Object.entries(relations)
      .filter(([hostIso3, rel]) => {
        if (hostIso3 === iso3) return false;
        const isPlayer = hostIso3 === playerIso3;
        const minRel = isPlayer ? 50 : 40;
        if ((rel ?? 0) < minRel) return false;
        const hostWars = state.warsByCountry?.[hostIso3] ?? [];
        if (hostWars.includes(iso3)) return false;
        return true;
      })
      .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0))
      .map(([hostIso3]) => hostIso3);

    if (candidates.length === 0) continue;
    const host = candidates[0]!;

    // Pick the best affordable factory not already built / queued / pending
    const FACTORY_ORDER: FactoryType[] = [
      'weapon_factory', 'aircraft_factory', 'tank_factory', 'shipyard',
      'armored_vehicle_factory', 'helicopter_factory', 'missile_factory',
    ];
    const alreadyBuilt = new Set(Object.keys(state.foreignFactories?.[iso3]?.[host] ?? {}));
    const alreadyQueued = new Set(
      (state.foreignFactoryQueue ?? [])
        .filter((q) => q.investorIso3 === iso3 && q.hostIso3 === host)
        .map((q) => q.factoryType),
    );
    const alreadyPending = new Set(
      (state.foreignFactoryProposals ?? [])
        .filter((p) => p.investorIso3 === iso3 && p.hostIso3 === host)
        .map((p) => p.factoryType),
    );

    const factoryType = FACTORY_ORDER.find((ft) => {
      if (alreadyBuilt.has(ft) || alreadyQueued.has(ft) || alreadyPending.has(ft)) return false;
      const cost = factoryCostForLevel(ft, 0);
      return treasury >= cost * 1.15; // Keep a 15 % buffer after paying
    });
    if (!factoryType) continue;

    proposeForeignFactory(state, iso3, host, factoryType);
  }
}

export function tickAllianceProposals(state: GameState): void {
  const playerEntry = Object.entries(state.countries).find(([, c]) => c.type === 'player');
  if (!playerEntry) return;
  const playerIso3 = playerEntry[0];
  // Only fire occasionally — roughly once every ~300 ticks on average
  if (Math.random() > 1 / 300) return;
  // Find AI countries with relation >= 60 that aren't already allied or at war
  const atWar = state.warsByCountry?.[playerIso3] ?? [];
  const relations = state.countryRelations?.[playerIso3] ?? {};
  const candidates = Object.entries(relations)
    .filter(([iso3, score]) => {
      if (iso3 === playerIso3) return false;
      if (score < 60) return false;
      if (atWar.includes(iso3)) return false;
      if (areAllied(state, playerIso3, iso3)) return false;
      if ((state.allianceOffers ?? []).some((o) => o.fromIso3 === iso3 && o.toIso3 === playerIso3)) return false;
      const ctrl = state.countries[iso3];
      return ctrl?.type === 'ai';
    })
    .map(([iso3]) => iso3);
  if (candidates.length === 0) return;
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  if (!pick) return;
  // AI proposes alliance; add as offer + notification
  createAllianceOffer(state, pick, playerIso3);
}

export function applyDiplomacyDelta(state: GameState, fromIso3: string, toIso3: string, delta: number): GameState {
  if (!state.countryRelations) state.countryRelations = {};
  if (!state.countryRelations[fromIso3]) state.countryRelations[fromIso3] = {};
  if (!state.countryRelations[toIso3]) state.countryRelations[toIso3] = {};
  const current = state.countryRelations[fromIso3][toIso3] ?? 0;
  const next = Math.min(100, Math.max(-100, current + delta));
  state.countryRelations[fromIso3][toIso3] = next;
  state.countryRelations[toIso3][fromIso3] = next;
  return state;
}

export interface CountryEconomySnapshot {
  population: number;
  agriculture: number;
  trade: number;
  management: number;
  armyUpkeep: number;
  balance: number;
  treasury: number;
}

/** Real-time economy snapshot for a country. All income/expense values are MONTHLY estimates (×30 days). */
export function countryEconomySnapshot(state: GameState, iso3: string): CountryEconomySnapshot {
  let population = 0;
  for (const p of Object.values(state.provinces)) {
    if (p.ownerCountryIso3 === iso3) population += p.population;
  }
  // Apply economy building multipliers (same logic as tickState)
  const ecoBuilds = state.economyBuildings?.[iso3] ?? {};
  const agriMultiplier  = 1 + (ecoBuilds.farm           ?? 0) * ECONOMY_BUILDING_DEFS.farm.agriBonus;
  const tradeMultiplier = 1 + (ecoBuilds.marketplace    ?? 0) * ECONOMY_BUILDING_DEFS.marketplace.tradeBonus
                            + (ecoBuilds.port            ?? 0) * ECONOMY_BUILDING_DEFS.port.tradeBonus;
  const mgmtMultiplier  = Math.max(0.1, 1 - (ecoBuilds.infrastructure ?? 0) * ECONOMY_BUILDING_DEFS.infrastructure.mgmtReduction);

  // Alliance trade bonus: +15% trade for each ally (capped at +60%)
  const allyCount = Math.min(4, (state.alliancesWith?.[iso3] ?? []).length);
  const allianceTradeMultiplier = 1 + allyCount * 0.15;

  // Government type bonuses
  const govBonuses = getGovernmentBonuses(state.governmentTypes?.[iso3]);

  // Show 1 day's worth of income as the monthly figure (matches actual payout per month)
  const agriculture = Math.round(population * 0.00000068 * agriMultiplier * govBonuses.agriMult);
  const trade       = Math.round(population * 0.00000026 * tradeMultiplier * allianceTradeMultiplier * govBonuses.tradeMult);
  const management  = Math.round(population * 0.00000016 * mgmtMultiplier * govBonuses.mgmtMult);
  const armyUpkeep  = Math.round(armyUpkeepPerTick(state, iso3) * govBonuses.upkeepMult);
  const balance     = agriculture + trade - management - armyUpkeep;
  const treasury    = Math.round(state.treasury?.[iso3] ?? 650);
  return { population, agriculture, trade, management, armyUpkeep, balance, treasury };
}

/**
 * Change a country's government type.
 * Costs GOVERNMENT_CHANGE_BASE_COST gold. Subject to GOVERNMENT_CHANGE_COOLDOWN_TICKS cooldown.
 * Returns ok=false with a reason string if blocked.
 */
export function changeGovernmentType(
  state: GameState,
  iso3: string,
  newType: GovernmentTypeId,
): { ok: boolean; reason?: string } {
  // Check cooldown
  const cooldownUntil = state.governmentCooldowns?.[iso3] ?? 0;
  if (state.tick < cooldownUntil) {
    const ticksLeft = cooldownUntil - state.tick;
    return { ok: false, reason: `cooldown:${ticksLeft}` };
  }
  // Check if already this type
  const current = state.governmentTypes?.[iso3] ?? "cumhuriyet";
  if (current === newType) {
    return { ok: false, reason: "already_same" };
  }
  // Check treasury
  if (!spendTreasury(state, iso3, GOVERNMENT_CHANGE_BASE_COST)) {
    return { ok: false, reason: "insufficient_funds" };
  }
  // Apply change
  if (!state.governmentTypes) state.governmentTypes = {};
  if (!state.governmentCooldowns) state.governmentCooldowns = {};
  state.governmentTypes[iso3] = newType;
  state.governmentCooldowns[iso3] = state.tick + GOVERNMENT_CHANGE_COOLDOWN_TICKS;
  return { ok: true };
}

/**
 * Change a country's state religion.
 * Costs RELIGION_CHANGE_COST gold. Subject to RELIGION_CHANGE_COOLDOWN_TICKS cooldown.
 * Returns ok=false with a reason string if blocked.
 */
export function changeReligion(
  state: GameState,
  iso3: string,
  newReligion: ReligionInfo,
): { ok: boolean; reason?: string } {
  const cooldownUntil = state.religionCooldowns?.[iso3] ?? 0;
  if (state.tick < cooldownUntil) {
    return { ok: false, reason: `cooldown:${cooldownUntil - state.tick}` };
  }
  const current = state.countryReligions?.[iso3];
  if (current && current.religion === newReligion.religion && current.sect === newReligion.sect) {
    return { ok: false, reason: "already_same" };
  }
  if (!spendTreasury(state, iso3, RELIGION_CHANGE_COST)) {
    return { ok: false, reason: "insufficient_funds" };
  }
  if (!state.countryReligions) state.countryReligions = {};
  if (!state.religionCooldowns) state.religionCooldowns = {};
  state.countryReligions[iso3] = newReligion;
  state.religionCooldowns[iso3] = state.tick + RELIGION_CHANGE_COOLDOWN_TICKS;
  return { ok: true };
}

/** Attempt to spend from a country's treasury. Returns false (no mutation) if insufficient funds. */
export function spendTreasury(state: GameState, iso3: string, amount: number): boolean {
  if (!state.treasury) state.treasury = {};
  const current = state.treasury[iso3] ?? 650;
  if (current < amount) return false;
  state.treasury[iso3] = current - amount;
  return true;
}

// ── Foreign Factory System ────────────────────────────────────────────────────

/**
 * Propose building a military factory in another country's territory.
 * The investor pays the cost upfront; if rejected, the cost is refunded.
 * If the host is AI, the proposal is auto-resolved next tick based on relations.
 * If the host is a player, a notification is sent and they must respond.
 */
export function proposeForeignFactory(
  state: GameState,
  investorIso3: string,
  hostIso3: string,
  factoryType: FactoryType,
): { ok: true; proposalId: string } | { ok: false; reason: string } {
  if (investorIso3 === hostIso3) return { ok: false, reason: "Kendi ülkenizde normal fabrika kurun" };
  if (!state.treasury) state.treasury = {};

  // Check for existing pending proposal for same pair + factory type
  const existing = state.foreignFactoryProposals?.some(
    (p) => p.investorIso3 === investorIso3 && p.hostIso3 === hostIso3 && p.factoryType === factoryType,
  );
  if (existing) return { ok: false, reason: "Bu ülkeye zaten aynı fabrika teklifi var" };

  const currentLevel = state.foreignFactories?.[investorIso3]?.[hostIso3]?.[factoryType] ?? 0;
  const cost = factoryCostForLevel(factoryType, currentLevel);
  if (!spendTreasury(state, investorIso3, cost)) {
    return { ok: false, reason: `Yetersiz hazine (gerekli: ${cost} ₺)` };
  }

  const id = `ffp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  if (!state.foreignFactoryProposals) state.foreignFactoryProposals = [];
  state.foreignFactoryProposals.push({
    id,
    investorIso3,
    hostIso3,
    factoryType,
    offeredAtTick: state.tick,
  });

  // If host is a player, send them a notification
  if (state.countries[hostIso3]?.type === 'player') {
    if (!state.gameNotifications) state.gameNotifications = [];
    state.gameNotifications.unshift({
      id: `notif_ff_prop_${state.tick}_${investorIso3}_${hostIso3}`,
      type: 'foreign_factory_proposal',
      fromIso3: investorIso3,
      toIso3: hostIso3,
      recipientIso3: hostIso3,
      tick: state.tick,
      read: false,
      factoryType,
      proposalId: id,
    });
    state.gameNotifications = state.gameNotifications.slice(0, 50);
  }

  return { ok: true, proposalId: id };
}

/**
 * Host player accepts a foreign factory proposal.
 * Construction begins immediately.
 */
export function acceptForeignFactoryProposal(
  state: GameState,
  proposalId: string,
): { ok: boolean; reason?: string } {
  const idx = state.foreignFactoryProposals?.findIndex((p) => p.id === proposalId) ?? -1;
  if (idx === -1) return { ok: false, reason: "Teklif bulunamadı" };

  const proposal = state.foreignFactoryProposals![idx]!;
  state.foreignFactoryProposals!.splice(idx, 1);

  if (!state.foreignFactoryQueue) state.foreignFactoryQueue = [];
  state.foreignFactoryQueue.push({
    id: `ffq_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    investorIso3: proposal.investorIso3,
    hostIso3: proposal.hostIso3,
    factoryType: proposal.factoryType,
    ticksRemaining: FACTORY_DEFS[proposal.factoryType].buildTicks,
  });

  // Notify investor
  if (!state.gameNotifications) state.gameNotifications = [];
  state.gameNotifications.unshift({
    id: `notif_ff_acc_${state.tick}_${proposal.investorIso3}`,
    type: 'foreign_factory_accepted',
    fromIso3: proposal.hostIso3,
    toIso3: proposal.investorIso3,
    recipientIso3: proposal.investorIso3,
    tick: state.tick,
    read: false,
    factoryType: proposal.factoryType,
  });
  state.gameNotifications = state.gameNotifications.slice(0, 50);

  return { ok: true };
}

/**
 * Host player rejects a foreign factory proposal.
 * Cost is refunded to the investor.
 */
export function rejectForeignFactoryProposal(
  state: GameState,
  proposalId: string,
): void {
  const idx = state.foreignFactoryProposals?.findIndex((p) => p.id === proposalId) ?? -1;
  if (idx === -1) return;

  const proposal = state.foreignFactoryProposals![idx]!;
  state.foreignFactoryProposals!.splice(idx, 1);

  // Refund investor
  if (!state.treasury) state.treasury = {};
  const cost = factoryCostForLevel(proposal.factoryType, 0);
  state.treasury[proposal.investorIso3] = (state.treasury[proposal.investorIso3] ?? 0) + cost;

  // Notify investor
  if (!state.gameNotifications) state.gameNotifications = [];
  state.gameNotifications.unshift({
    id: `notif_ff_rej_${state.tick}_${proposal.investorIso3}`,
    type: 'foreign_factory_rejected',
    fromIso3: proposal.hostIso3,
    toIso3: proposal.investorIso3,
    recipientIso3: proposal.investorIso3,
    tick: state.tick,
    read: false,
    factoryType: proposal.factoryType,
  });
  state.gameNotifications = state.gameNotifications.slice(0, 50);
}

/**
 * Get a summary of all foreign factories the player owns across host countries.
 */
export function getPlayerForeignFactories(
  state: GameState,
  playerIso3: string,
): Array<{ hostIso3: string; factoryType: FactoryType; level: number; inQueue: boolean }> {
  const result: Array<{ hostIso3: string; factoryType: FactoryType; level: number; inQueue: boolean }> = [];
  const ownedMap = state.foreignFactories?.[playerIso3] ?? {};
  for (const [hostIso3, factoryMap] of Object.entries(ownedMap)) {
    for (const [fType, level] of Object.entries(factoryMap) as [FactoryType, number][]) {
      if (level > 0) result.push({ hostIso3, factoryType: fType, level, inQueue: false });
    }
  }
  // Add items in queue
  for (const item of state.foreignFactoryQueue ?? []) {
    if (item.investorIso3 === playerIso3) {
      const exists = result.find((r) => r.hostIso3 === item.hostIso3 && r.factoryType === item.factoryType);
      if (!exists) result.push({ hostIso3: item.hostIso3, factoryType: item.factoryType, level: 0, inQueue: true });
    }
  }
  return result;
}

export function setSpeed(state: GameState, speed: number): GameState {
  state.speed = Math.min(5, Math.max(1, Math.round(speed)));
  return state;
}

export function setPaused(state: GameState, paused: boolean): GameState {
  state.paused = paused;
  return state;
}

export type { ProvinceStatic };
