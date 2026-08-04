import { PROVINCES, PROVINCES_BY_ID, SEA_ZONES, SEA_ZONES_BY_ID, PROVINCE_SEA_ZONES, isSeaZone, getCoastalSeaZones, getSeaZonePathPoints } from "./provinces";
import type { GameState } from "./engine";

// ─────────────────────────────────────────────────────────────────────────
// Unit types
// ─────────────────────────────────────────────────────────────────────────

export type MilitaryDomain = "land" | "air" | "sea";

export type UnitTypeId =
  | "infantry"
  | "special_forces"
  | "tank"
  | "armored_vehicle"
  | "artillery"
  | "air_defense"
  | "attack_helicopter"
  | "fighter_jet"
  | "bomber"
  | "drone"
  | "submarine"
  | "destroyer"
  | "frigate"
  | "aircraft_carrier"
  | "landing_ship"
  | "logistics_unit";

export type FactoryType =
  | "weapon_factory"
  | "tank_factory"
  | "armored_vehicle_factory"
  | "aircraft_factory"
  | "helicopter_factory"
  | "shipyard"
  | "missile_factory";

export interface UnitTypeDef {
  id: UnitTypeId;
  domain: MilitaryDomain;
  labelTr: string;
  attack: number;
  defense: number;
  /** Provinces the unit can advance per tick when moving. */
  speed: number;
  /** Operational reach from a supplied province (affects long-range strike/deployment). */
  range: number;
  /** Fuel consumed per unit per tick while active. */
  fuelUse: number;
  /** Ammunition consumed per unit per combat resolution. */
  ammoUse: number;
  /** Treasury upkeep per unit per tick. */
  upkeep: number;
  /** Contribution to the army's morale ceiling. */
  moraleImpact: number;
  factory: FactoryType;
  buildCost: number;
  /** Population "spent" (removed from recruitable pool) per unit. */
  manpower: number;
  /** Only for landing_ship: how many troops it can ferry across water. */
  cargoCapacity?: number;
  /** Only for logistics_unit: supply regeneration bonus granted to its army. */
  supplyBonus?: number;
}

// buildCost is in gold (new economy scale: 1 unit = 1 000 soldiers, ~650 starting treasury)
export const UNIT_TYPES: Record<UnitTypeId, UnitTypeDef> = {
  infantry:          { id: "infantry",          domain: "land", labelTr: "Piyade",                attack:  4, defense:  5, speed: 1,   range: 1, fuelUse: 0.1,  ammoUse: 0.3,  upkeep: 0.02, moraleImpact: 1,   factory: "weapon_factory",          buildCost:   1, manpower:  1 },
  special_forces:    { id: "special_forces",    domain: "land", labelTr: "Özel Kuvvetler",        attack:  8, defense:  6, speed: 2,   range: 2, fuelUse: 0.15, ammoUse: 0.4,  upkeep: 0.05, moraleImpact: 2,   factory: "weapon_factory",          buildCost:   2, manpower:  1 },
  tank:              { id: "tank",              domain: "land", labelTr: "Tank",                  attack: 14, defense: 10, speed: 2,   range: 1, fuelUse: 0.6,  ammoUse: 0.8,  upkeep: 0.12, moraleImpact: 1.5, factory: "tank_factory",            buildCost:   2, manpower:  3 },
  armored_vehicle:   { id: "armored_vehicle",   domain: "land", labelTr: "Zırhlı Araç",           attack:  9, defense:  8, speed: 3,   range: 1, fuelUse: 0.4,  ammoUse: 0.5,  upkeep: 0.08, moraleImpact: 1,   factory: "armored_vehicle_factory", buildCost:   1, manpower:  2 },
  artillery:         { id: "artillery",         domain: "land", labelTr: "Topçu",                 attack: 16, defense:  3, speed: 0.5, range: 2, fuelUse: 0.3,  ammoUse: 1.2,  upkeep: 0.10, moraleImpact: 0.5, factory: "weapon_factory",          buildCost:   1, manpower:  3 },
  air_defense:       { id: "air_defense",       domain: "land", labelTr: "Hava Savunma",          attack:  6, defense: 12, speed: 0.5, range: 2, fuelUse: 0.2,  ammoUse: 0.6,  upkeep: 0.09, moraleImpact: 0.5, factory: "missile_factory",         buildCost:   1, manpower:  4 },
  attack_helicopter: { id: "attack_helicopter", domain: "air",  labelTr: "Savaş Helikopteri",    attack: 18, defense:  6, speed: 4,   range: 3, fuelUse: 1.2,  ammoUse: 1.0,  upkeep: 0.25, moraleImpact: 1,   factory: "helicopter_factory",      buildCost:   3, manpower:  3 },
  fighter_jet:       { id: "fighter_jet",       domain: "air",  labelTr: "Savaş Uçağı",          attack: 20, defense:  8, speed: 6,   range: 5, fuelUse: 2.0,  ammoUse: 1.5,  upkeep: 0.40, moraleImpact: 1.5, factory: "aircraft_factory",        buildCost:   7, manpower:  3 },
  bomber:            { id: "bomber",            domain: "air",  labelTr: "Bombardıman Uçağı",    attack: 30, defense:  4, speed: 5,   range: 6, fuelUse: 2.5,  ammoUse: 2.0,  upkeep: 0.50, moraleImpact: 1,   factory: "aircraft_factory",        buildCost:   8, manpower:  4 },
  drone:             { id: "drone",             domain: "air",  labelTr: "İHA / SİHA",            attack: 10, defense:  2, speed: 4,   range: 4, fuelUse: 0.3,  ammoUse: 0.4,  upkeep: 0.06, moraleImpact: 0.3, factory: "aircraft_factory",        buildCost:   1, manpower:  1 },
  submarine:         { id: "submarine",         domain: "sea",  labelTr: "Denizaltı",             attack: 16, defense: 10, speed: 0.5,  range: 5, fuelUse: 1.0,  ammoUse: 0.8,  upkeep: 0.30, moraleImpact: 1,   factory: "shipyard",                buildCost:   7, manpower:  8 },
  destroyer:         { id: "destroyer",         domain: "sea",  labelTr: "Destroyer",             attack: 14, defense: 14, speed: 0.5,  range: 4, fuelUse: 1.2,  ammoUse: 1.0,  upkeep: 0.35, moraleImpact: 1,   factory: "shipyard",                buildCost:   7, manpower: 12 },
  frigate:           { id: "frigate",           domain: "sea",  labelTr: "Fırkateyn",             attack: 10, defense: 10, speed: 0.5,  range: 4, fuelUse: 0.8,  ammoUse: 0.7,  upkeep: 0.20, moraleImpact: 1,   factory: "shipyard",                buildCost:   4, manpower:  8 },
  aircraft_carrier:  { id: "aircraft_carrier",  domain: "sea",  labelTr: "Uçak Gemisi",           attack:  8, defense: 18, speed: 0.35, range: 6, fuelUse: 2.5,  ammoUse: 1.0,  upkeep: 0.80, moraleImpact: 2,   factory: "shipyard",                buildCost:  23, manpower: 60 },
  landing_ship:      { id: "landing_ship",      domain: "sea",  labelTr: "Çıkarma Gemisi",        attack:  2, defense:  8, speed: 0.35, range: 3, fuelUse: 0.6,  ammoUse: 0.1,  upkeep: 0.15, moraleImpact: 0.5, factory: "shipyard",                buildCost:   2, manpower: 10, cargoCapacity: 200 },
  logistics_unit:    { id: "logistics_unit",    domain: "land", labelTr: "Lojistik Birliği",      attack:  1, defense:  3, speed: 2,   range: 2, fuelUse: 0.2,  ammoUse: 0.05, upkeep: 0.03, moraleImpact: 0,   factory: "weapon_factory",          buildCost:   1, manpower:  2, supplyBonus: 5 },
};

export const UNIT_TYPE_IDS: UnitTypeId[] = Object.keys(UNIT_TYPES) as UnitTypeId[];

export interface FactoryDef {
  id: FactoryType;
  labelTr: string;
  baseCost: number;
  buildTicks: number;
  produces: UnitTypeId[];
}

export const FACTORY_DEFS: Record<FactoryType, FactoryDef> = {
  weapon_factory:          { id: "weapon_factory",          labelTr: "Silah Fabrikası",        baseCost:  15, buildTicks: 22, produces: ["infantry", "special_forces", "artillery", "logistics_unit"] },
  tank_factory:            { id: "tank_factory",            labelTr: "Tank Fabrikası",          baseCost:  31, buildTicks: 40, produces: ["tank"] },
  armored_vehicle_factory: { id: "armored_vehicle_factory", labelTr: "Zırhlı Araç Fabrikası",  baseCost:  23, buildTicks: 30, produces: ["armored_vehicle"] },
  aircraft_factory:        { id: "aircraft_factory",        labelTr: "Uçak Fabrikası",          baseCost:  65, buildTicks: 60, produces: ["fighter_jet", "bomber", "drone"] },
  helicopter_factory:      { id: "helicopter_factory",      labelTr: "Helikopter Fabrikası",    baseCost:  39, buildTicks: 45, produces: ["attack_helicopter"] },
  shipyard:                { id: "shipyard",                labelTr: "Gemi Tersanesi",          baseCost:  78, buildTicks: 80, produces: ["submarine", "destroyer", "frigate", "aircraft_carrier", "landing_ship"] },
  missile_factory:         { id: "missile_factory",         labelTr: "Füze Fabrikası",          baseCost:  47, buildTicks: 40, produces: [] },
};

export const FACTORY_TYPE_IDS: FactoryType[] = Object.keys(FACTORY_DEFS) as FactoryType[];

/** Cost to build the next level of a factory (levels get progressively more expensive). */
export function factoryCostForLevel(type: FactoryType, currentLevel: number): number {
  const def = FACTORY_DEFS[type];
  return Math.round(def.baseCost * Math.pow(1.6, currentLevel));
}

// ─────────────────────────────────────────────────────────────────────────
// Commanders
// ─────────────────────────────────────────────────────────────────────────

export interface CommanderState {
  id: string;
  countryIso3: string;
  name: string;
  level: number;
  xp: number;
  assignedArmyId?: string;
}

/** Stat bonuses (fractional, e.g. 0.05 = +5%) derived from a commander's level. */
export function commanderBonuses(commander: CommanderState | undefined): {
  attack: number; defense: number; move: number; morale: number;
} {
  if (!commander) return { attack: 0, defense: 0, move: 0, morale: 0 };
  const lvl = commander.level;
  return {
    attack: 0.03 * lvl,
    defense: 0.025 * lvl,
    move: 0.02 * lvl,
    morale: 0.04 * lvl,
  };
}

const XP_PER_LEVEL = 100;

function grantCommanderXp(state: GameState, commanderId: string | undefined, xp: number): void {
  if (!commanderId || !state.commanders) return;
  const c = state.commanders[commanderId];
  if (!c) return;
  c.xp += xp;
  while (c.xp >= XP_PER_LEVEL) {
    c.xp -= XP_PER_LEVEL;
    c.level += 1;
  }
}

let idCounter = 1;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

export function recruitCommander(state: GameState, countryIso3: string, name: string): CommanderState {
  if (!state.commanders) state.commanders = {};
  const commander: CommanderState = {
    id: nextId("cmdr"),
    countryIso3,
    name: name.trim().slice(0, 30) || "İsimsiz Komutan",
    level: 1,
    xp: 0,
  };
  state.commanders[commander.id] = commander;
  return commander;
}

export function assignCommander(state: GameState, commanderId: string, armyId: string | null): boolean {
  if (!state.commanders || !state.armies) return false;
  const commander = state.commanders[commanderId];
  if (!commander) return false;
  // Free up any army this commander was previously assigned to.
  if (commander.assignedArmyId) {
    const prevArmy = state.armies[commander.assignedArmyId];
    if (prevArmy && prevArmy.commanderId === commanderId) prevArmy.commanderId = undefined;
  }
  if (armyId) {
    const army = state.armies[armyId];
    if (!army || army.countryIso3 !== commander.countryIso3) return false;
    // Unassign whoever was previously commanding this army.
    if (army.commanderId && state.commanders[army.commanderId]) {
      state.commanders[army.commanderId]!.assignedArmyId = undefined;
    }
    army.commanderId = commanderId;
    commander.assignedArmyId = armyId;
  } else {
    commander.assignedArmyId = undefined;
  }
  return true;
}

