// ── Missile system ────────────────────────────────────────────────────────────
import { PROVINCES_BY_ID } from "./provinces";
import type { GameState } from "./engine";
import type { ArmyState } from "./military";

export type MissileTypeId = "short_range" | "cruise" | "icbm" | "nuclear";

export interface MissileDef {
  id: MissileTypeId;
  labelTr: string;
  descTr: string;
  emoji: string;
  /** Max BFS hop distance from nearest owned province. Infinity = global strike. */
  range: number;
  /** Gold cost if firing from inventory (pay-as-you-fire fallback). */
  goldCost: number;
  oilCost: number;
  /** Fraction of each enemy army in the province destroyed. */
  armyDamageFrac: number;
  /** Fraction of the province population killed. */
  populationDamageFrac: number;
  color: string;
  /** Ticks to produce one missile in an arsenal. */
  productionTicks: number;
  /** Whether this missile creates a wasteland on impact. */
  wasteland?: boolean;
  /** How many ticks the wasteland lasts (at speed 1). */
  wastelandTicks?: number;
  /** Flight duration in milliseconds (for canvas animation). */
  flightMs: number;
}

export const MISSILE_DEFS: Record<MissileTypeId, MissileDef> = {
  short_range: {
    id: "short_range",
    labelTr: "Kısa Menzilli Füze",
    descTr: "Komşu illeri vurur. Hızlı ve ucuz.",
    emoji: "🚀",
    range: 2,
    goldCost: 200,
    oilCost: 1,
    armyDamageFrac: 0.10,
    populationDamageFrac: 0.05,
    color: "#f59e0b",
    productionTicks: 30,
    flightMs: 1500,
  },
  cruise: {
    id: "cruise",
    labelTr: "Seyir Füzesi",
    descTr: "Orta menzil. Binalara ve orduya hasar verir.",
    emoji: "🚀",
    range: 5,
    goldCost: 800,
    oilCost: 4,
    armyDamageFrac: 0.25,
    populationDamageFrac: 0.15,
    color: "#f97316",
    productionTicks: 70,
    flightMs: 2000,
  },
  icbm: {
    id: "icbm",
    labelTr: "Kıtalararası Balistik Füze",
    descTr: "Küresel menzil. Ağır hasar.",
    emoji: "🚀",
    range: Infinity,
    goldCost: 3000,
    oilCost: 12,
    armyDamageFrac: 0.50,
    populationDamageFrac: 0.30,
    color: "#ef4444",
    productionTicks: 150,
    flightMs: 3000,
  },
  nuclear: {
    id: "nuclear",
    labelTr: "Nükleer Başlık",
    descTr: "Orduyu tamamen yok eder. İli çorak araziye çevirir.",
    emoji: "☢️",
    range: Infinity,
    goldCost: 15000,
    oilCost: 50,
    armyDamageFrac: 1.0,
    populationDamageFrac: 0.90,
    color: "#7c3aed",
    productionTicks: 500,
    wasteland: true,
    wastelandTicks: 360,
    flightMs: 4000,
  },
};

export const MISSILE_TYPE_IDS: MissileTypeId[] = ["short_range", "cruise", "icbm", "nuclear"];

// ── Arsenal building ──────────────────────────────────────────────────────────

export const ARSENAL_BASE_COST = 1500;

export function arsenalCostForLevel(currentLevel: number): number {
  return Math.round(ARSENAL_BASE_COST * Math.pow(2, currentLevel));
}

// ── Production queue item ─────────────────────────────────────────────────────

export interface MissileProductionQueueItem {
  id: string;
  provinceId: string;
  missileType: MissileTypeId;
  ticksRemaining: number;
}

let _mid = 1;
function nextMissileId(): string {
  return `msq-${Date.now()}-${_mid++}`;
}

// ── Inventory helpers ─────────────────────────────────────────────────────────

/**
 * Total missiles of a type across all provinces owned by countryIso3.
 * Missiles are stored per-province (in arsenals). Ownership is determined
 * by province.ownerCountryIso3, so captured provinces automatically
 * transfer their missile stocks.
 */
