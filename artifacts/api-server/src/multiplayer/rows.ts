// Wire shapes sent to clients — mirrors the *Row types the client already
// consumed when this data came from Firebase, so the client-side rewrite
// only needs to swap the transport, not the shapes.
import type { RoomRecord, PlayerRecord, ChatRecord, SavedGameRecord, BannedEntry } from "./store";

export interface RoomRow {
  id: string;
  name: string;
  scenario_id: string;
  password: string | null;
  max_players: number;
  status: "lobby" | "playing";
  host_player_id: string;
  game_state: unknown | null;
  day_offset: number;
  fog_of_war: boolean;
  difficulty: "easy" | "normal" | "hard" | "very_hard";
  created_at: string;
  updated_at: string;
}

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
  game_state: unknown;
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

export function toRoomRow(r: RoomRecord): RoomRow {
  return {
    id: r.id,
    name: r.name,
    scenario_id: r.scenarioId,
    password: r.password,
    max_players: r.maxPlayers,
    status: r.status,
    host_player_id: r.hostPlayerId,
    game_state: r.gameState ?? null,
    day_offset: r.dayOffset ?? 0,
    fog_of_war: r.fogOfWar ?? false,
    difficulty: r.difficulty ?? "normal",
    created_at: new Date(r.createdAt).toISOString(),
    updated_at: new Date(r.updatedAt).toISOString(),
  };
}

export function toPlayerRow(roomId: string, p: PlayerRecord): RoomPlayerRow {
  return {
    id: p.playerId,
    room_id: roomId,
    player_id: p.playerId,
    name: p.name,
    country_iso3: p.countryIso3,
    ready: p.ready,
    is_admin: p.isAdmin,
    joined_at: new Date(p.joinedAt).toISOString(),
    color: p.color ?? null,
  };
}

export function toPlayerRows(r: RoomRecord): RoomPlayerRow[] {
  return [...r.players.values()]
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map((p) => toPlayerRow(r.id, p));
}

export function toBannedMap(r: RoomRecord): Record<string, BannedEntry> {
  return Object.fromEntries(r.banned.entries());
}

export function toChatRow(roomId: string, c: ChatRecord): ChatMessageRow {
  return {
    id: c.id,
    room_id: roomId,
    player_id: c.playerId,
    player_name: c.playerName,
    text: c.text,
    created_at: new Date(c.createdAt).toISOString(),
  };
}

export function toSavedGameRow(s: SavedGameRecord): SavedGameRow {
  return {
    id: s.id,
    owner_player_id: s.ownerPlayerId,
    name: s.name,
    mode: s.mode,
    scenario_id: s.scenarioId,
    player_country_iso3: s.playerCountryIso3,
    game_state: s.gameState,
    day_offset: s.dayOffset,
    created_at: new Date(s.createdAt).toISOString(),
    updated_at: new Date(s.updatedAt).toISOString(),
  };
}

export function toRoomSummary(r: RoomRecord): RoomSummary {
  return {
    id: r.id,
    name: r.name,
    scenarioId: r.scenarioId,
    hasPassword: !!r.password,
    maxPlayers: r.maxPlayers,
    playerCount: r.players.size,
    status: r.status,
  };
}
