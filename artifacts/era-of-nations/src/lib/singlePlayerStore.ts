/**
 * Single-player game store — with 3 performance optimizations applied:
 *
 * Optimization 3 — Web Worker:
 *   tickState() runs in a dedicated Web Worker thread so the main thread is
 *   never blocked during AI/economy computation. The worker receives a
 *   structured clone of the game state, ticks it, and posts the result back.
 *
 * Optimization 4 — Tick-Rate Throttling:
 *   `tickDurationMs` is exposed in the store and scales inversely with game speed
 *   (1000ms at speed 1, 200ms at speed 5). GameMapTickDriver reads this to shrink
 *   the interpolation window at high speeds, making army animations respond 5×
 *   faster while the 1 Hz simulation rate stays unchanged.
 */

import { create } from "zustand";
import {
  createInitialState,
  tickState,
  attackProvince,
  declareWar,
  grantBorderPass,
  requestBorderPassFromAI,
  setSpeed,
  setPaused,
  setCountryName,
  setCountryFlag,
  spendTreasury,
  recruitUnits,
  enqueueFactory,
  enqueueEconomyBuilding,
  enqueueResearchBuilding,
  armyEffectiveSpeed,
  isNavalArmy,
  isSeaZone,
  navalFuelCostPerStep,
  buildOilWell,
  tradeOil,
  proposeTradeOffer,
  acceptTradeOffer,
  rejectTradeOffer,
  counterTradeOffer,
  proposeMilitaryTradeOffer,
  counterMilitaryTradeOffer,
  launchMissile,
  buildArsenal,
  buildPortAtProvince,
  portCostForLevel,
  enqueueMissileProduction,
  cancelMissileProduction,
  postMilitaryListing,
  cancelMilitaryListing,
  buyMilitaryListing,
  proposeAllianceToAI,
  breakAllianceBetween,
  callAllyToWar,
  acceptAllyCall,
  rejectAllyCall,
  markNotificationsRead,
  areAllied,
  getCountryAllies,
  respondToAllianceOffer,
  proposeForeignFactory,
  acceptForeignFactoryProposal,
  rejectForeignFactoryProposal,
  type ArmyState,
  type TradeOffer,
  type MilitaryMarketItemType,
  moveArmy,
  holdArmy,
  retreatArmy,
  orderArmyAttack,
  recruitCommander,
  assignCommander,
  splitArmy,
  mergeArmies,
  unloadArmy,
  peaceOffer,
  setArmyFormation,
  type GameState,
  type UnitTypeId,
  type FactoryType,
  type EconomyBuildingType,
  type ResearchBuildingType,
  type NewGameOptions,
  type MissileTypeId,
  type GovernmentTypeId,
  changeGovernmentType,
  changeReligion,
  type ReligionInfo,
} from "@workspace/game-engine";

export interface SaveSlot {
  id: string;
  name: string;
  savedAt: string;
  playerCountryIso3: string;
  gameDayOffset: number;
  state: GameState;
}

const SAVES_KEY = "eon-saves";
const MAX_SAVES  = 5;

export function getSaves(): SaveSlot[] {
  try {
    return JSON.parse(localStorage.getItem(SAVES_KEY) ?? "[]") as SaveSlot[];
  } catch { return []; }
}

function persistSave(save: SaveSlot): void {
  const saves = getSaves();
  const updated = [save, ...saves.filter((s) => s.id !== save.id)].slice(0, MAX_SAVES);
  localStorage.setItem(SAVES_KEY, JSON.stringify(updated));
}

function deleteSaveById(id: string): void {
  const saves = getSaves().filter((s) => s.id !== id);
  localStorage.setItem(SAVES_KEY, JSON.stringify(saves));
}

/**
 * The game engine mutates deeply-nested state (armies, provinces, ...) in place
 * for performance. A plain `{ ...state }` only changes the *top-level* object
 * identity — nested collections like `state.armies` keep their old reference,
 * so React `useMemo`s keyed on `armies` (army map positions/paths in GameMap)
 * never recompute after mount. Always refresh nested collection references too
 * whenever we push a new state snapshot into the store.
 */
function refreshState(state: GameState): GameState {
  return {
    ...state,
    provinces: { ...state.provinces },
    armies: { ...(state.armies ?? {}) },
    commanders: state.commanders ? { ...state.commanders } : state.commanders,
    militaryFactories: state.militaryFactories ? { ...state.militaryFactories } : state.militaryFactories,
    factoryQueue: state.factoryQueue ? [...state.factoryQueue] : state.factoryQueue,
    economyBuildings: state.economyBuildings ? { ...state.economyBuildings } : state.economyBuildings,
    researchBuildings: state.researchBuildings ? { ...state.researchBuildings } : state.researchBuildings,
    buildingQueue: state.buildingQueue ? [...state.buildingQueue] : state.buildingQueue,
    researchPoints: state.researchPoints ? { ...state.researchPoints } : state.researchPoints,
    occupiedProvinces: state.occupiedProvinces ? { ...state.occupiedProvinces } : state.occupiedProvinces,
    occupationTimers: state.occupationTimers ? { ...state.occupationTimers } : state.occupationTimers,
    liberationTimers: state.liberationTimers ? { ...state.liberationTimers } : state.liberationTimers,
    warScores: state.warScores ? { ...state.warScores } : state.warScores,
    oilWells: state.oilWells ? { ...state.oilWells } : state.oilWells,
    oil: state.oil ? { ...state.oil } : state.oil,
    gameDays: state.gameDays,
    tradeOffers: state.tradeOffers ? [...state.tradeOffers] : state.tradeOffers,
  };
}

export type { TradeOffer };

/** Error codes returned by attack(). Components translate these using their language context. */
export type AttackErrorCode = "no_source" | "no_target" | `no_war:${string}`;

/**
 * Optimization 4: tick duration scales with game speed.
 * GameMapTickDriver uses this to tighten the interpolation window at higher speeds,
 * making army position animation respond up to 5× faster.
 */
function getTickDurationMs(speed: number): number {
  return Math.round(1000 / Math.max(1, Math.min(5, speed)));
}