// ─────────────────────────────────────────────────────────────────────────
// Armies
// ─────────────────────────────────────────────────────────────────────────

export type ArmyOrder =
  | { type: "hold" }
  | { type: "move"; path: string[]; stepProgress: number }
  | { type: "attack"; targetProvinceId: string }
  /**
   * path is computed lazily in tickMilitary on the first tick and cached here
   * so that findLandPath is called exactly once per retreat (instead of every
   * tick, which would be a cache miss each step as provinceId changes).
   */
  | { type: "retreat"; targetProvinceId: string; path?: string[] };

/**
 * Formation assignment for an army.
 * Units listed in `back` are in the rear row; everything else is in the front.
 * Affects both combat power multipliers and which units absorb casualties.
 */
export interface ArmyFormation {
  front: UnitTypeId[];
  back: UnitTypeId[];
  /** Flanking units — attack from the sides, bonus for mobile/assault types. */
  flank?: UnitTypeId[];
}

export interface ArmyState {
  id: string;
  countryIso3: string;
  provinceId: string;
  composition: Partial<Record<UnitTypeId, number>>;
  morale: number; // 0-100
  fatigue: number; // 0-100, higher = more tired
  supply: number; // 0-100
  commanderId?: string;
  order: ArmyOrder;
  /** Optional tactical formation. Front row engages directly; back row provides support. */
  formation?: ArmyFormation;
  /**
   * Free-form [longitude, latitude] position for naval armies.
   * Allows ships to appear at the exact ocean location the player clicked,
   * rather than snapping to the sea-zone centroid.
   * Cleared when a fleet docks at a land port province.
   */
  navPos?: [number, number];
  /**
   * Port where transport ships were attached before this army embarked.
   * Used to return the ships to that harbour when the army unloads.
   */
  transportOriginProvinceId?: string;
}

export function armyHeadcount(army: ArmyState): number {
  return Object.values(army.composition ?? {}).reduce((s, n) => s + (n ?? 0), 0);
}

function landCargoCapacity(army: ArmyState): number {
  const ships = army.composition?.landing_ship ?? 0;
  return ships * (UNIT_TYPES.landing_ship.cargoCapacity ?? 0);
}

/** Headcount of units that require sea transport to cross water (land domain, non-ship). */
function landUnitHeadcount(army: ArmyState): number {
  let total = 0;
  for (const [id, count] of Object.entries(army.composition ?? {})) {
    if (UNIT_TYPES[id as UnitTypeId].domain === "land") total += count ?? 0;
  }
  return total;
}

/** Weighted average speed (provinces/tick) of an army, bottlenecked by its slowest significant unit. */
export function armyEffectiveSpeed(army: ArmyState): number {
  let minSpeed = Infinity;
  for (const [id, count] of Object.entries(army.composition ?? {})) {
    if (!count) continue;
    minSpeed = Math.min(minSpeed, UNIT_TYPES[id as UnitTypeId].speed);
  }
  return Number.isFinite(minSpeed) ? minSpeed : 1;
}

function ensureMilitaryState(state: GameState): void {
  if (!state.armies) state.armies = {};
  if (!state.commanders) state.commanders = {};
  if (!state.militaryFactories) state.militaryFactories = {};
  if (!state.factoryQueue) state.factoryQueue = [];
  // Firebase Realtime Database silently strips keys whose value is an empty
  // object ({}) or undefined. An army whose composition has been fully
  // depleted (all unit counts deleted) round-trips through the multiplayer
  // channel with its `composition` field missing entirely. Re-hydrate it
  // here — the one chokepoint every tick and every incoming state message
  // passes through — instead of guarding every read site individually.
  for (const army of Object.values(state.armies)) {
    if (!army.composition) army.composition = {};
  }
}

/** Find the single garrison army a country has stationed in a given province, if any. */
export function garrisonArmyAt(state: GameState, countryIso3: string, provinceId: string): ArmyState | undefined {
  if (!state.armies) return undefined;
  return Object.values(state.armies).find(
    (a) => a.countryIso3 === countryIso3 && a.provinceId === provinceId,
  );
}

export function armiesOf(state: GameState, countryIso3: string): ArmyState[] {
  if (!state.armies) return [];
  return Object.values(state.armies).filter((a) => a.countryIso3 === countryIso3);
}

/** Recompute provinces[].army (legacy total headcount) from garrisoned armies, for UI compatibility. */
export function syncProvinceArmyTotals(state: GameState): void {
  for (const id of Object.keys(state.provinces)) {
    state.provinces[id]!.army = 0;
  }
  if (!state.armies) return;
  for (const army of Object.values(state.armies)) {
    const prov = state.provinces[army.provinceId];
    if (prov) prov.army += armyHeadcount(army);
  }
}

/** Which factory types (and thus unit types) a country can currently recruit. */
export function recruitableUnitTypesFor(state: GameState, countryIso3: string): UnitTypeId[] {
  const factories = state.militaryFactories?.[countryIso3] ?? {};
  const unlocked = new Set<UnitTypeId>();
  for (const [type, level] of Object.entries(factories)) {
    if (!level) continue;
    for (const unitId of FACTORY_DEFS[type as FactoryType].produces) unlocked.add(unitId);
  }
  return Array.from(unlocked);
}

/**
 * Realistic recruitable-population cap: countries can put up to ~4% of population
 * under arms without penalty. Beyond that (up to a hard cap of 10%) is allowed but
 * incurs a rising economic burden (see militaryEconomicBurden). Low standing armies
 * in peacetime are cheaper to maintain, which is the "economic advantage" of staying small.
 */
export function totalUnderArms(state: GameState, countryIso3: string): number {
  return armiesOf(state, countryIso3).reduce((sum, a) => sum + armyHeadcount(a), 0);
}

export function countryPopulation(state: GameState, countryIso3: string): number {
  let total = 0;
  for (const prov of Object.values(state.provinces)) {
    if (prov.ownerCountryIso3 === countryIso3) total += prov.population;
  }
  return total;
}

/** Economic burden multiplier (>=1) applied to army upkeep once the peacetime-free ratio is exceeded. */
export function militaryEconomicBurden(state: GameState, countryIso3: string): number {
  const pop = countryPopulation(state, countryIso3);
  if (pop <= 0) return 1;
  const ratio = totalUnderArms(state, countryIso3) / pop;
  const FREE_RATIO = 0.02; // up to 2% of population: no extra burden
  const HARD_CAP_RATIO = 0.1; // 10%: heavily punished
  if (ratio <= FREE_RATIO) return 1;
  const over = Math.min(ratio, HARD_CAP_RATIO) - FREE_RATIO;
  return 1 + (over / (HARD_CAP_RATIO - FREE_RATIO)) * 3; // up to 4x upkeep near the hard cap
}

export function maxRecruitablePopulation(state: GameState, countryIso3: string): number {
  return Math.round(countryPopulation(state, countryIso3) * 0.1);
}

/** Total treasury upkeep this country pays per tick for all units under arms, including the economic burden penalty above the peacetime-free ratio. */
export function armyUpkeepPerTick(state: GameState, countryIso3: string): number {
  let base = 0;
  for (const army of armiesOf(state, countryIso3)) {
    for (const [id, count] of Object.entries(army.composition ?? {})) {
      if (!count) continue;
      base += count * UNIT_TYPES[id as UnitTypeId].upkeep;
    }
  }
  return base * militaryEconomicBurden(state, countryIso3);
}

export type RecruitResult =
  | { ok: true; armyId: string }
  | { ok: false; reason: string };

/** Recruit `count` units of `unitType` into (or creating) the garrison army at `provinceId`. Costs treasury; caller is responsible for deducting/validating treasury externally if desired — this function only enforces population + factory gates and returns the cost. */
export function recruitUnits(
  state: GameState,
  countryIso3: string,
  provinceId: string,
  unitType: UnitTypeId,
  count: number,
): RecruitResult & { cost?: number } {
  ensureMilitaryState(state);
  const def = UNIT_TYPES[unitType];

  // ── Sea zone recruitment ────────────────────────────────────────────────────
  // Sea domain units can only be deployed into sea zone provinces.
  // Requires: (1) unit must be sea domain, (2) country must have a coast on that
  // sea zone, (3) country must have a shipyard.
  const seaZone = isSeaZone(provinceId) ? SEA_ZONES_BY_ID.get(provinceId) : null;
  if (seaZone) {
    if (def.domain !== "sea") {
      return { ok: false, reason: "Deniz bölgelerine sadece deniz birlikleri konuşlandırılabilir" };
    }
    if (!getCoastalSeaZones(countryIso3).some((coastalZone) => coastalZone.id === seaZone.id)) {
      return { ok: false, reason: "Bu deniz bölgesine kıyınız bulunmuyor" };
    }
    // Shipyard must exist (any level)
    const shipyardLevel = state.militaryFactories?.[countryIso3]?.shipyard ?? 0;
    if (shipyardLevel === 0) {
      return { ok: false, reason: "Gemi konuşlandırmak için Tersane inşa etmeniz gerekiyor" };
    }
    // Port (Liman) requirement: country must own at least one province with a port
    // building that is adjacent to the target sea zone.
    if (!countryHasPortForSeaZone(state, countryIso3, provinceId)) {
      return { ok: false, reason: "Bu deniz bölgesine yakın bir ilde Liman (Port) binası inşa etmeniz gerekiyor" };
    }
    const manpowerNeeded = def.manpower * count;
    const currentUnderArms = totalUnderArms(state, countryIso3);
    const cap = maxRecruitablePopulation(state, countryIso3);
    if (currentUnderArms + manpowerNeeded > cap) {
      return { ok: false, reason: "Nüfusa göre asker kapasitesi yetersiz" };
    }
    let army = garrisonArmyAt(state, countryIso3, provinceId);
    if (!army) {
      army = {
        id: nextId("army"),
        countryIso3,
        provinceId,
        composition: {},
        morale: 70,
        fatigue: 0,
        supply: 100,
        order: { type: "hold" },
      };
      state.armies![army.id] = army;
    }
    army.composition[unitType] = (army.composition[unitType] ?? 0) + count;
    syncProvinceArmyTotals(state);
    return { ok: true, armyId: army.id, cost: def.buildCost * count };
  }

  // ── Land province recruitment (port-based naval deployment) ─────────────────
  // Naval units can be recruited at a land province that has a port building.
  // They spawn there and must be moved to a sea zone by the player.
  if (def.domain === "sea") {
    const portLevel = (state.provincePorts as Record<string, number> | undefined)?.[provinceId] ?? 0;
    if (portLevel < 1) {
      return { ok: false, reason: "Bu ilde liman binası yok — gemi konuşlandırmak için Liman inşa edin" };
    }
    const prov = state.provinces[provinceId];
    if (!prov || prov.ownerCountryIso3 !== countryIso3) {
      return { ok: false, reason: "Bu il size ait değil" };
    }
    const shipyardLevel = state.militaryFactories?.[countryIso3]?.shipyard ?? 0;
    if (shipyardLevel === 0) {
      return { ok: false, reason: "Gemi konuşlandırmak için Tersane inşa etmeniz gerekiyor" };
    }
    const manpowerNeeded = def.manpower * count;
    const currentUnderArms = totalUnderArms(state, countryIso3);
    const cap = maxRecruitablePopulation(state, countryIso3);
    if (currentUnderArms + manpowerNeeded > cap) {
      return { ok: false, reason: "Nüfusa göre asker kapasitesi yetersiz" };
    }
    const cost = def.buildCost * count;
    if ((state.treasury?.[countryIso3] ?? 0) < cost) {
      return { ok: false, reason: "Yeterli altın yok" };
    }
    let army = garrisonArmyAt(state, countryIso3, provinceId);
    if (!army) {
      army = {
        id: nextId("army"),
        countryIso3,
        provinceId,
        composition: {},
        morale: 70,
        fatigue: 0,
        supply: 100,
        order: { type: "hold" },
      };
      state.armies![army.id] = army;
    }
    army.composition[unitType] = (army.composition[unitType] ?? 0) + count;
    if (state.treasury) state.treasury[countryIso3] = (state.treasury[countryIso3] ?? 0) - cost;
    syncProvinceArmyTotals(state);
    return { ok: true, armyId: army.id, cost };
  }

  const prov = state.provinces[provinceId];
  if (!prov || prov.ownerCountryIso3 !== countryIso3) {
    return { ok: false, reason: "Bu bölge size ait değil" };
  }
  const unlocked = recruitableUnitTypesFor(state, countryIso3);
  if (!unlocked.includes(unitType)) {
    return { ok: false, reason: "Bu birlik için gerekli fabrika yok" };
  }
  const manpowerNeeded = def.manpower * count;
  const currentUnderArms = totalUnderArms(state, countryIso3);
  const cap = maxRecruitablePopulation(state, countryIso3);
  if (currentUnderArms + manpowerNeeded > cap) {
    return { ok: false, reason: "Nüfusa göre asker kapasitesi yetersiz" };
  }

  let army = garrisonArmyAt(state, countryIso3, provinceId);
  if (!army) {
    army = {
      id: nextId("army"),
      countryIso3,
      provinceId,
      composition: {},
      morale: 70,
      fatigue: 0,
      supply: 100,
      order: { type: "hold" },
    };
    state.armies![army.id] = army;
  }
  army.composition[unitType] = (army.composition[unitType] ?? 0) + count;
  syncProvinceArmyTotals(state);
  return { ok: true, armyId: army.id, cost: def.buildCost * count };
}

