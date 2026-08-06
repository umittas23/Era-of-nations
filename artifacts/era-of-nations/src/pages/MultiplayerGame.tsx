import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "wouter";
import { playSound } from "@/lib/soundEngine";
import type { GameState, ArmyState, UnitTypeId, FactoryType, EconomyBuildingType, ResearchBuildingType, TradeOffer, MissileTypeId, MilitaryMarketItemType } from "@workspace/game-engine";
import {
  PROVINCES_BY_ID,
  tickState,
  tickAIBatch,
  tickProvincePopulation,
  tickTreasury,
  tickOil,
  advanceArmyMovement,
  attackProvince,
  setSpeed as applySpeed,
  setPaused as applyPaused,
  setCountryName as applyCountryName,
  setCountryFlag as applyCountryFlag,
  declareWarForCountry,
  grantBorderPass,
  applyDiplomacyDelta,
  moveArmy,
  holdArmy,
  splitArmy,
  mergeArmies,
  unloadArmy,
  retreatArmy,
  orderArmyAttack,
  recruitUnits,
  enqueueFactory,
  enqueueEconomyBuilding,
  enqueueResearchBuilding,
  spendTreasury,
  recruitCommander,
  assignCommander,
  setArmyFormation,
  findDiplomacyAwarePath,
  normalizeArmyMoveOrder,
  findSeaPath,
  isNavalArmy,
  isTransportArmy,
  isSeaZone,
  SEA_ZONES_BY_ID,
  PROVINCE_SEA_ZONES,
  armyEffectiveSpeed,
  peaceOffer,
  buildOilWell as engineBuildOilWell,
  launchMissile as engineLaunchMissile,
  buildArsenal as engineBuildArsenal,
  buildPortAtProvince as engineBuildPort,
  enqueueMissileProduction as engineEnqueueMissileProduction,
  cancelMissileProduction as engineCancelMissileProduction,
  proposeTradeOffer as engineProposeTradeOffer,
  proposeMilitaryTradeOffer as engineProposeMilitaryTradeOffer,
  acceptTradeOffer as engineAcceptTradeOffer,
  rejectTradeOffer as engineRejectTradeOffer,
  counterTradeOffer as engineCounterTradeOffer,
  counterMilitaryTradeOffer as engineCounterMilitaryTradeOffer,
  tickTradeOffers as engineTickTradeOffers,
  proposeAllianceToAI as engineProposeAlliance,
  tickAIAllianceOfferResponses as engineTickAIAllianceOfferResponses,
  tickAIMilitaryFactoryConstruction as engineTickAIMilitaryFactoryConstruction,
  tickAIPortConstruction as engineTickAIPortConstruction,
  respondToAllianceOffer as engineRespondToAllianceOffer,
  markNotificationsRead as engineMarkNotificationsRead,
  callAllyToWar as engineCallAllyToWar,
  acceptAllyCall as engineAcceptAllyCall,
  rejectAllyCall as engineRejectAllyCall,
  breakAllianceBetween as engineBreakAlliance,
  createAllianceOffer as engineCreateAllianceOffer,
  changeGovernmentType as engineChangeGovernmentType,
  changeReligion as engineChangeReligion,
  proposeForeignFactory as engineProposeForeignFactory,
  acceptForeignFactoryProposal as engineAcceptForeignFactory,
  rejectForeignFactoryProposal as engineRejectForeignFactory,
  type GovernmentTypeId,
  type ReligionInfo,
  OIL_PROVINCES,
  OIL_WELL_BASE_COST,
  isPortAllowedProvince,
  FACTORY_DEFS,
  ECONOMY_BUILDING_DEFS,
  RESEARCH_BUILDING_DEFS,
  MISSILE_DEFS,
  economyBuildingCostForLevel,
  researchBuildingCostForLevel,
  factoryCostForLevel,
  arsenalCostForLevel,
  portCostForLevel,
  getCoastalSeaZones,
  countryEconomySnapshot,
} from "@workspace/game-engine";
import { PeaceTableModal } from "@/components/PeaceTableModal";
import { GameMapTickDriver } from "@/components/GameMapTickDriver";
import { GameHeader } from "@/components/GameHeader";
import { type GamePanelSaveSlot, type PlayerInfo } from "@/components/GamePanel";
import { type ChatMessage } from "@/components/ChatPanel";
import { CountryGamePanel } from "@/components/CountryGamePanel";
import type { MilitaryActions } from "@/components/MilitaryTab";
import type { BuildingActions } from "@/components/BuildingsTab";
import type { BuildRequestCategory } from "@/components/BuildingsTab";
import { BuildingModeHUD } from "@/components/BuildingModeHUD";
import { TradeModal } from "@/components/TradeModal";
import { MilitaryMarketModal } from "@/components/MilitaryMarketModal";
import { MilitaryInventoryModal } from "@/components/MilitaryInventoryModal";
import { NavalPanel } from "@/components/NavalPanel";
import { ForeignFactoryModal } from "@/components/ForeignFactoryModal";
import { ProvinceInfoPopup, type ProvinceInfo } from "@/components/ProvinceInfoPopup";
import { ArmyActionPopup } from "@/components/ArmyActionPopup";
import {
  ForeignCountryPanel,
  type ForeignCountryPanelState,
  type DiplomacyAction,
} from "@/components/ForeignCountryPanel";
import { computeCountryStats } from "@/lib/countryStats";
import { getLocalPlayerId } from "@/lib/socketClient";
import { COUNTRY_LEADERS } from "@/lib/countryLeaders";
import { COUNTRY_CAPITALS } from "@/lib/countryCapitals";
import { COUNTRY_GOVERNMENTS } from "@/lib/countryGovernments";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { BattlePanel } from "@/components/BattlePanel";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/lib/i18n";
import { Crown, Loader2 } from "lucide-react";
import mainMenuBg from "@/assets/main-menu-bg.jpg";
import {
  fetchRoom,
  subscribeRoom,
  joinGameChannel,
  persistRoomState,
  sendChatMessage,
  fetchChatHistory,
  subscribeChat,
  setPlayerColor as setPlayerColorRemote,
  saveGame,
  listSavedGames,
  transferAdmin,
  kickPlayer,
  banPlayer,
  subscribeBanned,
  type RoomRow,
  type RoomPlayerRow,
  type GameChannelMessage,
} from "@/lib/multiplayerApi";

// Fixed, speed-independent cadence for army-movement stepping/interpolation.
// See the host tick loop below (advanceArmyMovement) and the GameMapTickDriver
// props further down — both reference this so the visual glide window always
// matches how often army positions actually update.
const ARMY_MOVE_RATE_MS = 200; // 5 Hz

const DAYS_PER_MONTH = [31,28,31,30,31,30,31,31,30,31,30,31];
const GAME_START_YEAR = 2026;
const GAME_START_DOW = 4; // 1 Ocak 2026 is a Thursday

const ACTION_DELTA: Record<DiplomacyAction, number> = {
  attack: -100, alliance: +20, break_alliance: -15, call_ally: 0,
  non_aggression: +10, improve: +15, insult: -20, border_pass: +5, ultimatum: -10,
  peace_offer: 0, trade: 0, foreign_factory: 0,
};

function isLeapYear(y: number) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

function formatGameDate(dayOffset: number, months: string[], daysOfWeek: string[]): { dateStr: string; dowStr: string } {
  let year = GAME_START_YEAR;
  let days = Math.max(0, Math.floor(dayOffset));
  const dow = daysOfWeek[(GAME_START_DOW + days) % 7]!;
  while (true) {
    const diy = isLeapYear(year) ? 366 : 365;
    if (days < diy) break;
    days -= diy; year++;
  }
  const dpm = [...DAYS_PER_MONTH];
  if (isLeapYear(year)) dpm[1] = 29;
  let month = 0;
  while (month < 11 && days >= dpm[month]) { days -= dpm[month]; month++; }
  return { dateStr: `${days + 1} ${months[month]} ${year}`, dowStr: dow };
}

/**
 * Self-contained animated game clock — renders just the date/day-of-week
 * text pair and drives its own rAF loop to update smoothly at ~60 fps.
 *
 * Why this exists: previously MultiplayerGame held `displayDayOffset` as
 * React state and called setDisplayDayOffset() on every animation frame.
 * That caused the *entire* page (map, panels, chat, popups) to re-render
 * 60 times/sec just so the two lines of date text stayed smooth.  Extracting
 * the clock into this leaf component confines those re-renders to the tiny
 * element that actually needs them, leaving the rest of the page to update
 * only when simulation state genuinely changes (~1 Hz).
 */