interface SinglePlayerStore {
  playerCountryIso3: string | null;
  state: GameState | null;
  selectedSourceProvinceId: string | null;
  /** ID of the army token the player has clicked (for map move orders). */
  selectedArmyId: string | null;
  /** Days elapsed since game start (1 Jan 2026). */
  gameDayOffset: number;
  /** Hex color chosen by the player for their country on the map. */
  playerColor: string | null;
  /**
   * Optimization 4: how long (ms) one simulation tick window lasts.
   * Starts at 1000ms (speed 1) and shrinks to 200ms (speed 5).
   * Read by GameMapTickDriver to determine the tickProgress interpolation window.
   */
  tickDurationMs: number;
  start: (countryIso3: string, options?: NewGameOptions) => void;
  selectSource: (provinceId: string) => void;
  selectArmy: (armyId: string | null) => void;
  /** IDs of armies selected via the map's Q + drag box-select (multi-move). */
  selectedArmyIds: string[];
  setSelectedArmyIds: (armyIds: string[]) => void;
  attack: (targetProvinceId: string) => { ok: boolean; error?: AttackErrorCode };
  /** Formally declare war on a country — required before attacking. */
  declareWarOn: (targetIso3: string) => void;
  /** Grant a bilateral border pass — allows armies to cross each other's territory freely. */
  grantBorderPassTo: (targetIso3: string) => void;
  /**
   * Request a border pass from an AI-controlled country.
   * The AI decides based on current relations. Returns true if granted.
   */
  requestBorderPassFrom: (targetIso3: string) => boolean;
  clearSelection: () => void;
  setSpeed: (speed: number) => void;
  togglePaused: () => void;
  save: (slotName?: string, overwriteId?: string) => SaveSlot | null;
  loadFromSlot: (save: SaveSlot) => void;
  deleteSave: (id: string) => void;
  setPlayerColor: (color: string) => void;
  renameCountry: (name: string) => void;
  setCountryFlagOverride: (flagId: string | null) => void;
  /** Recruit `count` of `unitType` into the garrison at `provinceId`, deducting treasury on success. */
  recruit: (provinceId: string, unitType: UnitTypeId, count: number) => { ok: boolean; reason?: string; armyId?: string };
  /** Queue construction of the next level of a military factory, deducting treasury on success. */
  buildFactory: (factoryType: FactoryType) => { ok: boolean; reason?: string };
  /** Queue construction of the next level of an economy building. */
  buildEconomyBuilding: (buildingType: EconomyBuildingType) => { ok: boolean; reason?: string };
  /** Queue construction of the next level of a research building. */
  buildResearchBuilding: (buildingType: ResearchBuildingType) => { ok: boolean; reason?: string };
  moveArmyOrder: (armyId: string, targetProvinceId: string, navPos?: [number, number]) => { ok: boolean; reason?: string };
  holdArmyOrder: (armyId: string) => void;
  retreatArmyOrder: (armyId: string, toProvinceId: string) => void;
  attackArmyOrder: (armyId: string, targetProvinceId: string) => { ok: boolean; reason?: string };
  splitArmyAction: (armyId: string, fraction: number) => { ok: boolean; newArmyId?: string; reason?: string };
  mergeArmiesAction: (armyId1: string, armyId2: string) => { ok: boolean; reason?: string };
  unloadArmyAction: (armyId: string) => { ok: boolean; reason?: string };
  recruitNewCommander: (name: string) => void;
  assignCommanderToArmy: (commanderId: string, armyId: string | null) => void;
  setFormationAction: (armyId: string, formation: import("@workspace/game-engine").ArmyFormation) => { ok: boolean; reason?: string };
  /** Submit a peace offer — transfer demanded provinces and end the war if score allows. */
  submitPeaceOffer: (targetIso3: string, demandedProvinceIds: string[]) => { ok: boolean; reason?: string };
  /** Build an oil well on a specific owned oil province (instant, province-level). */
  buildOilWellAction: (provinceId: string) => { ok: boolean; reason?: string };
  /** Launch a missile at a target province from the specified source arsenal. Requires inventory. */
  launchMissileAction: (targetProvinceId: string, missileType: MissileTypeId, fromProvinceId?: string) => { ok: boolean; reason?: string; launchProvinceId?: string };
  /** Build or upgrade an Arsenal (missile silo) in a province. */
  buildArsenalAction: (provinceId: string) => { ok: boolean; reason?: string };
  buildPortAction: (provinceId: string) => { ok: boolean; reason?: string };
  /** Queue production of a missile at a specific arsenal province. */
  enqueueMissileProductionAction: (provinceId: string, missileType: MissileTypeId) => { ok: boolean; reason?: string };
  /** Cancel a queued missile production item by id. */
  cancelMissileProductionAction: (itemId: string) => { ok: boolean };
  /** Execute an immediate oil-for-gold bilateral trade with a foreign country. */
  tradeOilAction: (targetIso3: string, sellsOil: number, receivesGold: number, buysOil: number, paysGold: number) => { ok: boolean; reason?: string };
  /** Propose a pending trade offer that the other side must accept/reject. */
  proposeTradeOfferAction: (targetIso3: string, sellOil: number, goldReceived: number, buyOil: number, goldPaid: number) => string;
  /** Accept an incoming trade offer, executing the transfer. */
  acceptTradeOfferAction: (offerId: string) => { ok: boolean; reason?: string };
  /** Reject a pending trade offer. */
  rejectTradeOfferAction: (offerId: string) => void;
  /** Reject the original offer and create a counter-offer (toIso3 is taken from original.fromIso3). Returns new offer id. */
  counterTradeOfferAction: (originalOfferId: string, sellOil: number, goldReceived: number, buyOil: number, goldPaid: number) => string;
  proposeMilitaryTradeOfferAction: (targetIso3: string, itemType: MilitaryMarketItemType, quantity: number, pricePerUnit: number, direction: "buy" | "sell") => string;
  counterMilitaryTradeOfferAction: (originalOfferId: string, itemType: MilitaryMarketItemType, quantity: number, pricePerUnit: number) => string;
  /** Post a military equipment listing on the global market. */
  postMilitaryListingAction: (itemType: MilitaryMarketItemType, quantity: number, pricePerUnit: number) => { ok: boolean; reason?: string };
  /** Cancel your own listing and get items back. */
  cancelMilitaryListingAction: (listingId: string) => { ok: boolean; reason?: string };
  /** Buy from a market listing. */
  buyMilitaryListingAction: (listingId: string, quantity: number) => { ok: boolean; reason?: string };
  /** Propose an alliance to an AI country. */
  proposeAlliance: (targetIso3: string) => { accepted: boolean; pending?: boolean; reason?: string };
  /** Break an existing alliance with a country. */
  breakAllianceWith: (targetIso3: string) => void;
  /** Call an ally into a war against a specific enemy. */
  callAllyToWarAction: (allyIso3: string, enemyIso3: string) => { ok: boolean; reason?: string };
  /** Mark game notifications as read. */
  markNotificationsReadAction: (ids: string[]) => void;
  /** Accept an incoming alliance offer (from allianceOffers list). */
  acceptAllianceOfferAction: (offerId: string) => void;
  /** Reject an incoming alliance offer. */
  rejectAllianceOfferAction: (offerId: string) => void;
  /** Accept an ally's call to war — joins the war. */
  acceptAllyCallAction: (allyIso3: string, enemyIso3: string) => { ok: boolean; reason?: string };
  /** Reject an ally's call to war — small relation penalty. */
  rejectAllyCallAction: (allyIso3: string) => void;
  /** Change the player country's government type. Costs treasury. Subject to cooldown. */
  changeGovernmentTypeAction: (newType: import("@workspace/game-engine").GovernmentTypeId) => { ok: boolean; reason?: string };
  /** Change the player country's state religion. Costs treasury. Subject to cooldown. */
  changeReligionAction: (newReligion: import("@workspace/game-engine").ReligionInfo) => { ok: boolean; reason?: string };
  /** Propose to build a military factory in another country's territory. */
  proposeForeignFactoryAction: (targetIso3: string, factoryType: FactoryType) => { ok: boolean; reason?: string; proposalId?: string };
  /** Accept an incoming foreign factory proposal (host player). */
  acceptForeignFactoryProposalAction: (proposalId: string) => { ok: boolean; reason?: string };
  /** Reject an incoming foreign factory proposal (host player). */
  rejectForeignFactoryProposalAction: (proposalId: string) => void;
  /** Accept an AI military trade offer addressed to the player (buy the items). */
  acceptMilitaryTradeOfferAction: (offerId: string) => { ok: boolean; reason?: string };
  /** Reject an AI military trade offer (no transfer). */
  rejectMilitaryTradeOfferAction: (offerId: string) => void;
}