export function enqueueFactory(state: GameState, countryIso3: string, factoryType: FactoryType): { ok: true; cost: number } | { ok: false; reason: string } {
  ensureMilitaryState(state);
  const currentLevel = state.militaryFactories![countryIso3]?.[factoryType] ?? 0;
  const cost = factoryCostForLevel(factoryType, currentLevel);
  state.factoryQueue!.push({
    id: nextId("fq"),
    countryIso3,
    factoryType,
    ticksRemaining: FACTORY_DEFS[factoryType].buildTicks,
  });
  return { ok: true, cost };
}

export interface FactoryQueueItem {
  id: string;
  countryIso3: string;
  factoryType: FactoryType;
  ticksRemaining: number;
}

// ── Split / Merge ──────────────────────────────────────────────────────────

/**
 * Split `armyId` into two armies.
 * `fraction` (0.1–0.9) is the share taken away into the new army.
 * The new army stays at the same province with a "hold" order.
 */
export function splitArmy(
  state: GameState,
  armyId: string,
  fraction: number,
): { ok: true; newArmyId: string } | { ok: false; reason: string } {
  ensureMilitaryState(state);
  const army = state.armies![armyId];
  if (!army) return { ok: false, reason: "Ordu bulunamadı" };
  if (fraction <= 0 || fraction >= 1) return { ok: false, reason: "Geçersiz bölme oranı" };

  const newComp: Partial<Record<UnitTypeId, number>> = {};
  for (const [id, count] of Object.entries(army.composition) as [UnitTypeId, number][]) {
    if (!count) continue;
    const take = Math.floor(count * fraction);
    if (take > 0) {
      newComp[id] = take;
      army.composition[id] = count - take;
    }
  }
  if (Object.keys(newComp).length === 0) return { ok: false, reason: "Bölünecek yeterli birlik yok" };

  const newId = nextId("army");
  state.armies![newId] = {
    id: newId,
    countryIso3: army.countryIso3,
    provinceId:  army.provinceId,
    composition: newComp as Record<UnitTypeId, number>,
    morale:  army.morale,
    fatigue: army.fatigue,
    supply:  army.supply,
    order: { type: "hold" },
    transportOriginProvinceId: army.transportOriginProvinceId,
  };
  syncProvinceArmyTotals(state);
  return { ok: true, newArmyId: newId };
}

/**
 * Merge `armyId2` into `armyId1`.
 * Both armies must belong to the same country and occupy the same province.
 */
export function mergeArmies(
  state: GameState,
  armyId1: string,
  armyId2: string,
): { ok: true } | { ok: false; reason: string } {
  ensureMilitaryState(state);
  const a1 = state.armies![armyId1];
  const a2 = state.armies![armyId2];
  if (!a1 || !a2)                   return { ok: false, reason: "Ordu bulunamadı" };
  if (a1.countryIso3 !== a2.countryIso3) return { ok: false, reason: "Farklı ülkelerin orduları birleştirilemez" };
  if (a1.provinceId  !== a2.provinceId)  return { ok: false, reason: "Ordular aynı bölgede olmalı" };

  const a1TransportOnly =
    (a1.composition.landing_ship ?? 0) > 0 &&
    landUnitHeadcount(a1) === 0;
  const a2TransportOnly =
    (a2.composition.landing_ship ?? 0) > 0 &&
    landUnitHeadcount(a2) === 0;

  const hc1 = armyHeadcount(a1);
  const hc2 = armyHeadcount(a2);

  for (const [id, count] of Object.entries(a2.composition) as [UnitTypeId, number][]) {
    if (!count) continue;
    a1.composition[id] = (a1.composition[id] ?? 0) + count;
  }
  const total = hc1 + hc2;
  if (total > 0) a1.morale = Math.round((a1.morale * hc1 + a2.morale * hc2) / total);

  // Transfer commander from a2 to a1 if a1 has none
  if (a2.commanderId && !a1.commanderId && state.commanders) {
    const cmdr = state.commanders[a2.commanderId];
    if (cmdr) { cmdr.assignedArmyId = armyId1; a1.commanderId = a2.commanderId; }
  }
  // A land army + a transport fleet becomes an embarked army. Keep the
  // departure province on the combined entity so unloading can return the
  // ships there. Check the RESULT composition (after merge) so the case
  // where a1 was a pure fleet (no land units yet) is correctly caught.
  {
    const resultHasShips = (a1.composition.landing_ship ?? 0) > 0;
    const resultHasLandUnits = landUnitHeadcount(a1) > 0;
    if (resultHasShips && resultHasLandUnits && !a1.transportOriginProvinceId && !isSeaZone(a1.provinceId)) {
      a1.transportOriginProvinceId = a1.provinceId;
    }
  }
  delete state.armies![armyId2];
  syncProvinceArmyTotals(state);
  return { ok: true };
}

export type UnloadArmyResult =
  | { ok: true; transportArmyId: string }
  | { ok: false; reason: string };

/**
 * Detach transport ships from an embarked army at its current land province.
 * The ships return as a separate fleet to the port where the embarkation
 * merge happened.
 */
export function unloadArmy(state: GameState, armyId: string): UnloadArmyResult {
  ensureMilitaryState(state);
  const army = state.armies![armyId];
  if (!army) return { ok: false, reason: "Ordu bulunamadı" };
  if (!isTransportArmy(army)) return { ok: false, reason: "Bu ordu taşıma gemisi taşımıyor" };
  if (isSeaZone(army.provinceId)) return { ok: false, reason: "Ordu karaya ulaşmadan boşaltılamaz" };

  const transportCount = army.composition.landing_ship ?? 0;

  // Determine where to park the detached fleet:
  //   1. Return to the recorded embarkation port if still owned + has a port.
  //   2. Otherwise keep the fleet at the army's current province if it has a port.
  //   3. Otherwise simply discard the ships (they have no valid berth).
  const originProvinceId = army.transportOriginProvinceId;
  const originPortLevel =
    (state.provincePorts as Record<string, number> | undefined)?.[originProvinceId ?? ""] ?? 0;
  const originOk =
    !!originProvinceId &&
    !!state.provinces[originProvinceId] &&
    originPortLevel >= 1 &&
    state.provinces[originProvinceId]?.ownerCountryIso3 === army.countryIso3;

  const currentPortLevel =
    (state.provincePorts as Record<string, number> | undefined)?.[army.provinceId] ?? 0;
  const currentOk = currentPortLevel >= 1;

  const fleetProvinceId = originOk ? originProvinceId! : currentOk ? army.provinceId : null;

  delete army.composition.landing_ship;
  delete army.transportOriginProvinceId;

  if (!fleetProvinceId) {
    // No valid berth — ships are lost but troops are freed.
    syncProvinceArmyTotals(state);
    return { ok: true, transportArmyId: "" };
  }

  const fleetId = nextId("army");
  state.armies![fleetId] = {
    id: fleetId,
    countryIso3: army.countryIso3,
    provinceId: fleetProvinceId,
    composition: { landing_ship: transportCount },
    morale: army.morale,
    fatigue: army.fatigue,
    supply: 100,
    order: { type: "hold" },
  };
  syncProvinceArmyTotals(state);
  return { ok: true, transportArmyId: fleetId };
}

// ── Pathfinding (land-only) for long-range army movement ───────────────────

function landAdjacency(): Map<string, Set<string>> {
  const adj = new Map<string, Set<string>>();
  for (const p of PROVINCES) {
    if (!adj.has(p.id)) adj.set(p.id, new Set());
    // Coastal provinces also list their adjacent sea zones in `neighbors` so
    // naval/transport logic can use the same province registry. Those virtual
    // nodes must never enter a land-army BFS: otherwise a normal army can be
    // routed through an ocean node and then appear to take a completely
    // different route from the dashed movement arrow.
    for (const n of p.neighbors) {
      if (!isSeaZone(n) && PROVINCES_BY_ID.has(n)) {
        adj.get(p.id)!.add(n);
      }
    }
  }
  return adj;
}

let cachedLandAdjacency: Map<string, Set<string>> | null = null;
function getLandAdjacency(): Map<string, Set<string>> {
  if (!cachedLandAdjacency) cachedLandAdjacency = landAdjacency();
  return cachedLandAdjacency;
}

// ── Sea zone pathfinding ────────────────────────────────────────────────────

function seaAdjacency(): Map<string, Set<string>> {
  // Use only explicit, two-way sea-zone links.  A sea zone can be visually
  // close to another one while being separated by a country, an island, or a
  // strait that is not modelled as open water.  Distance must never create an
  // implicit edge.
  const adj = new Map<string, Set<string>>();
  for (const sz of SEA_ZONES) {
    adj.set(sz.id, new Set());
  }
  for (const sz of SEA_ZONES) {
    for (const neighborId of sz.neighbors) {
      const neighbor = SEA_ZONES_BY_ID.get(neighborId);
      if (!neighbor || neighborId === sz.id) continue;
      // Ignore a one-sided/stale data entry rather than allowing a route that
      // cannot be traversed in the opposite direction.
      if (!neighbor.neighbors.includes(sz.id)) continue;
      adj.get(sz.id)!.add(neighborId);
    }
  }
  return adj;
}

let cachedSeaAdjacency: Map<string, Set<string>> | null = null;
function getSeaAdjacency(): Map<string, Set<string>> {
  if (!cachedSeaAdjacency) cachedSeaAdjacency = seaAdjacency();
  return cachedSeaAdjacency;
}

function seaLegDistance(fromId: string, toId: string): number {
  const from = SEA_ZONES_BY_ID.get(fromId);
  const to = SEA_ZONES_BY_ID.get(toId);
  if (!from || !to) return Number.POSITIVE_INFINITY;

  // Approximate nautical distance in degrees.  Correct longitude by latitude
  // so routes do not prefer a physically longer east/west hop near the poles.
  const lonDelta = Math.abs(from.center[0] - to.center[0]);
  const wrappedLonDelta = Math.min(lonDelta, 360 - lonDelta);
  const meanLat = ((from.center[1] + to.center[1]) * Math.PI) / 360;
  const eastWest = wrappedLonDelta * Math.cos(meanLat);
  const northSouth = from.center[1] - to.center[1];
  return Math.sqrt(eastWest * eastWest + northSouth * northSouth);
}

/**
 * Find a physically sensible route over the explicit sea-zone graph.
 *
 * This is Dijkstra rather than "nearest zone" or coordinate-based routing:
 * only entries in sea-zones.json are legal edges, while the distance weight
 * makes the chosen route prefer nearby sea legs when multiple legal routes
 * exist.  It therefore cannot cut across a country just because two zones
 * look close on the map.
 */
