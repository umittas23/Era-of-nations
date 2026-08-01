// ── In-memory multiplayer store ─────────────────────────────────────────────
// Everything here lives only in this process's memory — no database, no
// Firebase, no disk persistence. If the server restarts, all rooms, chats,
// and saved games are gone. This mirrors the explicit requirement: the
// relay server is a pure bridge between the host and clients, not a
// persistence layer.
//
// `gameState`/`SavedGameRecord.gameState` are kept as `unknown` on purpose —
// this package doesn't (and shouldn't) depend on @workspace/game-engine.
// The server never reads or interprets game state; it only stores/relays it.

export interface PlayerRecord {
  playerId: string;
  name: string;
  countryIso3: string | null;
  ready: boolean;
  isAdmin: boolean;
  joinedAt: number;
  color: string | null;
  lastSeen: number;
}

export interface BannedEntry {
  name: string;
  bannedBy: string;
  at: number;
}

export interface RoomRecord {
  id: string;
  name: string;
  scenarioId: string;
  password: string | null;
  maxPlayers: number;
  status: "lobby" | "playing";
  hostPlayerId: string;
  gameState: unknown | null;
  dayOffset: number;
  fogOfWar: boolean;
  difficulty: "easy" | "normal" | "hard" | "very_hard";
  createdAt: number;
  updatedAt: number;
  players: Map<string, PlayerRecord>;
  banned: Map<string, BannedEntry>;
}

export interface ChatRecord {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  createdAt: number;
}

export interface SavedGameRecord {
  id: string;
  ownerPlayerId: string;
  name: string;
  mode: "multiplayer" | "singleplayer";
  scenarioId: string;
  playerCountryIso3: string | null;
  gameState: unknown;
  dayOffset: number;
  createdAt: number;
  updatedAt: number;
}

const rooms = new Map<string, RoomRecord>();
const chats = new Map<string, ChatRecord[]>();
const savedGames = new Map<string, Map<string, SavedGameRecord>>();

let roomIdCounter = 0;
let chatIdCounter = 0;
let savedGameIdCounter = 0;

function makeId(prefix: string, counter: number): string {
  return `${prefix}_${Date.now().toString(36)}${(counter % 1e6).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function nextRoomId(): string {
  return makeId("room", ++roomIdCounter);
}

export function nextChatId(): string {
  return makeId("chat", ++chatIdCounter);
}

export function nextSavedGameId(): string {
  return makeId("save", ++savedGameIdCounter);
}

export function getRoom(roomId: string): RoomRecord | undefined {
  return rooms.get(roomId);
}

export function setRoom(room: RoomRecord): void {
  rooms.set(room.id, room);
}

export function deleteRoom(roomId: string): void {
  rooms.delete(roomId);
  chats.delete(roomId);
}

export function listRooms(): RoomRecord[] {
  return [...rooms.values()];
}

export function getChats(roomId: string): ChatRecord[] {
  return chats.get(roomId) ?? [];
}

export function pushChat(roomId: string, msg: ChatRecord): void {
  const list = chats.get(roomId) ?? [];
  list.push(msg);
  // Cap at 200, same as the old Firebase-backed history.
  if (list.length > 200) list.splice(0, list.length - 200);
  chats.set(roomId, list);
}

export function listSavedGames(ownerPlayerId: string): SavedGameRecord[] {
  return [...(savedGames.get(ownerPlayerId)?.values() ?? [])];
}

export function getSavedGame(ownerPlayerId: string, id: string): SavedGameRecord | undefined {
  return savedGames.get(ownerPlayerId)?.get(id);
}

export function putSavedGame(record: SavedGameRecord): void {
  let owned = savedGames.get(record.ownerPlayerId);
  if (!owned) {
    owned = new Map();
    savedGames.set(record.ownerPlayerId, owned);
  }
  owned.set(record.id, record);
}

export function deleteSavedGame(ownerPlayerId: string, id: string): void {
  savedGames.get(ownerPlayerId)?.delete(id);
}

/** A room in "lobby" status with no players (or nobody actually connected) is abandoned. */
export function sweepEmptyLobbies(): void {
  for (const [id, room] of rooms) {
    if (room.status === "lobby" && room.players.size === 0) {
      deleteRoom(id);
    }
  }
}

/** Ensures the room always has exactly one admin (the longest-standing player) if it has any players. */
export function ensureAdmin(room: RoomRecord): void {
  const players = [...room.players.values()];
  if (players.length === 0) return;
  if (players.some((p) => p.isAdmin)) return;
  const oldest = players.slice().sort((a, b) => a.joinedAt - b.joinedAt)[0]!;
  oldest.isAdmin = true;
}