// ── Optimization 5: synchronous tick-baseline refs ────────────────────────────
// Updated in the worker onmessage handler BEFORE workerSet() is called, so the
// canvas RAF loop has the correct interpolation anchor from the very first frame
// after a tick — without waiting for React to commit the new state and run
// useEffect. Exported so Game.tsx can hand them directly to GameMapTickDriver.
//
// Why module-level (not React refs): the worker onmessage handler lives outside
// any component scope. A plain { current } object satisfies React.RefObject<T>
// interface in TypeScript while being accessible from both the store module and
// the component tree.
export const spLastTickAtRef: { current: number } = { current: performance.now() };
export const spArmiesRef: { current: Record<string, ArmyState> | null } = { current: null };

/**
 * Wall-clock departure records for single-player armies — same shape as the
 * multiplayer clientArmyDeparturesRef. Set synchronously in the worker
 * onmessage handler before workerSet() triggers a React commit, so the canvas
 * RAF loop immediately switches to command-driven (wall-clock) animation for
 * any army that started a new province step this tick. This eliminates the
 * province-transition snap-back entirely without relying on React timing.
 */
export const spDeparturesRef: {
  current: Map<string, { stepStartWallTime: number; stepDurationMs: number }>;
} = { current: new Map() };

/** Update departure records for armies that started a new step this tick. */
function syncDepartures(
  prevArmies: Record<string, ArmyState> | null | undefined,
  nextArmies: Record<string, ArmyState> | null | undefined,
  tickDurationMs: number,
): void {
  if (!nextArmies) { spDeparturesRef.current.clear(); return; }
  const now = Date.now();
  for (const [id, army] of Object.entries(nextArmies)) {
    // Track both move and retreat — retreat armies move via tickMilitary (not
    // advanceArmyMovement) so they also need departure records for smooth animation.
    if (army.order.type !== "move" && army.order.type !== "retreat") {
      spDeparturesRef.current.delete(id);
      continue;
    }
    const prev = prevArmies?.[id];
    // New step whenever the army crossed into a different province.
    // For move orders also detect path[0] change (next target shift).
    let isNewStep = !prev || prev.provinceId !== army.provinceId;
    if (!isNewStep && army.order.type === "move") {
      const prevPath0 = prev?.order.type === "move" ? prev.order.path[0] : undefined;
      const nextPath0 = army.order.path[0];
      isNewStep = prev?.order.type !== "move" || prevPath0 !== nextPath0;
    }
    if (isNewStep) {
      const speed = armyEffectiveSpeed(army);
      // Retreat moves one province per tickMilitary tick regardless of unit speed.
      // Move orders advance armyEffectiveSpeed provinces per tick, so one crossing
      // = tickDurationMs / armyEffectiveSpeed.
      const stepDurationMs = army.order.type === "retreat"
        ? tickDurationMs
        : (speed > 0 ? tickDurationMs / speed : tickDurationMs);
      spDeparturesRef.current.set(id, { stepStartWallTime: now, stepDurationMs });
    }
  }
  // Remove entries for armies that no longer exist
  for (const id of spDeparturesRef.current.keys()) {
    if (!nextArmies[id]) spDeparturesRef.current.delete(id);
  }
}

// ── Optimization 3: Web Worker lifecycle management ───────────────────────────
// The worker is created once and reused for the lifetime of the game.
// We keep a reference to the Zustand set/get so the worker's onmessage handler
// can update the store when a tick result arrives.