export function findSeaPath(fromId: string, toId: string): string[] | null {
  if (fromId === toId) return [fromId];
  if (!isSeaZone(fromId) || !isSeaZone(toId)) return null;
  if (!SEA_ZONES_BY_ID.has(fromId) || !SEA_ZONES_BY_ID.has(toId)) return null;

  const adj = getSeaAdjacency();
  const cacheKey = `sea:${fromId}\x00${toId}`;
  if (pathCache.has(cacheKey)) return pathCache.get(cacheKey)!;

  const distance = new Map<string, number>([[fromId, 0]]);
  const previous = new Map<string, string>();
  const open = new Set<string>([fromId]);

  while (open.size > 0) {
    let current: string | undefined;
    let currentCost = Number.POSITIVE_INFINITY;
    for (const candidate of open) {
      const cost = distance.get(candidate) ?? Number.POSITIVE_INFINITY;
      if (cost < currentCost) {
        current = candidate;
        currentCost = cost;
      }
    }
    if (!current) break;
    open.delete(current);
    if (current === toId) break;

    for (const next of adj.get(current) ?? []) {
      const nextCost = currentCost + seaLegDistance(current, next);
      if (nextCost < (distance.get(next) ?? Number.POSITIVE_INFINITY)) {
        distance.set(next, nextCost);
        previous.set(next, current);
        open.add(next);
      }
    }
  }

  let result: string[] | null = null;
  if (distance.has(toId)) {
    const reversed = [toId];
    let cursor = toId;
    while (cursor !== fromId) {
      const parent = previous.get(cursor);
      if (!parent) {
        result = null;
        break;
      }
      reversed.push(parent);
      cursor = parent;
    }
    if (reversed[reversed.length - 1] === fromId) result = reversed.reverse();
  }

  if (pathCache.size >= PATH_CACHE_MAX) {
    const firstKey = pathCache.keys().next().value;
    if (firstKey !== undefined) pathCache.delete(firstKey);
  }
  pathCache.set(cacheKey, result);
  return result;
}

/**
 * Returns true when the country owns at least one province adjacent to the
 * given sea zone that has a port (Liman) building of level ≥ 1.
 */
export function countryHasPortForSeaZone(
  state: GameState,
  countryIso3: string,
  seaZoneId: string,
): boolean {
  // A port only serves the sea zone adjacent to its province. Keep this check
  // province-specific so Caribbean and Pacific harbours are not interchangeable.
  const provincePorts = (state.provincePorts ?? {}) as Record<string, number>;
  return Object.entries(provincePorts).some(([pid, level]) => {
    if (level < 1) return false;
    const prov = state.provinces[pid];
    return prov?.ownerCountryIso3 === countryIso3 &&
      PROVINCE_SEA_ZONES[pid] === seaZoneId;
  });
}

/**
 * Returns true when ALL units in the army belong to the sea domain.
 * A naval army may only exist in sea zones and move via sea pathfinding.
 */
export function isNavalArmy(army: ArmyState): boolean {
  const keys = Object.keys(army.composition ?? {}) as UnitTypeId[];
  if (keys.length === 0) return false;
  return keys.every((id) => UNIT_TYPES[id]?.domain === "sea");
}

/** A mixed army that currently has land units embarked on transport ships. */
export function isTransportArmy(army: ArmyState): boolean {
  return (army.composition?.landing_ship ?? 0) > 0 && landUnitHeadcount(army) > 0;
}

/**
 * Oil cost (barrels) for a naval army to traverse one sea zone.
 * Sums fuelUse × unit count for all sea-domain units in the composition.
 */
export function navalFuelCostPerStep(army: ArmyState): number {
  let cost = 0;
  for (const [id, count] of Object.entries(army.composition) as [UnitTypeId, number][]) {
    const def = UNIT_TYPES[id];
    if (def?.domain === "sea" && count > 0) cost += def.fuelUse * count;
  }
  return cost;
}

/**
 * Optimization 7 — Pathfinding LRU Cache
 *
 * BFS results are pure functions of the static adjacency graph (topology never
 * changes at runtime). Caching avoids re-running the full BFS whenever the same
 * (from → to) pair is requested again — common when AI units repeatedly reinforce
 * the same front line or when the player re-routes the same army.
 *
 * The cache is module-level (shared across all calls from the Web Worker), so the
 * first request pays the BFS cost and every subsequent identical request is O(1).
 *
 * Eviction: simple FIFO LRU — when the cache exceeds PATH_CACHE_MAX entries,
 * the oldest entry (first inserted, via Map's insertion-order iteration) is removed.
 */
const PATH_CACHE_MAX = 600; // covers ~all meaningful routes between ~250 countries
const pathCache = new Map<string, string[] | null>();

/** BFS shortest land path between two provinces. Returns null if no land route exists (separated by sea). */
export function findLandPath(fromId: string, toId: string): string[] | null {
  if (fromId === toId) return [fromId];

  const cacheKey = `${fromId}\x00${toId}`;
  if (pathCache.has(cacheKey)) return pathCache.get(cacheKey)!;

  const adj = getLandAdjacency();
  const visited = new Set([fromId]);
  const queue: string[][] = [[fromId]];
  let result: string[] | null = null;
  while (queue.length) {
    const path = queue.shift()!;
    const last = path[path.length - 1]!;
    for (const next of adj.get(last) ?? []) {
        // Defensive guard for stale/corrupt adjacency data. Land paths may
        // contain land provinces only, even if a source record includes a
        // virtual SEA_* neighbour.
        if (isSeaZone(next) || !PROVINCES_BY_ID.has(next)) continue;
      if (visited.has(next)) continue;
      if (next === toId) { result = [...path, next]; break; }
      visited.add(next);
      queue.push([...path, next]);
    }
    if (result) break;
  }

  // Evict oldest entry when cache is full (FIFO approximation of LRU).
  if (pathCache.size >= PATH_CACHE_MAX) {
    const firstKey = pathCache.keys().next().value;
    if (firstKey !== undefined) pathCache.delete(firstKey);
  }
  pathCache.set(cacheKey, result);
  return result;
}

/**
 * Returns true when an army owned by `armyIso3` is diplomatically allowed to
 * **transit through** a province (not just enter it for the first time).
 * Transiting is allowed if:
 *   - The province belongs to the army's own country
 *   - The province owner is currently at war with the army's country
 *   - A border pass agreement exists between the two countries
 *   - The province has no owner (unclaimed land)
 */
function canTransitProvince(state: GameState, armyIso3: string, provinceId: string): boolean {
  // A missing province snapshot is not an unclaimed province. Treat it as
  // blocked so partial multiplayer state/delta data cannot open a route
  // through a foreign country while ownership is still being hydrated.
  const provinceState = state.provinces[provinceId];
  if (!provinceState) return false;
  const owner = provinceState.ownerCountryIso3;
  if (!owner) return false;
  if (owner === armyIso3) return true;
  const wars = state.warsByCountry?.[armyIso3] ?? [];
  if (wars.includes(owner)) return true;
  // Symmetric check: if the province owner has this army's country in its war
  // list, treat the conflict as mutual (guards against one-sided initialisation).
  const ownerWars = state.warsByCountry?.[owner] ?? [];
  if (ownerWars.includes(armyIso3)) return true;
  const passes = state.borderPassAgreements?.[armyIso3] ?? [];
  return passes.includes(owner);
}

/**
 * Diplomacy-aware BFS for army movement orders.
 *
 * Both intermediate AND destination provinces are filtered by canTransitProvince:
 *   - Own provinces          → always passable
 *   - At-war enemy provinces → passable (for combat advancement)
 *   - Border-pass provinces  → passable
 *   - All other foreign land → blocked
 *
 * This guarantees that a returned path is fully traversable: no silent halts
 * at borders after the order is issued.
 *
 * Results are NOT cached because they depend on game state (relations, wars,
 * border pass agreements) which changes at runtime.  moveArmy is called only
 * on explicit player/AI orders, not every tick, so the cost is acceptable.
 */
export function findDiplomacyAwarePath(
  state: GameState,
  armyIso3: string,
  fromId: string,
  toId: string,
): string[] | null {
  if (fromId === toId) return [fromId];

  // Reject immediately if the destination itself is inaccessible — BFS would
  // never reach it so we save the full traversal cost.
  if (!canTransitProvince(state, armyIso3, toId)) return null;

  const adj = getLandAdjacency();
  // Prefer routes that stay inside the army's own country even when a
  // foreign country is technically passable because of a war or border pass.
  // A plain hop-count BFS can otherwise choose the visually shorter
  // Mozambique → Malawi → Mozambique route for Tete/Zambezia/Niassa.
  const provinceCost = (provinceId: string): number =>
    state.provinces[provinceId]?.ownerCountryIso3 === armyIso3 ? 0 : 1;
  const queue: Array<{ path: string[]; foreignSteps: number }> = [{
    path: [fromId],
    foreignSteps: 0,
  }];
  const bestCost = new Map<string, { foreignSteps: number; hops: number }>([
    [fromId, { foreignSteps: 0, hops: 0 }],
  ]);
  let result: string[] | null = null;

  while (queue.length) {
    // The graph is small enough that a sorted frontier is clearer and safer
    // here than introducing a separate heap implementation.  Foreign steps
    // dominate hop count, so any all-own-country route wins over a shorter
    // route that crosses a permitted foreign country.
    queue.sort((a, b) =>
      (a.foreignSteps - b.foreignSteps) ||
      (a.path.length - b.path.length),
    );
    const current = queue.shift()!;
    const path = current.path;
    const last = path[path.length - 1]!;
    const knownCost = bestCost.get(last);
    if (
      knownCost &&
      (current.foreignSteps > knownCost.foreignSteps ||
        (current.foreignSteps === knownCost.foreignSteps &&
          path.length - 1 > knownCost.hops))
    ) {
      continue;
    }
    for (const next of adj.get(last) ?? []) {
      // Both destination and intermediate nodes must be accessible.
      if (!canTransitProvince(state, armyIso3, next)) continue;
      const nextPath = [...path, next];
      const nextForeignSteps =
        current.foreignSteps + provinceCost(next);
      const nextHops = nextPath.length - 1;
      const previousCost = bestCost.get(next);
      if (
        previousCost &&
        (nextForeignSteps > previousCost.foreignSteps ||
          (nextForeignSteps === previousCost.foreignSteps &&
            nextHops >= previousCost.hops))
      ) {
        continue;
      }
      bestCost.set(next, {
        foreignSteps: nextForeignSteps,
        hops: nextHops,
      });
      if (next === toId) {
        // Do not stop on first discovery. A pending frontier item can have
        // the same foreign-country cost but fewer hops, so it may still be a
        // better fully-domestic Mozambique route.
        result = nextPath;
        continue;
      }
      queue.push({
        path: nextPath,
        foreignSteps: nextForeignSteps,
      });
    }
    // Once every remaining candidate is strictly worse than the best target
    // already found, no later path can improve the lexicographic cost.
    if (result) {
      const resultForeignSteps = result
        .slice(1)
        .filter((provinceId) => provinceCost(provinceId) > 0).length;
      const resultHops = result.length - 1;
      const nextCandidate = queue[0];
      if (
        !nextCandidate ||
        nextCandidate.foreignSteps > resultForeignSteps ||
        (nextCandidate.foreignSteps === resultForeignSteps &&
          nextCandidate.path.length - 1 >= resultHops)
      ) {
        break;
      }
    }
  }

  return result;
}

/**
 * Repair a move order that was created by an older client/server or by the
 * generic land BFS.  Orders are replicated state, so fixing pathfinding at
 * order creation alone is not enough: a stale path can still arrive in a
 * multiplayer delta and be consumed by advanceArmyMovement.
 *
 * Normal land armies must have every leg in the static land graph and every
 * province on that leg must be diplomatically traversable.  If the old path
 * is invalid, preserve its final destination and rebuild the remainder from
 * the army's current province.  Returning false makes the caller stop the
 * army instead of allowing a direct/teleporting fallback.
 */