export function countryMissileStock(state: GameState, countryIso3: string, type: MissileTypeId): number {
  if (!state.missileInventory) return 0;
  let total = 0;
  for (const [pid, inv] of Object.entries(state.missileInventory)) {
    if (state.provinces[pid]?.ownerCountryIso3 === countryIso3) {
      total += (inv as Partial<Record<MissileTypeId, number>>)?.[type] ?? 0;
    }
  }
  return total;
}

/** Full inventory summary: type → count, summed across all owned provinces. */
export function countryMissileInventory(state: GameState, countryIso3: string): Partial<Record<MissileTypeId, number>> {
  const result: Partial<Record<MissileTypeId, number>> = {};
  if (!state.missileInventory) return result;
  for (const [pid, inv] of Object.entries(state.missileInventory)) {
    if (state.provinces[pid]?.ownerCountryIso3 !== countryIso3) continue;
    for (const type of MISSILE_TYPE_IDS) {
      const count = (inv as Partial<Record<MissileTypeId, number>>)?.[type] ?? 0;
      if (count > 0) result[type] = (result[type] ?? 0) + count;
    }
  }
  return result;
}

/** Find province owned by countryIso3 that has the most of the given missile type. */
function bestLaunchProvince(state: GameState, countryIso3: string, type: MissileTypeId): string | null {
  let best: string | null = null;
  let bestCount = 0;
  if (!state.missileInventory) return null;
  for (const [pid, inv] of Object.entries(state.missileInventory)) {
    if (state.provinces[pid]?.ownerCountryIso3 !== countryIso3) continue;
    const count = (inv as Partial<Record<MissileTypeId, number>>)?.[type] ?? 0;
    if (count > bestCount) { bestCount = count; best = pid; }
  }
  return best;
}

// ── Range BFS ─────────────────────────────────────────────────────────────────

/**
 * Multi-source BFS: minimum hop distance from any province owned by `fromIso3`
 * to `targetProvinceId`. Returns Infinity if unreachable.
 */
export function missileHopDistance(
  state: GameState,
  fromIso3: string,
  targetProvinceId: string,
): number {
  const owned = new Set(
    Object.entries(state.provinces)
      .filter(([, p]) => p.ownerCountryIso3 === fromIso3)
      .map(([id]) => id),
  );
  if (owned.has(targetProvinceId)) return 0;

  const visited = new Set<string>(owned);
  const queue: { id: string; dist: number }[] = [];
  for (const pid of owned) queue.push({ id: pid, dist: 0 });

  let head = 0;
  while (head < queue.length) {
    const { id, dist } = queue[head++]!;
    for (const nid of (PROVINCES_BY_ID.get(id)?.neighbors ?? [])) {
      if (nid === targetProvinceId) return dist + 1;
      if (!visited.has(nid)) {
        visited.add(nid);
        queue.push({ id: nid, dist: dist + 1 });
      }
    }
  }
  return Infinity;
}

/** Whether a given province is a valid missile target for `fromIso3`. */
export function isMissileTargetValid(
  state: GameState,
  fromIso3: string,
  targetProvinceId: string,
  missileType: MissileTypeId,
): { valid: boolean; reason?: string } {
  const prov = state.provinces[targetProvinceId];
  if (!prov) return { valid: false, reason: "invalid_target" };
  if (prov.ownerCountryIso3 === fromIso3) return { valid: false, reason: "own_province" };
  if (state.wastelands?.[targetProvinceId]) return { valid: false, reason: "wasteland" };

  const def = MISSILE_DEFS[missileType];
  if (def.range !== Infinity) {
    const dist = missileHopDistance(state, fromIso3, targetProvinceId);
    if (dist > def.range) return { valid: false, reason: "out_of_range" };
  }
  return { valid: true };
}

// ── Damage helpers ────────────────────────────────────────────────────────────

function damageArmy(army: ArmyState, fraction: number): void {
  if (!army.composition) return;
  for (const uid of Object.keys(army.composition) as Array<keyof typeof army.composition>) {
    const n = army.composition[uid];
    if (n == null) continue;
    army.composition[uid] = fraction >= 1 ? 0 : Math.floor(n * (1 - fraction));
  }
  army.morale = Math.max(0, (army.morale ?? 1) - fraction * 0.6);
}

// ── Launch ────────────────────────────────────────────────────────────────────

export interface LaunchMissileResult {
  ok: boolean;
  reason?: string;
  /** Province the missile was launched from (for flight animation). */
  launchProvinceId?: string;
}