let gameWorker: Worker | null = null;
let tickPending = false; // prevent overlapping ticks if a tick takes longer than the interval
let workerSet: ((partial: Partial<SinglePlayerStore>) => void) | null = null;
let workerGet: (() => SinglePlayerStore) | null = null;

/**
 * Buffer of player-issued army orders that arrived AFTER the most recent tick
 * was dispatched to the worker. When the worker result lands it overwrites the
 * entire army map with the tick's outcome, which would silently discard any
 * orders the player gave while the tick was in-flight. We re-apply these
 * buffered orders on top of the worker result so that simultaneous
 * multi-army move commands are never lost.
 *
 * Lifecycle:
 *   1. Cleared right before a tick is dispatched.
 *   2. Populated whenever a player issues any army order.
 *   3. Re-applied when the worker result arrives, then left until the next dispatch.
 */
const pendingPlayerOrders: Record<string, import("@workspace/game-engine").ArmyOrder> = {};

function ensureWorker(
  get: () => SinglePlayerStore,
  set: (partial: Partial<SinglePlayerStore>) => void,
): Worker {
  workerSet = set;
  workerGet = get;

  if (!gameWorker) {
    // Vite bundles the worker as a separate chunk. The game-engine (provinces.json,
    // military defs, BFS pathfinder) is compiled into the worker bundle so it
    // runs entirely off the main thread.
    gameWorker = new Worker(
      new URL("../workers/gameEngine.worker.ts", import.meta.url),
      { type: "module" },
    );

    gameWorker.onmessage = (e: MessageEvent<{ type: string; state: GameState; dayAdvance: number }>) => {
      tickPending = false;
      if (e.data.type !== "tick_result" || !workerSet || !workerGet) return;
      const { state, dayAdvance } = e.data;

      // Restore user-intent fields that may have changed while the tick was
      // in-flight inside the worker. The worker received a snapshot from before
      // any user action (pause, speed change, diplomacy) that happened during
      // its computation window. Overwrite only the fields that the player can
      // touch between dispatch and response:
      //   • speed  — normalised to 1 before sending; restore the real value.
      //   • paused — user may have pressed pause; restoring prevents the worker
      //              result from silently un-pausing the game.
      const currentState = workerGet().state;
      const realSpeed  = currentState?.speed  ?? state.speed;
      const realPaused = currentState?.paused ?? state.paused;

      // If the game is currently paused do NOT advance the day counter — the
      // in-flight tick was dispatched just before the pause was applied.
      const advanceDays = realPaused ? 0 : dayAdvance;

      // Re-apply any army orders the player issued while the tick was in-flight.
      // The worker received a snapshot from before those orders, so its result
      // would otherwise silently discard them (e.g. simultaneous multi-army
      // move commands given at speeds 2-5x).
      if (state.armies && Object.keys(pendingPlayerOrders).length > 0) {
        // The worker's returned state is a stale clone — its navPos values
        // pre-date any player-issued repositioning. Restore navPos from the
        // current (main-thread) state for any army whose order we re-apply.
        const currentArmies = workerGet().state?.armies;
        for (const [armyId, order] of Object.entries(pendingPlayerOrders)) {
          if (state.armies[armyId]) {
            (state.armies[armyId] as { order: typeof order }).order = order;
            // Restore navPos from the main-thread state so ocean repositioning
            // within the same sea zone is not overwritten by the stale clone.
            const currentArmy = currentArmies?.[armyId];
            if (currentArmy) {
              (state.armies[armyId] as ArmyState).navPos = currentArmy.navPos;
            }
          }
        }
      }

      // Optimization 5: update interpolation refs synchronously — BEFORE
      // workerSet() triggers a React commit. This ensures the canvas RAF loop
      // starts the new interpolation window from time=0 on the very first frame
      // after the tick, eliminating the stutter caused by the old
      // useEffect([gameDayOffset]) approach (which ran ~8–20 ms too late).
      const prevArmies = workerGet().state?.armies;
      spLastTickAtRef.current = performance.now();
      spArmiesRef.current = state.armies ?? null;
      // Build wall-clock departure records for armies that started a new step.
      // Uses tickDurationMs from the store (already updated for current speed).
      syncDepartures(prevArmies, state.armies, workerGet().tickDurationMs);

      workerSet({
        state: refreshState({ ...state, speed: realSpeed, paused: realPaused }),
        gameDayOffset: workerGet().gameDayOffset + advanceDays,
      });
    };

    gameWorker.onerror = (err) => {
      console.error("[GameEngine Worker] Error:", err);
      tickPending = false;
      // Graceful degradation: fall back to synchronous tick on worker error
      gameWorker = null;
    };
  }

  return gameWorker;
}

/**
 * Dispatch a tick to the worker (or fall back to synchronous if the worker
 * isn't available yet).
 */
function dispatchTick(
  state: GameState,
  dayAdvance: number,
  get: () => SinglePlayerStore,
  set: (partial: Partial<SinglePlayerStore>) => void,
): void {
  if (tickPending) return; // still processing the previous tick — skip this interval

  const worker = ensureWorker(get, set);
  tickPending = true;

  try {
    // postMessage performs a structured clone (deep copy) of the state —
    // the worker gets its own isolated copy so mutations are thread-safe.
    //
    // We normalise `speed` to 1 before sending. The tick loop now fires
    // `speed` times per second (every 1000/speed ms), so per-tick economy/
    // population multipliers should be ×1 — otherwise cumulative effect
    // per second would be speed² instead of speed. The real speed is
    // restored in the onmessage handler after the worker returns.
    //
    // Clear the pending-orders buffer right before dispatch so only orders
    // that arrive DURING this tick's computation window are re-applied.
    Object.keys(pendingPlayerOrders).forEach((k) => delete pendingPlayerOrders[k]);
    const normalizedState = state.speed === 1 ? state : { ...state, speed: 1 };
    worker.postMessage({ type: "tick", state: normalizedState, dayAdvance });
  } catch (cloneError) {
    // Fallback for any non-cloneable values (shouldn't happen with plain JSON state)
    console.warn("[GameEngine Worker] postMessage failed, falling back to sync tick:", cloneError);
    tickPending = false;
    const normalizedState = state.speed === 1 ? state : { ...state, speed: 1 };
    tickState(normalizedState);
    // Optimization 5: sync fallback — update refs before set() triggers React.
    const prevArmiesSync = get().state?.armies;
    spLastTickAtRef.current = performance.now();
    spArmiesRef.current = normalizedState.armies ?? null;
    syncDepartures(prevArmiesSync, normalizedState.armies, get().tickDurationMs);
    set({ state: refreshState({ ...normalizedState, speed: state.speed }), gameDayOffset: get().gameDayOffset + dayAdvance });
  }
}