export function normalizeArmyMoveOrder(state: GameState, army: ArmyState): boolean {
  if (army.order.type !== "move" || army.order.path.length === 0) return true;
  if (isSeaZone(army.provinceId) || isNavalArmy(army) || isTransportArmy(army)) return true;

  const path = army.order.path;
  const adjacency = getLandAdjacency();
  let valid = true;
  let currentForeignSteps = 0;
  let previous = army.provinceId;
  for (const next of path) {
    if (
      isSeaZone(next) ||
      !PROVINCES_BY_ID.has(next) ||
      !(adjacency.get(previous)?.has(next) ?? false) ||
      !canTransitProvince(state, army.countryIso3, next)
    ) {
      valid = false;
      break;
    }
    if (state.provinces[next]?.ownerCountryIso3 !== army.countryIso3) {
      currentForeignSteps++;
    }
    previous = next;
  }
  if (valid && currentForeignSteps === 0) return true;

  const destination = path[path.length - 1]!;
  const repaired = findDiplomacyAwarePath(
    state,
    army.countryIso3,
    army.provinceId,
    destination,
  );
  if (!repaired) {
    army.order = { type: "hold" };
    return false;
  }

  const repairedForeignSteps = repaired
    .slice(1)
    .filter((provinceId) =>
      state.provinces[provinceId]?.ownerCountryIso3 !== army.countryIso3,
    ).length;
  if (valid && repairedForeignSteps >= currentForeignSteps) return true;

  army.order = {
    type: "move",
    path: repaired.slice(1),
    stepProgress: 0,
  };
  return true;
}

export type MoveResult = { ok: true } | { ok: false; reason: string };

/**
 * Issue a move order for an army to a (possibly distant / overseas) province.
 * @param navPos Optional [longitude, latitude] of the exact ocean click location —
 *   stored on naval armies so they render at that position instead of the sea-zone centroid.
 */
export function moveArmy(state: GameState, armyId: string, targetProvinceId: string, navPos?: [number, number]): MoveResult {
  ensureMilitaryState(state);
  const army = state.armies![armyId];
  if (!army) return { ok: false, reason: "Ordu bulunamadı" };

  // ── Naval movement ──────────────────────────────────────────────────────────
  // Naval fleets (all-sea-domain armies) can:
  //   1. Navigate freely between all sea zones (fully connected ocean graph).
  //   2. Dock at any land province owned by their country that has a port (Liman).
  //   3. Depart from a land port to any sea zone.
  if (isNavalArmy(army)) {
    // ── Docking: fleet targets a land port province ─────────────────────────
    if (!isSeaZone(targetProvinceId)) {
      const targetProv = state.provinces[targetProvinceId];
      if (!targetProv || targetProv.ownerCountryIso3 !== army.countryIso3) {
        return { ok: false, reason: "Gemiler sadece kendi ülkesine ait limanlara yanaşabilir" };
      }
      const portLevel = (state.provincePorts as Record<string, number> | undefined)?.[targetProvinceId] ?? 0;
      if (portLevel < 1) {
        return { ok: false, reason: "Bu ilde liman yok — gemiler sadece Liman binası olan illere yanaşabilir" };
      }

      // ── Denizden yanaşma: Sea zone → land port ──────────────────────────
      // Gemi mevcut deniz zonundan, hedef liman iline coğrafi olarak en yakın
      // deniz zonuna gider; son adımda kara branchi limana yanaştırır.
      // PROVINCE_SEA_ZONES: il → komşu deniz zonu haritası ile doğru varış
      // zonu seçilir. Aksi hâlde gemi yanlış bir kıyı zonuna (ör. Ege yerine
      // Karadeniz) gidip limana karadan bağlanıyormuş gibi görünebilir.
      if (isSeaZone(army.provinceId)) {
        // Hedef liman iline coğrafi olarak en yakın deniz zonunu bul
        const targetArrZoneId = PROVINCE_SEA_ZONES[targetProvinceId];
        let bestPath: string[] | null = null;

        if (targetArrZoneId && SEA_ZONES_BY_ID.has(targetArrZoneId)) {
          const seaPath =
            army.provinceId === targetArrZoneId
              ? [army.provinceId]
              : findSeaPath(army.provinceId, targetArrZoneId);
          if (seaPath) bestPath = [...seaPath, targetProvinceId];
        }

        if (!bestPath) {
          return { ok: false, reason: "Bu limana bağlı güvenli bir deniz rotası bulunamadı" };
        }
        // findSeaPath başlangıç zonu dahil döndürür — onu çıkar
        army.order = { type: "move", path: bestPath.slice(1), stepProgress: 0 };
        return { ok: true };
      }

      // ── Limandan limana: land port → sea zones → land port ─────────────
      // PROVINCE_SEA_ZONES ile çıkış/varış illerin coğrafi olarak komşu
      // deniz zonları belirlenir. Böylece Artvin (Karadeniz) → Hatay (Akdeniz)
      // rotası Ege'den değil Karadeniz'den başlayarak doğru rota izler.
      {
        const depZoneId = PROVINCE_SEA_ZONES[army.provinceId];
        const arrZoneId = PROVINCE_SEA_ZONES[targetProvinceId];
        let bestPath: string[] | null = null;

        if (
          depZoneId &&
          arrZoneId &&
          SEA_ZONES_BY_ID.has(depZoneId) &&
          SEA_ZONES_BY_ID.has(arrZoneId)
        ) {
          // Coğrafi olarak doğru çıkış/varış zonlarını kullan
          const seaPath =
            depZoneId === arrZoneId
              ? [depZoneId]
              : findSeaPath(depZoneId, arrZoneId);
          if (seaPath) bestPath = [...seaPath, targetProvinceId];
        }

        if (!bestPath) {
          return { ok: false, reason: "Çıkış ve varış limanları arasında güvenli deniz rotası bulunamadı" };
        }
        // Keep the fleet at its current port until the first movement step
        // completes.  Snapping navPos to the departure-zone centre here makes
        // a port-to-port order teleport the fleet into the sea.
        army.order = { type: "move", path: bestPath, stepProgress: 0 };
        return { ok: true };
      }
    }

    // ── Sea-to-sea navigation ───────────────────────────────────────────────
    // IMPORTANT: Do NOT update navPos to the destination here.
    // navPos is the ship's current/source position and is used by GameMap as
    // the animation base.  It will be updated to the destination zone's centre
    // in advanceArmyMovement once the army actually crosses into that zone.
    // Only initialise navPos if the army somehow has none yet (shouldn't happen,
    // but acts as a safety net so the token always has a valid render position).
    if (!army.navPos) {
      const currentZone = SEA_ZONES_BY_ID.get(army.provinceId);
      if (currentZone) army.navPos = [currentZone.center[0], currentZone.center[1]] as [number, number];
      else if (navPos) army.navPos = navPos;
    }

    if (isSeaZone(army.provinceId) && SEA_ZONES_BY_ID.has(army.provinceId)) {
      // Same sea zone: player repositioned the fleet within the same sea area.
      if (army.provinceId === targetProvinceId && SEA_ZONES_BY_ID.has(targetProvinceId)) {
        army.order = { type: "hold" };
        return { ok: true };
      }
      const seaPath = isSeaZone(targetProvinceId)
        ? findSeaPath(army.provinceId, targetProvinceId)
        : null;
      if (!seaPath) {
        return { ok: false, reason: "Bu deniz bölgesine güvenli deniz rotasıyla ulaşılamıyor" };
      }
      army.order = { type: "move", path: seaPath.slice(1), stepProgress: 0 };
      return { ok: true };
    }

    // ── Departure from land port to a sea zone ─────────────────────────────
    // PROVINCE_SEA_ZONES ile çıkış iline coğrafi olarak en yakın deniz zonu
    // belirlenir. Böylece gemi Artvin'den hareket ediyorsa Karadeniz'den çıkar,
    // Ege'den değil. Ardından hedef deniz zonuna BFS ile rota kurulur.
    {
      const depZoneId = PROVINCE_SEA_ZONES[army.provinceId];
      let bestPath: string[] | null = null;

      if (depZoneId && SEA_ZONES_BY_ID.has(depZoneId)) {
        const path =
          depZoneId === targetProvinceId
            ? [targetProvinceId]
            : findSeaPath(depZoneId, targetProvinceId);
        if (path) bestPath = path;
      }

      if (!bestPath) {
        return { ok: false, reason: "Bu limandan hedef deniz bölgesine güvenli rota bulunamadı" };
      }
      // Do not change navPos here. The fleet is still at its land port until
      // the first movement step completes; changing it at order time makes
      // the token teleport from the port to the sea-zone centre.
      army.order = { type: "move", path: bestPath, stepProgress: 0 };
      return { ok: true };
    }
  }

  // ── Land movement ───────────────────────────────────────────────────────────
  if (!state.provinces[targetProvinceId] && !isSeaZone(targetProvinceId)) {
    return { ok: false, reason: "Bilinmeyen bölge" };
  }

  // Sea zones are not valid targets for land armies without transport ships.
  if (isSeaZone(targetProvinceId)) {
    const troopsNeedingLift = landUnitHeadcount(army);
    const capacity = landCargoCapacity(army);
    if (capacity === 0) {
      return { ok: false, reason: "Kara birlikleri deniz bölgelerine giremez" };
    }
    if (troopsNeedingLift > capacity) {
      return { ok: false, reason: `Taşıma kapasitesi yetersiz (${troopsNeedingLift} asker, kapasite: ${capacity})` };
    }
    // Port requirement: mixed army can only embark from a province that has a
    // Liman (port) building. This prevents ships from appearing to teleport
    // through land — the army must first travel to a coastal port, then sail.
    if (!isSeaZone(army.provinceId)) {
      const portLevel = (state.provincePorts as Record<string, number> | undefined)?.[army.provinceId] ?? 0;
      if (portLevel < 1) {
        return { ok: false, reason: "Denize açılmak için Liman binası olan bir kıyı ilinde olmanız gerekiyor" };
      }
    }
    // Mixed army (land + ships): embark and navigate to the sea zone
    // Snap to zone center node for consistent positioning.
    {
      const targetZone = SEA_ZONES_BY_ID.get(targetProvinceId);
      if (targetZone) army.navPos = [targetZone.center[0], targetZone.center[1]];
      else if (navPos) army.navPos = navPos;
    }
    const seaPath = isSeaZone(army.provinceId)
      ? findSeaPath(army.provinceId, targetProvinceId)
      : [targetProvinceId];
    army.order = { type: "move", path: seaPath ? seaPath.slice(isSeaZone(army.provinceId) ? 1 : 0) : [targetProvinceId], stepProgress: 0 };
    return { ok: true };
  }

  // ── Transport army land restriction ──────────────────────────────────────
  // An army that contains landing ships can only dock at / travel between
  // land provinces that have a Liman (port) building — the same rule that
  // applies to pure naval fleets.  Players must unload ("Boşalt") the troops
  // first; then the troops can march freely while the ships stay at the port.
  // IMPORTANT: transport armies must travel by SEA to reach another port — they
  // must NOT use a land path that would route them across non-port provinces.
  if (isTransportArmy(army)) {
    const portLevel = (state.provincePorts as Record<string, number> | undefined)?.[targetProvinceId] ?? 0;
    if (portLevel < 1) {
      return { ok: false, reason: "Taşıma gemisi olan ordu sadece Liman binası olan illere gidebilir — önce Boşalt yapın" };
    }
    // Route the transport army by sea exactly like a pure naval fleet does for
    // port-to-port or sea-to-port movement.
    if (isSeaZone(army.provinceId)) {
      // Sea zone → land port
      const arrZoneId = PROVINCE_SEA_ZONES[targetProvinceId];
      let bestPath: string[] | null = null;
      if (arrZoneId && SEA_ZONES_BY_ID.has(arrZoneId)) {
        const seaPath = army.provinceId === arrZoneId
          ? [army.provinceId]
          : findSeaPath(army.provinceId, arrZoneId);
        if (seaPath) bestPath = [...seaPath, targetProvinceId];
      }
      if (!bestPath) {
        return { ok: false, reason: "Bu limana bağlı güvenli bir deniz rotası bulunamadı" };
      }
      army.order = { type: "move", path: bestPath.slice(1), stepProgress: 0 };
      return { ok: true };
    } else {
      // Land port → land port: dep zone → sea zones → arr zone → land port
      const depZoneId = PROVINCE_SEA_ZONES[army.provinceId];
      const arrZoneId = PROVINCE_SEA_ZONES[targetProvinceId];
      let bestPath: string[] | null = null;
      if (depZoneId && arrZoneId && SEA_ZONES_BY_ID.has(depZoneId) && SEA_ZONES_BY_ID.has(arrZoneId)) {
        const seaPath = depZoneId === arrZoneId
          ? [depZoneId]
          : findSeaPath(depZoneId, arrZoneId);
        if (seaPath) bestPath = [...seaPath, targetProvinceId];
      }
      if (!bestPath) {
        return { ok: false, reason: "Çıkış ve varış limanları arasında güvenli deniz rotası bulunamadı" };
      }
      army.order = { type: "move", path: bestPath, stepProgress: 0 };
      return { ok: true };
    }
  }

  // Use diplomacy-aware pathfinding so the army never routes through foreign
  // territory it has no right to enter (no war, no border pass).
  const landPath = findDiplomacyAwarePath(state, army.countryIso3, army.provinceId, targetProvinceId);
  if (landPath) {
    army.order = { type: "move", path: landPath.slice(1), stepProgress: 0 };
    return { ok: true };
  }

  // No reachable land route. Determine WHY for a clear error message.
  const destOwner = state.provinces[targetProvinceId]?.ownerCountryIso3;
  if (destOwner && destOwner !== army.countryIso3) {
    const wars  = state.warsByCountry?.[army.countryIso3] ?? [];
    const passes = state.borderPassAgreements?.[army.countryIso3] ?? [];
    if (!wars.includes(destOwner) && !passes.includes(destOwner)) {
      // Destination itself is blocked — player has no right to enter.
      return { ok: false, reason: `border_restricted:${destOwner}` };
    }
    // Destination is accessible but all land routes to it are blocked by
    // third-party foreign territory (e.g. sandwiched countries).
    return { ok: false, reason: `border_blocked:${destOwner}` };
  }

  // A normal land army cannot teleport to a distant province when the
  // diplomacy-aware land graph has no route.  The previous fallback wrote the
  // target directly into order.path, which let stale/partial multiplayer
  // state appear to route through Malawi or another foreign country.
  return { ok: false, reason: "no_land_route" };
}