/**
 * Launch a missile from inventory. Requires stock > 0 (no pay-as-you-fire).
 * If fromProvinceId is specified, deducts from that arsenal; otherwise uses the best-stocked one.
 */
export function launchMissile(
  state: GameState,
  countryIso3: string,
  targetProvinceId: string,
  missileType: MissileTypeId,
  fromProvinceId?: string,
): LaunchMissileResult {
  const def = MISSILE_DEFS[missileType];

  // Require inventory — no pay-as-you-fire
  const stock = countryMissileStock(state, countryIso3, missileType);
  if (stock <= 0) return { ok: false, reason: "no_missiles" };

  const validity = isMissileTargetValid(state, countryIso3, targetProvinceId, missileType);
  if (!validity.valid) return { ok: false, reason: validity.reason };

  const prov = state.provinces[targetProvinceId]!;
  let launchProvinceId: string | undefined;

  // Deduct from specified or best-stocked arsenal province
  {
    const src = fromProvinceId ?? bestLaunchProvince(state, countryIso3, missileType);
    if (src && state.missileInventory?.[src]) {
      const inv = state.missileInventory[src] as Partial<Record<MissileTypeId, number>>;
      if ((inv[missileType] ?? 0) > 0) {
        inv[missileType] = Math.max(0, (inv[missileType] ?? 0) - 1);
        launchProvinceId = src;
      }
    }
  }

  // ── Apply damage ──────────────────────────────────────────────────────────
  prov.population = Math.max(1_000, Math.round(prov.population * (1 - def.populationDamageFrac)));

  if (state.armies) {
    for (const army of Object.values(state.armies)) {
      if (army.provinceId === targetProvinceId && army.countryIso3 !== countryIso3) {
        damageArmy(army, def.armyDamageFrac);
      }
    }
  }

  // Cruise missile damages a random economy building of the target country
  if (missileType === "cruise" && state.economyBuildings?.[prov.ownerCountryIso3]) {
    const blds = state.economyBuildings[prov.ownerCountryIso3]!;
    const keys = Object.keys(blds) as Array<keyof typeof blds>;
    const eligible = keys.filter((k) => (blds[k] ?? 0) > 0);
    if (eligible.length > 0 && Math.random() < 0.4) {
      const k = eligible[Math.floor(Math.random() * eligible.length)]!;
      blds[k] = Math.max(0, (blds[k] ?? 0) - 1);
    }
  }

  // Nuclear: wasteland + economy collapse
  if (def.wasteland && def.wastelandTicks) {
    if (!state.wastelands) state.wastelands = {};
    (state.wastelands as Record<string, { ticksRemaining: number }>)[targetProvinceId] = {
      ticksRemaining: def.wastelandTicks,
    };
    // Destroy all armies in province
    if (state.armies) {
      for (const army of Object.values(state.armies)) {
        if (army.provinceId === targetProvinceId) {
          army.composition = {};
          army.morale = 0;
        }
      }
    }
    // Destroy arsenal in province
    if (state.arsenals?.[targetProvinceId]) {
      delete (state.arsenals as Record<string, number>)[targetProvinceId];
    }
    if (state.missileInventory?.[targetProvinceId]) {
      delete (state.missileInventory as Record<string, unknown>)[targetProvinceId];
    }
    // Clear occupation/liberation timers
    if (state.occupationTimers?.[targetProvinceId]) delete state.occupationTimers[targetProvinceId];
    if (state.liberationTimers?.[targetProvinceId]) delete state.liberationTimers[targetProvinceId];
  }

  // Record strike for animation
  if (!state.missileStrikes) state.missileStrikes = [];
  state.missileStrikes.push({
    id: `${countryIso3}_${targetProvinceId}_${state.tick}_${Date.now()}`,
    provinceId: targetProvinceId,
    byIso3: countryIso3,
    type: missileType,
    tick: state.tick,
    launchProvinceId,
  });
  if (state.missileStrikes.length > 30) state.missileStrikes.shift();

  return { ok: true, launchProvinceId };
}

// ── Arsenal building ──────────────────────────────────────────────────────────