// ── Optimization 4: Tick-Rate Throttling ─────────────────────────────────────
// The simulation still runs at 1 Hz (one full tick per 1000ms) to preserve
// game balance. But `tickDurationMs` exposed in the store tells GameMapTickDriver
// how wide the interpolation window is — at speed 5, it's 200ms, making army
// animations 5× more responsive without changing simulation frequency.

let interval: ReturnType<typeof setInterval> | null = null;

/**
 * Restart the tick loop at a rate of `speed` ticks/second.
 *
 * Previously the loop ran at a fixed 1 Hz and advanced `speed` days per
 * tick, making the date counter jump by 2–5 days every second at higher
 * speeds. Now we fire the interval `speed` times per second (every
 * 1000/speed ms) and always advance exactly 1 day per tick. The total
 * days-per-second is unchanged, but each individual step is 1 day, so
 * the date display scrolls smoothly at every speed setting.
 *
 * Economy / population balance: the worker receives a state copy with
 * `speed` overridden to 1 so per-tick multipliers (e.g. `* state.speed`)
 * stay at ×1. Because we're calling tickState `speed` times per second,
 * the cumulative per-second effect is still ×speed — identical to before.
 */
function startTickLoop(
  get: () => SinglePlayerStore,
  set: (partial: Partial<SinglePlayerStore>) => void,
): void {
  if (interval) clearInterval(interval);
  const speed = Math.max(1, Math.min(5, get().state?.speed ?? 1));
  const intervalMs = Math.round(1000 / speed); // 1000ms at ×1, 200ms at ×5
  interval = setInterval(() => {
    const current = get().state;
    if (!current || current.paused) return;
    // Always advance exactly 1 day per tick; speed comes from tick frequency.
    dispatchTick(current, 1, get, set);
  }, intervalMs);
}