export function holdArmy(state: GameState, armyId: string): MoveResult {
  ensureMilitaryState(state);
  const army = state.armies![armyId];
  if (!army) return { ok: false, reason: "Ordu bulunamadı" };
  army.order = { type: "hold" };
  return { ok: true };
}

export function retreatArmy(state: GameState, armyId: string, toProvinceId: string): MoveResult {
  ensureMilitaryState(state);
  const army = state.armies![armyId];
  if (!army) return { ok: false, reason: "Ordu bulunamadı" };
  // Retreat penalty: 15% troop loss from taking fire while withdrawing
  applyProportionalLosses(army, 0.15);
  army.morale = Math.max(0, army.morale - 10);
  army.order = { type: "retreat", targetProvinceId: toProvinceId };
  return { ok: true };
}

export function orderArmyAttack(state: GameState, armyId: string, targetProvinceId: string): MoveResult {
  ensureMilitaryState(state);
  const army = state.armies![armyId];
  if (!army) return { ok: false, reason: "Ordu bulunamadı" };
  const staticSource = PROVINCES_BY_ID.get(army.provinceId);
  if (!staticSource?.neighbors.includes(targetProvinceId)) {
    return { ok: false, reason: "Bu bölge komşu değil" };
  }
  const targetOwner = state.provinces[targetProvinceId]?.ownerCountryIso3;
  // Kendi iline saldırma — sadece savaş halinde olduğun düşman iline saldırabilirsin
  if (!targetOwner || targetOwner === army.countryIso3) {
    return { ok: false, reason: "Bu bölge size ait" };
  }
  if (!(state.warsByCountry?.[army.countryIso3] ?? []).includes(targetOwner)) {
    return { ok: false, reason: "Bu ülkeyle savaş halinde değilsiniz" };
  }
  army.order = { type: "attack", targetProvinceId };
  return { ok: true };
}

// ── Combat resolution using unit composition + morale/fatigue/commander ───

/**
 * Formation multipliers for attack power when a unit is in the BACK row.
 * Range/fire-support units thrive in back; melee/armour units are penalised.
 */
const FORMATION_BACK_ATK: Partial<Record<UnitTypeId, number>> = {
  artillery:         2.0,  // long-range — this is what they're built for
  bomber:            1.6,  // drops ordnance from altitude
  drone:             1.4,  // remote engagement
  attack_helicopter: 1.2,  // hovers and fires from range
  air_defense:       0.2,  // AD shoots up, not forward
  logistics_unit:    0.0,  // non-combat
  submarine:         1.1,  // stealth/torpedo from distance
  destroyer:         0.9,
  frigate:           0.9,
  fighter_jet:       0.7,  // loses low-altitude agility
  infantry:          0.5,  // can't reach frontline
  special_forces:    0.4,  // needs close-quarters engagement
  tank:              0.4,  // requires front-line charge
  armored_vehicle:   0.5,
  landing_ship:      0.8,
  aircraft_carrier:  1.0,  // launches aircraft regardless of row
};

/**
 * Formation multipliers for DEFENSE power when a unit is in the BACK row.
 * Support units in back protect the whole army; combat units in back can't defend.
 */
const FORMATION_BACK_DEF: Partial<Record<UnitTypeId, number>> = {
  air_defense:    1.8,  // umbrella protection over entire formation
  logistics_unit: 1.3,  // supply = sustained defense
  artillery:      0.2,  // helpless in melee
  bomber:         0.2,
  infantry:       0.4,
  special_forces: 0.5,
  tank:           0.4,
  armored_vehicle:0.5,
};

/**
 * Penalty multipliers when units that belong in the back are PLACED IN FRONT.
 * Front-row baseline is 1.0 for all units not listed here.
 */
const FORMATION_FRONT_ATK_PENALTY: Partial<Record<UnitTypeId, number>> = {
  artillery:      0.45, // no room to aim; gets overrun
  air_defense:    0.50,
  logistics_unit: 0.20,
  bomber:         0.40,
  drone:          0.60,
};

/**
 * Flank attack multipliers — mobile/assault units gain bonus from flanking
 * manoeuvres; support units cannot effectively exploit a flank angle.
 */
const FORMATION_FLANK_ATK: Partial<Record<UnitTypeId, number>> = {
  special_forces:    1.5,  // elite flanking specialists
  armored_vehicle:   1.3,  // fast breakthrough from the side
  infantry:          1.2,  // flanking infantry disrupts enemy cohesion
  tank:              1.1,  // charges from unexpected angle
  fighter_jet:       1.2,  // unpredictable sweep from the flank
  attack_helicopter: 1.1,  // strafe run from the side
  destroyer:         1.1,  // flanking naval manoeuvre
  bomber:            0.9,  // partial surprise approach
  submarine:         1.0,  // neutral — engages regardless
  frigate:           1.0,
  artillery:         0.8,  // can't quickly re-aim to a flank angle
  landing_ship:      0.8,
  aircraft_carrier:  0.9,
  air_defense:       0.5,  // less effective from exposed flank
  logistics_unit:    0.0,  // non-combat
};

/**
 * Flank defense multipliers — mobile units can hold a flank;
 * slow/heavy support types are exposed if the flank collapses.
 */
const FORMATION_FLANK_DEF: Partial<Record<UnitTypeId, number>> = {
  armored_vehicle:   1.1,  // mobile, can reposition to hold
  special_forces:    1.1,  // can hold a flank under pressure
  infantry:          1.0,
  air_defense:       1.0,  // still effective from flank
  logistics_unit:    1.0,  // supply lines run from the side
  tank:              0.9,  // somewhat exposed
  artillery:         0.6,  // very exposed if flank is pushed
  bomber:            0.5,  // totally exposed
};

function formationMultiplier(
  uid: UnitTypeId,
  formation: ArmyFormation | undefined,
  kind: "attack" | "defense",
): number {
  if (!formation) return 1.0;
  const inBack  = formation.back.includes(uid);
  const inFlank = !inBack && (formation.flank ?? []).includes(uid);
  if (inBack) {
    return kind === "attack"
      ? (FORMATION_BACK_ATK[uid] ?? 0.6)
      : (FORMATION_BACK_DEF[uid] ?? 0.7);
  }
  if (inFlank) {
    return kind === "attack"
      ? (FORMATION_FLANK_ATK[uid] ?? 1.0)
      : (FORMATION_FLANK_DEF[uid] ?? 0.9);
  }
  // front row
  if (kind === "attack") {
    return FORMATION_FRONT_ATK_PENALTY[uid] ?? 1.0;
  }
  return 1.0; // front row defense is full
}

function armyPower(state: GameState, army: ArmyState, kind: "attack" | "defense"): number {
  let power = 0;
  for (const [id, count] of Object.entries(army.composition)) {
    if (!count) continue;
    const uid = id as UnitTypeId;
    const def = UNIT_TYPES[uid];
    const base = count * (kind === "attack" ? def.attack : def.defense);
    power += base * formationMultiplier(uid, army.formation, kind);
  }
  const moraleFactor = 0.5 + army.morale / 200; // 0.5..1.0
  const fatigueFactor = Math.max(0.4, 1 - army.fatigue / 200); // 0.4..1.0
  const supplyFactor = Math.max(0.35, 0.5 + army.supply / 200); // 0.5..1.0 when unsupplied, floors at 0.35
  const commander = army.commanderId ? state.commanders?.[army.commanderId] : undefined;
  const bonus = commanderBonuses(commander);
  const commanderFactor = 1 + (kind === "attack" ? bonus.attack : bonus.defense);
  return power * moraleFactor * fatigueFactor * supplyFactor * commanderFactor;
}

function applyProportionalLosses(army: ArmyState, fraction: number): void {
  const f = Math.max(0, Math.min(1, fraction));
  if (f <= 0) return;
  let totalLost = 0;
  const formation = army.formation;
  for (const id of Object.keys(army.composition) as UnitTypeId[]) {
    const current = army.composition[id] ?? 0;
    if (current <= 0) continue;
    // Formation-aware casualties:
    //   front row  → 1.6× base (direct engagement)
    //   flank row  → 1.0× base (moderate exposure)
    //   back  row  → 0.4× base (protected by front)
    let unitF = f;
    if (formation) {
      const inBack  = formation.back.includes(id);
      const inFlank = !inBack && (formation.flank ?? []).includes(id);
      unitF = Math.min(1, f * (inBack ? 0.4 : inFlank ? 1.0 : 1.6));
    }
    const remaining = Math.max(0, Math.round(current * (1 - unitF)));
    army.composition[id] = remaining;
    totalLost += current - remaining;
    if (remaining === 0) delete army.composition[id];
  }
  // Guarantee at least 1 casualty so tiny armies can't fight indefinitely.
  if (totalLost === 0) {
    // Prefer to remove a front-row unit first if formation is set
    const ids = Object.keys(army.composition) as UnitTypeId[];
    const frontFirst = formation
      ? [
          ...ids.filter(i => !formation.back.includes(i) && !(formation.flank ?? []).includes(i)),
          ...ids.filter(i => (formation.flank ?? []).includes(i)),
          ...ids.filter(i => formation.back.includes(i)),
        ]
      : ids;
    if (frontFirst.length > 0) {
      const id = frontFirst[0]!;
      const cur = army.composition[id]!;
      if (cur <= 1) delete army.composition[id];
      else army.composition[id] = cur - 1;
    }
  }
}

/**
 * Assign or update the formation for an existing army.
 * Units not listed in either row are treated as front-row by default.
 */
export function setArmyFormation(
  state: GameState,
  armyId: string,
  formation: ArmyFormation,
): { ok: true } | { ok: false; reason: string } {
  const army = state.armies?.[armyId];
  if (!army) return { ok: false, reason: "Ordu bulunamadı" };
  if (army.order.type === "attack") return { ok: false, reason: "Saldırı sırasında formasyon değiştirilemez" };
  // Validate that all listed units actually exist in this army's composition
  const allListed = [...formation.front, ...formation.back, ...(formation.flank ?? [])];
  for (const uid of allListed) {
    if (!army.composition[uid]) {
      // silently remove missing units from formation to keep it clean
      formation.front = formation.front.filter(u => u !== uid);
      formation.back  = formation.back.filter(u => u !== uid);
      if (formation.flank) formation.flank = formation.flank.filter(u => u !== uid);
    }
  }
  army.formation = formation;
  return { ok: true };
}