function SmoothGameDate({
  smoothDayRef,
  pausedRef,
  speedRef,
  months,
  daysOfWeek,
}: {
  smoothDayRef: React.RefObject<{ base: number; time: number }>;
  /**
   * Host-authoritative paused/speed, read here instead of `stateRef.current`
   * (the merged GameState) because that field only updates when React
   * commits the low-priority armies/provinces transition — which can be
   * starved for seconds by a constant stream of army-movement updates. These
   * refs are written synchronously the instant a network message arrives,
   * so the clock freezes/resumes within a frame of the host's own change.
   */
  pausedRef: React.RefObject<boolean>;
  speedRef: React.RefObject<number>;
  months: string[];
  daysOfWeek: string[];
}) {
  const [info, setInfo] = useState(() =>
    formatGameDate(smoothDayRef.current.base, months, daysOfWeek),
  );

  useEffect(() => {
    let rafId: number;
    const frame = () => {
      const { base, time } = smoothDayRef.current;
      const speed = speedRef.current ?? 1;
      const paused = pausedRef.current ?? false;
      const offset = paused ? base : base + ((performance.now() - time) / 1000) * speed;
      setInfo(formatGameDate(offset, months, daysOfWeek));
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  // months/daysOfWeek are stable locale arrays — no need to list as deps.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [smoothDayRef, pausedRef, speedRef]);

  return (
    <div className="text-center">
      <p className="font-serif text-xs text-primary/90 tabular-nums leading-tight" data-testid="text-game-date">
        {info.dateStr}
      </p>
      <p className="text-[9px] text-muted-foreground leading-tight">{info.dowStr}</p>
    </div>
  );
}

/**
 * Cheap field-by-field equality check for two ArmyState objects — used
 * instead of JSON.stringify(army) for change detection. JSON.stringify was
 * measurably expensive when run for every army on every 100ms delta tick
 * (and again on every full-state sync), competing with simulation and
 * rendering on the main thread and contributing to stutter that got worse
 * at higher game speed (more ticks/sec = more stringify calls/sec).
 */
function armiesEqual(a: ArmyState, b: ArmyState): boolean {
  if (a === b) return true;
  if (
    a.provinceId !== b.provinceId ||
    a.morale !== b.morale ||
    a.fatigue !== b.fatigue ||
    a.supply !== b.supply ||
    a.commanderId !== b.commanderId ||
    a.countryIso3 !== b.countryIso3
  ) {
    return false;
  }
  // navPos: needed so ship positions update on clients as the fleet crosses zones.
  const [ax0, ax1] = a.navPos ?? [undefined, undefined];
  const [bx0, bx1] = b.navPos ?? [undefined, undefined];
  if (ax0 !== bx0 || ax1 !== bx1) return false;
  const ca = a.composition, cb = b.composition;
  if (ca !== cb) {
    // composition can legitimately be missing/undefined on some army
    // records (e.g. a freshly-recruited or partially-hydrated army) —
    // guard against that instead of assuming both sides are always objects.
    const caKeys = ca ? Object.keys(ca) : [];
    const cbKeys = cb ? Object.keys(cb) : [];
    if (caKeys.length !== cbKeys.length) return false;
    for (const k of caKeys) {
      if ((ca as Record<string, number | undefined>)[k] !== (cb as Record<string, number | undefined> | undefined)?.[k]) return false;
    }
  }
  const oa = a.order, ob = b.order;
  if (oa !== ob) {
    if (!oa || !ob || oa.type !== ob.type) return false;
    if (oa.type === "move" && ob.type === "move") {
      // stepProgress intentionally excluded — clients animate via ARMY_MOVE_COMMAND
      // wall-clock departure info, so an army that only changed stepProgress is NOT
      // a structural change and should be omitted from every 10 Hz delta send.
      const pa = oa.path, pb = ob.path;
      if (pa !== pb) {
        if (!pa || !pb || pa.length !== pb.length) return false;
        for (let i = 0; i < pa.length; i++) if (pa[i] !== pb[i]) return false;
      }
    } else if ((oa.type === "attack" || oa.type === "retreat") && (ob.type === "attack" || ob.type === "retreat")) {
      if (oa.targetProvinceId !== ob.targetProvinceId) return false;
    }
  }
  return true;
}

/**
 * Merge an incoming (authoritative) armies map onto the previous one,
 * preserving object identity for armies that didn't actually change. Used
 * whenever a client receives a FULL armies map (the periodic/action-triggered
 * "state" broadcast, as opposed to the diffed "delta" broadcast) so it
 * doesn't force a brand new `armies` reference — and the map's memoised army
 * layout — every time, even when nothing moved or fought.
 */
function mergeArmiesMap(
  prev: Record<string, ArmyState> | undefined,
  incoming: Record<string, ArmyState> | undefined,
): Record<string, ArmyState> | undefined {
  if (!incoming) return prev;
  if (!prev) return incoming;
  const prevKeys = Object.keys(prev);
  const incomingKeys = Object.keys(incoming);
  let anyChanged = prevKeys.length !== incomingKeys.length;
  if (!anyChanged) {
    for (const id of incomingKeys) {
      const p = prev[id];
      const n = incoming[id]!;
      if (p !== n && (!p || !armiesEqual(p, n))) {
        anyChanged = true;
        break;
      }
    }
  }
  if (!anyChanged) return prev;
  const merged: Record<string, ArmyState> = {};
  for (const id of incomingKeys) {
    const p = prev[id];
    const n = incoming[id]!;
    merged[id] = p && (p === n || armiesEqual(p, n)) ? p : n;
  }
  return merged;
}

/**
 * Normalize replicated land orders before they reach the canvas. A server
 * checkpoint can contain an order created by an older client/pathfinder, so
 * relying only on the next host movement tick still leaves a stale Malawi
 * segment visible for a frame or two.
 */
function normalizeIncomingArmy(state: GameState, army: ArmyState): ArmyState {
  if (army.order.type !== "move") return army;
  const copy: ArmyState = {
    ...army,
    order: { ...army.order, path: [...army.order.path] },
  };
  normalizeArmyMoveOrder(state, copy);
  return copy;
}

function normalizeIncomingState(state: GameState): GameState {
  if (!state.armies) return state;
  let hasMovingArmy = false;
  const armies: Record<string, ArmyState> = {};
  for (const [id, army] of Object.entries(state.armies)) {
    const normalized = normalizeIncomingArmy(state, army);
    armies[id] = normalized;
    hasMovingArmy ||= army.order.type === "move";
  }
  return hasMovingArmy ? { ...state, armies } : state;
}

export default function MultiplayerGame() {
  const [, navigate] = useLocation();
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId!;
  const playerId = getLocalPlayerId();

  const [room, setRoom] = useState<RoomRow | null>(null);
  const [players, setPlayers] = useState<RoomPlayerRow[]>([]);
  const [state, setState] = useState<GameState | null>(null);
  const [dayOffset, setDayOffset] = useState(0);
  // lastTickAtRef: wall-clock timestamp of the most recent army tick. Written as
  // a plain ref — no React state — so updates carry zero re-render cost. Replaces
  // the old armyTickMarker useState, which triggered a full MultiplayerGame
  // re-render 5-10 times per second for nothing more than a timestamp update.
  // drawDynamic reads from this ref on every rAF frame via drawSnapshotRef so the
  // tick-progress extrapolation fallback is always current without a React commit.
  const lastTickAtRef = useRef<number>(performance.now());
  // deltaReceiveTimestampRef: wall-clock time when the most recent game-channel
  // packet arrived from the network. Updated synchronously at the very start of
  // the message handler — before any React scheduling — so the entity-
  // interpolation buffer in GameMap gets the true network-arrival timestamp,
  // not the (potentially many frames later) React-commit time.
  const deltaReceiveTimestampRef = useRef<number>(performance.now());
  /** Ref to the host broadcast function — lets commitState() trigger an
   *  immediate delta send for player actions (attack, moveArmy, etc.)
   *  without waiting up to 200 ms for the routine broadcast interval. */
  const buildAndSendDeltaRef = useRef<(() => void) | null>(null);
  // Throttle non-critical React setState calls to 5 Hz (200 ms).
  const lastHudUpdateRef = useRef(0);
  const REACT_HUD_RATE_MS = 200;
  // Throttle setDayOffset to 1 Hz. The smooth clock advances in real-time via
  // smoothDayRef + its own rAF loop; React dayOffset state only drives
  // computeCountryStats and gameDayOffset prop (sub-second precision wastes renders).
  const lastDayOffsetUpdateRef = useRef(0);
  // smoothDayRef is read by <SmoothGameDate> to interpolate the clock display
  // at 60 fps without causing this parent component to re-render on every frame.
  const smoothDayRef = useRef<{ base: number; time: number }>({ base: 0, time: performance.now() });
  const [selectedSourceProvinceId, setSelectedSourceProvinceId] = useState<string | null>(null);
  const [selectedArmyId, setSelectedArmyId] = useState<string | null>(null);
  const [selectedArmyIds, setSelectedArmyIds] = useState<string[]>([]);
  const [armyPopup, setArmyPopup] = useState<{ armyId: string; screenX: number; screenY: number } | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [provinceInfo, setProvinceInfo] = useState<ProvinceInfo | null>(null);
  const [focusProvinceId, setFocusProvinceId] = useState<string | null>(null);
  const [foreignPanel, setForeignPanel] = useState<ForeignCountryPanelState | null>(null);
  /** When set, shows the peace table modal for this enemy ISO3. */
  const [peaceTableTarget, setPeaceTableTarget] = useState<string | null>(null);
  /** When set, the next province click issues a retreat order for this army. */
  const [retreatingArmyId, setRetreatingArmyId] = useState<string | null>(null);
  /** Oil trade target ISO3 — opens TradeModal */
  const [tradeTarget, setTradeTarget] = useState<string | null>(null);
  /** When set, the next TradeModal submit counter-offers this offer (MP). */
  const [counterOfferTarget, setCounterOfferTarget] = useState<TradeOffer | null>(null);
  /** Military trade market modal open state. */
  const [showMilitaryMarket, setShowMilitaryMarket] = useState(false);
  const [showNavalPanel, setShowNavalPanel] = useState(false);
  /** Military inventory modal open state. */
  const [showMilitaryInventory, setShowMilitaryInventory] = useState(false);
  /** Foreign factory modal: target country ISO3 */
  const [foreignFactoryTarget, setForeignFactoryTarget] = useState<string | null>(null);
  /** Building placement mode */
  const [buildingMode, setBuildingMode] = useState<{
    type: string; category: BuildRequestCategory; label: string;
  } | null>(null);
  const [buildProvinces, setBuildProvinces] = useState<string[]>([]);
  const buildingModeRef = useRef(buildingMode);
  buildingModeRef.current = buildingMode;

  // myCountryIso3 must be declared before the useMemo that uses it
  const myCountryIso3 = players.find((p) => p.player_id === playerId)?.country_iso3 ?? null;

  /** Total gold cost for the current build selection. */
  const totalBuildCost = useMemo(() => {
    if (!buildingMode || !state || !myCountryIso3) return 0;
    const { type, category } = buildingMode;
    const count = Math.max(1, buildProvinces.length);
    if (category === "oil_well") {
      return buildProvinces.reduce((sum, pid) => {
        const level = state.oilWells?.[pid] ?? 0;
        return sum + Math.round(OIL_WELL_BASE_COST * Math.pow(1.5, level));
      }, 0);
    }
    if (category === "factory") {
      const level = (state.militaryFactories?.[myCountryIso3] as Partial<Record<string, number>>)?.[type] ?? 0;
      return factoryCostForLevel(type as FactoryType, level);
    }
    if (category === "economy") {
      const level = state.economyBuildings?.[myCountryIso3]?.[type as EconomyBuildingType] ?? 0;
      return economyBuildingCostForLevel(type as EconomyBuildingType, level) * count;
    }
    if (category === "research") {
      const level = state.researchBuildings?.[myCountryIso3]?.[type as ResearchBuildingType] ?? 0;
      return researchBuildingCostForLevel(type as ResearchBuildingType, level) * count;
    }
    if (category === "arsenal") {
      return buildProvinces.reduce((sum, pid) => {
        const lvl = (state.arsenals as Record<string, number> | undefined)?.[pid] ?? 0;
        return sum + arsenalCostForLevel(lvl);
      }, 0);
    }
    if (category === "port") {
      return buildProvinces.reduce((sum, pid) => {
        const lvl = (state.provincePorts as Record<string, number> | undefined)?.[pid] ?? 0;
        return sum + portCostForLevel(lvl);
      }, 0);
    }
    return 0;
  }, [buildingMode, buildProvinces, state, myCountryIso3]);

  const { toast } = useToast();
  const { t } = useLanguage();

  // Player colour — persisted to localStorage (survives reloads) and broadcast
  // to the room via the Socket.io relay so every other player sees it on the map too.
  const colorKey = `eon-player-color-${playerId}`;
  const [playerColor, setPlayerColorState] = useState<string | null>(
    () => localStorage.getItem(colorKey) || null,
  );
  const setPlayerColor = (color: string) => {
    const val = color || null;
    if (val) localStorage.setItem(colorKey, val);
    else localStorage.removeItem(colorKey);
    setPlayerColorState(val);
    setPlayerColorRemote(roomId, playerId, val).catch(() => {});
  };

  // Mutable refs so the host tick loop always sees the latest values
  // without re-subscribing effects every render.
  const stateRef = useRef<GameState | null>(null);
  const dayOffsetRef = useRef(0);
  // Monotonic guard for incoming "state"/"delta" network messages. The
  // Socket.io relay preserves ordering, but a reconnect can still briefly
  // re-deliver an older full-state snapshot after newer deltas already
  // landed, which would otherwise snap the client backward (visible as the
  // date/army positions jumping back then forward again). Every outgoing
  // message from the host carries a shared, ever-increasing `seq`; non-host
  // clients drop anything that isn't strictly newer than the last message
  // they actually applied.
  const lastSeqRef = useRef(-1);
  // Host authority: paused/speed are frozen or advanced ONLY by the host's
  // authoritative message — never guessed locally. These live outside the
  // low-priority `setState`/startTransition path (used for armies/provinces,
  // which change constantly at 10 Hz) so a rare pause toggle can't get stuck
  // behind an endless queue of army-movement transitions and silently fail
  // to commit for seconds. `pausedRef`/`speedRef` give frame-accurate reads
  // to the rAF-driven clock/army renderers; `livePaused`/`liveSpeed` state
  // drives the rest of the UI (header button, speed indicator).
  const pausedRef = useRef(false);
  const speedRef = useRef(1);
  const [livePaused, setLivePaused] = useState(false);
  const [liveSpeed, setLiveSpeed] = useState(1);
  // Bridges the host's request-handling effect to the host's tick-loop effect
  // (two separate `useEffect`s, so plain closures can't reach each other).
  // Every mutating request (attack, moveArmy, setPaused, setSpeed, …) commits
  // local state via `commitState()`, but previously that never told the send
  // loop "something changed" — only the tick/AI/movement code paths set their
  // own `pendingSend` flag. A request applied while nothing else happened to
  // tick (e.g. the game was already paused, or between 1 Hz ticks) could sit
  // unbroadcast for up to FULL_RATE_MS (12 s) — the dominant cause of actions
  // and pause/speed toggles appearing to reach other clients very late.
  // `forceNow: true` also bypasses the 100 ms delta throttle so it goes out
  // on the very next animation frame instead of waiting for the next window.
  const sendCoordRef = useRef({ pendingSend: false, forceNow: false });
  const playersRef = useRef<RoomPlayerRow[]>([]);
  /** Tracks previous player list to detect departures for system chat messages */
  const prevPlayersRef = useRef<RoomPlayerRow[]>([]);
  /**
   * Live armies ref — the canvas drawDynamic loop reads stepProgress from here
   * on every animation frame instead of from the React-state snapshot.
   *
   * HOST: set here in the render body (same object as stateRef.current.armies,
   *   which advanceArmyMovement mutates in-place every 200 ms).  No React
   *   re-render needed for mid-step updates — the canvas reads mutations live.
   *
   * NON-HOST: set synchronously in the "state" and "delta" message handlers
   *   (before startTransition).  That way the canvas reflects each delta
   *   immediately instead of waiting for the transition to commit.  React
   *   state is only updated when armies change province (step completion) or
   *   when armies are added/removed — so armyBaseData recomputes correctly.
   */
  const armiesRef = useRef<Record<string, ArmyState> | null>(null);
  /** Live missile explosion animations — written directly (no setState) so canvas reads immediately. */
  const missileImpactsRef = useRef<Array<{ id: string; provinceId: string; startMs: number; type: string }>>([]);
  /** In-flight missile animations. */
  const missileFlightsRef = useRef<Array<{ id: string; fromProvinceId: string; toProvinceId: string; startMs: number; durationMs: number; type: string }>>([]);
  /** Active missile launch mode — source arsenal + type, or null. */
  const missileLaunchModeRef = useRef<{ type: MissileTypeId; fromProvinceId: string } | null>(null);
  const [missileLaunchMode, setMissileLaunchModeState] = useState<{ type: MissileTypeId; fromProvinceId: string } | null>(null);
  const setMissileLaunchMode = (v: { type: MissileTypeId; fromProvinceId: string } | null) => { missileLaunchModeRef.current = v; setMissileLaunchModeState(v); };

  /**
   * Client-side prediction (optimistic updates) — non-host only.
   *
   * When the local player moves one of their own armies, the client
   * immediately applies the predicted army state to `armiesRef.current`
   * so the animation starts with zero ping latency, while the `moveArmy`
   * request flies to the host in the background.
   *
   * Each entry records the army state before the prediction (for rollback)
   * and the wall-clock time the request was sent (for timeout).
   *
   * Lifecycle:
   *   • Created:  in the non-host `moveArmy` action, immediately before
   *               `armiesRef.current` is patched.
   *   • Resolved: when a delta arrives with the army having a move order
   *               (host confirmed) or after a 1-second timeout (trust server).
   *   • Rolled back: when a `MOVE_REJECTED` message arrives from the host.
   */
  const optimisticMovesRef = useRef<Map<string, {
    originalArmy: ArmyState;
    targetProvinceId: string;
    sentAt: number;
  }>>(new Map());

  /**
   * Per-army moveArmy throttle: armyId → last-sent timestamp (performance.now()).
   * Prevents flooding the host if the user rapidly right-clicks the map while
   * armies are already moving — each army is capped at one request per 100 ms.
   */
  const armyMoveThrottleRef = useRef<Map<string, number>>(new Map());

  /**
   * Command-driven departure tracking for client-side army animation (non-host only).
   *
   * Set when ARMY_MOVE_COMMAND is received from the host (or synthesised from a
   * full-state sync / optimistic move).  drawDynamic in GameMap computes
   * stepProgress = (Date.now() − stepStartWallTime) / stepDurationMs locally on
   * every rAF frame — no per-frame coordinate broadcasts from the server needed.
   *
   * Cleared when:
   *   • A new ARMY_MOVE_COMMAND arrives (overwrites with fresh departure time)
   *   • The army stops moving (order becomes "hold" or army is deleted)
   *   • A full-state sync resets + reconstructs all entries
   */
  const clientArmyDeparturesRef = useRef<Map<string, { stepStartWallTime: number; stepDurationMs: number }>>(new Map());
  const MOVE_ARMY_THROTTLE_MS = 100;

  stateRef.current = state;
  playersRef.current = players;

  const isHost = players.find((p) => p.player_id === playerId)?.is_admin ?? false;

  // On the host, armiesRef tracks state.armies via the same object reference
  // (advanceArmyMovement mutates it in place every 200 ms). The canvas reads
  // stepProgress live from this ref without waiting for React commits.
  // On the non-host, armiesRef is updated synchronously in the delta/state
  // message handlers — NOT here — to prevent the committed-but-stale React
  // state from overwriting live network data between handler and transition.
  if (isHost) armiesRef.current = stateRef.current?.armies ?? null;
  /** Whether this client is the original room creator (can always reclaim admin) */
  const isOriginalHost = room !== null && room.host_player_id === playerId;

  // Map of every player's chosen colour, keyed by their current country —
  // used to render everyone's custom colour on the map, not just our own.
  const countryColors = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of players) {
      if (p.country_iso3 && p.color) map[p.country_iso3] = p.color;
    }
    // Our own in-flight colour choice wins immediately, before the room echoes it back.
    if (myCountryIso3 && playerColor) map[myCountryIso3] = playerColor;
    return map;
  }, [players, myCountryIso3, playerColor]);

  // Keep the open province-info panel in sync with live state.
  // When a peace deal (or any other ownership change) updates state.provinces,
  // the panel still holds the stale snapshot taken at click time.
  // This effect detects the discrepancy and refreshes owner/flag/army/population.
  const _openProvinceId = provinceInfo?.provinceId ?? null;
  useEffect(() => {
    if (!_openProvinceId || !state) return;
    const liveProvince = state.provinces[_openProvinceId];
    if (!liveProvince) return;
    setProvinceInfo((prev) => {
      if (!prev || prev.provinceId !== _openProvinceId) return prev;
      const newOwner = liveProvince.ownerCountryIso3;
      const ownerOverride = state.countryOverrides?.[newOwner];
      if (
        newOwner === prev.ownerCountryIso3 &&
        liveProvince.army === prev.army &&
        liveProvince.population === prev.population
      ) return prev;
      return {
        ...prev,
        ownerCountryIso3: newOwner,
        isOwn: newOwner === myCountryIso3,
        nameOverride: ownerOverride?.name,
        flagId: ownerOverride?.flagId ?? undefined,
        army: liveProvince.army,
        population: liveProvince.population,
      };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.provinces, state?.countryOverrides, _openProvinceId, myCountryIso3]);

  // Load room + players, keep them live.
  useEffect(() => {
    let cancelled = false;
    fetchRoom(roomId).then((data) => {
      if (cancelled || !data) return;
      setRoom(data.room);
      setPlayers(data.players);
      prevPlayersRef.current = data.players;
      if (data.room.game_state) {
        const hydratedState = normalizeIncomingState(data.room.game_state);
        setState(hydratedState);
        pausedRef.current = hydratedState.paused;
        speedRef.current = hydratedState.speed;
        setLivePaused(hydratedState.paused);
        setLiveSpeed(hydratedState.speed);
      }
      // Initialise the smooth clock from the persisted day_offset so the
      // joining client's date display starts at the correct day immediately,
      // without waiting for the first full-state sync from the host.
      smoothDayRef.current = { base: data.room.day_offset ?? 0, time: performance.now() };
      setDayOffset(data.room.day_offset);
    });
    const off = subscribeRoom(roomId, setRoom, (incoming) => {
      // If the current player was kicked (no longer in the room), go to main menu.
      const stillInRoom = incoming.some((p) => p.player_id === playerId);
      if (!stillInRoom) {
        sessionStorage.setItem("eon-exit-reason", "kicked");
        window.location.replace(import.meta.env.BASE_URL);
        return;
      }

      setPlayers((prev) => {
        // Detect players who left (existed before but not in incoming list)
        const incomingIds = new Set(incoming.map((p) => p.player_id));
        const departed = prevPlayersRef.current.filter(
          (p) => p.player_id !== playerId && !incomingIds.has(p.player_id),
        );
        if (departed.length > 0) {
          const systemMsgs: ChatMessage[] = departed.map((p) => ({
            id: `leave-${p.player_id}-${Date.now()}`,
            playerId: "system",
            playerName: "system",
            text: `${p.name} odadan ayrıldı`,
            at: Date.now(),
            kind: "system-leave" as const,
          }));
          setChatMessages((chat) => [...chat, ...systemMsgs]);
        }
        prevPlayersRef.current = incoming;
        return incoming;
      });
    });
    return () => { cancelled = true; off(); };
  }, [roomId, playerId]);

  // Subscribe to bans — if the current player is banned, go to main menu;
  // otherwise inject a red system message in chat for other players.
  useEffect(() => {
    const seenBanIds = new Set<string>();
    const off = subscribeBanned(roomId, (bannedMap) => {
      // If the current player is in the banned list, navigate away immediately.
      if (bannedMap[playerId]) {
        sessionStorage.setItem("eon-exit-reason", "banned");
        window.location.replace(import.meta.env.BASE_URL);
        return;
      }
      const newEntries = Object.entries(bannedMap).filter(([id]) => !seenBanIds.has(id));
      if (newEntries.length === 0) return;
      newEntries.forEach(([id]) => seenBanIds.add(id));
      const systemMsgs: ChatMessage[] = newEntries.map(([id, entry]) => ({
        id: `ban-${id}-${Date.now()}`,
        playerId: "system",
        playerName: "system",
        text: `${entry.name} banlandı`,
        at: Date.now(),
        kind: "system-ban" as const,
      }));
      setChatMessages((prev) => [...prev, ...systemMsgs]);
    });
    return off;
  }, [roomId, playerId]);

  // Chat: history + live updates.
  useEffect(() => {
    fetchChatHistory(roomId).then((rows) => {
      setChatMessages(rows.map((r) => ({ id: r.id, playerId: r.player_id, playerName: r.player_name, text: r.text, at: new Date(r.created_at).getTime() })));
    });
    return subscribeChat(roomId, (r) => {
      setChatMessages((prev) => [...prev, { id: r.id, playerId: r.player_id, playerName: r.player_name, text: r.text, at: new Date(r.created_at).getTime() }]);
    });
  }, [roomId]);

  // Live game channel: host broadcasts state, everyone applies attacks/speed/pause requests.
  const gameChannelRef = useRef<ReturnType<typeof joinGameChannel> | null>(null);
  useEffect(() => {
    // Reset the monotonic guard on every (re)connect. Each `joinGameChannel`
    // call gets a fresh, independent seq counter starting at 1 (e.g. if the
    // host itself reconnects), so a stale lastSeqRef from a previous
    // connection could otherwise permanently block a brand new one.
    lastSeqRef.current = -1;
    const conn = joinGameChannel(roomId, isHost, (msg: GameChannelMessage) => {
      if (msg.type === "state") {
        // Host ignores its own checkpoint broadcasts.
        if (!isHost) {
          // Drop stale/out-of-order full-state syncs (see lastSeqRef comment
          // above) — except the very first one after joining, which we must
          // always accept regardless of its seq.
          const isFirstSync = stateRef.current === null;
          const stateSeq = msg.seq ?? 0;
          if (!isFirstSync && stateSeq <= lastSeqRef.current) return;
          lastSeqRef.current = stateSeq;
          // ── Immediately update all refs — before startTransition ──────────
          dayOffsetRef.current = msg.dayOffset;
          // Full-state sync is host-authoritative — always snap the smooth
          // clock to msg.dayOffset unconditionally.  The previous "only update
          // if > base" guard caused the joining client to stay stuck at a
          // locally-advanced value: fetchRoom sets the anchor to performance.now(),
          // the clock then races ahead at game speed until the sync arrives, and
          // since that inflated value was already > msg.dayOffset the guard
          // silently blocked the correction → month-long display discrepancy.
          // speedRef is updated synchronously a few lines below; the rAF loop
          // in SmoothGameDate reads it on the very next frame, so the clock
          // advances at the correct rate immediately after this point.
          smoothDayRef.current = { base: msg.dayOffset, time: performance.now() };
          // armiesRef: updated immediately so the canvas reflects the new army
          // positions on the very next rAF frame without waiting for the
          // startTransition below to commit.
          // Full-state sync is authoritative — discard all in-flight optimistic
          // predictions.  The 12-second cadence means any pending move has
          // had ample time for the host to process and confirm or reject it.
          optimisticMovesRef.current.clear();
           const normalizedState = normalizeIncomingState(msg.state);
           armiesRef.current = normalizedState.armies ?? null;
          // Reconstruct departure info for any armies currently mid-step so they
          // animate immediately from the received stepProgress, without waiting
          // for the next ARMY_MOVE_COMMAND (which only fires on step boundaries).
          clientArmyDeparturesRef.current.clear();
          {
             const syncArmies = normalizedState.armies ?? {};
             const syncSpeed = normalizedState.speed ?? 1;
            for (const [id, army] of Object.entries(syncArmies)) {
              if (army.order.type === "move") {
                const stepDurationMs = Math.round(1000 / Math.max(0.01, armyEffectiveSpeed(army) * syncSpeed));
                const elapsedMs = (army.order as { stepProgress: number }).stepProgress * stepDurationMs;
                clientArmyDeparturesRef.current.set(id, {
                  stepStartWallTime: Date.now() - elapsedMs,
                  stepDurationMs,
                });
              }
            }
          }
          // Stamp the network-arrival time so the entity-interpolation buffer
          // in GameMap uses the true receive time for this full-state sync.
          deltaReceiveTimestampRef.current = performance.now();
          // Host authority over pause/speed: applied synchronously (regular
          // setState, NOT startTransition) so it can never get stuck behind
          // the low-priority army/province transition below — see the
          // pausedRef/speedRef declaration comment for why that matters.
           pausedRef.current = normalizedState.paused;
           speedRef.current = normalizedState.speed;
           setLivePaused(normalizedState.paused);
           setLiveSpeed(normalizedState.speed);
          // bumpArmyTickMarker resets lastTickAt in GameMapTickDriver urgently
          // (outside the transition) so the LERP window starts fresh.
          lastTickAtRef.current = performance.now();
          startTransition(() => {
            setState((prev) => {
               if (!prev) return normalizedState; // first sync after join
              // Merge armies to keep stable object identity for unchanged ones,
              // reducing armyBaseData recomputes on full-state syncs.
               const armies = mergeArmiesMap(prev.armies, normalizedState.armies);
               return armies === prev.armies
                 ? { ...normalizedState, armies: prev.armies }
                 : { ...normalizedState, armies };
            });
            setDayOffset(msg.dayOffset);
          });
        }
        return;
      }
      if (msg.type === "delta") {
        // Host maintains its own authoritative state via the tick loop.
        if (!isHost) {
          // Drop stale/out-of-order deltas — a delta that raced ahead of (or
          // behind) a reconnect's full-state resync must not regress what
          // we've already applied.
          const deltaSeq = msg.seq ?? 0;
          if (deltaSeq <= lastSeqRef.current) return;
          lastSeqRef.current = deltaSeq;
          // ── Immediately anchor refs, don't wait for transition to commit ──
          // setDayOffset is inside startTransition (low-priority); React can
          // defer committing it for many frames while army-movement transitions
          // are constantly in flight.  Update both refs synchronously here so
          // (a) smoothDayRef → SmoothGameDate clock advances immediately, and
          // (b) dayOffsetRef → the comparison guard below is accurate without
          //     relying on the render-body sync (which is disabled to prevent
          //     bumpArmyTickMarker re-renders overwriting the fresh value).
          dayOffsetRef.current = msg.dayOffset;
          // Record the exact moment this delta arrived from the network. Written
          // here — synchronously, before any React scheduling — so the entity-
          // interpolation buffer in GameMap timestamps entries with the true
          // arrival time rather than the (potentially delayed) React-commit time.
          deltaReceiveTimestampRef.current = performance.now();
          // Continuity guard: choose anchorTime so the smooth clock never
          // jumps backward when a delta arrives slightly behind the current
          // interpolated value (e.g. delta was snapshotted 50 ms before the
          // last tick and the clock already advanced past it).
          // Additionally snap forward when the client has raced too far ahead
          // of the host — e.g. a stale fetchRoom anchor that wasn't corrected
          // by a state sync yet.
          {
            const nowMs = performance.now();
            const speed = speedRef.current ?? 1;
            const currentSmooth = smoothDayRef.current.base +
              (nowMs - smoothDayRef.current.time) / 1000 * speed;
            // Client is more than 2 real-seconds ahead of the host → snap back.
            const clientTooFarAhead = currentSmooth > msg.dayOffset + Math.max(1, speed) * 2;
            if (msg.dayOffset > smoothDayRef.current.base || clientTooFarAhead) {
              const effectiveBase = clientTooFarAhead
                ? msg.dayOffset                           // snap to host — client raced ahead
                : Math.max(msg.dayOffset, currentSmooth); // advance only, never backward
              const anchorTime = speed > 0
                ? nowMs - ((effectiveBase - msg.dayOffset) / speed) * 1000
                : nowMs;
              smoothDayRef.current = { base: msg.dayOffset, time: anchorTime };
            }
          }
          // ── Army update: bypass React, write directly to armiesRef ─────────
          // The canvas drawDynamic reads stepProgress from armiesRef on every
          // animation frame.  By updating armiesRef synchronously here (before
          // startTransition), army tokens reflect the new positions on the very
          // next rAF frame instead of after the transition commits (potentially
          // many frames later, especially when concurrent army-move transitions
          // are constantly in flight).
          //
          // React state (and thus armyBaseData useMemo) is only updated when:
          //   • an army changes province (step completion) — so base/target
          //     centroids in armyBaseData stay correct, or
          //   • an army is created or removed — so it appears/disappears
          // Pure stepProgress increments (mid-step) bypass React entirely.
          //
          // ── Client-side prediction reconciliation ──────────────────────────
          // If the local player issued an optimistic move for an army, we
          // keep our predicted state until the host confirms (army has a move
          // order in the delta) or until 1 second has elapsed (safety timeout).
          // This prevents a stale delta — one that was already in-flight before
          // the host had a chance to process the moveArmy request — from
          // snapping the army back to its pre-move position on the very first
          // frame after the user clicked.
          let armiesForReact: Record<string, ArmyState> | undefined;
          // shouldBumpTick: only call lastTickAtRef.current = performance.now() when at least one
          // army was genuinely updated from the server.  The root bug:
          //   • lastTickAtRef.current = performance.now() → tickMarker change → GameMapTickDriver
          //     sets lastTickAt = now → tickProg = 0 → canvas renders army at
          //     liveStep + 0*speed = stepProgress = 0 (origin).
          //   • Calling it for a delta that only "passes through" optimistic
          //     armies causes them to snap back every 100 ms, making the army
          //     look frozen / jittering instead of smoothly walking.
          let shouldBumpTick = false;
          if (msg.armies) {
            const cur = armiesRef.current ?? {};
            const next: Record<string, ArmyState> = { ...cur };
            let structuralChange = false;
             for (const [id, rawArmy] of Object.entries(msg.armies)) {
               if (rawArmy === null) {
                delete next[id];
                structuralChange = true;
                optimisticMovesRef.current.delete(id); // army gone — clear any in-flight prediction
                clientArmyDeparturesRef.current.delete(id); // army gone — clear departure tracking
                shouldBumpTick = true; // authoritative: army was removed
              } else {
                 const army = stateRef.current
                   ? normalizeIncomingArmy(stateRef.current, rawArmy)
                   : rawArmy;
                const optimistic = optimisticMovesRef.current.get(id);
                if (optimistic) {
                  const age = performance.now() - optimistic.sentAt;
                  const serverConfirmed = army.order?.type === "move";
                  const timedOut = age > 1000;
                  if (serverConfirmed || timedOut) {
                    // Host has processed the request (confirmed) or 1 s has
                    // elapsed — apply the authoritative server state and stop
                    // tracking this prediction.
                    optimisticMovesRef.current.delete(id);
                    if (!cur[id] || cur[id]!.provinceId !== army.provinceId) structuralChange = true;
                    next[id] = army;
                    shouldBumpTick = true; // server-applied: restart LERP window
                  }
                  // else: delta arrived before host processed our request.
                  // Keep the optimistic local state — do NOT bump the tick
                  // window or the army snaps back to stepProgress=0.
                } else {
                  if (!cur[id] || cur[id]!.provinceId !== army.provinceId) structuralChange = true;
                  next[id] = army;
                  shouldBumpTick = true; // normal server update: restart LERP
                }
                // ── Synthesize / refresh departure entry for moving armies ───
                // ARMY_MOVE_COMMAND only fires on province *boundary* crossings.
                // Between crossings — e.g. just after a moveArmy request is
                // confirmed via delta — clientArmyDeparturesRef has no entry yet,
                // so the canvas freezes after the 200ms LERP window expires.
                //
                // Two cases that always need a fresh departure entry:
                //   (a) No entry yet — synthesize from host's stepProgress.
                //   (b) Province changed — the old entry is stale (it still
                //       holds the wall-clock from the *previous* step). A delta
                //       with the new provinceId arrives before ARMY_MOVE_COMMAND
                //       (both are sent at the province crossing, but delta can
                //       win the network race). Using a stale departure gives
                //       elapsed ≥ stepDurationMs → progress ≥ 1 → army frozen.
                if (army.order?.type === "move" && !optimisticMovesRef.current.has(id)) {
                  const prevProvince = cur[id]?.provinceId;
                  const provinceChanged = prevProvince !== undefined && prevProvince !== army.provinceId;
                  const noEntry = !clientArmyDeparturesRef.current.has(id);
                  if (noEntry || provinceChanged) {
                    const gameSpd = speedRef.current ?? 1;
                    const stepDur = Math.round(1000 / Math.max(0.01, armyEffectiveSpeed(army) * gameSpd));
                    // When province just changed, stepProgress resets to ≈0 on
                    // the host — use that to set stepStartWallTime ≈ now.
                    const sp = provinceChanged
                      ? 0
                      : ((army.order as { stepProgress: number }).stepProgress ?? 0);
                    clientArmyDeparturesRef.current.set(id, {
                      stepStartWallTime: Date.now() - Math.round(sp * stepDur),
                      stepDurationMs: stepDur,
                    });
                  }
                }
                // Army stopped moving → departure info is no longer needed.
                // BUT only clear it when there is no in-flight optimistic move for
                // this army. A stale delta (snapshotted by the host before it had
                // a chance to process our moveArmy request) arrives with the army
                // still in "hold" order. Deleting the departure ref here would kill
                // the animation before the host confirms — causing the army to
                // appear frozen / stuck immediately after the player issues a move.
                if (army.order?.type !== "move" && !optimisticMovesRef.current.has(id)) {
                  clientArmyDeparturesRef.current.delete(id);
                }
              }
            }
            // ── Bake-in guard ────────────────────────────────────────────────
            // If shouldBumpTick is true AND there are still in-flight optimistic
            // armies (not cleared above), we're about to reset lastTickAt.
            // Before doing so, absorb the progress those armies have accumulated
            // since the last bump into their stepProgress.  This way, after the
            // reset, the canvas renders them at their *current* position
            // (baked + tickProg≈0) instead of snapping them back to 0.
            if (shouldBumpTick && optimisticMovesRef.current.size > 0) {
              const elapsed = performance.now() - lastTickAtRef.current;
              const tickProg = Math.min(1, Math.max(0, elapsed / ARMY_MOVE_RATE_MS));
              const gameSpeedFactor = speedRef.current * (ARMY_MOVE_RATE_MS / 1000);
              for (const [armyId] of optimisticMovesRef.current) {
                const optArmy = next[armyId];
                if (optArmy?.order?.type === "move") {
                  const curStep = (optArmy.order as { stepProgress: number }).stepProgress;
                  const baked = Math.min(1, curStep + tickProg * armyEffectiveSpeed(optArmy) * gameSpeedFactor);
                  next[armyId] = { ...optArmy, order: { ...optArmy.order, stepProgress: baked } };
                }
              }
            }
            armiesRef.current = next;
            // Reset the LERP window only when server-authoritative data arrived.
            if (shouldBumpTick) lastTickAtRef.current = performance.now();
            // Only pass updated armies to React when structure changes —
            // avoids re-running armyBaseData's O(armies) useMemo at 10 Hz.
            if (structuralChange) armiesForReact = next;
          }
          // Host authority over pause/speed — same reasoning as the "state"
          // handler above: commit synchronously, never inside the low-priority
          // transition, so a pause/speed change can't sit queued behind a
          // stream of army-movement transitions and appear to "not stop".
          if (msg.paused !== pausedRef.current) {
            pausedRef.current = msg.paused;
            setLivePaused(msg.paused);
          }
          if (msg.speed !== speedRef.current) {
            speedRef.current = msg.speed;
            setLiveSpeed(msg.speed);
          }
          // ── Two-tier React update ─────────────────────────────────────────
          // Tier 1 (immediate, no transition): fields whose changes must be
          // visible on the very next frame — province ownership (map colors),
          // army structural changes, and the core game counters.  Using
          // startTransition here was causing province captures / attack
          // results to appear many frames late on non-host clients because
          // React deferred the "low-priority" work behind other transitions.
          //
          // Throttle: routine deltas that carry only stepProgress / dayOffset
          // changes are held back until 200 ms has elapsed (5 Hz cap), cutting
          // React render throughput in half for busy games without sacrificing
          // visual fidelity (canvas reads armiesRef directly at 60 fps).
          // Critical changes — province captures, new/removed armies — always
          // bypass the gate so the map colors and army counts update instantly.
          {
            let hasProvince = false;
            if (msg.provinces) { for (const _ in msg.provinces) { hasProvince = true; break; } }
            const hudNow = performance.now();
            // War state changes bypass the 200ms throttle gate so that
            // combat icons, border-crossing permission, and the attack button
            // reflect the new war immediately (not up to 200 ms later).
            const hasWarChange = !!(msg.warsByCountry || msg.atWarWith);
            const isCritical = !!armiesForReact || hasProvince || hasWarChange;
            if (isCritical || hudNow - lastHudUpdateRef.current >= REACT_HUD_RATE_MS) {
              lastHudUpdateRef.current = hudNow;
              setState((prev) => {
                if (!prev) return prev;
                // Province ownership diff (map colors)
                let provinces = prev.provinces;
                const pc = msg.provinces;
                if (pc && hasProvince) {
                  provinces = { ...prev.provinces };
                  for (const [id, diff] of Object.entries(pc)) {
                    if (provinces[id]) provinces[id] = { ...provinces[id]!, ...diff };
                  }
                }
                // War state: applied in tier-1 (immediate) so war declarations
                // and peace treaties propagate instantly — not deferred via
                // startTransition which could delay them many frames.
                const warsByCountry = msg.warsByCountry ?? prev.warsByCountry;
                const atWarWith = msg.atWarWith ?? prev.atWarWith;
                 const fogOfWar = msg.fogOfWar ?? prev.fogOfWar;
                // Occupation timers: host always sends these (even as {} when
                // empty) so clients clear bars the moment a timer is deleted —
                // e.g. when the defending army arrives and instantly cancels the
                // occupation. Fall back to prev only when the message predates
                // this field (old host / seq race — very unlikely).
                const occupationTimers = msg.occupationTimers !== undefined
                  ? msg.occupationTimers : prev.occupationTimers;
                const liberationTimers = msg.liberationTimers !== undefined
                  ? msg.liberationTimers : prev.liberationTimers;
                const occupiedProvinces = msg.occupiedProvinces !== undefined
                  ? msg.occupiedProvinces : prev.occupiedProvinces;
                return {
                  ...prev,
                  tick: msg.tick,
                  speed: msg.speed,
                  paused: msg.paused,
                  provinces,
                  // Only update armies in React state when structure changes;
                  // mid-step stepProgress updates go through armiesRef only.
                  armies: armiesForReact ?? prev.armies,
                  warsByCountry,
                  atWarWith,
                   fogOfWar,
                  occupationTimers,
                  liberationTimers,
                  occupiedProvinces,
                };
              });
              // Throttle setDayOffset to 1 Hz — the smooth clock advances in
              // real-time via smoothDayRef; React dayOffset only drives
              // computeCountryStats and the gameDayOffset HUD prop.
              if (hudNow - lastDayOffsetUpdateRef.current >= 1000) {
                lastDayOffsetUpdateRef.current = hudNow;
                setDayOffset(msg.dayOffset);
              }
            }
          }
          // Tier 2 (deferred): economy/research fields change at most once per
          // second and are never shown in real-time animations — defer so they
          // don't compete with the immediate visual updates above.
          // NOTE: warsByCountry and atWarWith are moved to tier-1 (immediate)
          // so war declarations propagate to the client's state without the
          // startTransition deferral delay that was hiding the war overlay.
          startTransition(() => {
            setState((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                treasury:          msg.treasury           ?? prev.treasury,
                buildingQueue:     msg.buildingQueue      ?? prev.buildingQueue,
                economyBuildings:  msg.economyBuildings   ?? prev.economyBuildings,
                researchBuildings: msg.researchBuildings  ?? prev.researchBuildings,
                factoryQueue:      msg.factoryQueue       ?? prev.factoryQueue,
                militaryFactories: msg.militaryFactories  ?? prev.militaryFactories,
                commanders:        msg.commanders         ?? prev.commanders,
                researchPoints:    msg.researchPoints     ?? prev.researchPoints,
                countryRelations:  msg.countryRelations   ?? prev.countryRelations,
                countryOverrides:  msg.countryOverrides   ?? prev.countryOverrides,
                warScores:         msg.warScores          ?? prev.warScores,
                tradeOffers:       msg.tradeOffers        ?? prev.tradeOffers,
                alliancesWith:     msg.alliancesWith      ?? prev.alliancesWith,
                allianceOffers:    msg.allianceOffers     ?? prev.allianceOffers,
                gameNotifications: msg.gameNotifications  ?? prev.gameNotifications,
                countryReligions:  msg.countryReligions   ?? prev.countryReligions,
                religionCooldowns: msg.religionCooldowns  ?? prev.religionCooldowns,
                // Naval: apply provincePorts from delta so NavalPanel is always
                // current on non-host clients after port construction completes.
                provincePorts:     msg.provincePorts      ?? prev.provincePorts,
                // Oil wells alongside provincePorts for the same reason.
                oilWells:          msg.oilWells           ?? prev.oilWells,
                // Oil balance alongside oilWells so clients see naval fuel
                // consumption and production updates in real-time.
                oil:               msg.oil                ?? prev.oil,
              };
            });
          });
        }
        return;
      }
      if (msg.type === "requestFullState") {
        // A client just joined/reconnected and wants an immediate sync.
        // If stateRef.current is null (DB load not yet complete), retry
        // every 500 ms until it's ready — never silently drop the request.
        if (isHost) {
          const trySendState = () => {
            if (stateRef.current) {
              gameChannelRef.current?.send({ type: "state", state: stateRef.current, dayOffset: dayOffsetRef.current });
            } else {
              setTimeout(trySendState, 500);
            }
          };
          trySendState();
        }
        return;
      }

      // ── MOVE_REJECTED: host told us our optimistic move was invalid ────
      // Roll back the locally-predicted army state to where it was before
      // the player clicked, then smoothly resume normal rendering.
      if (msg.type === "MOVE_REJECTED") {
        if (!isHost) {
          const optimistic = optimisticMovesRef.current.get(msg.armyId);
          if (optimistic && armiesRef.current) {
            armiesRef.current = { ...armiesRef.current, [msg.armyId]: optimistic.originalArmy };
            optimisticMovesRef.current.delete(msg.armyId);
            clientArmyDeparturesRef.current.delete(msg.armyId); // roll back departure tracking too
            lastTickAtRef.current = performance.now();
          }
          // Show toast explaining why the move was rejected.
          const r = msg.reason ?? "";
          if (r.startsWith("border_restricted:") || r.startsWith("border_blocked:")) {
            const blocked = r.split(":")[1] ?? "";
            toast({
              title: "🚫 Geçiş Engellendi",
              description: blocked
                ? `${blocked} ile savaş açın veya geçiş izni alın.`
                : "Bu bölgeye geçmek için savaş açın veya geçiş izni alın.",
              variant: "destructive",
            });
          } else if (r === "no_land_route") {
            toast({ title: "Ulaşılamıyor", description: "Bu bölgeye kara yoluyla ulaşılamıyor.", variant: "destructive" });
          } else if (r) {
            toast({ title: "Hareket Başarısız", description: r, variant: "destructive" });
          }
        }
        return;
      }

      // ── ARMY_MOVE_COMMAND: host announcing a new movement step ────────────
      // Received when the host starts a new army move order OR when an army
      // advances to the next province in its path. Non-host clients store the
      // wall-clock departure time and compute stepProgress locally each rAF
      // frame — no per-frame coordinate broadcast needed.
      if (msg.type === "ARMY_MOVE_COMMAND") {
        if (!isHost) {
          // Reset stepProgress to 0 for the fresh step so armyTargets
          // base/target centroids are correct, then immediately overwrite with
          // the departure info so drawDynamic uses wall-clock progress.
          const armyAtStepStart: ArmyState = msg.army.order.type === "move"
            ? { ...msg.army, order: { ...msg.army.order, stepProgress: 0 } }
            : msg.army;
          armiesRef.current = { ...(armiesRef.current ?? {}), [msg.armyId]: armyAtStepStart };
          clientArmyDeparturesRef.current.set(msg.armyId, {
            stepStartWallTime: msg.stepStartWallTime,
            stepDurationMs: msg.stepDurationMs,
          });
          lastTickAtRef.current = performance.now();
          // Synchronous React update (no startTransition) so armyTargets
          // recomputes on the very next render and drawDynamic immediately uses
          // the correct new-province centroid pair.  Using startTransition here
          // deferred armyTargets by 30-100 ms while the army had already moved
          // to the new province — during that window t.targetX ≈ depOrigin.x
          // and the army appeared frozen at the crossing point.
          setState((prev) => {
            if (!prev) return prev;
            return { ...prev, armies: { ...prev.armies, [msg.armyId]: armyAtStepStart } };
          });
        }
        return;
      }

      if (!isHost) return; // only the host applies mutating requests
      const current = stateRef.current;
      if (!current) return;
      const commitState = () => {
        // ── React useMemo reference fix ────────────────────────────────────
        // The game engine mutates state in-place (push to arrays, property
        // assignment).  React's useMemo uses reference equality for its deps,
        // so an in-place mutation on e.g. warsByCountry[iso3] is invisible to
        // the memo — it sees the same outer object reference and skips the
        // recomputation.  Creating a new outer object here makes the dep
        // change, which forces all memos that depend on these fields (atWarWith,
        // attackTargetIds, ownership …) to recompute correctly.
        if (current.warsByCountry) current.warsByCountry = { ...current.warsByCountry };
        if (current.warScores)     current.warScores     = { ...current.warScores };
        if (current.occupiedProvinces) current.occupiedProvinces = { ...current.occupiedProvinces };
        // Update host React state immediately (functional form avoids stale closure).
        setState((prev) => prev ? { ...current } : prev);
        lastTickAtRef.current = performance.now();
        sendCoordRef.current.pendingSend = true;
        // Immediately broadcast so player actions are seen by clients at once —
        // no waiting up to 200 ms for the next routine broadcast interval tick.
        buildAndSendDeltaRef.current?.();
      };
      if (msg.type === "attack") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        attackProvince(current, requester.country_iso3, msg.sourceProvinceId, msg.targetProvinceId);
        commitState();
      } else if (msg.type === "setSpeed") {
        // Only the room host may change game speed — verify the sender is the host,
        // not just trust the message (a non-host client could otherwise forge one).
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.is_admin) return;
        applySpeed(current, msg.speed);
        // Host's own screen also reads speedRef (not the transitioned
        // `state.speed`) for SmoothGameDate — update it eagerly here too.
        speedRef.current = msg.speed;
        setLiveSpeed(msg.speed);
        commitState();
      } else if (msg.type === "setPaused") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.is_admin) return;
        applyPaused(current, msg.paused);
        // Host's own screen also reads pausedRef eagerly — see setSpeed above.
        pausedRef.current = msg.paused;
        setLivePaused(msg.paused);
        commitState();
      } else if (msg.type === "setFogOfWar") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.is_admin) return;
        current.fogOfWar = msg.fogOfWar;
        commitState();
      } else if (msg.type === "renameCountry") {
        // Only the player currently controlling that country may rename it.
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester || requester.country_iso3 !== msg.iso3) return;
        applyCountryName(current, msg.iso3, msg.name);
        commitState();
      } else if (msg.type === "setCountryFlag") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester || requester.country_iso3 !== msg.iso3) return;
        applyCountryFlag(current, msg.iso3, msg.flagId);
        commitState();
      } else if (msg.type === "declareWar") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester || requester.country_iso3 !== msg.iso3) return;
        declareWarForCountry(current, msg.iso3, msg.targetIso3);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "grantBorderPass") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester || requester.country_iso3 !== msg.iso3) return;
        const targetIsHuman = playersRef.current.some((p) => p.country_iso3 === msg.targetIso3);
        current.gameNotifications = current.gameNotifications ?? [];
        if (targetIsHuman) {
          // Human-to-human: send a border_pass_request notification to the target player
          current.gameNotifications.unshift({
            id: `notif_${current.tick}_border_pass_request_${msg.iso3}_${msg.targetIso3}`,
            type: "border_pass_request",
            fromIso3: msg.iso3,
            toIso3: msg.targetIso3,
            recipientIso3: msg.targetIso3,
            tick: current.tick,
            read: false,
          });
        } else {
          // Human-to-AI: auto-grant immediately, notify requester
          grantBorderPass(current, msg.targetIso3, msg.iso3);
          current.gameNotifications.unshift({
            id: `notif_${current.tick}_border_pass_granted_${msg.targetIso3}_${msg.iso3}`,
            type: "border_pass_granted",
            fromIso3: msg.targetIso3,
            toIso3: msg.iso3,
            recipientIso3: msg.iso3,
            tick: current.tick,
            read: false,
          });
        }
        if (current.gameNotifications.length > 50) current.gameNotifications.length = 50;
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "acceptBorderPass") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester || requester.country_iso3 !== msg.iso3) return;
        // msg.iso3 = granting country, msg.requesterIso3 = the country that made the request
        grantBorderPass(current, msg.iso3, msg.requesterIso3);
        current.gameNotifications = current.gameNotifications ?? [];
        current.gameNotifications.unshift({
          id: `notif_${current.tick}_border_pass_granted_${msg.iso3}_${msg.requesterIso3}`,
          type: "border_pass_granted",
          fromIso3: msg.iso3,
          toIso3: msg.requesterIso3,
          recipientIso3: msg.requesterIso3,
          tick: current.tick,
          read: false,
        });
        if (current.gameNotifications.length > 50) current.gameNotifications.length = 50;
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "rejectBorderPass") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester || requester.country_iso3 !== msg.iso3) return;
        // msg.iso3 = rejecting country, msg.requesterIso3 = the country that made the request
        current.gameNotifications = current.gameNotifications ?? [];
        current.gameNotifications.unshift({
          id: `notif_${current.tick}_border_pass_denied_${msg.iso3}_${msg.requesterIso3}`,
          type: "border_pass_denied",
          fromIso3: msg.iso3,
          toIso3: msg.requesterIso3,
          recipientIso3: msg.requesterIso3,
          tick: current.tick,
          read: false,
        });
        if (current.gameNotifications.length > 50) current.gameNotifications.length = 50;
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "diplomacyAction") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester || requester.country_iso3 !== msg.iso3) return;
        applyDiplomacyDelta(current, msg.iso3, msg.targetIso3, msg.delta);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "moveArmy") {
        // Reject all move orders while the game is paused — mirrors the client-side check.
        if (current.paused) {
          if (msg.playerId !== playerId) {
            gameChannelRef.current?.send({
              type: "MOVE_REJECTED",
              armyId: msg.armyId,
              correctProvinceId: current.armies?.[msg.armyId]?.provinceId ?? "",
              targetPlayerId: msg.playerId,
              reason: "paused",
            } as GameChannelMessage);
          }
          return;
        }
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        const army = current.armies?.[msg.armyId];
        if (!requester || !army || army.countryIso3 !== requester.country_iso3) {
          // Ownership check failed — tell the client to roll back immediately
          // instead of letting the optimistic state linger until timeout.
          if (msg.playerId !== playerId) {
            gameChannelRef.current?.send({
              type: "MOVE_REJECTED",
              armyId: msg.armyId,
              correctProvinceId: army?.provinceId ?? "",
              targetPlayerId: msg.playerId,
            } as GameChannelMessage);
          }
          return;
        }
        const moveResult = moveArmy(current, msg.armyId, msg.targetProvinceId, msg.navPos as [number, number] | undefined);
        console.log(`[MP moveArmy] armyId=${msg.armyId} target=${msg.targetProvinceId} ok=${moveResult.ok} reason=${!moveResult.ok ? moveResult.reason : ''} warsByCountry=${JSON.stringify(current.warsByCountry)}`);
        if (!moveResult.ok) {
          // Move is logically invalid (no path, border blocked, etc.) — reject it.
          const moveReason = moveResult.reason ?? "unknown";
          if (msg.playerId !== playerId) {
            // Non-host: send rejection so client rolls back the optimistic state.
            gameChannelRef.current?.send({
              type: "MOVE_REJECTED",
              armyId: msg.armyId,
              correctProvinceId: army.provinceId,
              targetPlayerId: msg.playerId,
              reason: moveReason,
            } as GameChannelMessage);
          } else {
            // Host player's own move failed — show a toast directly since there is
            // no MOVE_REJECTED round-trip for the host.
            if (moveReason.startsWith("border_restricted:") || moveReason.startsWith("border_blocked:")) {
              const blocked = moveReason.split(":")[1] ?? "";
              toast({
                title: "🚫 Geçiş Engellendi",
                description: blocked
                  ? `${blocked} ile savaş açın veya geçiş izni alın.`
                  : "Bu bölgeye geçmek için savaş açın veya geçiş izni alın.",
                variant: "destructive",
              });
            } else if (moveReason === "no_land_route") {
              toast({ title: "Ulaşılamıyor", description: "Bu bölgeye kara yoluyla ulaşılamıyor.", variant: "destructive" });
            } else {
              toast({ title: "Hareket Başarısız", description: moveReason, variant: "destructive" });
            }
          }
          return;
        }
        // Broadcast ARMY_MOVE_COMMAND immediately so non-host clients begin
        // animating the army locally from the step-start wall-clock time —
        // no need to wait for the next 10 Hz delta or its stepProgress value.
        // The host also sets its own departure entry so it uses the same smooth
        // command-driven animation as clients (prevents snap-back on redirect).
        {
          const movedArmy = current.armies?.[msg.armyId];
          if (movedArmy && movedArmy.order.type === "move") {
            const stepStartWallTime = Date.now();
            const stepDurationMs = Math.round(1000 / Math.max(0.01, armyEffectiveSpeed(movedArmy) * current.speed));
            gameChannelRef.current?.send({
              type: "ARMY_MOVE_COMMAND",
              armyId: msg.armyId,
              army: { ...movedArmy, order: { ...movedArmy.order, stepProgress: 0 } },
              stepStartWallTime,
              stepDurationMs,
            } as GameChannelMessage);
            // Host uses the same command-driven animation path as clients
            clientArmyDeparturesRef.current.set(msg.armyId, { stepStartWallTime, stepDurationMs });
          }
        }
        commitState();
      } else if (msg.type === "holdArmy") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        const army = current.armies?.[msg.armyId];
        if (!requester || !army || army.countryIso3 !== requester.country_iso3) return;
        holdArmy(current, msg.armyId);
        clientArmyDeparturesRef.current.delete(msg.armyId); // army stopped — clear departure
        commitState();
      } else if (msg.type === "splitArmy") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        const army = current.armies?.[msg.armyId];
        if (!requester || !army || army.countryIso3 !== requester.country_iso3) return;
        splitArmy(current, msg.armyId, msg.fraction);
        commitState();
      } else if (msg.type === "mergeArmies") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        const army1 = current.armies?.[msg.armyId1];
        if (!requester || !army1 || army1.countryIso3 !== requester.country_iso3) return;
        mergeArmies(current, msg.armyId1, msg.armyId2);
        commitState();
      } else if (msg.type === "unloadArmy") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        const army = current.armies?.[msg.armyId];
        if (!requester || !army || army.countryIso3 !== requester.country_iso3) return;
        unloadArmy(current, msg.armyId);
        commitState();
      } else if (msg.type === "retreatArmy") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        const army = current.armies?.[msg.armyId];
        if (!requester || !army || army.countryIso3 !== requester.country_iso3) return;
        retreatArmy(current, msg.armyId, msg.targetProvinceId);
        commitState();
      } else if (msg.type === "attackArmy") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        const army = current.armies?.[msg.armyId];
        if (!requester || !army || army.countryIso3 !== requester.country_iso3) return;
        orderArmyAttack(current, msg.armyId, msg.targetProvinceId);
        commitState();
      } else if (msg.type === "recruit") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const result = recruitUnits(current, requester.country_iso3, msg.provinceId, msg.unitType, msg.count);
        if (result.ok) {
          if (!spendTreasury(current, requester.country_iso3, result.cost ?? 0)) {
            // Insufficient funds after all — roll back the units we just added.
            const army = current.armies?.[result.armyId];
            if (army) {
              army.composition[msg.unitType] = Math.max(0, (army.composition[msg.unitType] ?? 0) - msg.count);
              if (army.composition[msg.unitType] === 0) delete army.composition[msg.unitType];
            }
          }
        }
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "buildFactory") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const result = enqueueFactory(current, requester.country_iso3, msg.factoryType);
        if (result.ok) {
          if (!spendTreasury(current, requester.country_iso3, result.cost)) {
            const queue = current.factoryQueue ?? [];
            for (let i = queue.length - 1; i >= 0; i--) {
              if (queue[i]!.countryIso3 === requester.country_iso3 && queue[i]!.factoryType === msg.factoryType) {
                queue.splice(i, 1);
                break;
              }
            }
          }
        }
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "recruitCommander") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        recruitCommander(current, requester.country_iso3, msg.name);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "assignCommander") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        const commander = current.commanders?.[msg.commanderId];
        if (!requester || !commander || commander.countryIso3 !== requester.country_iso3) return;
        assignCommander(current, msg.commanderId, msg.armyId);
        commitState();
      } else if (msg.type === "setFormation") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        const army = current.armies?.[msg.armyId];
        if (!requester || !army || army.countryIso3 !== requester.country_iso3) return;
        setArmyFormation(current, msg.armyId, { front: msg.front, back: msg.back });
        commitState();
      } else if (msg.type === "buildEconomyBuilding") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const result = enqueueEconomyBuilding(current, requester.country_iso3, msg.buildingType);
        if (result.ok) {
          if (!spendTreasury(current, requester.country_iso3, result.cost)) {
            const queue = current.buildingQueue ?? [];
            for (let i = queue.length - 1; i >= 0; i--) {
              if (queue[i]!.countryIso3 === requester.country_iso3 && (queue[i] as { buildingType: string }).buildingType === msg.buildingType) {
                queue.splice(i, 1);
                break;
              }
            }
          }
        }
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "buildResearchBuilding") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const result = enqueueResearchBuilding(current, requester.country_iso3, msg.buildingType);
        if (result.ok) {
          if (!spendTreasury(current, requester.country_iso3, result.cost)) {
            const queue = current.buildingQueue ?? [];
            for (let i = queue.length - 1; i >= 0; i--) {
              if (queue[i]!.countryIso3 === requester.country_iso3 && (queue[i] as { buildingType: string }).buildingType === msg.buildingType) {
                queue.splice(i, 1);
                break;
              }
            }
          }
        }
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "launchMissile") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const lmResult = engineLaunchMissile(current, requester.country_iso3, msg.targetProvinceId, msg.missileType as import("@workspace/game-engine").MissileTypeId, msg.fromProvinceId as string | undefined);
        if (lmResult.ok) {
          commitState();
          gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
        }
      } else if (msg.type === "buildOilWell") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineBuildOilWell(current, requester.country_iso3, msg.provinceId);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "proposeTradeOffer") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineProposeTradeOffer(current, requester.country_iso3, msg.targetIso3, msg.sellOil, msg.goldReceived, msg.buyOil, msg.goldPaid);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "proposeMilitaryTradeOffer") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const sellerIso3 = msg.direction === "sell" ? requester.country_iso3 : msg.targetIso3;
        const buyerIso3 = msg.direction === "buy" ? requester.country_iso3 : msg.targetIso3;
        engineProposeMilitaryTradeOffer(
          current,
          requester.country_iso3,
          msg.targetIso3,
          sellerIso3,
          buyerIso3,
          msg.itemType as MilitaryMarketItemType,
          msg.quantity,
          msg.pricePerUnit,
        );
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "acceptTradeOffer") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const offer = current.tradeOffers?.find((item) => item.id === msg.offerId && item.status === "pending");
        if (!offer || offer.toIso3 !== requester.country_iso3) return;
        engineAcceptTradeOffer(current, msg.offerId);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "rejectTradeOffer") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const offer = current.tradeOffers?.find((item) => item.id === msg.offerId && item.status === "pending");
        if (!offer || offer.toIso3 !== requester.country_iso3) return;
        engineRejectTradeOffer(current, msg.offerId);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "counterTradeOffer") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const offer = current.tradeOffers?.find((item) => item.id === msg.originalOfferId && item.status === "pending");
        if (!offer || offer.toIso3 !== requester.country_iso3) return;
        engineCounterTradeOffer(current, msg.originalOfferId, requester.country_iso3, msg.sellOil, msg.goldReceived, msg.buyOil, msg.goldPaid);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "counterMilitaryTradeOffer") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const original = current.tradeOffers?.find((offer) => offer.id === msg.originalOfferId);
        if (!original || original.kind !== "military" || original.toIso3 !== requester.country_iso3) return;
        const counterId = engineCounterMilitaryTradeOffer(
          current,
          msg.originalOfferId,
          requester.country_iso3,
          msg.itemType as MilitaryMarketItemType,
          msg.quantity,
          msg.pricePerUnit,
        );
        if (counterId) {
          commitState();
          gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
        }
      } else if (msg.type === "buildArsenal") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineBuildArsenal(current, requester.country_iso3, msg.provinceId);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "buildPort") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineBuildPort(current, requester.country_iso3, msg.provinceId);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "enqueueMissileProduction") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineEnqueueMissileProduction(current, requester.country_iso3, msg.provinceId, msg.missileType as import("@workspace/game-engine").MissileTypeId);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "cancelMissileProduction") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineCancelMissileProduction(current, requester.country_iso3, msg.itemId);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "makePeace") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester || requester.country_iso3 !== msg.iso3) return;
        const result = peaceOffer(current, msg.iso3, msg.targetIso3, msg.demandedProvinceIds);
        if (result.ok) {
          // peaceOffer mutates province objects in-place (ownerCountryIso3).
          // The ownership useMemo depends on state?.provinces reference equality —
          // without a new container object it would skip the rescan and the map
          // would keep showing the old colors.  Shallow-copy here so the ref
          // changes and the useMemo detects the ownership transfer.
          current.provinces = { ...current.provinces };
          commitState();
          // Broadcast full state — peace changes province ownership, war lists,
          // occupation markers and war scores all at once; a full sync is safer
          // than a partial delta here.
          gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
        }
      } else if (msg.type === "proposeAlliance") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        // Human-to-human: create a pending offer + notify recipient.
        // Human-to-AI: let proposeAllianceToAI respond immediately.
        const targetIsHuman = playersRef.current.some((p) => p.country_iso3 === msg.targetIso3);
        if (targetIsHuman) {
          // The room roster is the authoritative source for human ownership.
          // Pass the target explicitly so a legacy/loaded GameState whose
          // controller type is still "ai" cannot suppress the notification.
          engineCreateAllianceOffer(current, requester.country_iso3, msg.targetIso3, msg.targetIso3);
        } else {
          engineProposeAlliance(current, requester.country_iso3, msg.targetIso3);
        }
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "acceptAllianceOffer") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineRespondToAllianceOffer(current, msg.offerId, true, requester.country_iso3);
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "rejectAllianceOffer") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineRespondToAllianceOffer(current, msg.offerId, false, requester.country_iso3);
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "breakAlliance") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineBreakAlliance(current, requester.country_iso3, msg.targetIso3);
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "callAlly") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineCallAllyToWar(current, requester.country_iso3, msg.allyIso3, msg.enemyIso3);
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "acceptAllyCall") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineAcceptAllyCall(current, msg.allyIso3, msg.enemyIso3);
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "rejectAllyCall") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineRejectAllyCall(current, msg.allyIso3);
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "markNotificationsRead") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester) return;
        engineMarkNotificationsRead(current, msg.ids);
        // No commit needed — this is a local UI-only update on the player's side
        // but we apply it to shared state so full syncs carry the read state.
      } else if (msg.type === "changeGovernment") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        if (requester.country_iso3 !== msg.iso3) return; // must own the country
        engineChangeGovernmentType(current, msg.iso3, msg.governmentType as GovernmentTypeId);
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "changeReligion") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        if (requester.country_iso3 !== msg.iso3) return; // must own the country
        engineChangeReligion(current, msg.iso3, msg.religion as ReligionInfo);
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "proposeForeignFactory") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        engineProposeForeignFactory(current, requester.country_iso3, msg.hostIso3, msg.factoryType as FactoryType);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "acceptForeignFactory") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        // Verify requester is the host of the proposal
        const proposal = current.foreignFactoryProposals?.find((p) => p.id === msg.proposalId);
        if (!proposal || proposal.hostIso3 !== requester.country_iso3) return;
        engineAcceptForeignFactory(current, msg.proposalId);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "rejectForeignFactory") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const proposal = current.foreignFactoryProposals?.find((p) => p.id === msg.proposalId);
        if (!proposal || proposal.hostIso3 !== requester.country_iso3) return;
        engineRejectForeignFactory(current, msg.proposalId);
        commitState();
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
      } else if (msg.type === "acceptMilitaryTradeOffer") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        // Verify the offer is addressed to this player
        const offer = current.tradeOffers?.find(
          (o) => o.id === msg.offerId && o.status === "pending" && o.kind === "military" &&
            o.militaryBuyerIso3 === requester.country_iso3,
        );
        if (!offer) return;
        engineAcceptTradeOffer(current, msg.offerId);
        commitState();
        buildAndSendDeltaRef.current?.();
      } else if (msg.type === "rejectMilitaryTradeOffer") {
        const requester = playersRef.current.find((p) => p.player_id === msg.playerId);
        if (!requester?.country_iso3) return;
        const offer = current.tradeOffers?.find(
          (o) => o.id === msg.offerId && o.status === "pending" && o.kind === "military" &&
            o.militaryBuyerIso3 === requester.country_iso3,
        );
        if (!offer) return;
        engineRejectTradeOffer(current, msg.offerId);
        commitState();
        buildAndSendDeltaRef.current?.();
      }
    });
    gameChannelRef.current = conn;
    // Non-host: request an immediate full sync on join/reconnect.
    // Also retry every 4 s if state still hasn't arrived — handles the race
    // where the host's DB load isn't complete when our first request lands.
    let retryTimer: ReturnType<typeof setInterval> | null = null;
    if (!isHost) {
      conn.send({ type: "requestFullState", playerId });
      retryTimer = setInterval(() => {
        if (!stateRef.current) conn.send({ type: "requestFullState", playerId });
        else if (retryTimer !== null) { clearInterval(retryTimer); retryTimer = null; }
      }, 4000);
    }
    return () => {
      conn.close();
      if (retryTimer !== null) clearInterval(retryTimer);
    };
  }, [roomId, isHost, playerId]);

  // Host-only: pure simulation loop (tick + AI + army movement).
  // Tick rate: 1 Hz fixed. Network broadcast is handled by a separate
  // setInterval(200 ms) effect below — the O(4000) province diff and
  // WebSocket send never compete with the RAF rendering pipeline.
  //
  // ── Task-slicing architecture ──────────────────────────────────────────
  // Per-day work is split across time to eliminate the "new day freeze":
  //
  //   [tick frame]  tickState core (military, buildings, research, relations)
  //                 + defer economy (pop + treasury) to setTimeout(0) macrotask
  //                 + reset aiBatchIndex to 0 so AI cycle restarts
  //   [+0 ms]       setTimeout fires: tickProvincePopulation + tickTreasury
  //   [every 100ms] AI batch: tickAIBatch(state, batchIndex++, AI_BATCHES)
  //                 → ~20 countries per call instead of ~200 at once
  //
  // React state updates (HUD, panels, date) are driven by the broadcast
  // setInterval, not by this loop — no setState calls here at all.
  useEffect(() => {
    if (!isHost) return;
    let lastTickTime = performance.now();
    let lastMoveTime = performance.now();
    // ── AI staggering: spread ~200 AI countries across AI_BATCHES × 100ms slots
    const AI_BATCHES    = 10;   // 10 slots per second
    const AI_BATCH_MS   = 100;  // one batch every 100 ms
    let aiBatchIndex    = 0;    // which batch fires next
    let lastAIBatchTime = 0;    // last time an AI batch ran
    const MOVE_RATE_MS  = ARMY_MOVE_RATE_MS; // 5 Hz army-movement stepping
    let rafId: number;
    const loop = () => {
      const now = performance.now();
      const current = stateRef.current;

      // ── Tick (game logic core) ────────────────────────────────────────
      // The tick runs at a fixed 1 Hz regardless of game speed.  Only the
      // core simulation (military, buildings, research, relation drift) runs
      // synchronously here; province economy and AI are deferred (see below).
      if (current && !current.paused) {
        const tickMs = 1000;
        if (now - lastTickTime >= tickMs) {
          if (now - lastTickTime > tickMs * 2) lastTickTime = now - tickMs;
          lastTickTime += tickMs;

          try {
            // Core tick: military / buildings / research / relation drift.
            // skipEconomy: population + treasury deferred to setTimeout(0).
            // skipAI: AI run in staggered 100ms batches (see below).
            // skipMovement: army movement on its own 5 Hz cadence.
            tickState(current, { skipMovement: true, skipEconomy: true, skipAI: true });
            // Alliance offers are resolved separately because multiplayer
            // intentionally skips the monolithic AI tick above.
            engineTickAIAllianceOfferResponses(current);
          } catch (tickErr) {
            console.error("[MP host] tickState error (loop continues):", tickErr);
          }

          // ── Deferred economy (task-slice #1) ──────────────────────────
          // tickProvincePopulation + tickTreasury are O(4000) but don't
          // affect army/ownership display; running them in a setTimeout(0)
          // macrotask lets the browser paint the current frame first.
          const econState = current; // stable ref — state is mutated in-place
          setTimeout(() => {
            try {
              tickProvincePopulation(econState);
              tickTreasury(econState);
              tickOil(econState);
              engineTickTradeOffers(econState);
              // These are called by tickState in single-player (skipAI=false) but
              // skipped in the multiplayer staggered-AI path (skipAI=true).
              // Adding them here ensures bots build shipyards and ports over time,
              // giving them the prerequisites to recruit naval units — matching
              // single-player behaviour.  Both functions have built-in per-country
              // staggering (every 300 / 250 ticks) so calling them every game tick
              // is safe and does not cause redundant work.
              engineTickAIMilitaryFactoryConstruction(econState);
              engineTickAIPortConstruction(econState);
              // Safety cap: tradeOffers should not grow unboundedly
              if (econState.tradeOffers && econState.tradeOffers.length > 200) {
                econState.tradeOffers = econState.tradeOffers.slice(-200);
              }
            } catch (econErr) {
              console.error("[MP host] economy tick error (loop continues):", econErr);
            }
          }, 0);

          // Reset AI batch cycle so all 10 batches run in the coming second.
          // Also reset lastAIBatchTime to `now` so batch 0 doesn't fire in
          // the *same* rAF frame as tickState.  Without this reset, batch 0
          // fires immediately (lastAIBatchTime is ~900 ms stale from the
          // previous cycle's batch 9), stacking tickState + tickAIBatch(0)
          // into one frame and causing the visible drop on every day change.
          aiBatchIndex = 0;
          lastAIBatchTime = now;

          // Advance the calendar at the game's speed setting so the smooth
          // clock (base + elapsed * speed) stays in sync with dayOffset.
          // At speed=1: +1/s, speed=3: +3/s — matches SmoothGameDate formula.
          const nextDay = dayOffsetRef.current + Math.max(1, current.speed ?? 1);
          dayOffsetRef.current = nextDay;
          smoothDayRef.current = { base: nextDay, time: performance.now() };

          // bumpArmyTickMarker is URGENT — resets LERP window in GameMapTickDriver
          // so canvas extrapolation doesn't overshoot after a tick boundary.
          lastTickAtRef.current = performance.now();

          sendCoordRef.current.pendingSend = true;
          // React state (HUD, panels, date) is driven by the broadcast
          // setInterval macrotask (200 ms) — no setState call here.
        }
      } else if (current?.paused) {
        lastTickTime = now;
      }

      // ── AI batches (staggered across 1 s, one batch per 100 ms) ──────
      // Instead of running all ~200 AI countries at tick time, we fire 1/10
      // of them every 100 ms.  Each call does ~20 countries → ~0.3 ms vs
      // ~3 ms for the whole lot — imperceptible rather than a visible spike.
      if (current && !current.paused && aiBatchIndex < AI_BATCHES) {
        if (now - lastAIBatchTime >= AI_BATCH_MS) {
          lastAIBatchTime = now;
          try {
            tickAIBatch(current, aiBatchIndex, AI_BATCHES);
          } catch (aiErr) {
            console.error("[MP host] AI batch error (loop continues):", aiErr);
          }
          aiBatchIndex++;
          sendCoordRef.current.pendingSend = true; // AI may have changed province ownership / armies
        }
      }

      // ── Army movement stepping (fixed 5 Hz, independent of game speed) ──
      if (current && !current.paused) {
        if (now - lastMoveTime >= MOVE_RATE_MS) {
          const dtSec = Math.min(0.5, (now - lastMoveTime) / 1000);
          lastMoveTime = now;
          // Snapshot province IDs of moving armies before stepping so we can
          // detect which ones cross into a new province this tick.
          const prevProvinces: Record<string, string> = {};
          for (const id in current.armies) {
            const a = current.armies[id];
            if (a && a.order.type === "move") prevProvinces[id] = a.provinceId;
          }
          let moved = false;
          try {
          moved = advanceArmyMovement(current, current.speed * dtSec);
          } catch (moveErr) {
            console.error("[MP host] army movement error (loop continues):", moveErr);
          }
          if (moved) {
            // Broadcast ARMY_MOVE_COMMAND for each army that advanced to the next
            // province this tick. Non-host clients use these to reset their local
            // departure timer and begin animating the new step from wall-clock 0.
            const gameSpd = current.speed;
            for (const id in prevProvinces) {
              const a = current.armies?.[id];
              if (a && a.order.type === "move" && a.provinceId !== prevProvinces[id]) {
                const stepStartWallTime = Date.now();
                const stepDurationMs = Math.round(1000 / Math.max(0.01, armyEffectiveSpeed(a) * gameSpd));
                gameChannelRef.current?.send({
                  type: "ARMY_MOVE_COMMAND",
                  armyId: id,
                  army: { ...a, order: { ...a.order, stepProgress: 0 } },
                  stepStartWallTime,
                  stepDurationMs,
                } as GameChannelMessage);
                // Host also tracks its own departure for smooth command-driven animation
                clientArmyDeparturesRef.current.set(id, { stepStartWallTime, stepDurationMs });
              }
            }
            // Clear departure for armies that finished moving this tick
            for (const id in prevProvinces) {
              const a = current.armies?.[id];
              if (!a || a.order.type !== "move") {
                clientArmyDeparturesRef.current.delete(id);
              }
            }
            lastTickAtRef.current = performance.now();
            sendCoordRef.current.pendingSend = true;
            // React state update driven by the broadcast setInterval.
          }
        }
      } else if (current?.paused) {
        lastMoveTime = now;
      }

      // Network broadcast is handled by the setInterval-based broadcast loop
      // below — O(4000) province diff runs as a macrotask, not inside RAF.

      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isHost]);

  // ── Host broadcast loop (200 ms setInterval, decoupled from RAF) ─────────
  //
  // Runs the O(4000) province diff + WebSocket delta send as a macrotask
  // (setInterval), so it never competes with requestAnimationFrame and the
  // 60 fps canvas pipeline. Previously this work ran inside the RAF loop at
  // up to 10 Hz, occupying the same thread slot as screen rendering.
  //
  // HOST CLIENT-MODE: This loop also drives all host React state updates
  // (HUD, panels, income, date) so the host's display follows the same
  // broadcast-rate cadence as non-host clients. The RAF simulation loop
  // no longer calls setState — all React rendering originates here as a
  // 5 Hz macrotask, keeping the animation pipeline uncontested.
  //
  // LOCALHOST OPTIMIZATION: Because doBroadcast directly updates armiesRef
  // after each send, the host's canvas never needs a WebSocket round-trip
  // to see its own state — the ref update is synchronous and zero-latency,
  // equivalent to the host acting as a locally-connected client.
  useEffect(() => {
    if (!isHost) return;

    let provArmySnap: Map<string, number> | null = null;
    let provOwnerSnap: Map<string, string> | null = null;
    let armySnapshot: Record<string, ArmyState> | null = null;
    let lastFullSend = 0;
    let lastSlowSend = 0;
    let lastHudUpdate = 0;
    let lastDayOffsetUpdate = 0;

    const FULL_RATE_MS = 4000; // 4 s safety-net full-state checkpoint (was 12 s)
    const SLOW_RATE_MS = 500;  // 2 Hz slow-changing fields (relations)
    const REACT_HUD_MS = 200;  // 5 Hz React HUD update cap (same as broadcast)

    const doBroadcast = () => {
      const current = stateRef.current;
      if (!current) return;
      const coord = sendCoordRef.current;
      if (!coord.pendingSend) return;

      const perfNow = performance.now();
      const wallNow = Date.now();

      // ── Province-level delta ──────────────────────────────────────────────
      // Two flat Maps avoid allocating 4000 small objects per broadcast cycle.
      const changedProvs: Record<string, { army?: number; ownerCountryIso3?: string }> = {};
      const aSnap = provArmySnap ?? new Map<string, number>();
      const oSnap = provOwnerSnap ?? new Map<string, string>();
      for (const id in current.provinces) {
        const prov = current.provinces[id]!;
        const prevArmy = aSnap.get(id);
        const prevOwner = oSnap.get(id);
        const diff: { army?: number; ownerCountryIso3?: string } = {};
        if (prevArmy === undefined || prevArmy !== prov.army) diff.army = prov.army;
        if (prevOwner === undefined || prevOwner !== prov.ownerCountryIso3) diff.ownerCountryIso3 = prov.ownerCountryIso3;
        if (diff.army !== undefined || diff.ownerCountryIso3 !== undefined) changedProvs[id] = diff;
        aSnap.set(id, prov.army);
        oSnap.set(id, prov.ownerCountryIso3);
      }
      provArmySnap = aSnap;
      provOwnerSnap = oSnap;

      // ── Army-level delta ──────────────────────────────────────────────────
      const armiesNow = current.armies ?? {};
      const changedArmies: Record<string, ArmyState | null> = {};
      let hasArmyChange = false;
      for (const id in armiesNow) {
        const army = armiesNow[id]!;
        const prevArmy = armySnapshot?.[id];
        if (!prevArmy || !armiesEqual(prevArmy, army)) { changedArmies[id] = army; hasArmyChange = true; }
      }
      if (armySnapshot) {
        for (const id in armySnapshot) {
          if (!(id in armiesNow)) { changedArmies[id] = null; hasArmyChange = true; }
        }
      }
      let hasProvChange = false;
      for (const _ in changedProvs) { hasProvChange = true; break; }

      const sendSlow = perfNow - lastSlowSend >= SLOW_RATE_MS;

      gameChannelRef.current?.send({
        type: "delta",
        serverTs: wallNow,
        dayOffset: dayOffsetRef.current,
        tick: current.tick,
        speed: current.speed,
        paused: current.paused,
        provinces: hasProvChange ? changedProvs : undefined,
        armies: hasArmyChange ? changedArmies : undefined,
        treasury: current.treasury,
        buildingQueue: current.buildingQueue,
        economyBuildings: current.economyBuildings,
        researchBuildings: current.researchBuildings,
        factoryQueue: current.factoryQueue,
        militaryFactories: current.militaryFactories,
        commanders: current.commanders,
        researchPoints: current.researchPoints,
        // warsByCountry and atWarWith on every delta — war declarations must
        // propagate to clients immediately so battle icons and border-crossing
        // are always correct.  Payload is tiny (few entries in typical game).
        warsByCountry: current.warsByCountry,
        atWarWith: current.atWarWith,
         // Host-authoritative visibility setting; keep it on the fast delta
         // path so every map updates immediately after the host toggles it.
         fogOfWar: current.fogOfWar,
        countryRelations: sendSlow ? current.countryRelations : undefined,
        countryOverrides: sendSlow ? current.countryOverrides : undefined,
        // Occupation/liberation timers on EVERY delta (always, even when empty)
        // so non-host clients clear their progress bars the moment a timer is
        // deleted on the host — e.g. when the defending army arrives and the
        // occupation is instantly cancelled. Without the empty-object send,
        // clients would keep stale bars until the next 4s full-state checkpoint.
        occupationTimers: current.occupationTimers ?? {},
        liberationTimers: current.liberationTimers ?? {},
        occupiedProvinces: current.occupiedProvinces ?? {},
        warScores: current.warScores,
        // Trade offers must be on every delta so players see AI/human offers in
        // real-time instead of waiting up to 4 s for the full-state checkpoint.
        tradeOffers: current.tradeOffers ?? [],
        // Alliance data on every slow cycle — changes infrequently but must propagate.
        alliancesWith: sendSlow ? current.alliancesWith : undefined,
        allianceOffers: sendSlow ? current.allianceOffers : undefined,
        // Notifications on every delta so border-pass / alliance results reach
        // the recipient immediately rather than waiting up to 500 ms.
        gameNotifications: current.gameNotifications,
        // Religion state on every slow cycle — changes only when a player
        // switches their state religion, but all clients need the update so
        // foreign-country panels show the correct religion.
        countryReligions: sendSlow ? current.countryReligions : undefined,
        religionCooldowns: sendSlow ? current.religionCooldowns : undefined,
        // Naval: provincePorts on EVERY delta — port completions are processed
        // by tickState (inside the RAF loop) and there is no dedicated full-state
        // broadcast for them, so non-host clients would see a stale NavalPanel
        // for up to 4 s without this.  The payload is a small flat object
        // (only coastal provinces that own at least one port).
        provincePorts: current.provincePorts ?? {},
        // Oil wells on every delta — same reasoning as provincePorts: well
        // completions happen in the tick loop without a separate full-state send.
        oilWells: current.oilWells ?? {},
        // Oil balance on every delta — naval movement deducts oil in the 5 Hz
        // movement loop (advanceArmyMovement) and tickOil adds production each
        // second; clients must see both changes promptly so the resource display
        // stays accurate and the low-fuel halt logic fires correctly.
        oil: current.oil ?? {},
      });

      // Snapshot must be a REAL copy — not a reference to the live armies
      // object. The engine mutates ArmyState objects in-place (stepProgress,
      // morale, fatigue, provinceId on province crossing, etc.), so if
      // armySnapshot === armiesNow, prevArmy === army on every broadcast and
      // armiesEqual() returns true for everything — army changes are NEVER
      // detected and deltas never carry army updates.
      // Shallow-copy the map + each army + its order so the snapshot captures
      // values at this exact moment, independent of future mutations.
      {
        const snap: Record<string, ArmyState> = {};
        for (const id in armiesNow) {
          const a = armiesNow[id]!;
          snap[id] = { ...a, order: { ...a.order } as ArmyState["order"] };
        }
        armySnapshot = snap;
      }
      if (sendSlow) lastSlowSend = perfNow;

      // HOST CLIENT-MODE: update armiesRef from the broadcast snapshot so
      // the canvas is driven by the same throttled cycle as non-host clients.
      // armiesNow is the live reference mutated in-place by the simulation,
      // so the canvas still sees continuous updates between broadcasts.
      armiesRef.current = armiesNow;

      // HOST CLIENT-MODE: drive React state from this macrotask, never from
      // the RAF loop. Keeps React rendering out of the animation pipeline.
      // Only create a new armies reference when armies actually changed (province
      // change, army added/removed). For in-progress stepProgress mutations
      // the existing reference is reused — GameMapTickDriver's memo correctly
      // bails out on those frames, cutting prop-driven re-renders from 5 Hz
      // down to the actual rate of structural army events.
      if (perfNow - lastHudUpdate >= REACT_HUD_MS) {
        lastHudUpdate = perfNow;
        setState((prev) => prev ? {
          ...current,
          armies: hasArmyChange ? { ...armiesNow } : (prev.armies ?? armiesNow),
          // Always create a new occupiedProvinces reference so GameMap's
          // drawBase useEffect (which uses referential equality as its trigger)
          // detects in-place engine mutations (occupation timer completions).
          // Without this spread the reference stays the same across broadcasts
          // and the stripes never appear until the next commitState() call.
          occupiedProvinces: { ...(current.occupiedProvinces ?? {}) },
        } : prev);
        if (perfNow - lastDayOffsetUpdate >= 1000) {
          lastDayOffsetUpdate = perfNow;
          setDayOffset(dayOffsetRef.current);
        }
      }

      coord.pendingSend = false;
      coord.forceNow = false;

      // 4 s full-state checkpoint (safety net for reconnecting clients)
      if (perfNow - lastFullSend >= FULL_RATE_MS) {
        gameChannelRef.current?.send({ type: "state", state: current, dayOffset: dayOffsetRef.current });
        lastFullSend = perfNow;
      }
    };

    // Expose doBroadcast so commitState() can trigger an immediate send for
    // player actions (attack, moveArmy, setSpeed, etc.) — no 200 ms wait.
    buildAndSendDeltaRef.current = doBroadcast;
    const intervalId = setInterval(doBroadcast, 200);
    return () => {
      clearInterval(intervalId);
      buildAndSendDeltaRef.current = null;
    };
  }, [isHost]);

  // Smooth day-counter fallback — only advances the anchor, never rewinds it.
  //
  // WHY the guard is critical:
  // setDayOffset is always wrapped in startTransition (low priority). When
  // several deltas arrive in quick succession, React batches them; the last
  // value wins and the effect fires once (fine). BUT if a stale transition
  // from a few frames ago commits AFTER a newer one (can happen when React
  // interrupts + re-queues concurrent work), the effect would receive an
  // older dayOffset and reset smoothDayRef.time to NOW with a SMALLER base,
  // making the clock visibly jump backward (6 Jan → 4 Jan).
  //
  // The forward-only guard prevents that. The refs are already updated
  // eagerly (synchronously in the delta/state handlers and host RAF loop)
  // so the smooth clock never actually needs this effect to advance — it
  // is purely a safety-net for initialization and edge cases.
  useEffect(() => {
    if (dayOffset > smoothDayRef.current.base) {
      smoothDayRef.current = { base: dayOffset, time: performance.now() };
    }
  }, [dayOffset]);

  // Host-only: periodic autosave so the room can be resumed later.
  useEffect(() => {
    if (!isHost) return;
    const id = setInterval(() => {
      if (stateRef.current) persistRoomState(roomId, stateRef.current, dayOffsetRef.current);
    }, 15000);
    return () => clearInterval(id);
  }, [isHost, roomId]);


  const prevOwnershipRef = useRef<Record<string, string> | undefined>(undefined);
  const ownership = useMemo(() => {
    if (!state) return undefined;
    const prev = prevOwnershipRef.current;
    const provinces = state.provinces;
    if (prev) {
      let changed = false;
      for (const id in provinces) {
        if (prev[id] !== provinces[id]!.ownerCountryIso3) { changed = true; break; }
      }
      if (!changed) return prev;
    }
    const next: Record<string, string> = {};
    for (const id in provinces) next[id] = provinces[id]!.ownerCountryIso3;
    prevOwnershipRef.current = next;
    return next;
  // Depend on state.provinces, not the full state object — army-movement
  // deltas create a new `state` ref every 200 ms but leave `state.provinces`
  // unchanged, so skipping the 4000-province ownership scan on those frames
  // eliminates a big source of non-host stutter.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.provinces]);

  const attackTargetIds = useMemo(() => {
    if (!state || !selectedSourceProvinceId || !myCountryIso3) return undefined;
    const source = state.provinces[selectedSourceProvinceId];
    const staticSource = PROVINCES_BY_ID.get(selectedSourceProvinceId);
    if (!source || !staticSource) return undefined;
    const myWars = state.warsByCountry?.[myCountryIso3] ?? [];
    const ids = new Set<string>();
    for (const neighborId of staticSource.neighbors) {
      const neighbor = state.provinces[neighborId];
      if (
        neighbor &&
        neighbor.ownerCountryIso3 !== source.ownerCountryIso3 &&
        myWars.includes(neighbor.ownerCountryIso3)
      ) {
        ids.add(neighborId);
      }
    }
    return ids;
  }, [state, selectedSourceProvinceId, myCountryIso3]);

  // Memoised `atWarWith` — must live here (before the early-return guard) so
  // it obeys the rules of hooks. The inline `?? []` on every render creates a
  // new array reference each time, breaking GameMapTickDriver's `memo` check
  // and causing an unnecessary re-render chain on every MultiplayerGame update.
  // Using useMemo keeps the reference stable between renders when wars haven't
  // changed, so memo can correctly bail out.
  const atWarWith = useMemo(
    () => state?.warsByCountry?.[myCountryIso3 ?? ""] ?? [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state?.warsByCountry, myCountryIso3],
  );

  // NOTE: all hooks below must run on every render (even before state/room/country
  // are ready) — hooks can't be called conditionally or after an early
  // return, or React throws "Rendered more hooks than during the previous render."

  /* ── Decoupling: logic vs. render ──────────────────────────────────────
     The host simulates and broadcasts state once per second; only the
     map's army movement needs a higher-frequency clock to glide smoothly
     between broadcasts. That interpolation now lives inside
     <GameMapTickDriver> so this page (header, panels, chat, popups) only
     re-renders once per second, at the same pace state actually arrives —
     not on every animation frame. */

  const stats = useMemo(
    // Use stateRef.current (always the latest committed state) rather than
    // the closure-captured `state`.  `state` is NOT listed in deps to avoid
    // O(4000 provinces) recomputation 10×/sec on army-movement deltas — stats
    // only need to refresh once per game-day.  But without `state` in deps,
    // the closure would capture the *initial* null state and never update it.
    // stateRef.current is always fresh (set in the render body) so it gives
    // the correct state at the moment dayOffset changes without the dep cost.
    () => computeCountryStats(stateRef.current, myCountryIso3, dayOffset),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dayOffset, myCountryIso3],
  );

  const ecoDetails = useMemo(() => {
    const s = stateRef.current;
    if (!s || !myCountryIso3) return undefined;
    const eco = countryEconomySnapshot(s, myCountryIso3);
    return {
      agriIncome: eco.agriculture,
      tradeIncome: eco.trade,
      totalIncome: eco.agriculture + eco.trade,
      armyExp: eco.armyUpkeep,
      mgmtExp: eco.management,
      totalExp: eco.armyUpkeep + eco.management,
      dailyBal: eco.balance,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayOffset, myCountryIso3]);

  const playersConfig = useMemo(() => {
    const panelPlayers: PlayerInfo[] = players.map((p) => ({
      player_id: p.player_id,
      name: p.name,
      is_admin: p.is_admin,
      country_iso3: p.country_iso3,
    }));
    return {
      players: panelPlayers,
      hostPlayerId: room?.host_player_id ?? "",
      myPlayerId: playerId,
      isAdmin: isHost,
      isOriginalHost,
      onTransfer: (target: PlayerInfo) => {
        transferAdmin(roomId, playerId, target.player_id).catch(() => {});
      },
      onKick: (target: PlayerInfo) => {
        kickPlayer(roomId, target.player_id).catch(() => {});
      },
      onBan: (target: PlayerInfo) => {
        banPlayer(roomId, target.player_id, target.name, playerId).catch(() => {});
      },
      onReclaimAdmin: () => {
        const currentAdmin = players.find((p) => p.is_admin);
        if (currentAdmin && currentAdmin.player_id !== playerId) {
          transferAdmin(roomId, currentAdmin.player_id, playerId).catch(() => {});
        }
      },
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, room, playerId, isHost, isOriginalHost, roomId]);

  // NOTE: these must stay above the `if (!state...) return` guard below —
  // they're hooks (useCallback), and hooks can never run conditionally.
  const handleArmyClick = useCallback((armyId: string) => {
    setSelectedArmyId((prev) => (prev === armyId ? null : armyId));
  }, []);

  const handleArmyContextMenu = useCallback((armyId: string, _iso3: string, screenX: number, screenY: number) => {
    setArmyPopup({ armyId, screenX, screenY });
  }, []);

  const handleArmyBoxSelect = useCallback((armyIds: string[]) => setSelectedArmyIds(armyIds), []);

  /**
   * Shared client-side prediction for army moves — used by BOTH handleProvinceClick
   * and handleProvinceContextMenu so left-click and right-click have identical
   * zero-latency animation behaviour.
   *
   * Handles naval path computation correctly:
   *  • Sea zone → sea zone: findSeaPath
   *  • Land port → sea zone: PROVINCE_SEA_ZONES departure zone → findSeaPath
   *  • Naval army → land port: direct [targetProvinceId]
   *  • Land army: diplomacy-aware findDiplomacyAwarePath
   */
  const applyOptimisticMove = useCallback((armyId: string, targetProvinceId: string) => {
    if (isHost || !armiesRef.current) return;
    const currentArmy = armiesRef.current[armyId];
    if (!currentArmy || currentArmy.countryIso3 !== myCountryIso3) return;
    let path: string[];
    if (isNavalArmy(currentArmy) || isTransportArmy(currentArmy)) {
      if (isSeaZone(targetProvinceId)) {
        if (isSeaZone(currentArmy.provinceId)) {
          // Sea → Sea: use sea path finder
          const seaPath = findSeaPath(currentArmy.provinceId, targetProvinceId);
          path = seaPath ? seaPath.slice(1) : [targetProvinceId];
        } else {
          // Land port → Sea zone: PROVINCE_SEA_ZONES to find departure zone
          const depZoneId = PROVINCE_SEA_ZONES[currentArmy.provinceId];
          if (depZoneId && SEA_ZONES_BY_ID.has(depZoneId)) {
            const seaPath = depZoneId === targetProvinceId
              ? [depZoneId]
              : findSeaPath(depZoneId, targetProvinceId);
            path = seaPath ? seaPath : [targetProvinceId];
          } else {
            path = [targetProvinceId];
          }
        }
      } else {
        // Naval/transport army docking at a land port province
        path = [targetProvinceId];
      }
    } else {
      // Use the same ownership/war/border-pass rules as the host. The old
      // generic findLandPath() could draw an optimistic route through a
      // neutral country (for example Mozambique → Malawi), even though the
      // authoritative moveArmy() would reject that order.
      const liveState = stateRef.current;
      const landPath = liveState
        ? findDiplomacyAwarePath(
            liveState,
            currentArmy.countryIso3,
            currentArmy.provinceId,
            targetProvinceId,
          )
        : null;
      if (!landPath) return;
      path = landPath.slice(1);
    }
    if (path.length === 0) return; // already at destination
    optimisticMovesRef.current.set(armyId, {
      originalArmy: currentArmy,
      targetProvinceId,
      sentAt: performance.now(),
    });
    const predictedArmy: ArmyState = { ...currentArmy, order: { type: "move", path, stepProgress: 0 } };
    armiesRef.current = { ...armiesRef.current, [armyId]: predictedArmy };
    const predStepMs = Math.round(1000 / Math.max(0.01, armyEffectiveSpeed(predictedArmy) * speedRef.current));
    clientArmyDeparturesRef.current.set(armyId, { stepStartWallTime: Date.now(), stepDurationMs: predStepMs });
    lastTickAtRef.current = performance.now();
    startTransition(() => {
      setState((prev) => {
        if (!prev) return prev;
        return { ...prev, armies: { ...prev.armies, [armyId]: predictedArmy } };
      });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, myCountryIso3]);

  const handleProvinceClick = useCallback((provinceId: string, ownerIso3: string, navPos?: [number, number]) => {
    setForeignPanel(null);
    if (!state || !myCountryIso3) return;

    // Missile targeting mode: fire missile at clicked province
    const missileMode = missileLaunchModeRef.current;
    if (missileMode) {
      if (ownerIso3 === myCountryIso3) {
        toast({ title: "Geçersiz Hedef", description: "Kendi ilinizi hedef alamazsınız.", variant: "destructive" });
        return;
      }
      // Send missile action to host
      gameChannelRef.current?.send({ type: "launchMissile", targetProvinceId: provinceId, missileType: missileMode.type, fromProvinceId: missileMode.fromProvinceId, playerId });
      const def = MISSILE_DEFS[missileMode.type];
      const provName = PROVINCES_BY_ID.get(provinceId)?.name ?? provinceId;
      toast({ title: `🚀 ${def.labelTr} Fırlatıldı`, description: `${provName} hedef alındı.` });
      // Optimistically show flight animation, then explosion after flight
      const now = performance.now();
      const flightMs = def.flightMs ?? 2000;
      const fromProv = missileMode.fromProvinceId;
      missileFlightsRef.current = [
        ...missileFlightsRef.current.filter((f) => now - f.startMs < f.durationMs + 500),
        { id: `flight-${provinceId}-${Date.now()}`, fromProvinceId: fromProv, toProvinceId: provinceId, startMs: now, durationMs: flightMs, type: missileMode.type },
      ];
      missileImpactsRef.current = [
        ...missileImpactsRef.current.filter((i) => now - i.startMs < 5500),
        { id: `${provinceId}-${Date.now()}`, provinceId, startMs: now + flightMs, type: missileMode.type },
      ];
      // Play missile fly sound, then explosion after flight
      setMissileLaunchMode(null);
      return;
    }

    // Building placement mode: clicks select/deselect target provinces
    const bm = buildingModeRef.current;
    if (bm) {
      if (ownerIso3 !== myCountryIso3) return;
      if (bm.category === "oil_well") {
        if (!OIL_PROVINCES.has(provinceId)) {
          toast({ title: "Petrol Yok", description: "Bu ilde petrol çıkarılamaz.", variant: "destructive" });
          return;
        }
      }
      if (bm.category === "port") {
        if (!isPortAllowedProvince(provinceId)) {
          toast({ title: "Liman İzni Yok", description: "Liman yalnızca onaylı kıyı illerine inşa edilebilir.", variant: "destructive" });
          return;
        }
      }
      setBuildProvinces((prev) =>
        prev.includes(provinceId) ? prev : [...prev, provinceId]
      );
      return;
    }

    // Retreat mode: next province click picks the retreat destination
    if (retreatingArmyId) {
      if (ownerIso3 !== myCountryIso3) {
        toast({ title: "Geçersiz Hedef", description: "Yalnızca kendi bölgelerinize geri çekilebilirsiniz.", variant: "destructive" });
        return;
      }
      gameChannelRef.current?.send({ type: "retreatArmy", armyId: retreatingArmyId, targetProvinceId: provinceId, playerId });
      setRetreatingArmyId(null);
      toast({ title: "🚩 Geri Çekilme Emri Verildi", description: "Ordu %15 morale kaybıyla geri çekiliyor." });
      return;
    }

    const p = state.provinces[provinceId];
    const ownerOverride = state.countryOverrides?.[ownerIso3];

    // ── Army selected → left-click moves army (same as right-click / context menu) ──
    // When army is selected, clicking ANY province (own or enemy) issues a move order.
    // Fetih (conquest): declare war → select army → left-click enemy province →
    // army walks there → occupation timer starts → province captured after 4s.
    // Savunma: if own province is being occupied, sending army there instantly
    // cancels the occupation timer (see tickOccupation in engine.ts).
    if (selectedArmyIds.length > 0) {
      if (livePaused) {
        toast({ title: "Oyun Duraklatıldı", description: "Zaman dururken ordu hareket ettiremezsiniz.", variant: "destructive" });
        setSelectedArmyIds([]);
        setArmyPopup(null);
        return;
      }
      const now = performance.now();
      let anySent = false;
      let firstSentArmy: ArmyState | undefined;
      for (const armyId of selectedArmyIds) {
        const lastSent = armyMoveThrottleRef.current.get(armyId) ?? 0;
        if (now - lastSent < MOVE_ARMY_THROTTLE_MS) continue;
        armyMoveThrottleRef.current.set(armyId, now);
        gameChannelRef.current?.send({ type: "moveArmy", armyId, targetProvinceId: provinceId, playerId, navPos });
        applyOptimisticMove(armyId, provinceId);
        if (!firstSentArmy) firstSentArmy = armiesRef.current?.[armyId];
        anySent = true;
      }
      if (anySent) playSound(firstSentArmy && isNavalArmy(firstSentArmy) ? "navalMove" : "armyMarch");
      setSelectedArmyIds([]);
      setArmyPopup(null);
      return;
    }
    if (selectedArmyId) {
      if (livePaused) {
        toast({ title: "Oyun Duraklatıldı", description: "Zaman dururken ordu hareket ettiremezsiniz.", variant: "destructive" });
        setSelectedArmyId(null);
        setArmyPopup(null);
        return;
      }
      const now = performance.now();
      const lastSent = armyMoveThrottleRef.current.get(selectedArmyId) ?? 0;
      if (now - lastSent >= MOVE_ARMY_THROTTLE_MS) {
        armyMoveThrottleRef.current.set(selectedArmyId, now);
        gameChannelRef.current?.send({ type: "moveArmy", armyId: selectedArmyId, targetProvinceId: provinceId, playerId, navPos });
        applyOptimisticMove(selectedArmyId, provinceId);
        const _movingArmy = armiesRef.current?.[selectedArmyId];
        playSound(_movingArmy && isNavalArmy(_movingArmy) ? "navalMove" : "armyMarch");
      }
      setSelectedArmyId(null);
      setArmyPopup(null);
      return;
    }

    if (ownerIso3 === myCountryIso3) {
      setSelectedSourceProvinceId(provinceId);
      if (p) {
        setProvinceInfo({
          provinceId,
          ownerCountryIso3: ownerIso3,
          population: p.population,
          army: p.army,
          isOwn: true,
          nameOverride: ownerOverride?.name,
          flagId: ownerOverride?.flagId,
          economyBuildings: state.economyBuildings?.[ownerIso3],
          researchBuildings: state.researchBuildings?.[ownerIso3],
          oilWellLevel: state.oilWells?.[provinceId],
          buildingQueueForCountry: state.buildingQueue?.filter(q => q.countryIso3 === ownerIso3),
        });
      }
      return;
    }

    if (selectedSourceProvinceId) {
      const atWarWith = state.warsByCountry?.[myCountryIso3] ?? [];
      if (!atWarWith.includes(ownerIso3)) {
        setSelectedSourceProvinceId(null);
        toast({ title: t.game.attackFailed, description: t.store.declareWarFirst(countryDisplayName(ownerIso3, ownerOverride?.name ?? ownerIso3)), variant: "destructive" });
        return;
      }
      // Prefer the new army-move + occupation mechanic: find the player's army at
      // the source province and issue a moveArmy order. This uses the same
      // occupation-timer path as single-player (declare war → move army → 6s timer
      // → province captured) rather than the old instant-combat attackProvince.
      const armyAtSource = Object.values(state.armies ?? {}).find(
        (a) => a.countryIso3 === myCountryIso3 && a.provinceId === selectedSourceProvinceId,
      );
      if (armyAtSource) {
        const now = performance.now();
        const lastSent = armyMoveThrottleRef.current.get(armyAtSource.id) ?? 0;
        if (now - lastSent >= MOVE_ARMY_THROTTLE_MS) {
          armyMoveThrottleRef.current.set(armyAtSource.id, now);
          gameChannelRef.current?.send({ type: "moveArmy", armyId: armyAtSource.id, targetProvinceId: provinceId, playerId });
        }
      } else {
        // No army at the clicked source province — inform the player so they know
        // to select an army icon directly instead of clicking the province.
        toast({
          title: "Ordu Yok",
          description: "Bu bölgede ordunuz yok. Bir ordu seçip düşman bölgesine tıklayın.",
          variant: "destructive",
        });
      }
      setSelectedSourceProvinceId(null);
      return;
    }

    if (p) setProvinceInfo({
      provinceId, ownerCountryIso3: ownerIso3, population: p.population, army: p.army,
      nameOverride: ownerOverride?.name, flagId: ownerOverride?.flagId,
    }); // foreign province — no building data shown
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myCountryIso3, selectedSourceProvinceId, selectedArmyIds, selectedArmyId, state, playerId, toast, t, retreatingArmyId]);

  const handleProvinceContextMenu = useCallback((provinceId: string, ownerIso3: string, _screenX?: number, _screenY?: number, navPos?: [number, number]) => {
    // Building mode: right-click deselects a province
    if (buildingModeRef.current) {
      setBuildProvinces((prev) => prev.filter((id) => id !== provinceId));
      return;
    }

    if (!state || !myCountryIso3) return;

    if (selectedArmyIds.length > 0) {
      if (livePaused) {
        toast({ title: "Oyun Duraklatıldı", description: "Zaman dururken ordu hareket ettiremezsiniz.", variant: "destructive" });
        setSelectedArmyIds([]);
        setArmyPopup(null);
        return;
      }
      const now = performance.now();
      let anySent2 = false;
      let firstSentArmy2: ArmyState | undefined;
      for (const armyId of selectedArmyIds) {
        const lastSent = armyMoveThrottleRef.current.get(armyId) ?? 0;
        if (now - lastSent < MOVE_ARMY_THROTTLE_MS) continue; // throttled — drop duplicate
        armyMoveThrottleRef.current.set(armyId, now);
        gameChannelRef.current?.send({ type: "moveArmy", armyId, targetProvinceId: provinceId, playerId, navPos });
        applyOptimisticMove(armyId, provinceId);
        if (!firstSentArmy2) firstSentArmy2 = armiesRef.current?.[armyId];
        anySent2 = true;
      }
      if (anySent2) playSound(firstSentArmy2 && isNavalArmy(firstSentArmy2) ? "navalMove" : "armyMarch");
      setSelectedArmyIds([]);
      setArmyPopup(null);
      return;
    }
    if (selectedArmyId) {
      if (livePaused) {
        toast({ title: "Oyun Duraklatıldı", description: "Zaman dururken ordu hareket ettiremezsiniz.", variant: "destructive" });
        setSelectedArmyId(null);
        setArmyPopup(null);
        return;
      }
      const now = performance.now();
      const lastSent = armyMoveThrottleRef.current.get(selectedArmyId) ?? 0;
      if (now - lastSent >= MOVE_ARMY_THROTTLE_MS) {
        armyMoveThrottleRef.current.set(selectedArmyId, now);
        gameChannelRef.current?.send({ type: "moveArmy", armyId: selectedArmyId, targetProvinceId: provinceId, playerId, navPos });
        applyOptimisticMove(selectedArmyId, provinceId);
        const _movingArmy2 = armiesRef.current?.[selectedArmyId];
        playSound(_movingArmy2 && isNavalArmy(_movingArmy2) ? "navalMove" : "armyMarch");
      }
      setSelectedArmyId(null);
      setArmyPopup(null);
      return;
    }

    if (ownerIso3 === myCountryIso3) return;
    setProvinceInfo(null);
    // Build per-country stats from provinces
    let pCount = 0, pPop = 0, pArmy = 0;
    for (const prov of Object.values(state.provinces)) {
      if (prov.ownerCountryIso3 === ownerIso3) {
        pCount++; pPop += prov.population; pArmy += prov.army;
      }
    }
    const override = state.countryOverrides?.[ownerIso3];
    const targetWars = state.warsByCountry?.[ownerIso3] ?? [];
    const warsAt = targetWars.map((iso3) => ({
      iso3,
      nameOverride: state.countryOverrides?.[iso3]?.name,
      flagId: state.countryOverrides?.[iso3]?.flagId ?? null,
    }));
    setForeignPanel({
      iso3: ownerIso3,
      nameOverride: override?.name,
      flagId: override?.flagId,
      leaderName: COUNTRY_LEADERS[ownerIso3]?.name,
      leaderPhoto: COUNTRY_LEADERS[ownerIso3]?.photo,
      capital: COUNTRY_CAPITALS[ownerIso3],
      government: COUNTRY_GOVERNMENTS[ownerIso3],
      provinceCount: pCount,
      totalPop: pPop,
      totalArmy: pArmy,
      warsAt,
      // relation and alreadyAtWar are computed live from state in the JSX
      relation: 0,
      alreadyAtWar: false,
      religionOverride: state.countryReligions?.[ownerIso3],
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedArmyIds, selectedArmyId, playerId, myCountryIso3, state, applyOptimisticMove]);

  if (!state || !room || !myCountryIso3) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center relative overflow-hidden px-4">
        <img src={mainMenuBg} alt="" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-background/70 via-background/30 to-background/85" />
        <div className="absolute inset-0 bg-background/20" />

        <div className="relative z-10 flex flex-col items-center gap-6">
          <div className="flex flex-col items-center gap-1">
            <Crown className="w-8 h-8 text-primary drop-shadow-[0_2px_8px_hsl(40_70%_30%/0.8)] animate-pulse" fill="currentColor" />
            <h1 className="text-3xl sm:text-5xl font-serif tracking-widest text-primary drop-shadow-[0_2px_16px_hsl(40_70%_20%/0.9)] text-center">
              ERA OF NATIONS
            </h1>
            <div className="flex items-center gap-2 mt-1 text-primary/70">
              <span className="h-px w-16 bg-current" />
              <span className="text-xs">✦</span>
              <span className="h-px w-16 bg-current" />
            </div>
          </div>

          <div className="flex items-center gap-3 text-primary/80 font-serif tracking-wider text-sm uppercase">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Oyun yükleniyor...</span>
          </div>
        </div>
      </div>
    );
  }

  const handleCloseArmyPopup = () => setArmyPopup(null);

  const handleRenameCountry = (name: string) => {
    gameChannelRef.current?.send({ type: "renameCountry", iso3: myCountryIso3, name, playerId });
  };

  const handleChangeFlag = (flagId: string | null) => {
    gameChannelRef.current?.send({ type: "setCountryFlag", iso3: myCountryIso3, flagId, playerId });
  };

  /* Military actions passed to CountryGamePanel → MilitaryTab. Every action
     is host-authoritative: this client only sends a request over the game
     channel and optimistically reports success (the button was already
     disabled client-side unless affordable/unlocked); the host applies it
     and the resulting state arrives on the next broadcast. */
  const militaryActions: MilitaryActions = {
    moveArmy: (armyId, targetProvinceId) => {
      // Throttle: drop duplicate requests for the same army within 100 ms to
      // prevent ArmyActionPopup double-clicks from spamming the host.
      const now = performance.now();
      const lastSent = armyMoveThrottleRef.current.get(armyId) ?? 0;
      if (now - lastSent < MOVE_ARMY_THROTTLE_MS) return { ok: true }; // silently throttled
      armyMoveThrottleRef.current.set(armyId, now);
      const _movingArmy = armiesRef.current?.[armyId];
      playSound(_movingArmy && isNavalArmy(_movingArmy) ? "navalMove" : "armyMarch");
      gameChannelRef.current?.send({ type: "moveArmy", armyId, targetProvinceId, playerId });
      // Client-side prediction via shared helper — handles naval port→sea zone
      // path correctly (PROVINCE_SEA_ZONES departure zone + findSeaPath).
      applyOptimisticMove(armyId, targetProvinceId);
      return { ok: true };
    },
    holdArmy: (armyId) => {
      gameChannelRef.current?.send({ type: "holdArmy", armyId, playerId });
    },
    retreatArmy: (armyId, targetProvinceId) => {
      gameChannelRef.current?.send({ type: "retreatArmy", armyId, targetProvinceId, playerId });
      playSound("armyMove");
    },
    attackArmy: (armyId, targetProvinceId) => {
      gameChannelRef.current?.send({ type: "attackArmy", armyId, targetProvinceId, playerId });
      playSound("armyAttack");
      return { ok: true };
    },
    recruit: (provinceId, unitType: UnitTypeId, count) => {
      gameChannelRef.current?.send({ type: "recruit", provinceId, unitType, count, playerId });
      return { ok: true };
    },
    recruitCommander: (name) => {
      gameChannelRef.current?.send({ type: "recruitCommander", name, playerId });
    },
    assignCommander: (commanderId, armyId) => {
      gameChannelRef.current?.send({ type: "assignCommander", commanderId, armyId, playerId });
    },
    setFormation: (armyId, formation) => {
      gameChannelRef.current?.send({ type: "setFormation", armyId, front: formation.front, back: formation.back, playerId });
      return { ok: true };
    },
  };

  const buildingActions: BuildingActions = {
    buildFactory: (factoryType) => {
      gameChannelRef.current?.send({ type: "buildFactory", factoryType, playerId });
      return { ok: true };
    },
    buildEconomyBuilding: (buildingType) => {
      gameChannelRef.current?.send({ type: "buildEconomyBuilding", buildingType, playerId });
      return { ok: true };
    },
    buildResearchBuilding: (buildingType) => {
      gameChannelRef.current?.send({ type: "buildResearchBuilding", buildingType, playerId });
      return { ok: true };
    },
    buildOilWell: (provinceId) => {
      gameChannelRef.current?.send({ type: "buildOilWell", provinceId, playerId });
      return { ok: true };
    },
    buildArsenal: (provinceId) => {
      gameChannelRef.current?.send({ type: "buildArsenal", provinceId, playerId });
      return { ok: true };
    },
    buildPort: (provinceId) => {
      gameChannelRef.current?.send({ type: "buildPort", provinceId, playerId });
      return { ok: true };
    },
  };

  const handleBuildRequest = (type: string, category: BuildRequestCategory) => {
    // Port is per-province (like arsenal) — route to "port" category with coastal check
    if (category === "economy" && type === "port") {
      const coastalZones = getCoastalSeaZones(myCountryIso3 ?? "");
      if (coastalZones.length === 0) {
        toast({ title: "Kıyısı Yok", description: "Ülkenizin deniz kıyısı olmadığı için liman inşa edemezsiniz.", variant: "destructive" });
        return;
      }
      setBuildingMode({ type: "port", category: "port" as BuildRequestCategory, label: "Liman" });
      setBuildProvinces([]);
      return;
    }
    let label = "Bina";
    if (category === "factory")       label = FACTORY_DEFS[type as FactoryType]?.labelTr ?? type;
    else if (category === "economy")  label = ECONOMY_BUILDING_DEFS[type as EconomyBuildingType]?.labelTr ?? type;
    else if (category === "research") label = RESEARCH_BUILDING_DEFS[type as ResearchBuildingType]?.labelTr ?? type;
    else if (category === "oil_well") label = "Petrol Sondajı";
    else if (category === "arsenal")  label = "Füze Cephaneliği";
    else if (category === "port" as BuildRequestCategory) label = "Liman";
    setBuildingMode({ type, category, label });
    setBuildProvinces([]);
  };

  const handleConfirmBuild = () => {
    if (!buildingMode || buildProvinces.length === 0) return;
    const { type, category } = buildingMode;
    if (category === "oil_well") {
      let failCount = 0;
      for (const pid of buildProvinces) {
        const r = buildingActions.buildOilWell?.(pid);
        if (!r?.ok) failCount++;
      }
      if (failCount === 0) toast({ title: "✓ Sondaj Başlatıldı", description: `${buildProvinces.length} ilde petrol sondajı kuyruğa alındı.` });
      else toast({ title: "Bazı Sondajlar Başarısız", description: `${failCount} il inşa edilemedi.`, variant: "destructive" });
    } else if (category === "factory") {
      const r = buildingActions.buildFactory(type as FactoryType);
      if (!r.ok) toast({ title: "İnşaat Başarısız", description: r.reason ?? "Yeterli hazine yok", variant: "destructive" });
      else toast({ title: `✓ ${buildingMode.label} İnşaatı Başlatıldı` });
    } else if (category === "economy") {
      const r = buildingActions.buildEconomyBuilding(type as EconomyBuildingType);
      if (!r.ok) toast({ title: "İnşaat Başarısız", description: r.reason ?? "Yeterli hazine yok", variant: "destructive" });
      else toast({ title: `✓ ${buildingMode.label} İnşaatı Başlatıldı` });
    } else if (category === "research") {
      const r = buildingActions.buildResearchBuilding(type as ResearchBuildingType);
      if (!r.ok) toast({ title: "İnşaat Başarısız", description: r.reason ?? "Yeterli hazine yok", variant: "destructive" });
      else toast({ title: `✓ ${buildingMode.label} İnşaatı Başlatıldı` });
    } else if (category === "arsenal") {
      let failCount = 0;
      for (const pid of buildProvinces) {
        const r = buildingActions.buildArsenal?.(pid);
        if (!r?.ok) failCount++;
      }
      if (failCount === 0) toast({ title: "✓ Füze Cephaneliği Kuruldu", description: `${buildProvinces.length} ilde cephanelik kuruldu/yükseltildi.` });
      else toast({ title: "Bazı Cephanelikler Başarısız", description: `${failCount} il inşa edilemedi.`, variant: "destructive" });
    } else if (category === "port") {
      let failCount = 0;
      for (const pid of buildProvinces) {
        const r = buildingActions.buildPort?.(pid);
        if (!r?.ok) failCount++;
      }
      if (failCount === 0) toast({ title: `✓ Liman İnşaatı Başlatıldı`, description: `${buildProvinces.length} ilde liman kuyruğa alındı.` });
      else toast({ title: "Liman İnşaatı Başarısız", description: `${failCount} il inşa edilemedi (yetersiz altın?).`, variant: "destructive" });
    }
    setBuildProvinces([]);
  };

  // Helpers — valid only after the early-return guard above (state + myCountryIso3 are non-null here).
  // atWarWith is memoised above the early-return guard (hooks must not be
  // called conditionally). The variable is already in scope here.
  const getRelation = (iso3: string): number =>
    state.countryRelations?.[myCountryIso3]?.[iso3] ?? 0;

  const handleDiplomacyAction = (action: DiplomacyAction) => {
    if (!foreignPanel) return;
    const targetIso3 = foreignPanel.iso3;
    const targetName = countryDisplayName(targetIso3, state.countryOverrides?.[targetIso3]?.name ?? targetIso3);
    if (action === "attack") {
      gameChannelRef.current?.send({ type: "declareWar", iso3: myCountryIso3, targetIso3, playerId });
      const attackToast = t.diplomacyToast.attack;
      toast({ title: attackToast.title(targetName), description: attackToast.desc });
      setForeignPanel(null);
      return;
    }
    if (action === "peace_offer") {
      setPeaceTableTarget(targetIso3);
      setForeignPanel(null);
      return;
    }
    if (action === "trade") {
      setTradeTarget(targetIso3);
      setForeignPanel(null);
      return;
    }
    // Alliance-specific actions — route to dedicated handlers on the host
    if (action === "alliance") {
      gameChannelRef.current?.send({ type: "proposeAlliance", targetIso3, playerId });
      toast({ title: `🤝 İttifak Teklifi Gönderildi`, description: `${targetName}'a ittifak teklif edildi.` });
      return;
    }
    if (action === "break_alliance") {
      gameChannelRef.current?.send({ type: "breakAlliance", targetIso3, playerId });
      toast({ title: `💔 İttifak Bozuldu`, description: `${targetName} ile ittifak sona erdi.` });
      return;
    }
    if (action === "call_ally") {
      const firstEnemy = (state.warsByCountry?.[myCountryIso3] ?? [])[0];
      if (!firstEnemy) {
        toast({ title: "❌ Aktif Savaş Yok", description: "Müttefik çağırmak için savaşta olmalısınız.", variant: "destructive" });
        return;
      }
      gameChannelRef.current?.send({ type: "callAlly", allyIso3: targetIso3, enemyIso3: firstEnemy, playerId });
      toast({ title: `🛡️ Müttefik Çağrıldı`, description: `${targetName} savaşa davet edildi.` });
      return;
    }
    if (action === "border_pass") {
      gameChannelRef.current?.send({
        type: "grantBorderPass",
        iso3: myCountryIso3,
        targetIso3,
        playerId,
      });
      return;
    }
    if (action === "foreign_factory") {
      setForeignFactoryTarget(targetIso3);
      return;
    }
    const delta = ACTION_DELTA[action];
    gameChannelRef.current?.send({ type: "diplomacyAction", iso3: myCountryIso3, targetIso3, delta, playerId });
    const toastEntry = t.diplomacyToast[action as keyof typeof t.diplomacyToast];
    if (toastEntry) toast({ title: toastEntry.title(targetName), description: toastEntry.desc });
  };

  const handleSendChat = (text: string) => {
    const me = players.find((p) => p.player_id === playerId);
    sendChatMessage(roomId, playerId, me?.name ?? "Oyuncu", text);
  };

  const handleSaveGame = async () => {
    await saveGame({
      name: `${room.name} — ${new Date().toLocaleString("tr-TR")}`,
      mode: "multiplayer",
      scenarioId: room.scenario_id,
      playerCountryIso3: myCountryIso3,
      state,
      dayOffset,
    });
    if (isHost) await persistRoomState(roomId, state, dayOffset);
  };

  const loadMultiplayerSaveList = async (): Promise<GamePanelSaveSlot[]> => {
    const saves = await listSavedGames("multiplayer");
    return saves.map((s) => ({
      id: s.id,
      name: s.name,
      savedAt: s.created_at,
      // Extra fields carried along for reference only; loading a save mid-game
      // isn't supported here (use "Oda Kur" to start a fresh room from a save).
      playerCountryIso3: s.player_country_iso3 ?? "",
      gameDayOffset: s.day_offset,
      state: s.game_state,
    })) as unknown as GamePanelSaveSlot[];
  };

  return (
    <div className="min-h-screen w-full bg-background flex flex-col">
      <GameHeader
        countryIso3={myCountryIso3}
        clockNode={
          <SmoothGameDate
            smoothDayRef={smoothDayRef}
            pausedRef={pausedRef}
            speedRef={speedRef}
            months={t.game.months}
            daysOfWeek={t.game.daysOfWeek}
          />
        }
        stats={stats}
        paused={livePaused}
        speed={liveSpeed}
        onTogglePaused={() => {
          if (!isHost) return; // defense in depth — buttons are already disabled for non-hosts
          gameChannelRef.current?.send({ type: "setPaused", paused: !livePaused, playerId });
        }}
        onSetSpeed={(s) => {
          if (!isHost) return;
          gameChannelRef.current?.send({ type: "setSpeed", speed: s, playerId });
        }}
        canControlSpeed={isHost}
         fogOfWar={state.fogOfWar}
         onFogOfWarChange={(enabled) => {
           if (!isHost) return;
           gameChannelRef.current?.send({ type: "setFogOfWar", fogOfWar: enabled, playerId });
         }}
         fogOfWarChangeDisabled={!isHost}
        onExit={() => navigate("/")}
        exitLabel="Oyundan Çık"
        canSave
        onSave={handleSaveGame}
        loadSaveList={loadMultiplayerSaveList}
        playerColor={playerColor}
        onPlayerColorChange={setPlayerColor}
        chat={{ messages: chatMessages, myPlayerId: playerId, onSend: handleSendChat }}
        playersConfig={playersConfig}
        countryOverride={state.countryOverrides?.[myCountryIso3]}
        onRenameCountry={handleRenameCountry}
        onChangeFlag={handleChangeFlag}
        ecoDetails={ecoDetails}
        onOpenMarket={() => setShowMilitaryMarket(true)}
         pendingTradeOffers={(state.tradeOffers ?? []).filter((o) => o.toIso3 === myCountryIso3 && o.status === "pending").length}
        onOpenMilitary={() => setShowMilitaryInventory(true)}
        onOpenNaval={() => setShowNavalPanel(true)}
        notifications={(state.gameNotifications ?? []).filter((notification) => {
          const isAllianceNotification = notification.type === "alliance_offer"
            || notification.type === "alliance_accepted"
            || notification.type === "alliance_rejected"
            || notification.type === "alliance_broken";
          // Alliance notifications in multiplayer are player-scoped.  Requiring
          // an explicit recipient also hides legacy unscoped notifications that
          // could otherwise make the sender see their own offer.
          if (isAllianceNotification) return notification.recipientIso3 === myCountryIso3;
          return !notification.recipientIso3 || notification.recipientIso3 === myCountryIso3;
        })}
        allCountryOverrides={state.countryOverrides as Record<string, { name?: string; flagId?: string | null }> | undefined}
        onAcceptAlliance={(notifId, fromIso3) => {
          const offer = (state.allianceOffers as { id: string; fromIso3: string; toIso3: string }[] | undefined)?.find((o) => o.fromIso3 === fromIso3 && o.toIso3 === myCountryIso3);
          if (offer) gameChannelRef.current?.send({ type: "acceptAllianceOffer", offerId: offer.id, playerId });
          gameChannelRef.current?.send({ type: "markNotificationsRead", ids: [notifId], playerId });
          toast({ title: `🤝 İttifak Kabul Edildi!`, description: `${fromIso3} ile ittifak kuruldu.` });
        }}
        onRejectAlliance={(notifId, fromIso3) => {
          const offer = (state.allianceOffers as { id: string; fromIso3: string; toIso3: string }[] | undefined)?.find((o) => o.fromIso3 === fromIso3 && o.toIso3 === myCountryIso3);
          if (offer) gameChannelRef.current?.send({ type: "rejectAllianceOffer", offerId: offer.id, playerId });
          gameChannelRef.current?.send({ type: "markNotificationsRead", ids: [notifId], playerId });
        }}
        onAcceptAllyCall={(notifId, allyIso3, enemyIso3) => {
          gameChannelRef.current?.send({ type: "acceptAllyCall", allyIso3, enemyIso3, playerId });
          gameChannelRef.current?.send({ type: "markNotificationsRead", ids: [notifId], playerId });
          toast({ title: `⚔️ Savaşa Katıldınız!`, description: `${enemyIso3} ile savaş ilan edildi.` });
        }}
        onRejectAllyCall={(notifId, allyIso3) => {
          gameChannelRef.current?.send({ type: "rejectAllyCall", allyIso3, playerId });
          gameChannelRef.current?.send({ type: "markNotificationsRead", ids: [notifId], playerId });
        }}
        onAcceptBorderPass={(notifId, fromIso3) => {
          // fromIso3 = the country that made the request; myCountryIso3 = granting country
          gameChannelRef.current?.send({ type: "acceptBorderPass", iso3: myCountryIso3, requesterIso3: fromIso3, playerId });
          gameChannelRef.current?.send({ type: "markNotificationsRead", ids: [notifId], playerId });
        }}
        onRejectBorderPass={(notifId, fromIso3) => {
          // fromIso3 = the country that made the request; myCountryIso3 = rejecting country
          gameChannelRef.current?.send({ type: "rejectBorderPass", iso3: myCountryIso3, requesterIso3: fromIso3, playerId });
          gameChannelRef.current?.send({ type: "markNotificationsRead", ids: [notifId], playerId });
        }}
        onAcceptForeignFactory={(notifId, proposalId) => {
          gameChannelRef.current?.send({ type: "acceptForeignFactory", proposalId, playerId });
          gameChannelRef.current?.send({ type: "markNotificationsRead", ids: [notifId], playerId });
          toast({ title: `🏭 Fabrika İzni Verildi`, description: `İnşaat başladı.` });
        }}
        onRejectForeignFactory={(notifId, proposalId) => {
          gameChannelRef.current?.send({ type: "rejectForeignFactory", proposalId, playerId });
          gameChannelRef.current?.send({ type: "markNotificationsRead", ids: [notifId], playerId });
        }}
        onAcceptMilitaryOffer={(notifId, offerId) => {
          gameChannelRef.current?.send({ type: "acceptMilitaryTradeOffer", offerId, playerId });
          gameChannelRef.current?.send({ type: "markNotificationsRead", ids: [notifId], playerId });
          toast({ title: `🛒 Askeri Ekipman Satın Alındı`, description: `Teklif kabul edildi, ekipmanlar stoğunuza eklendi.` });
        }}
        onRejectMilitaryOffer={(notifId, offerId) => {
          gameChannelRef.current?.send({ type: "rejectMilitaryTradeOffer", offerId, playerId });
          gameChannelRef.current?.send({ type: "markNotificationsRead", ids: [notifId], playerId });
        }}
        onOpenMilitaryMarket={() => setShowMilitaryMarket(true)}
        onMarkNotificationsRead={(ids) => {
          gameChannelRef.current?.send({ type: "markNotificationsRead", ids, playerId });
        }}
      />

      <div className="flex-1 relative overflow-hidden">
        <GameMapTickDriver
          className="w-full h-full absolute inset-0"
          paused={livePaused}
          lastTickAtRef={lastTickAtRef}
          deltaTimestampRef={deltaReceiveTimestampRef}
          ownership={ownership}
          playerCountryIso3={myCountryIso3}
          playerColor={playerColor || undefined}
          countryColors={countryColors}
          centerOnIso3={myCountryIso3}
          focusProvinceId={focusProvinceId}
          selectedSourceProvinceId={selectedSourceProvinceId}
          attackTargetIds={attackTargetIds}
          armies={state.armies}
          armiesRef={armiesRef}
          clientArmyDeparturesRef={clientArmyDeparturesRef}
          tickDurationMs={ARMY_MOVE_RATE_MS}
          // advanceArmyMovement advances stepProgress by
          // armyEffectiveSpeed * state.speed * (windowMs/1000) per movement
          // window, so the glide must scale by that same fraction here — not
          // the raw speed setting — or it overshoots and produces a
          // rush-then-hold "stop-go" stutter (worse at high speed).
          gameSpeed={state.speed * (ARMY_MOVE_RATE_MS / 1000)}
          atWarWith={atWarWith}
          fogOfWar={state.fogOfWar}
          occupationTimers={state.occupationTimers}
          liberationTimers={state.liberationTimers}
          occupiedProvinces={state.occupiedProvinces}
          selectedArmyId={selectedArmyId}
          selectedArmyIds={selectedArmyIds}
          onArmyClick={handleArmyClick}
          onArmyContextMenu={handleArmyContextMenu}
          onArmyBoxSelect={handleArmyBoxSelect}
          onProvinceClick={handleProvinceClick}
          onProvinceContextMenu={handleProvinceContextMenu}
          buildingModeActive={!!buildingMode}
          selectedBuildProvinceIds={buildProvinces}
          onProvincesDeselect={(ids) => setBuildProvinces((prev) => prev.filter((p) => !ids.includes(p)))}
          missileImpactsRef={missileImpactsRef}
          missileFlightsRef={missileFlightsRef}
          wastelands={state.wastelands as Record<string, { ticksRemaining: number }> | undefined}
        />

        {/* Battle Panel — fixed screen-space HUD, does not follow the camera */}
        <BattlePanel
          armies={state.armies}
          playerCountryIso3={myCountryIso3}
          warsByCountry={state.warsByCountry}
          atWarWith={atWarWith}
          countryOverrides={state.countryOverrides}
        />

        {/* Building placement mode HUD */}
        {buildingMode && (
          <BuildingModeHUD
            buildingLabel={buildingMode.label}
            category={buildingMode.category}
            selectedProvinceIds={buildProvinces}
            onRemoveProvince={(id) => setBuildProvinces((prev) => prev.filter((p) => p !== id))}
            onConfirm={handleConfirmBuild}
            onCancel={() => { setBuildingMode(null); setBuildProvinces([]); }}
            totalCost={totalBuildCost}
            treasury={state.treasury?.[myCountryIso3 ?? ""] ?? 0}
          />
        )}

        {/* Missile targeting banner */}
        {missileLaunchMode && (
          <div
            className="absolute top-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-5 py-2.5 rounded-xl shadow-lg"
            style={{
              background: "rgba(160,30,10,0.92)",
              border: "1px solid rgba(255,80,40,0.55)",
              backdropFilter: "blur(8px)",
              color: "#fde4d0",
            }}
          >
            <span className="text-lg">🚀</span>
            <span className="text-sm font-semibold">Hedef il seçin — {MISSILE_DEFS[missileLaunchMode.type].labelTr}</span>
            <button onClick={() => setMissileLaunchMode(null)} className="ml-2 text-xs opacity-70 hover:opacity-100 underline">İptal</button>
          </div>
        )}

        <CountryGamePanel
          playerCountryIso3={myCountryIso3}
          state={state}
          gameDayOffset={dayOffset}
          militaryActions={militaryActions}
          buildingActions={buildingActions}
          onBuildRequest={handleBuildRequest}
          onProvinceSelect={(provinceId) => {
            setFocusProvinceId(provinceId);
            const province = state.provinces[provinceId];
            if (province) {
              const ownerOverride = state.countryOverrides?.[myCountryIso3];
              setProvinceInfo({
                provinceId,
                ownerCountryIso3: myCountryIso3,
                population: province.population,
                army: province.army,
                isOwn: true,
                nameOverride: ownerOverride?.name,
                flagId: ownerOverride?.flagId,
              });
            }
          }}
          missileLaunchMode={missileLaunchMode}
          onStartMissileLaunch={(type, fromProvinceId) => setMissileLaunchMode({ type, fromProvinceId })}
          onCancelMissileLaunch={() => setMissileLaunchMode(null)}
          onEnqueueMissileProduction={(pid, missileType) => {
            gameChannelRef.current?.send({ type: "enqueueMissileProduction", provinceId: pid, missileType, playerId });
          }}
          onCancelMissileProduction={(itemId) => {
            gameChannelRef.current?.send({ type: "cancelMissileProduction", itemId, playerId });
          }}
          warsByCountry={state.warsByCountry}
          onChangeGovernment={(type) => {
            gameChannelRef.current?.send({ type: "changeGovernment", iso3: myCountryIso3, governmentType: type, playerId });
            // Optimistic local update for immediate UI feedback (host will broadcast authoritative state shortly)
            const r = engineChangeGovernmentType(state, myCountryIso3, type);
            return r;
          }}
          onChangeReligion={(religion) => {
            gameChannelRef.current?.send({ type: "changeReligion", iso3: myCountryIso3, religion, playerId });
            const r = engineChangeReligion(state, myCountryIso3, religion);
            return r;
          }}
        />

        {/* Military Inventory Modal */}
        {showMilitaryInventory && myCountryIso3 && state && (
          <MilitaryInventoryModal
            state={state}
            countryIso3={myCountryIso3}
            onClose={() => setShowMilitaryInventory(false)}
          />
        )}

        {/* Military Market Modal */}
        {showMilitaryMarket && myCountryIso3 && state && (
          <MilitaryMarketModal
            playerIso3={myCountryIso3}
            state={state}
            onClose={() => setShowMilitaryMarket(false)}
            incomingOffers={(state.tradeOffers ?? []).filter((o) => o.toIso3 === myCountryIso3)}
            outgoingPending={(state.tradeOffers ?? []).filter((o) => o.fromIso3 === myCountryIso3 && o.status === "pending")}
            onAcceptOffer={(offerId) => {
              gameChannelRef.current?.send({ type: "acceptTradeOffer", offerId, playerId });
            }}
            onRejectOffer={(offerId) => {
              gameChannelRef.current?.send({ type: "rejectTradeOffer", offerId, playerId });
            }}
            onCounterOffer={(offer) => { setCounterOfferTarget(offer); setTradeTarget(offer.fromIso3); }}
             onCounterMilitaryOffer={(offer, itemType, quantity, pricePerUnit) => {
               gameChannelRef.current?.send({
                 type: "counterMilitaryTradeOffer",
                 originalOfferId: offer.id,
                 itemType,
                 quantity,
                 pricePerUnit,
                 playerId,
               });
             }}
          />
        )}

        {/* Naval Panel */}
        {showNavalPanel && myCountryIso3 && state && (
          <NavalPanel
            state={state}
            countryIso3={myCountryIso3}
            onRecruit={(seaZoneId, unitType, count) => militaryActions.recruit(seaZoneId, unitType, count)}
            onClose={() => setShowNavalPanel(false)}
          />
        )}

        {/* Foreign Factory Modal */}
        {foreignFactoryTarget && myCountryIso3 && state && (
          <ForeignFactoryModal
            playerIso3={myCountryIso3}
            targetIso3={foreignFactoryTarget}
            targetFlagId={state.countryOverrides?.[foreignFactoryTarget]?.flagId ?? null}
            state={state}
            onPropose={(factoryType) => {
              gameChannelRef.current?.send({
                type: "proposeForeignFactory",
                hostIso3: foreignFactoryTarget,
                factoryType,
                playerId,
              });
              return { ok: true };
            }}
            onClose={() => setForeignFactoryTarget(null)}
          />
        )}

        {provinceInfo && (
          <ProvinceInfoPopup
            info={provinceInfo}
            onClose={() => { setProvinceInfo(null); setSelectedSourceProvinceId(null); }}
            isAtWar={!provinceInfo.isOwn && atWarWith.includes(provinceInfo.ownerCountryIso3)}
            onDeclareWar={
              !provinceInfo.isOwn && !atWarWith.includes(provinceInfo.ownerCountryIso3)
                ? () => {
                    const targetIso3 = provinceInfo.ownerCountryIso3;
                    gameChannelRef.current?.send({ type: "declareWar", iso3: myCountryIso3, targetIso3, playerId });
                    const name = state.countryOverrides?.[targetIso3]?.name
                      ?? countryDisplayName(targetIso3, targetIso3);
                    toast({ title: `⚔️ Savaş İlan Edildi`, description: `${name} ile savaş başladı.` });
                  }
                : undefined
            }
          />
        )}

        {foreignPanel && (
          <ForeignCountryPanel
            key={foreignPanel.iso3}
            state={{
              ...foreignPanel,
              relation: getRelation(foreignPanel.iso3),
              alreadyAtWar: atWarWith.includes(foreignPanel.iso3),
              alreadyAllied: !!(state.alliancesWith?.[myCountryIso3]?.includes(foreignPanel.iso3)),
              playerIsAtWar: atWarWith.length > 0,
            }}
            hasBorderPass={
              !!(state.borderPassAgreements?.[myCountryIso3]?.includes(foreignPanel.iso3))
            }
            onClose={() => setForeignPanel(null)}
            onAction={handleDiplomacyAction}
            gameState={state}
            playerIso3={myCountryIso3}
            onOilPropose={(sellOil, buyOil, goldReceived, goldPaid) => {
              gameChannelRef.current?.send({
                type: "proposeTradeOffer",
                targetIso3: foreignPanel.iso3,
                sellOil,
                goldReceived,
                buyOil,
                goldPaid,
                playerId,
              });
              return { ok: true };
            }}
            onMilitaryBuy={(itemType, quantity, pricePerUnit) => {
               gameChannelRef.current?.send({
                 type: "proposeMilitaryTradeOffer",
                targetIso3: foreignPanel.iso3,
                itemType,
                quantity,
                pricePerUnit,
                direction: "buy",
                playerId,
              });
              return { ok: true };
            }}
            onMilitarySell={(itemType, quantity, pricePerUnit) => {
              gameChannelRef.current?.send({
                 type: "proposeMilitaryTradeOffer",
                targetIso3: foreignPanel.iso3,
                itemType,
                quantity,
                pricePerUnit,
                direction: "sell",
                playerId,
              });
              return { ok: true };
            }}
          />
        )}

        {/* Trade Modal */}
        {tradeTarget && (() => {
          const targetOverride = state.countryOverrides?.[tradeTarget];
          const isCounter = !!counterOfferTarget;
          return (
            <TradeModal
              playerIso3={myCountryIso3}
              targetIso3={tradeTarget}
              targetNameOverride={targetOverride?.name}
              targetFlagId={targetOverride?.flagId ?? null}
              state={state}
              headerLabel={isCounter ? `Karşı Teklif → ${targetOverride?.name ?? tradeTarget}` : undefined}
              onPropose={(sellOil, buyOil, goldReceived, goldPaid) => {
                if (isCounter && counterOfferTarget) {
                  gameChannelRef.current?.send({
                    type: "counterTradeOffer",
                    originalOfferId: counterOfferTarget.id,
                    sellOil,
                    goldReceived,
                    buyOil,
                    goldPaid,
                    playerId,
                  });
                  setCounterOfferTarget(null);
                } else {
                  gameChannelRef.current?.send({
                    type: "proposeTradeOffer",
                    targetIso3: tradeTarget,
                    sellOil,
                    goldReceived,
                    buyOil,
                    goldPaid,
                    playerId,
                  });
                }
                return { ok: true };
              }}
              onClose={() => { setTradeTarget(null); setCounterOfferTarget(null); }}
            />
          );
        })()}

        {/* Peace table modal — opens when player clicks "Barış Masası" in the diplomacy panel */}
        {peaceTableTarget && (() => {
          const targetIso3 = peaceTableTarget;
          const warScore = state.warScores?.[myCountryIso3]?.[targetIso3] ?? 0;
          const targetOverride = state.countryOverrides?.[targetIso3];
          const availableProvinces = Object.entries(state.provinces)
            .filter(([, p]) => p.ownerCountryIso3 === targetIso3)
            .map(([pid]) => {
              const staticProv = PROVINCES_BY_ID.get(pid);
              const alreadyOccupied = state.occupiedProvinces?.[pid]?.byCountry === myCountryIso3;
              return {
                id: pid,
                name: staticProv?.name ?? pid,
                alreadyOccupied,
                scoreCost: alreadyOccupied ? 0 : 10,
              };
            })
            .sort((a, b) => (a.alreadyOccupied ? -1 : 1) - (b.alreadyOccupied ? -1 : 1) || a.name.localeCompare(b.name));
          return (
            <PeaceTableModal
              offererIso3={myCountryIso3}
              targetIso3={targetIso3}
              targetNameOverride={targetOverride?.name}
              targetFlagId={targetOverride?.flagId ?? null}
              warScore={warScore}
              availableProvinces={availableProvinces}
              onClose={() => setPeaceTableTarget(null)}
              onSubmit={(demandedIds) => {
                gameChannelRef.current?.send({
                  type: "makePeace",
                  iso3: myCountryIso3,
                  targetIso3,
                  demandedProvinceIds: demandedIds,
                  playerId,
                });
                setPeaceTableTarget(null);
                toast({ title: "🤝 Barış Teklifi Gönderildi", description: `${targetOverride?.name ?? targetIso3} ile barış müzakereleri başladı.` });
              }}
            />
          );
        })()}

        {/* Retreat mode banner */}
        {retreatingArmyId && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-yellow-900/90 border border-yellow-500 text-yellow-100 px-4 py-2 rounded-lg shadow-lg text-sm font-medium pointer-events-none">
            🚩 Geri çekilme hedefini seçin — kendi bölgelerinizden birine tıklayın
          </div>
        )}

        {armyPopup && state.armies?.[armyPopup.armyId] && (() => {
          const army = state.armies![armyPopup.armyId]!;
          const allArmiesHere = Object.values(state.armies!).filter(a => a.provinceId === army.provinceId);
          const mergeTargets = allArmiesHere.filter(
            (a) => a.id !== army.id && a.countryIso3 === army.countryIso3,
          );
          // Use the memoised atWarWith (warsByCountry[myCountryIso3]) — not
          // state.atWarWith which is shared and polluted by other players' wars.
          const enemiesInProvince = army.countryIso3 === myCountryIso3
            ? allArmiesHere.filter(a => a.countryIso3 !== myCountryIso3 && atWarWith.includes(a.countryIso3))
            : [];
          return (
            <ArmyActionPopup
              army={army}
              mergeTargets={mergeTargets}
              enemiesInProvince={enemiesInProvince}
              isPlayer={army.countryIso3 === myCountryIso3}
              screenX={armyPopup.screenX}
              screenY={armyPopup.screenY}
              onClose={handleCloseArmyPopup}
              onHold={() => gameChannelRef.current?.send({ type: "holdArmy", armyId: army.id, playerId })}
              onSplit={(fraction) => gameChannelRef.current?.send({ type: "splitArmy", armyId: army.id, fraction, playerId })}
              onMerge={(targetArmyId) => gameChannelRef.current?.send({ type: "mergeArmies", armyId1: army.id, armyId2: targetArmyId, playerId })}
              onUnload={() => gameChannelRef.current?.send({ type: "unloadArmy", armyId: army.id, playerId })}
              onRequestRetreat={() => { setRetreatingArmyId(army.id); setArmyPopup(null); }}
            />
          );
        })()}
      </div>

    </div>
  );
}
