// ── Multiplayer API — Socket.io relay client ────────────────────────────────
// This file keeps the exact same exported function/type surface the rest of
// the app (Lobby.tsx, JoinRoom.tsx, CreateRoom.tsx, MultiplayerGame.tsx) was
// already written against, so none of those pages needed to change. Only the
// transport changed: everything now goes over a single Socket.io connection
// to artifacts/api-server instead of Firebase Realtime Database. The server
// is a pure in-memory relay — see artifacts/api-server/src/multiplayer/.
import {
  createInitialState,
  type GameState,
  type ArmyState,
  type UnitTypeId,
  type FactoryType,
  type EconomyBuildingType,
  type ResearchBuildingType,
  type GovernmentTypeId,
  type ReligionInfo,
  type Difficulty,
} from "@workspace/game-engine";
import { getSocket, emitWithAck, getLocalPlayerId } from "./socketClient";

export { getLocalPlayerId };

export interface RoomPlayerRow {
  id: string;
  room_id: string;
  player_id: string;
  name: string;
  country_iso3: string | null;
  ready: boolean;
  is_admin: boolean;
  joined_at: string;
  color: string | null;
}

export interface RoomRow {
  id: string;
  name: string;
  scenario_id: string;
  password: string | null;
  max_players: number;
  status: "lobby" | "playing";
  host_player_id: string;
  game_state: GameState | null;
  day_offset: number;
  fog_of_war: boolean;
  difficulty: Difficulty;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageRow {
  id: string;
  room_id: string;
  player_id: string;
  player_name: string;
  text: string;
  created_at: string;
}

export interface SavedGameRow {
  id: string;
  owner_player_id: string;
  name: string;
  mode: "multiplayer" | "singleplayer";
  scenario_id: string;
  player_country_iso3: string | null;
  game_state: GameState;
  day_offset: number;
  created_at: string;
  updated_at: string;
}

export interface RoomSummary {
  id: string;
  name: string;
  scenarioId: string;
  hasPassword: boolean;
  maxPlayers: number;
  playerCount: number;
  status: "lobby" | "playing";
}

// ── Rooms ────────────────────────────────────────────────────────────────

export async function listOpenRooms(): Promise<RoomSummary[]> {
  return emitWithAck<RoomSummary[]>("rooms:list", {});
}

/** Kept for API compatibility with existing call sites — presence is now driven
 * by real Socket.io `disconnect` events server-side, so this is a harmless no-op. */
export async function heartbeat(_roomId: string, _playerId: string): Promise<void> {
  return;
}

export function subscribeRoomList(onChange: () => void): () => void {
  const socket = getSocket();
  socket.emit("rooms:watch");
  socket.on("rooms:changed", onChange);
  return () => {
    socket.off("rooms:changed", onChange);
    socket.emit("rooms:unwatch");
  };
}

export interface CreateRoomOpts {
  name: string;
  playerName: string;
  password: string | null;
  maxPlayers: number;
  scenarioId?: string;
  loadFromSave?: SavedGameRow | null;
  fogOfWar?: boolean;
}

export async function createRoom(opts: CreateRoomOpts): Promise<{ room: RoomRow; playerId: string }> {
  const playerId = getLocalPlayerId();
  const res = await emitWithAck<{ room: RoomRow; playerId: string } | { error: string }>("room:create", {
    name: opts.name,
    playerName: opts.playerName,
    password: opts.password,
    maxPlayers: opts.maxPlayers,
    playerId,
    scenarioId: opts.scenarioId,
    fogOfWar: opts.fogOfWar,
    loadFromSave: opts.loadFromSave
      ? {
          gameState: opts.loadFromSave.game_state,
          dayOffset: opts.loadFromSave.day_offset,
          scenarioId: opts.loadFromSave.scenario_id,
          playerCountryIso3: opts.loadFromSave.player_country_iso3,
        }
      : undefined,
  });
  if ("error" in res) throw new Error(res.error);
  return res;
}

export async function joinRoom(
  roomId: string,
  playerName: string,
  password: string | null,
): Promise<{ room: RoomRow; playerId: string }> {
  const playerId = getLocalPlayerId();
  const res = await emitWithAck<{ room: RoomRow; playerId: string } | { error: string }>("room:join", {
    roomId,
    playerName,
    password,
    playerId,
  });
  if ("error" in res) throw new Error(res.error);
  return res;
}

/** Self-heal is now handled entirely server-side (ensureAdmin runs after every
 * leave/kick/disconnect) — kept as a no-op so existing call sites don't need to change. */
export async function promoteIfNoAdmin(
  _roomId: string,
  _players: RoomPlayerRow[],
  _playerId: string,
): Promise<void> {
  return;
}

export async function leaveRoom(roomId: string, playerId: string): Promise<void> {
  getSocket().emit("room:leave", { roomId, playerId });
}

export async function setReady(roomId: string, playerId: string, ready: boolean): Promise<void> {
  getSocket().emit("room:setReady", { roomId, playerId, ready });
}

export async function selectCountry(roomId: string, playerId: string, countryIso3: string): Promise<void> {
  getSocket().emit("room:selectCountry", { roomId, playerId, countryIso3 });
}

export async function setDifficulty(roomId: string, playerId: string, difficulty: Difficulty): Promise<void> {
  getSocket().emit("room:setDifficulty", { roomId, playerId, difficulty });
}

export async function setFogOfWar(roomId: string, playerId: string, fogOfWar: boolean): Promise<void> {
  getSocket().emit("room:setFogOfWar", { roomId, playerId, fogOfWar });
}

/** Broadcasts the local player's chosen map colour so every other player sees it too. */
export async function setPlayerColor(roomId: string, playerId: string, color: string | null): Promise<void> {
  getSocket().emit("room:setColor", { roomId, playerId, color });
}

export async function fetchRoom(roomId: string): Promise<{ room: RoomRow; players: RoomPlayerRow[] } | null> {
  return emitWithAck<{ room: RoomRow; players: RoomPlayerRow[] } | null>("room:fetch", { roomId });
}

export function subscribeRoom(
  roomId: string,
  onRoom: (room: RoomRow) => void,
  onPlayers: (players: RoomPlayerRow[]) => void,
): () => void {
  const socket = getSocket();
  const playerId = getLocalPlayerId();
  const handler = (payload: { room: RoomRow; players: RoomPlayerRow[] }) => {
    onRoom(payload.room);
    onPlayers(payload.players);
  };
  socket.on("room:state", handler);
  socket.emit("room:watch", { roomId, playerId });
  return () => {
    socket.off("room:state", handler);
  };
}

export async function startGame(room: RoomRow, players: RoomPlayerRow[]): Promise<GameState> {
  let state = room.game_state;
  if (!state) {
    const assignments: Record<string, string> = {};
    for (const p of players) if (p.country_iso3) assignments[p.country_iso3] = p.player_id;
    state = createInitialState(assignments, { fogOfWar: room.fog_of_war, difficulty: room.difficulty });
  } else {
    state = { ...state, difficulty: room.difficulty, fogOfWar: room.fog_of_war };
  }
  await emitWithAck<void>("room:startGame", { roomId: room.id, gameState: state, dayOffset: room.day_offset ?? 0 });
  return state;
}

/** Periodic autosave of live game state, so the room can be resumed later. */
export async function persistRoomState(roomId: string, state: GameState, dayOffset: number): Promise<void> {
  getSocket().emit("room:persistState", { roomId, state, dayOffset });
}

// ── Live game channel (host-authoritative broadcast) ───────────────────────

/** Province-level change included in a delta packet. */
export type ProvinceChanges = { army?: number; ownerCountryIso3?: string };

export type GameChannelMessage =
  // `seq` is assigned by `joinGameChannel().send()` at write-time (see the
  // monotonic-ordering comment there) — callers constructing a "state" or
  // "delta" message to send never need to set it themselves.
  | { type: "state"; state: GameState; dayOffset: number; seq?: number }
  | {
      /** Lightweight delta — only what changed since the last send (100 ms / 10 Hz cap). */
      type: "delta";
      dayOffset: number;
      seq?: number;
      /** Wall-clock time (Date.now()) on the host when this delta was built.
       *  Used by non-host clients to compute a stable clock-skew offset for
       *  the entity-interpolation buffer, so buffer entries are stamped with
       *  server-synchronized time instead of the (jittered) client arrival time. */
      serverTs?: number;
      tick: number;
      speed: number;
      paused: boolean;
      /** Only provinces whose army or owner changed since the last delta. */
      provinces?: Record<string, ProvinceChanges>;
      /**
       * Only armies that changed (added/updated) or were removed since the last
       * delta — keyed by army id. `null` means the army no longer exists and
       * must be deleted on the client. Sending only the diff (instead of the
       * full armies map every 100 ms) lets clients keep a stable `armies`
       * object reference when nothing changed, which is what the map's
       * memoised army layout depends on to avoid recomputing at network rate.
       */
      armies?: Record<string, ArmyState | null>;
      treasury?: GameState["treasury"];
      buildingQueue?: GameState["buildingQueue"];
      economyBuildings?: GameState["economyBuildings"];
      researchBuildings?: GameState["researchBuildings"];
      factoryQueue?: GameState["factoryQueue"];
      militaryFactories?: GameState["militaryFactories"];
      commanders?: GameState["commanders"];
      researchPoints?: GameState["researchPoints"];
      /** Slow-changing — included only every ~500 ms. */
      countryRelations?: GameState["countryRelations"];
      /** Sent on EVERY delta — war declarations must propagate instantly. */
      warsByCountry?: GameState["warsByCountry"];
      /** Sent on EVERY delta — player's own war state must be always current. */
      atWarWith?: GameState["atWarWith"];
      countryOverrides?: GameState["countryOverrides"];
      /**
       * Sent whenever occupation/liberation is active — gives non-host clients
       * real-time progress bars instead of only updating on the 4s full sync.
       */
      occupationTimers?: GameState["occupationTimers"];
      liberationTimers?: GameState["liberationTimers"];
      occupiedProvinces?: GameState["occupiedProvinces"];
      /** Sent on every delta — needed for the peace table modal. */
      warScores?: GameState["warScores"];
      /** Trade offers — sent whenever pending offers change. */
      tradeOffers?: GameState["tradeOffers"];
      /** Alliance data — sent on slow cycle. */
      alliancesWith?: GameState["alliancesWith"];
      allianceOffers?: GameState["allianceOffers"];
      gameNotifications?: GameState["gameNotifications"];
      /** Religion state — sent on slow cycle; needed for foreign-country panels. */
      countryReligions?: GameState["countryReligions"];
      religionCooldowns?: GameState["religionCooldowns"];
      /**
       * Naval: port level per province — sent on every delta so NavalPanel
       * reflects newly completed ports immediately on non-host clients instead
       * of waiting up to 4 s for the full-state checkpoint.
       */
      provincePorts?: GameState["provincePorts"];
      /**
       * Oil wells per province — sent alongside provincePorts so oil income
       * and well UI are always current on all clients.
       */
      oilWells?: GameState["oilWells"];
      /**
       * Oil balance per country — sent on every delta so naval fuel consumption
       * (deducted in advanceArmyMovement at 5 Hz) and production (added in
       * tickOil at 1 Hz) are visible to clients in real-time instead of only
       * propagating via the 4 s full-state checkpoint.
       */
      oil?: GameState["oil"];
    }
  /** Sent by a joining/reconnecting client to get an immediate full sync, instead of waiting on the periodic safety-net checkpoint. */
  | { type: "requestFullState"; playerId: string }
  | { type: "attack"; sourceProvinceId: string; targetProvinceId: string; playerId: string }
  | { type: "setSpeed"; speed: number; playerId: string }
  | { type: "setPaused"; paused: boolean; playerId: string }
  | { type: "renameCountry"; iso3: string; name: string; playerId: string }
  | { type: "setCountryFlag"; iso3: string; flagId: string | null; playerId: string }
  | { type: "declareWar"; iso3: string; targetIso3: string; playerId: string }
  | { type: "grantBorderPass"; iso3: string; targetIso3: string; playerId: string }
  | { type: "acceptBorderPass"; iso3: string; requesterIso3: string; playerId: string }
  | { type: "rejectBorderPass"; iso3: string; requesterIso3: string; playerId: string }
  | { type: "diplomacyAction"; iso3: string; targetIso3: string; delta: number; playerId: string }
  | { type: "moveArmy"; armyId: string; targetProvinceId: string; playerId: string; navPos?: [number, number] }
  | { type: "holdArmy"; armyId: string; playerId: string }
  | { type: "splitArmy"; armyId: string; fraction: number; playerId: string }
  | { type: "mergeArmies"; armyId1: string; armyId2: string; playerId: string }
  | { type: "unloadArmy"; armyId: string; playerId: string }
  | { type: "retreatArmy"; armyId: string; targetProvinceId: string; playerId: string }
  | { type: "attackArmy"; armyId: string; targetProvinceId: string; playerId: string }
  | { type: "recruit"; provinceId: string; unitType: UnitTypeId; count: number; playerId: string }
  | { type: "buildFactory"; factoryType: FactoryType; playerId: string }
  | { type: "recruitCommander"; name: string; playerId: string }
  | { type: "assignCommander"; commanderId: string; armyId: string | null; playerId: string }
  | { type: "setFormation"; armyId: string; front: UnitTypeId[]; back: UnitTypeId[]; playerId: string }
  | { type: "buildEconomyBuilding"; buildingType: EconomyBuildingType; playerId: string }
  | { type: "buildResearchBuilding"; buildingType: ResearchBuildingType; playerId: string }
  | { type: "buildOilWell"; provinceId: string; playerId: string }
  | { type: "buildArsenal"; provinceId: string; playerId: string }
  | { type: "launchMissile"; targetProvinceId: string; missileType: string; fromProvinceId?: string; playerId: string }
  | { type: "enqueueMissileProduction"; provinceId: string; missileType: string; playerId: string }
  | { type: "cancelMissileProduction"; itemId: string; playerId: string }
  | { type: "postMilitaryListing"; itemType: string; quantity: number; pricePerUnit: number; playerId: string }
  | { type: "cancelMilitaryListing"; listingId: string; playerId: string }
  | { type: "buyMilitaryListing"; listingId: string; quantity: number; playerId: string }
  | { type: "proposeMilitaryTradeOffer"; targetIso3: string; itemType: string; quantity: number; pricePerUnit: number; direction: "buy" | "sell"; playerId: string }
  | { type: "proposeTradeOffer"; targetIso3: string; sellOil: number; goldReceived: number; buyOil: number; goldPaid: number; playerId: string }
  | { type: "acceptTradeOffer"; offerId: string; playerId: string }
  | { type: "rejectTradeOffer"; offerId: string; playerId: string }
  | { type: "counterTradeOffer"; originalOfferId: string; sellOil: number; goldReceived: number; buyOil: number; goldPaid: number; playerId: string }
  | { type: "counterMilitaryTradeOffer"; originalOfferId: string; itemType: string; quantity: number; pricePerUnit: number; playerId: string }
  | { type: "proposeForeignFactory"; hostIso3: string; factoryType: FactoryType; playerId: string }
  | { type: "acceptForeignFactory"; proposalId: string; playerId: string }
  | { type: "rejectForeignFactory"; proposalId: string; playerId: string }
  | { type: "acceptMilitaryTradeOffer"; offerId: string; playerId: string }
  | { type: "rejectMilitaryTradeOffer"; offerId: string; playerId: string }
  | { type: "makePeace"; iso3: string; targetIso3: string; demandedProvinceIds: string[]; playerId: string }
  | { type: "buildPort"; provinceId: string; playerId: string }
  | { type: "proposeAlliance"; targetIso3: string; playerId: string }
  | { type: "acceptAllianceOffer"; offerId: string; playerId: string }
  | { type: "rejectAllianceOffer"; offerId: string; playerId: string }
  | { type: "breakAlliance"; targetIso3: string; playerId: string }
  | { type: "callAlly"; allyIso3: string; enemyIso3: string; playerId: string }
  | { type: "acceptAllyCall"; allyIso3: string; enemyIso3: string; playerId: string }
  | { type: "rejectAllyCall"; allyIso3: string; playerId: string }
  | { type: "markNotificationsRead"; ids: string[]; playerId: string }
  | { type: "changeGovernment"; iso3: string; governmentType: GovernmentTypeId; playerId: string }
  | { type: "changeReligion"; iso3: string; religion: ReligionInfo; playerId: string }
  /**
   * Sent by the host when a moveArmy request is rejected (invalid ownership,
   * no path, etc.). The server routes it to the requesting player's socket
   * using `targetPlayerId`. The receiving client rolls back the optimistic state.
   * `targetPlayerId` is used only for server-side routing and can be ignored by the client.
   */
  | { type: "MOVE_REJECTED"; armyId: string; correctProvinceId: string; targetPlayerId?: string; reason?: string }
  /**
   * Command-driven move event — sent by the host exactly once when an army
   * starts a new movement step (either from a fresh moveArmy order or when the
   * army advances to the next province in its path).
   *
   * Non-host clients use `stepStartWallTime` + `stepDurationMs` to compute
   * the army's position locally via wall-clock elapsed time — no per-frame
   * coordinate broadcasts needed. This replaces the previous 10 Hz `stepProgress`
   * flooding that caused the 10-20 second packet backlog.
   *
   * The server routes this reliably (non-volatile) to all room members except
   * the sender, so a missed command means at most one frozen step (~1-5 s).
   */
  | {
      type: "ARMY_MOVE_COMMAND";
      armyId: string;
      /** Full army snapshot at the exact moment this step began (stepProgress=0). */
      army: ArmyState;
      /** Date.now() on the host when this step started. */
      stepStartWallTime: number;
      /** How long (ms) the army takes to traverse one province at current speed. */
      stepDurationMs: number;
    };

export function joinGameChannel(
  roomId: string,
  isHost: boolean,
  onMessage: (msg: GameChannelMessage) => void,
): {
  send: (msg: GameChannelMessage) => void;
  close: () => void;
} {
  const socket = getSocket();
  const playerId = getLocalPlayerId();

  // `state` and `delta` are relayed by the server the instant it receives
  // them (no polling, no separate DB paths) — Socket.io preserves per-socket
  // event ordering, so the cross-path reordering issue that existed with two
  // independent Firebase listeners cannot happen here. We keep the `seq`
  // field anyway: it's cheap, and it's still a useful guard against a
  // reconnect briefly re-delivering an older full-state snapshot after newer
  // deltas already landed.
  let seqCounter = 0;

  // ── Message dispatch strategy ────────────────────────────────────────────
  //
  // DELTA — processed immediately on arrival.
  //   Deltas arrive at 10 Hz (100 ms) and each delta is cheap to apply
  //   (O(changed armies/provinces), not O(all 4000 provinces)).  Adding a
  //   rAF delay here (one full frame, ~16 ms) just makes every game event —
  //   attack results, army moves, province captures — visible ~16 ms later
  //   than necessary.  The seq guard in MultiplayerGame already drops stale
  //   deltas, so "only the freshest" is guaranteed without the coalescer.
  //
  // STATE — still coalesced through rAF.
  //   A full-state message serialises the entire GameState (~200 KB).  The
  //   diffing + React setState work is proportionally heavier, so we keep the
  //   rAF coalesce to avoid piling up multiple full-state applications when
  //   several arrive at once (reconnect burst, requestFullState race).
  //
  // REQUESTS (attack/moveArmy/…) — always immediate (unchanged).
  let latestState: Extract<GameChannelMessage, { type: "state" }> | null = null;
  let stateFrameScheduled = false;
  const flushState = () => {
    stateFrameScheduled = false;
    if (latestState) {
      const msg = latestState;
      latestState = null;
      onMessage(msg);
    }
  };

  const onGameMessage = (msg: GameChannelMessage) => {
    if (msg.type === "state") {
      // Coalesce: only apply the most recent state if several land at once.
      latestState = msg;
      if (!stateFrameScheduled) {
        stateFrameScheduled = true;
        requestAnimationFrame(flushState);
      }
    } else {
      // Deltas and all request messages: dispatch immediately for minimum
      // latency.  Deltas at 10 Hz are well within the budget — no backlog
      // risk.  The seq guard in MultiplayerGame drops out-of-order ones.
      onMessage(msg);
    }
  };

  socket.on("game:message", onGameMessage);
  socket.emit("game:join", { roomId, playerId, isHost });

  return {
    send: (msg) => {
      if (msg.type === "delta") {
        // Volatile: if the socket's send buffer is backed up (slow connection),
        // drop this delta instead of queuing it.  The next delta (10 Hz) will
        // carry fresh data.  This is the primary fix for the 10-20 s stale-
        // packet backlog that made the non-host client's map lag badly.
        socket.volatile.emit("game:send", { roomId, msg: { ...msg, seq: ++seqCounter } });
      } else if (msg.type === "state") {
        // Full-state checkpoint (1 Hz): keep reliable so reconnecting clients
        // always eventually get a complete sync even if they miss deltas.
        socket.emit("game:send", { roomId, msg: { ...msg, seq: ++seqCounter } });
      } else {
        socket.emit("game:send", { roomId, msg });
      }
    },
    close: () => {
      socket.off("game:message", onGameMessage);
      socket.emit("game:leave", { roomId });
    },
  };
}

// ── Chat ─────────────────────────────────────────────────────────────────

export async function sendChatMessage(roomId: string, playerId: string, playerName: string, text: string): Promise<void> {
  getSocket().emit("chat:send", { roomId, playerId, playerName, text });
}

export async function fetchChatHistory(roomId: string): Promise<ChatMessageRow[]> {
  return emitWithAck<ChatMessageRow[]>("chat:history", { roomId });
}

export function subscribeChat(roomId: string, onMessage: (msg: ChatMessageRow) => void): () => void {
  const socket = getSocket();
  const handler = (msg: ChatMessageRow) => {
    if (msg.room_id === roomId) onMessage(msg);
  };
  socket.on("chat:new", handler);
  return () => socket.off("chat:new", handler);
}

// ── Saved games ──────────────────────────────────────────────────────────

export async function listSavedGames(mode: "multiplayer" | "singleplayer"): Promise<SavedGameRow[]> {
  const ownerPlayerId = getLocalPlayerId();
  return emitWithAck<SavedGameRow[]>("savedGames:list", { ownerPlayerId, mode });
}

export async function saveGame(opts: {
  name: string;
  mode: "multiplayer" | "singleplayer";
  scenarioId: string;
  playerCountryIso3: string | null;
  state: GameState;
  dayOffset: number;
}): Promise<SavedGameRow> {
  const ownerPlayerId = getLocalPlayerId();
  return emitWithAck<SavedGameRow>("savedGames:save", { ownerPlayerId, ...opts });
}

export async function deleteSavedGame(id: string): Promise<void> {
  const ownerPlayerId = getLocalPlayerId();
  await emitWithAck<void>("savedGames:delete", { ownerPlayerId, id });
}

// ── Player management ─────────────────────────────────────────────────────

export interface BannedEntry {
  name: string;
  bannedBy: string;
  at: number;
}

/** Transfer admin rights from one player to another. */
export async function transferAdmin(roomId: string, fromPlayerId: string, toPlayerId: string): Promise<void> {
  getSocket().emit("room:transferAdmin", { roomId, fromPlayerId, toPlayerId });
}

/** Remove a player from the room without banning. */
export async function kickPlayer(roomId: string, targetPlayerId: string): Promise<void> {
  getSocket().emit("room:kick", { roomId, targetPlayerId });
}

/** Ban a player: add to banned list and remove from room. */
export async function banPlayer(
  roomId: string,
  targetPlayerId: string,
  targetName: string,
  bannedByPlayerId: string,
): Promise<void> {
  getSocket().emit("room:ban", { roomId, targetPlayerId, targetName, bannedByPlayerId });
}

/** Subscribe to changes in the banned list. */
export function subscribeBanned(
  roomId: string,
  onBanned: (banned: Record<string, BannedEntry>) => void,
): () => void {
  const socket = getSocket();
  const handler = (payload: { room: RoomRow; banned: Record<string, BannedEntry> }) => {
    onBanned(payload.banned);
  };
  socket.on("room:state", handler as (p: unknown) => void);
  return () => socket.off("room:state", handler as (p: unknown) => void);
}