/**
 * Remove armies whose composition is entirely empty (defeated / disbanded).
 * Also unassigns any commander that was attached to a pruned army so they
 * become available for re-assignment rather than remaining "ghost-assigned".
 *
 * Called at the end of every tickMilitary pass and after combat resolution so
 * that dead armies are evicted from state.armies immediately — if they were
 * allowed to linger they would accumulate over long sessions and inflate both
 * the host's RAM and every delta payload sent to clients.
 */
export function pruneDeadArmies(state: GameState): void {
  if (!state.armies) return;
  for (const [id, army] of Object.entries(state.armies)) {
    if (armyHeadcount(army) > 0) continue;
    // Free the assigned commander so it can be re-assigned.
    if (army.commanderId && state.commanders) {
      const cmdr = state.commanders[army.commanderId];
      if (cmdr && cmdr.assignedArmyId === id) cmdr.assignedArmyId = undefined;
    }
    delete state.armies[id];
  }
}

/**
 * Auto-combat: for every province that contains armies from two or more
 * countries that are at war with each other, resolve one round of battle.
 * Called at the end of tickMilitary so armies that just stopped (because they
 * entered an enemy-held province) immediately start taking fire.
 *
 * One pair fights per province per tick to keep computation bounded.
 */
function resolveSameProvinceBattles(state: GameState): void {
  if (!state.armies || !state.warsByCountry) return;

  // Group armies by province
  const byProv = new Map<string, ArmyState[]>();
  for (const army of Object.values(state.armies)) {
    const arr = byProv.get(army.provinceId) ?? [];
    arr.push(army);
    byProv.set(army.provinceId, arr);
  }

  for (const [provId, armies] of byProv) {
    if (armies.length < 2) continue;

    // Build per-country map (strongest army per country)
    const byCountry = new Map<string, ArmyState>();
    for (const army of armies) {
      const existing = byCountry.get(army.countryIso3);
      if (!existing || armyHeadcount(army) > armyHeadcount(existing)) {
        byCountry.set(army.countryIso3, army);
      }
    }
    if (byCountry.size < 2) continue;

    const countries = Array.from(byCountry.keys());
    let fought = false;
    outer: for (let i = 0; i < countries.length; i++) {
      for (let j = i + 1; j < countries.length; j++) {
        const a = countries[i]!, b = countries[j]!;
        const warsA = state.warsByCountry[a] ?? [];
        const warsB = state.warsByCountry[b] ?? [];
        if (!warsA.includes(b) && !warsB.includes(a)) continue;

        const armyA = byCountry.get(a)!;
        const armyB = byCountry.get(b)!;

        // Stop both if they were still moving (shouldn't normally reach here, but be safe).
        // Do NOT stop armies with a "retreat" order — they are already withdrawing.
        if (armyA.order.type === "move") armyA.order = { type: "hold" };
        if (armyB.order.type === "move") armyB.order = { type: "hold" };

        // Allow retreating armies to escape: skip this combat round for them.
        // The 15% retreat-fire penalty was already applied in retreatArmy().
        if (armyA.order.type === "retreat" || armyB.order.type === "retreat") continue;

        // Determine attacker (non-owner presses the attack, owner defends)
        const provOwner = state.provinces[provId]?.ownerCountryIso3;
        const [attacker, defender] =
          provOwner === b ? [armyA, armyB] :
          provOwner === a ? [armyB, armyA] :
          [armyA, armyB]; // neither is owner — pick arbitrarily

        const attackPower = armyPower(state, attacker, "attack") * (0.85 + Math.random() * 0.3);
        const defPower    = armyPower(state, defender, "defense") * (1.0  + Math.random() * 0.3);

        // Ammo / fatigue consumed by both sides
        attacker.fatigue = Math.min(100, attacker.fatigue + 12);
        defender.fatigue = Math.min(100, defender.fatigue + 8);

        if (attackPower > defPower) {
          const aLoss = Math.min(0.35, (defPower    / Math.max(1, attackPower)) * 0.35);
          const dLoss = Math.min(0.65, (attackPower / Math.max(1, defPower))    * 0.55);
          applyProportionalLosses(attacker, aLoss);
          applyProportionalLosses(defender, dLoss);
          attacker.morale = Math.min(100, attacker.morale + 6);
          defender.morale = Math.max(0,   defender.morale - 14);
          grantCommanderXp(state, attacker.commanderId, 15);
          // War score
          if (!state.warScores) state.warScores = {};
          if (!state.warScores[attacker.countryIso3]) state.warScores[attacker.countryIso3] = {};
          const prev = state.warScores[attacker.countryIso3]![defender.countryIso3] ?? 0;
          state.warScores[attacker.countryIso3]![defender.countryIso3] = Math.min(100, prev + 2);
          pushMilitaryLog(state, `${attacker.countryIso3} savaşı kazandı: ${provId}`);
        } else {
          const aLoss = Math.min(0.5,  (attackPower / Math.max(1, defPower)) * 0.4 + 0.1);
          const dLoss = Math.min(0.25, (attackPower / Math.max(1, defPower)) * 0.2);
          applyProportionalLosses(attacker, aLoss);
          applyProportionalLosses(defender, dLoss);
          attacker.morale = Math.max(0,   attacker.morale - 10);
          defender.morale = Math.min(100, defender.morale + 4);
          grantCommanderXp(state, defender.commanderId, 10);
          pushMilitaryLog(state, `${defender.countryIso3} saldırıyı geri püskürttü: ${provId}`);
        }

        fought = true;
        break outer; // one pair per province per tick
      }
    }
    if (fought) {
      syncProvinceArmyTotals(state);
      pruneDeadArmies(state);
    }
  }
}

/**
 * Resolve combat between an attacking army and whatever is garrisoned at the
 * target province (if any). Mirrors the spirit of the legacy resolveAttack
 * but driven by real unit composition, morale, fatigue, supply and commanders.
 */
export function resolveArmyAttack(
  state: GameState,
  attackerArmyId: string,
  targetProvinceId: string,
): { captured: boolean } {
  ensureMilitaryState(state);
  const attacker = state.armies![attackerArmyId]!;
  const targetProv = state.provinces[targetProvinceId]!;
  const defenderIso3 = targetProv.ownerCountryIso3;
  const defender = garrisonArmyAt(state, defenderIso3, targetProvinceId);

  const attackPower = armyPower(state, attacker, "attack") * (0.85 + Math.random() * 0.3);
  const defensePower = defender ? armyPower(state, defender, "defense") * (1.0 + Math.random() * 0.3) : 5; // token militia resistance

  // Ammo consumption for the engagement.
  for (const [id, count] of Object.entries(attacker.composition)) {
    if (!count) continue;
    attacker.fatigue = Math.min(100, attacker.fatigue + UNIT_TYPES[id as UnitTypeId].ammoUse * 0.05);
  }

  if (attackPower > defensePower) {
    const attackerLossFrac = Math.min(0.35, (defensePower / Math.max(1, attackPower)) * 0.4);
    applyProportionalLosses(attacker, attackerLossFrac);
    if (defender) applyProportionalLosses(defender, 1); // defeated garrison is wiped/scattered
    targetProv.ownerCountryIso3 = attacker.countryIso3;
    attacker.provinceId = targetProvinceId;
    attacker.morale = Math.min(100, attacker.morale + 8);
    attacker.fatigue = Math.min(100, attacker.fatigue + 15);
    grantCommanderXp(state, attacker.commanderId, 25);
    pushMilitaryLog(state, `${attacker.countryIso3} bölgeyi ele geçirdi: ${targetProvinceId}`);
    // Award war score for capturing a province (+1 to +5 based on power ratio)
    if (!state.warScores) state.warScores = {};
    if (!state.warScores[attacker.countryIso3]) state.warScores[attacker.countryIso3] = {};
    const battleScore = Math.min(5, Math.max(1, Math.round((attackPower / Math.max(1, defensePower)) * 2)));
    const prev = state.warScores[attacker.countryIso3]![defenderIso3] ?? 0;
    state.warScores[attacker.countryIso3]![defenderIso3] = Math.min(100, prev + battleScore);
    // Clean up any occupation markers for this province (now permanently taken)
    if (state.occupiedProvinces?.[targetProvinceId]) delete state.occupiedProvinces[targetProvinceId];
    if (state.occupationTimers?.[targetProvinceId]) delete state.occupationTimers[targetProvinceId];
    syncProvinceArmyTotals(state);
    // Immediately remove the defeated garrison (composition wiped to 0) so
    // it doesn't linger as a ghost entry in state.armies.
    pruneDeadArmies(state);
    return { captured: true };
  } else {
    const attackerLossFrac = Math.min(0.5, (attackPower / Math.max(1, defensePower)) * 0.3 + 0.15);
    applyProportionalLosses(attacker, attackerLossFrac);
    if (defender) {
      const defenderLossFrac = Math.min(0.3, (attackPower / Math.max(1, defensePower)) * 0.25);
      applyProportionalLosses(defender, defenderLossFrac);
      defender.morale = Math.min(100, defender.morale + 5);
      grantCommanderXp(state, defender.commanderId, 15);
    }
    attacker.morale = Math.max(0, attacker.morale - 12);
    attacker.fatigue = Math.min(100, attacker.fatigue + 20);
    pushMilitaryLog(state, `${attacker.countryIso3} saldırısı püskürtüldü: ${targetProvinceId} (${defenderIso3})`);
    syncProvinceArmyTotals(state);
    // Clean up any zero-strength armies (e.g. attacker reduced below viable size).
    pruneDeadArmies(state);
    return { captured: false };
  }
}

/**
 * Advance armies with a "move" order by `speedFraction` provinces/tick worth
 * of progress. Split out from tickMilitary so callers can drive it on its own
 * cadence:
 *   - Single-player: called once per (already speed-normalised) worker tick,
 *     same as before this split — no behavior change.
 *   - Multiplayer: called by the host on a fixed, higher-frequency cadence
 *     (independent of game speed) so army tokens glide through several small
 *     steps per second instead of one large jump, matching the granularity
 *     single-player gets from ticking up to 5x/sec. `speedFraction` is
 *     whatever portion of a full tick's worth of movement this call should
 *     apply (e.g. `state.speed * (elapsedMs / 1000)`), so the cumulative
 *     distance covered per real second stays identical either way.
 *
 * Returns true if any army actually advanced into a new province (useful for
 * callers deciding whether a state/network update is worth sending).
 */