export const useSinglePlayerStore = create<SinglePlayerStore>((set, get) => ({
  playerCountryIso3: null,
  state: null,
  selectedSourceProvinceId: null,
  selectedArmyId: null,
  selectedArmyIds: [],
  gameDayOffset: 0,
  playerColor: null,
  tickDurationMs: 1000, // Optimization 4: updated when speed changes

  setPlayerColor: (color: string) => set({ playerColor: color }),

  renameCountry: (name: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return;
    setCountryName(state, playerCountryIso3, name);
    set({ state: refreshState(state) });
  },

  setCountryFlagOverride: (flagId: string | null) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return;
    setCountryFlag(state, playerCountryIso3, flagId);
    set({ state: refreshState(state) });
  },

  start: (countryIso3: string, options?: NewGameOptions) => {
    // Terminate the old worker so the new game always gets a fresh worker
    // bundle. This is critical after hot-module-reloads that update the
    // game-engine (e.g. provinces.json neighbor changes): without this,
    // the old worker keeps its stale module-level caches (getLandAdjacency,
    // pathCache) and the new game inherits the old (broken) province graph.
    if (gameWorker) {
      gameWorker.terminate();
      gameWorker = null;
      tickPending = false;
    }
    // Clear any buffered orders from the previous game session.
    Object.keys(pendingPlayerOrders).forEach((k) => delete pendingPlayerOrders[k]);

    const state = createInitialState({ [countryIso3]: "local-player" }, options);
    set({
      playerCountryIso3: countryIso3,
      state,
      selectedSourceProvinceId: null,
      gameDayOffset: 0,
      selectedArmyId: null,
      selectedArmyIds: [],
      tickDurationMs: getTickDurationMs(state.speed),
    });
    startTickLoop(get, set);
  },

  selectArmy: (armyId: string | null) => set({ selectedArmyId: armyId, selectedArmyIds: [] }),
  setSelectedArmyIds: (armyIds: string[]) => set({ selectedArmyIds: armyIds, selectedArmyId: null }),

  selectSource: (provinceId: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return;
    const prov = state.provinces[provinceId];
    if (prov?.ownerCountryIso3 !== playerCountryIso3) return;
    set({ selectedSourceProvinceId: provinceId });
  },

  attack: (targetProvinceId: string) => {
    const { state, playerCountryIso3, selectedSourceProvinceId } = get();
    if (!state || !playerCountryIso3 || !selectedSourceProvinceId) {
      return { ok: false, error: "no_source" as const };
    }
    const targetProv = state.provinces[targetProvinceId];
    if (!targetProv) return { ok: false, error: "no_target" as const };
    const targetIso3 = targetProv.ownerCountryIso3;
    if (!(state.atWarWith ?? []).includes(targetIso3)) {
      return { ok: false, error: `no_war:${targetIso3}` as const };
    }
    const result = attackProvince(state, playerCountryIso3, selectedSourceProvinceId, targetProvinceId);
    if (result.ok) {
      set({ state: refreshState(state), selectedSourceProvinceId: null });
      return { ok: true };
    }
    return { ok: false, error: "no_target" as const };
  },

  recruit: (provinceId: string, unitType: UnitTypeId, count: number) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = recruitUnits(state, playerCountryIso3, provinceId, unitType, count);
    if (!result.ok) return { ok: false, reason: result.reason };
    if (!spendTreasury(state, playerCountryIso3, result.cost ?? 0)) {
      const army = state.armies?.[result.armyId];
      if (army) {
        army.composition[unitType] = Math.max(0, (army.composition[unitType] ?? 0) - count);
        if (army.composition[unitType] === 0) delete army.composition[unitType];
      }
      return { ok: false, reason: "Yetersiz hazine" };
    }
    set({ state: refreshState(state) });
    return { ok: true, armyId: result.armyId };
  },

  buildFactory: (factoryType: FactoryType) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = enqueueFactory(state, playerCountryIso3, factoryType);
    if (!result.ok) return { ok: false, reason: result.reason };
    if (!spendTreasury(state, playerCountryIso3, result.cost)) {
      const queue = state.factoryQueue ?? [];
      for (let i = queue.length - 1; i >= 0; i--) {
        if (queue[i]!.countryIso3 === playerCountryIso3 && queue[i]!.factoryType === factoryType) {
          queue.splice(i, 1);
          break;
        }
      }
      return { ok: false, reason: "Yetersiz hazine" };
    }
    set({ state: refreshState(state) });
    return { ok: true };
  },

  buildEconomyBuilding: (buildingType: EconomyBuildingType) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = enqueueEconomyBuilding(state, playerCountryIso3, buildingType);
    if (!result.ok) return { ok: false, reason: result.reason };
    if (!spendTreasury(state, playerCountryIso3, result.cost)) {
      // Roll back the queue item we just added
      const queue = state.buildingQueue ?? [];
      for (let i = queue.length - 1; i >= 0; i--) {
        if (queue[i]!.countryIso3 === playerCountryIso3 && queue[i]!.buildingType === buildingType) {
          queue.splice(i, 1);
          break;
        }
      }
      return { ok: false, reason: "Yetersiz hazine" };
    }
    set({ state: refreshState(state) });
    return { ok: true };
  },

  buildResearchBuilding: (buildingType: ResearchBuildingType) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = enqueueResearchBuilding(state, playerCountryIso3, buildingType);
    if (!result.ok) return { ok: false, reason: result.reason };
    if (!spendTreasury(state, playerCountryIso3, result.cost)) {
      const queue = state.buildingQueue ?? [];
      for (let i = queue.length - 1; i >= 0; i--) {
        if (queue[i]!.countryIso3 === playerCountryIso3 && queue[i]!.buildingType === buildingType) {
          queue.splice(i, 1);
          break;
        }
      }
      return { ok: false, reason: "Yetersiz hazine" };
    }
    set({ state: refreshState(state) });
    return { ok: true };
  },

  moveArmyOrder: (armyId: string, targetProvinceId: string, navPos?: [number, number]) => {
    const { state, playerCountryIso3 } = get();
    if (!state) return { ok: false, reason: "Oyun başlamadı" };
    const army = state.armies?.[armyId];
    if (!army || army.countryIso3 !== playerCountryIso3) return { ok: false, reason: "Bu ordu size ait değil" };

    // Deniz ordusu ise petrol kontrolü: bir adım için yeterli petrol yok mu?
    if (isNavalArmy(army) && isSeaZone(army.provinceId)) {
      const oilCost = navalFuelCostPerStep(army);
      const currentOil = state.oil?.[playerCountryIso3] ?? 0;
      if (oilCost > 0 && currentOil < oilCost) {
        return { ok: false, reason: `Yakıt yetersiz! Gerekli: ${oilCost.toFixed(1)} varil, Mevcut: ${currentOil.toFixed(1)} varil` };
      }
    }

    const result = moveArmy(state, armyId, targetProvinceId, navPos);
    if (result.ok) {
      // Buffer the order so it survives the next in-flight worker tick result.
      const army = state.armies?.[armyId];
      if (army) {
        pendingPlayerOrders[armyId] = { ...army.order } as import("@workspace/game-engine").ArmyOrder;
        // Immediately refresh the departure record so GameMap recaptures the
        // army's current VISUAL position (from armyDisplayRef) as the new
        // animation origin on the very next rAF frame.
        //
        // Without this, the old depOrigin (captured at the START of the current
        // province step, typically the province centroid) is reused together with
        // the updated liveStep (≈ 0.7) and the new target direction — producing a
        // snap to a completely different position (teleportation).
        //
        // By setting a fresh stepStartWallTime ≈ now we force the origin capture
        // branch in drawDynamic:
        //   depOrigin.stepStartWallTime !== dep.stepStartWallTime  →  true
        //   prevDisplay = armyDisplayRef.current.get(id)           →  current pos P
        //   liveStep = (frameNow - perfStepStart) / stepDurationMs ≈ 0
        //   tx = P.x + (newTarget.x - P.x) * 0 = P.x             →  stays at P ✓
        if (army.order.type === "move") {
          const speed = armyEffectiveSpeed(army);
          const { tickDurationMs } = get();
          const stepDurationMs = speed > 0 ? tickDurationMs / speed : tickDurationMs;
          spDeparturesRef.current.set(armyId, { stepStartWallTime: Date.now(), stepDurationMs });
        }
      }
      set({ state: refreshState(state) });
    }
    return result;
  },

  holdArmyOrder: (armyId: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state) return;
    const army = state.armies?.[armyId];
    if (!army || army.countryIso3 !== playerCountryIso3) return;
    holdArmy(state, armyId);
    if (army) pendingPlayerOrders[armyId] = { ...army.order } as import("@workspace/game-engine").ArmyOrder;
    set({ state: refreshState(state) });
  },

  retreatArmyOrder: (armyId: string, toProvinceId: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state) return;
    const army = state.armies?.[armyId];
    if (!army || army.countryIso3 !== playerCountryIso3) return;
    retreatArmy(state, armyId, toProvinceId);
    if (army) pendingPlayerOrders[armyId] = { ...army.order } as import("@workspace/game-engine").ArmyOrder;
    set({ state: refreshState(state) });
  },

  attackArmyOrder: (armyId: string, targetProvinceId: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state) return { ok: false, reason: "Oyun başlamadı" };
    const army = state.armies?.[armyId];
    if (!army || army.countryIso3 !== playerCountryIso3) return { ok: false, reason: "Bu ordu size ait değil" };
    const result = orderArmyAttack(state, armyId, targetProvinceId);
    if (result.ok) {
      const army = state.armies?.[armyId];
      if (army) pendingPlayerOrders[armyId] = { ...army.order } as import("@workspace/game-engine").ArmyOrder;
      set({ state: refreshState(state) });
    }
    return result;
  },

  splitArmyAction: (armyId: string, fraction: number) => {
    const { state, playerCountryIso3 } = get();
    if (!state) return { ok: false, reason: "Oyun başlamadı" };
    const army = state.armies?.[armyId];
    if (!army || army.countryIso3 !== playerCountryIso3) return { ok: false, reason: "Bu ordu size ait değil" };
    const result = splitArmy(state, armyId, fraction);
    if (result.ok) set({ state: refreshState(state) });
    return result.ok ? { ok: true, newArmyId: result.newArmyId } : { ok: false, reason: (result as { ok: false; reason: string }).reason };
  },

  mergeArmiesAction: (armyId1: string, armyId2: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state) return { ok: false, reason: "Oyun başlamadı" };
    const army1 = state.armies?.[armyId1];
    const army2 = state.armies?.[armyId2];
    if (!army1 || army1.countryIso3 !== playerCountryIso3) return { ok: false, reason: "Bu ordu size ait değil" };
    if (!army2 || army2.countryIso3 !== playerCountryIso3) return { ok: false, reason: "Bu ordu size ait değil" };
    const result = mergeArmies(state, armyId1, armyId2);
    if (result.ok) set({ state: refreshState(state) });
    return result.ok ? { ok: true } : { ok: false, reason: (result as { ok: false; reason: string }).reason };
  },

  unloadArmyAction: (armyId: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state) return { ok: false, reason: "Oyun başlamadı" };
    const army = state.armies?.[armyId];
    if (!army || army.countryIso3 !== playerCountryIso3) return { ok: false, reason: "Bu ordu size ait değil" };
    const result = unloadArmy(state, armyId);
    if (result.ok) set({ state: refreshState(state) });
    return result.ok ? { ok: true } : { ok: false, reason: result.reason };
  },

  recruitNewCommander: (name: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return;
    recruitCommander(state, playerCountryIso3, name);
    set({ state: refreshState(state) });
  },

  assignCommanderToArmy: (commanderId: string, armyId: string | null) => {
    const { state } = get();
    if (!state) return;
    assignCommander(state, commanderId, armyId);
    set({ state: refreshState(state) });
  },

  setFormationAction: (armyId, formation) => {
    const { state } = get();
    if (!state) return { ok: false, reason: "Oyun başlamadı" };
    const result = setArmyFormation(state, armyId, formation);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  submitPeaceOffer: (targetIso3: string, demandedProvinceIds: string[]) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = peaceOffer(state, playerCountryIso3, targetIso3, demandedProvinceIds);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  buildOilWellAction: (provinceId: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = buildOilWell(state, playerCountryIso3, provinceId);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  launchMissileAction: (targetProvinceId: string, missileType: MissileTypeId, fromProvinceId?: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = launchMissile(state, playerCountryIso3, targetProvinceId, missileType, fromProvinceId);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  buildArsenalAction: (provinceId: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = buildArsenal(state, playerCountryIso3, provinceId);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  buildPortAction: (provinceId: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = buildPortAtProvince(state, playerCountryIso3, provinceId);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  enqueueMissileProductionAction: (provinceId: string, missileType: MissileTypeId) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = enqueueMissileProduction(state, playerCountryIso3, provinceId, missileType);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  cancelMissileProductionAction: (itemId: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false };
    const result = cancelMissileProduction(state, playerCountryIso3, itemId);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  tradeOilAction: (targetIso3: string, sellsOil: number, receivesGold: number, buysOil: number, paysGold: number) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = tradeOil(state, playerCountryIso3, targetIso3, sellsOil, receivesGold, buysOil, paysGold);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  proposeTradeOfferAction: (targetIso3, sellOil, goldReceived, buyOil, goldPaid) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return "";
    const id = proposeTradeOffer(state, playerCountryIso3, targetIso3, sellOil, goldReceived, buyOil, goldPaid);
    set({ state: refreshState(state) });
    return id;
  },

  acceptTradeOfferAction: (offerId) => {
    const { state } = get();
    if (!state) return { ok: false, reason: "Oyun başlamadı" };
    const result = acceptTradeOffer(state, offerId);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  rejectTradeOfferAction: (offerId) => {
    const { state } = get();
    if (!state) return;
    rejectTradeOffer(state, offerId);
    set({ state: refreshState(state) });
  },

  counterTradeOfferAction: (originalOfferId, sellOil, goldReceived, buyOil, goldPaid) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return "";
    const id = counterTradeOffer(state, originalOfferId, playerCountryIso3, sellOil, goldReceived, buyOil, goldPaid);
    set({ state: refreshState(state) });
    return id;
  },

  proposeMilitaryTradeOfferAction: (targetIso3, itemType, quantity, pricePerUnit, direction) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return "";
    const sellerIso3 = direction === "sell" ? playerCountryIso3 : targetIso3;
    const buyerIso3 = direction === "buy" ? playerCountryIso3 : targetIso3;
    const id = proposeMilitaryTradeOffer(
      state,
      playerCountryIso3,
      targetIso3,
      sellerIso3,
      buyerIso3,
      itemType,
      quantity,
      pricePerUnit,
    );
    if (id) set({ state: refreshState(state) });
    return id;
  },

  counterMilitaryTradeOfferAction: (originalOfferId, itemType, quantity, pricePerUnit) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return "";
    const id = counterMilitaryTradeOffer(state, originalOfferId, playerCountryIso3, itemType, quantity, pricePerUnit);
    if (id) set({ state: refreshState(state) });
    return id;
  },

  postMilitaryListingAction: (itemType, quantity, pricePerUnit) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = postMilitaryListing(state, playerCountryIso3, itemType, quantity, pricePerUnit);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  cancelMilitaryListingAction: (listingId) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = cancelMilitaryListing(state, playerCountryIso3, listingId);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  buyMilitaryListingAction: (listingId, quantity) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = buyMilitaryListing(state, playerCountryIso3, listingId, quantity);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  declareWarOn: (targetIso3: string) => {
    const { state } = get();
    if (!state) return;
    declareWar(state, targetIso3);
    set({ state: refreshState(state) });
  },

  grantBorderPassTo: (targetIso3: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return;
    grantBorderPass(state, playerCountryIso3, targetIso3);
    set({ state: refreshState(state) });
  },

  requestBorderPassFrom: (targetIso3: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return false;
    const granted = requestBorderPassFromAI(state, playerCountryIso3, targetIso3);
    if (!granted) {
      // Push a denied notification so it appears in the inbox
      state.gameNotifications = state.gameNotifications ?? [];
      state.gameNotifications.unshift({
        id: `notif_${state.tick}_border_pass_denied_${targetIso3}`,
        type: 'border_pass_denied',
        fromIso3: targetIso3,
        toIso3: playerCountryIso3,
        recipientIso3: playerCountryIso3,
        tick: state.tick,
        read: false,
      });
      if (state.gameNotifications.length > 50) state.gameNotifications.length = 50;
    }
    set({ state: refreshState(state) });
    return granted;
  },

  proposeAlliance: (targetIso3: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { accepted: false, reason: "no_game" };
    const result = proposeAllianceToAI(state, playerCountryIso3, targetIso3);
    set({ state: refreshState(state) });
    return result;
  },

  breakAllianceWith: (targetIso3: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return;
    breakAllianceBetween(state, playerCountryIso3, targetIso3);
    set({ state: refreshState(state) });
  },

  callAllyToWarAction: (allyIso3: string, enemyIso3: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "no_game" };
    const result = callAllyToWar(state, playerCountryIso3, allyIso3, enemyIso3);
    set({ state: refreshState(state) });
    return result;
  },

  markNotificationsReadAction: (ids: string[]) => {
    const { state } = get();
    if (!state) return;
    markNotificationsRead(state, ids);
    set({ state: refreshState(state) });
  },

  acceptAllianceOfferAction: (offerId: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return;
    respondToAllianceOffer(state, offerId, true, playerCountryIso3);
    set({ state: refreshState(state) });
  },

  rejectAllianceOfferAction: (offerId: string) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return;
    respondToAllianceOffer(state, offerId, false, playerCountryIso3);
    set({ state: refreshState(state) });
  },

  acceptAllyCallAction: (allyIso3: string, enemyIso3: string) => {
    const { state } = get();
    if (!state) return { ok: false, reason: 'no_game' };
    const result = acceptAllyCall(state, allyIso3, enemyIso3);
    set({ state: refreshState(state) });
    return result;
  },

  rejectAllyCallAction: (allyIso3: string) => {
    const { state } = get();
    if (!state) return;
    rejectAllyCall(state, allyIso3);
    set({ state: refreshState(state) });
  },

  changeGovernmentTypeAction: (newType: GovernmentTypeId) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "no_game" };
    const result = changeGovernmentType(state, playerCountryIso3, newType);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  changeReligionAction: (newReligion: ReligionInfo) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "no_game" };
    const result = changeReligion(state, playerCountryIso3, newReligion);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  proposeForeignFactoryAction: (targetIso3: string, factoryType: FactoryType) => {
    const { state, playerCountryIso3 } = get();
    if (!state || !playerCountryIso3) return { ok: false, reason: "Oyun başlamadı" };
    const result = proposeForeignFactory(state, playerCountryIso3, targetIso3, factoryType);
    if (result.ok) {
      set({ state: refreshState(state) });
      return { ok: true, proposalId: result.proposalId };
    }
    return { ok: false, reason: result.reason };
  },

  acceptForeignFactoryProposalAction: (proposalId: string) => {
    const { state } = get();
    if (!state) return { ok: false, reason: "Oyun başlamadı" };
    const result = acceptForeignFactoryProposal(state, proposalId);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  rejectForeignFactoryProposalAction: (proposalId: string) => {
    const { state } = get();
    if (!state) return;
    rejectForeignFactoryProposal(state, proposalId);
    set({ state: refreshState(state) });
  },

  acceptMilitaryTradeOfferAction: (offerId: string) => {
    const { state } = get();
    if (!state) return { ok: false, reason: "Oyun başlamadı" };
    const result = acceptTradeOffer(state, offerId);
    if (result.ok) set({ state: refreshState(state) });
    return result;
  },

  rejectMilitaryTradeOfferAction: (offerId: string) => {
    const { state } = get();
    if (!state) return;
    rejectTradeOffer(state, offerId);
    set({ state: refreshState(state) });
  },

  clearSelection: () => set({ selectedSourceProvinceId: null, selectedArmyIds: [] }),

  setSpeed: (speed: number) => {
    const { state } = get();
    if (!state) return;
    setSpeed(state, speed);
    // Optimization 4: update the interpolation window for GameMapTickDriver
    const tickDurationMs = getTickDurationMs(speed);
    set({ state: refreshState(state), tickDurationMs });
    // Restart loop so any interval timing changes take effect immediately
    startTickLoop(get, set);
  },

  togglePaused: () => {
    const { state } = get();
    if (!state) return;
    setPaused(state, !state.paused);
    set({ state: refreshState(state) });
  },

  save: (slotName?: string, overwriteId?: string) => {
    const { state, playerCountryIso3, gameDayOffset } = get();
    if (!state || !playerCountryIso3) return null;
    const existing = overwriteId ? getSaves().find((s) => s.id === overwriteId) : undefined;
    const slot: SaveSlot = {
      id: overwriteId ?? Date.now().toString(),
      name: slotName ?? existing?.name ?? new Date().toISOString().slice(0, 16).replace("T", " "),
      savedAt: new Date().toISOString(),
      playerCountryIso3,
      gameDayOffset,
      state: JSON.parse(JSON.stringify(state)) as GameState,
    };
    persistSave(slot);
    return slot;
  },

  loadFromSlot: (save: SaveSlot) => {
    const state = JSON.parse(JSON.stringify(save.state)) as GameState;
    set({
      playerCountryIso3: save.playerCountryIso3,
      state,
      selectedSourceProvinceId: null,
      gameDayOffset: save.gameDayOffset,
      tickDurationMs: getTickDurationMs(state.speed),
    });
    startTickLoop(get, set);
  },

  deleteSave: (id: string) => {
    deleteSaveById(id);
  },
}));

export function stopSinglePlayerLoop(): void {
  if (interval) { clearInterval(interval); interval = null; }
}