/** Build or upgrade an arsenal in a province owned by countryIso3. */
export function buildArsenal(
  state: GameState,
  countryIso3: string,
  provinceId: string,
): { ok: boolean; reason?: string; cost?: number } {
  const prov = state.provinces[provinceId];
  if (!prov) return { ok: false, reason: "invalid_province" };
  if (prov.ownerCountryIso3 !== countryIso3) return { ok: false, reason: "not_owned" };

  const currentLevel = (state.arsenals as Record<string, number> | undefined)?.[provinceId] ?? 0;
  const cost = arsenalCostForLevel(currentLevel);
  const gold = state.treasury?.[countryIso3] ?? 0;
  if (gold < cost) return { ok: false, reason: "insufficient_gold" };

  if (!state.treasury) state.treasury = {};
  state.treasury[countryIso3] = gold - cost;
  if (!state.arsenals) state.arsenals = {};
  (state.arsenals as Record<string, number>)[provinceId] = currentLevel + 1;

  return { ok: true, cost };
}

// ── Missile production ────────────────────────────────────────────────────────

/** Queue a missile for production at an arsenal province. */
export function enqueueMissileProduction(
  state: GameState,
  countryIso3: string,
  provinceId: string,
  missileType: MissileTypeId,
): { ok: boolean; reason?: string } {
  const prov = state.provinces[provinceId];
  if (!prov || prov.ownerCountryIso3 !== countryIso3) return { ok: false, reason: "not_owned" };

  const arsenalLevel = (state.arsenals as Record<string, number> | undefined)?.[provinceId] ?? 0;
  if (arsenalLevel === 0) return { ok: false, reason: "no_arsenal" };

  // Require missile factory
  const missileFactoryLevel = ((state.militaryFactories as Record<string, Record<string, number>> | undefined)?.[countryIso3]?.missile_factory ?? 0);
  if (missileFactoryLevel === 0) return { ok: false, reason: "no_missile_factory" };

  if (!state.arsenalQueue) state.arsenalQueue = [];
  const queue = state.arsenalQueue as MissileProductionQueueItem[];
  const provQueue = queue.filter((q) => q.provinceId === provinceId);
  if (provQueue.length >= 5) return { ok: false, reason: "queue_full" };

  const def = MISSILE_DEFS[missileType];
  // Higher arsenal level = faster production (−15 % per level)
  const ticks = Math.round(def.productionTicks * Math.pow(0.85, arsenalLevel - 1));

  queue.push({ id: nextMissileId(), provinceId, missileType, ticksRemaining: ticks });
  return { ok: true };
}

/** Cancel a missile production item by id. */
export function cancelMissileProduction(
  state: GameState,
  _countryIso3: string,
  itemId: string,
): { ok: boolean } {
  if (!state.arsenalQueue) return { ok: false };
  const queue = state.arsenalQueue as MissileProductionQueueItem[];
  const idx = queue.findIndex((q) => q.id === itemId);
  if (idx === -1) return { ok: false };
  queue.splice(idx, 1);
  return { ok: true };
}

// ── Tick helpers ──────────────────────────────────────────────────────────────

/** Advance arsenal production queue by one tick. */
export function tickArsenals(state: GameState): void {
  if (!state.arsenalQueue) return;
  const queue = state.arsenalQueue as MissileProductionQueueItem[];
  if (queue.length === 0) return;

  const toRemove = new Set<string>();

  for (const item of queue) {
    item.ticksRemaining -= state.speed;
    if (item.ticksRemaining > 0) continue;
    toRemove.add(item.id);

    const prov = state.provinces[item.provinceId];
    if (!prov) continue; // Province gone

    if (!state.missileInventory) state.missileInventory = {};
    const inv = state.missileInventory as Record<string, Partial<Record<MissileTypeId, number>>>;
    if (!inv[item.provinceId]) inv[item.provinceId] = {};
    inv[item.provinceId]![item.missileType] =
      (inv[item.provinceId]![item.missileType] ?? 0) + 1;
  }

  if (toRemove.size > 0) {
    state.arsenalQueue = queue.filter((q) => !toRemove.has(q.id));
  }
}

/** Tick down wasteland timers. */
export function tickWastelands(state: GameState): void {
  if (!state.wastelands) return;
  const wl = state.wastelands as Record<string, { ticksRemaining: number }>;
  for (const pid of Object.keys(wl)) {
    wl[pid]!.ticksRemaining -= state.speed;
    if (wl[pid]!.ticksRemaining <= 0) delete wl[pid];
  }
}