export function advanceArmyMovement(state: GameState, speedFraction: number): boolean {
  if (!state.armies) return false;
  let moved = false;

  // ── O(n) province→armies index ──────────────────────────────────────────────
  // Previously every moving army called Object.values(state.armies) to find
  // enemies in its province — O(n²) for n armies. Pre-building this map once
  // reduces the whole function to O(n) regardless of army count.
  const armiesByProvince = new Map<string, ArmyState[]>();
  for (const a of Object.values(state.armies)) {
    const bucket = armiesByProvince.get(a.provinceId);
    if (bucket) bucket.push(a);
    else armiesByProvince.set(a.provinceId, [a]);
  }

  for (const army of Object.values(state.armies)) {
    if (army.order.type !== "move") continue;

    // Armies actively fighting (enemy in same province) must not move —
    // they are locked in combat until one side is eliminated or retreats.
    const warsOfArmy = state.warsByCountry?.[army.countryIso3] ?? [];
    const provinceMates = armiesByProvince.get(army.provinceId) ?? [];
    const isEngaged = provinceMates.some(
      (other) =>
        other.id !== army.id &&
        warsOfArmy.includes(other.countryIso3),
    );
    if (isEngaged) continue;

    // Transport and naval orders deliberately contain sea-zone legs.  Only
    // ordinary land armies use this repair pass.
    if (!isNavalArmy(army) && !isTransportArmy(army)) {
      if (!normalizeArmyMoveOrder(state, army)) continue;
    }

    // ── GEMİ HAREKET SİSTEMİ (Ship.update() pattern) ────────────────────────
    // KURAL 1: Tıklamada konum değişmez — moveArmy sadece path/hedef belirler.
    // KURAL 2: Update'de while döngüsü YOKTUR — her tick'te yalnızca bir adım.
    // KURAL 3: Smooth delta hareketi — stepProgress her tick'te sabit miktarda
    //          artar (kalan mesafeye ORANTILI DEĞİL), navPos buna göre güncellenir:
    //          navPos = lerp(startCenter, targetCenter, stepProgress)
    //
    // Naval orduları: BFS yoluyla hesaplanan komşu deniz bölgelerini sırayla takip
    // eder. Karalardan geçmek yapısal olarak imkânsızdır.
    if ((isNavalArmy(army) || isTransportArmy(army)) && isSeaZone(army.provinceId) && army.order.path.length > 0) {
      const nextZoneId = army.order.path[0]!;
      if (isSeaZone(nextZoneId)) {
        const startZone = SEA_ZONES_BY_ID.get(army.provinceId);
        const targetZone = SEA_ZONES_BY_ID.get(nextZoneId);
        if (startZone && targetZone) {
          // ── Petrol tüketimi: yeni adım başlamadan önce kontrol et ────────────
          // stepProgress < 1e-9 → yeni bir zone adımı başlıyor; yakıt var mı bak.
          // Strict === 0 yerine epsilon kullanıyoruz: floating-point sıfır garantili
          // ama state clone/deserialize edge-case'lerinde tiny pozitif değer gelebilir.
          if (army.order.stepProgress < 1e-9) {
            const oilCost = navalFuelCostPerStep(army);
            const currentOil = state.oil?.[army.countryIso3] ?? 0;
            if (oilCost > 0 && currentOil < oilCost) {
              // Yakıt yok — dur
              army.order = { type: "hold" };
              continue;
            }
          }

          // navPos başlatılmamışsa mevcut bölge merkezinden başla
          if (!army.navPos) {
            army.navPos = [startZone.center[0], startZone.center[1]] as [number, number];
          }

          const legPoints = getSeaZonePathPoints(army.provinceId, nextZoneId);
          const [sx, sy] = legPoints[0] ?? startZone.center;
          const [tx, ty] = legPoints[legPoints.length - 1] ?? targetZone.center;

          // KURAL 3: stepProgress sabit hızda ilerler — kalan mesafeye bağımlı değil.
          const step = armyEffectiveSpeed(army) * speedFraction;
          army.order.stepProgress = Math.min(1, army.order.stepProgress + step);

          // navPos'u sürekli güncelle.  The same normalized piecewise
          // interpolation is used by GameMap for command-driven animation.
          const p = army.order.stepProgress;
          const segmentCount = Math.max(1, legPoints.length - 1);
          const scaled = p * segmentCount;
          const segment = Math.min(segmentCount - 1, Math.floor(scaled));
          const local = segmentCount === 1 ? p : scaled - segment;
          const a = legPoints[segment] ?? [sx, sy];
          const b = legPoints[segment + 1] ?? [tx, ty];
          army.navPos = [
            a[0] + local * (b[0] - a[0]),
            a[1] + local * (b[1] - a[1]),
          ] as [number, number];

          // stepProgress == 1 olduğunda gemi sıradaki zone'a ulaştı.
          if (army.order.stepProgress >= 1) {
            // Varış noktasına tam otur
            army.navPos = [tx, ty] as [number, number];
            army.provinceId = nextZoneId;
            army.order.path.shift(); // Ulaşılan durağı listeden sil, sıradakine geç
            army.order.stepProgress = 0;
            army.fatigue = Math.min(100, army.fatigue + 3);
            moved = true;

            // ── Petrol düş: zone geçişi tamamlandı ─────────────────────────────
            const oilCost = navalFuelCostPerStep(army);
            if (oilCost > 0) {
              if (!state.oil) state.oil = {};
              state.oil[army.countryIso3] = Math.max(0, (state.oil[army.countryIso3] ?? 0) - oilCost);
            }

            // Düşman ile temas: dur, savaş beklenmesi için hold'a geç
            const wars = state.warsByCountry?.[army.countryIso3] ?? [];
            const nextZoneMates = armiesByProvince.get(nextZoneId) ?? [];
            const hasEnemy = nextZoneMates.some(
              (other) => other.id !== army.id && wars.includes(other.countryIso3),
            );
            if (hasEnemy) army.order = { type: "hold" };
          }

          if (army.order.type === "move" && army.order.path.length === 0) army.order = { type: "hold" };
          continue; // while-loop dalını tamamen atla (KURAL 2)
        }
      } else {
        // A land province is legal only as the final docking step.  Never
        // consume a stale/corrupt order that would make a fleet cross land
        // and then continue sailing from another province.
        const targetPort = state.provinces[nextZoneId];
        const portLevel = (state.provincePorts as Record<string, number> | undefined)?.[nextZoneId] ?? 0;
        if (
          army.order.path.length !== 1 ||
          !targetPort ||
          targetPort.ownerCountryIso3 !== army.countryIso3 ||
          portLevel < 1
        ) {
          army.order = { type: "hold" };
          continue;
        }
      }
    }

    // ── Kara / karma / yanaşma hareketi: stepProgress ───────────────────────
    const step = armyEffectiveSpeed(army) * speedFraction;
    army.order.stepProgress += step;
    while (army.order.path.length > 0 && army.order.stepProgress >= 1) {
      army.order.stepProgress -= 1;
      const nextProvinceId = army.order.path[0]!; // peek before consuming

      // ── Border crossing check ─────────────────────────────────────────────
      // Armies may only enter foreign provinces if:
      //   (a) at war with the province owner, or
      //   (b) a border pass agreement exists between the two countries.
      const nextOwner = state.provinces[nextProvinceId]?.ownerCountryIso3;
      if (nextOwner && nextOwner !== army.countryIso3) {
        const warsOf = state.warsByCountry?.[army.countryIso3] ?? [];
        const passes = state.borderPassAgreements?.[army.countryIso3] ?? [];
        if (!warsOf.includes(nextOwner) && !passes.includes(nextOwner)) {
          // Halt at the border — don't consume the province
          army.order = { type: "hold" };
          break;
        }
      }

      army.order.path.shift(); // now consume
      army.provinceId = nextProvinceId;
      army.fatigue = Math.min(100, army.fatigue + 3);
      if (isSeaZone(nextProvinceId)) {
        // Deniz bölgesine giriş (karma ordu / yanaşma): zone merkezine snap et
        const arrivalZone = SEA_ZONES_BY_ID.get(nextProvinceId);
        if (arrivalZone) {
          army.navPos = [arrivalZone.center[0], arrivalZone.center[1]] as [number, number];
        }
      } else {
        // Kara iline yanaşma — navPos'u temizle, token kara merkezini kullansın
        army.navPos = undefined;
      }
      moved = true;

      // Stop immediately when entering a province that has enemy armies.
      // They will fight on the next tickMilitary auto-combat pass.
      const wars = state.warsByCountry?.[army.countryIso3] ?? [];
      const nextProvMates = armiesByProvince.get(nextProvinceId) ?? [];
      const hasEnemy = nextProvMates.some(
        (other) => other.id !== army.id && wars.includes(other.countryIso3),
      );
      if (hasEnemy) {
        army.order = { type: "hold" };
        break;
      }
    }
    if (army.order.type === "move" && army.order.path.length === 0) army.order = { type: "hold" };
  }
  if (moved) syncProvinceArmyTotals(state);
  return moved;
}

function pushMilitaryLog(state: GameState, message: string): void {
  if (!Array.isArray(state.log)) state.log = [];
  state.log.push({ tick: state.tick, message });
  if (state.log.length > 30) state.log.splice(0, state.log.length - 30);
}

// ── Per-tick military simulation ────────────────────────────────────────────

/**
 * Advance all armies and factory construction by one tick:
 * - Factory queues progress and complete.
 * - Armies consume fuel/ammo (logistics); under-supplied armies lose morale/strength.
 * - Armies with a "move" order advance one step (or complete their move).
 * - Armies with an "attack" order resolve combat against their target.
 * - Fatigue slowly recovers for armies that are holding (resting).
 */
export function tickMilitary(state: GameState): void {
  ensureMilitaryState(state);

  // Factory construction
  const stillBuilding: FactoryQueueItem[] = [];
  for (const item of state.factoryQueue!) {
    // Tick-Multiplier architecture: ticks fire at a fixed real-time rate now,
    // so speed must scale how much progress one tick makes instead of relying
    // on extra tick calls per second.
    item.ticksRemaining -= state.speed;
    if (item.ticksRemaining <= 0) {
      const perCountry = state.militaryFactories![item.countryIso3] ?? {};
      perCountry[item.factoryType] = (perCountry[item.factoryType] ?? 0) + 1;
      state.militaryFactories![item.countryIso3] = perCountry;
      pushMilitaryLog(state, `${item.countryIso3}: ${FACTORY_DEFS[item.factoryType].labelTr} tamamlandı`);
    } else {
      stillBuilding.push(item);
    }
  }
  state.factoryQueue = stillBuilding;

  for (const army of Object.values(state.armies!)) {
    // Logistics: supply drifts toward 100 if the army is in friendly territory, else drains.
    // Naval fleets at sea zones are considered self-sufficient (no drain).
    const prov = state.provinces[army.provinceId];
    const atSeaZone = isSeaZone(army.provinceId);
    const inFriendlyTerritory = atSeaZone ? true : prov?.ownerCountryIso3 === army.countryIso3;
    const logisticsBonus = (army.composition.logistics_unit ?? 0) > 0
      ? UNIT_TYPES.logistics_unit.supplyBonus ?? 0
      : 0;
    if (inFriendlyTerritory) {
      army.supply = Math.min(100, army.supply + 3 + logisticsBonus);
    } else {
      army.supply = Math.max(0, army.supply - 4 + logisticsBonus * 0.5);
    }
    if (army.supply < 25) {
      // Undersupplied: morale drops and stragglers are lost.
      army.morale = Math.max(0, army.morale - 2);
      applyProportionalLosses(army, 0.01);
    }

    // Fatigue recovery while holding.
    if (army.order.type === "hold") {
      army.fatigue = Math.max(0, army.fatigue - 4);
      army.morale = Math.min(100, army.morale + (inFriendlyTerritory ? 1.5 : 0.3));
      continue;
    }

    if (army.order.type === "move") {
      // Movement stepping is handled separately by advanceArmyMovement() so
      // callers (e.g. the multiplayer host loop) can advance it on its own,
      // higher-frequency cadence for smoother visuals without re-running the
      // rest of the (much heavier) per-army logistics/AI simulation more often.
      continue;
    }

    if (army.order.type === "retreat") {
      // Use diplomacy-aware pathfinding for retreat so the army never passes
      // through foreign territory it has no right to enter.
      const retreatOrder = army.order; // capture reference before any reassignment
      if (!retreatOrder.path) {
        const computed = findDiplomacyAwarePath(state, army.countryIso3, army.provinceId, retreatOrder.targetProvinceId);
        retreatOrder.path = computed ? computed.slice(1) : [];
      }
      const next = retreatOrder.path.shift();
      if (next) {
        // Border check: if the next step became inaccessible (e.g. pass revoked
        // mid-retreat), halt rather than trespass.
        if (!canTransitProvince(state, army.countryIso3, next)) {
          army.order = { type: "hold" };
        } else {
          army.provinceId = next;
          army.fatigue = Math.max(0, army.fatigue - 1);
        }
      }
      if (army.provinceId === retreatOrder.targetProvinceId || retreatOrder.path.length === 0) {
        army.order = { type: "hold" };
      }
      continue;
    }

    if (army.order.type === "attack") {
      // Validate that the army still has the right to attack before executing.
      // (The order could have been placed while at war but peace since settled,
      // or the province owner might have changed.)
      const targetProv = state.provinces[army.order.targetProvinceId];
      const targetOwner = targetProv?.ownerCountryIso3;
      // Do NOT attack if we already own the province (would wrongly "conquer" own territory).
      const canAttack =
        targetOwner != null &&
        targetOwner !== army.countryIso3 &&
        (state.warsByCountry?.[army.countryIso3] ?? []).includes(targetOwner);
      if (canAttack) {
        resolveArmyAttack(state, army.id, army.order.targetProvinceId);
      }
      army.order = { type: "hold" };
      continue;
    }
  }

  syncProvinceArmyTotals(state);
  // Garbage-collect zero-strength armies accumulated this tick.
  pruneDeadArmies(state);
  // Auto-combat: resolve battles between warring armies sharing a province.
  resolveSameProvinceBattles(state);
}
