import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { logger } from "../lib/logger";
import {
  getRoom,
  setRoom,
  deleteRoom,
  listRooms,
  nextRoomId,
  nextChatId,
  nextSavedGameId,
  getChats,
  pushChat,
  listSavedGames as listSavedGameRecords,
  putSavedGame,
  deleteSavedGame as deleteSavedGameRecord,
  ensureAdmin,
  sweepEmptyLobbies,
  type RoomRecord,
  type PlayerRecord,
} from "./store";
import {
  toRoomRow,
  toPlayerRows,
  toBannedMap,
  toChatRow,
  toRoomSummary,
  toSavedGameRow,
} from "./rows";

/** How long we wait after a socket disconnects before treating the player as gone —
 * gives a page refresh / brief network drop time to reconnect without being kicked.
 * Far shorter than the old Firebase 45s heartbeat-staleness window, because a real
 * `disconnect` event is immediate/reliable, unlike polling a `lastSeen` timestamp. */
const DISCONNECT_GRACE_MS = 5000;

const LOBBY_CHANNEL = "lobby";
const roomChannel = (roomId: string) => `room:${roomId}`;

/** Tracks the most recent live socket for a given (roomId, playerId) pair, so a
 * delayed disconnect-cleanup can no-op if the player already reconnected on a new socket. */
const activeSocketByPlayer = new Map<string, string>(); // `${roomId}:${playerId}` -> socket.id

/** Which socket is currently registered as the authoritative host for a room's game channel. */
const gameHostSocket = new Map<string, string>(); // roomId -> socket.id

function playerKey(roomId: string, playerId: string): string {
  return `${roomId}:${playerId}`;
}

export function setupMultiplayerSocket(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    // Must match the client's `path` option and live under the "/api" prefix
    // this artifact's service is mounted at, so the shared proxy's path-based
    // router sends the WebSocket upgrade to this process.
    path: "/api/socket.io",
    cors: { origin: "*" },
  });

  function broadcastRoom(room: RoomRecord): void {
    io.to(roomChannel(room.id)).emit("room:state", {
      room: toRoomRow(room),
      players: toPlayerRows(room),
      banned: toBannedMap(room),
    });
  }

  function broadcastRoomList(): void {
    io.to(LOBBY_CHANNEL).emit("rooms:changed");
  }

  /** Shared cleanup for leave / kick / ban / disconnect. Removes the player,
   * deletes the room if empty, otherwise ensures it still has an admin. */
  function removePlayer(roomId: string, playerId: string): void {
    const room = getRoom(roomId);
    if (!room) return;
    room.players.delete(playerId);
    if (room.players.size === 0) {
      deleteRoom(roomId);
      broadcastRoomList();
      return;
    }
    ensureAdmin(room);
    room.updatedAt = Date.now();
    setRoom(room);
    broadcastRoom(room);
    broadcastRoomList();
  }

  io.on("connection", (socket: Socket) => {
    let boundRoomId: string | null = null;
    let boundPlayerId: string | null = null;

    const bindPresence = (roomId: string, playerId: string) => {
      boundRoomId = roomId;
      boundPlayerId = playerId;
      activeSocketByPlayer.set(playerKey(roomId, playerId), socket.id);
    };

    // ── Lobby / room list ────────────────────────────────────────────────
    socket.on("rooms:watch", () => {
      socket.join(LOBBY_CHANNEL);
    });
    socket.on("rooms:unwatch", () => {
      socket.leave(LOBBY_CHANNEL);
    });
    socket.on("rooms:list", (_payload, ack: (rooms: ReturnType<typeof toRoomSummary>[]) => void) => {
      sweepEmptyLobbies();
      const summaries = listRooms()
        .filter((r) => r.status === "lobby" && r.players.size > 0)
        .map(toRoomSummary)
        .sort((a, b) => b.id.localeCompare(a.id));
      ack(summaries);
    });

    // ── Room lifecycle ───────────────────────────────────────────────────
    socket.on(
      "room:create",
      (
        payload: {
          name: string;
          playerName: string;
          password: string | null;
          maxPlayers: number;
          playerId: string;
          scenarioId?: string;
          fogOfWar?: boolean;
          loadFromSave?: { gameState: unknown; dayOffset: number; scenarioId: string; playerCountryIso3: string | null };
        },
        ack: (res: { room: ReturnType<typeof toRoomRow>; playerId: string } | { error: string }) => void,
      ) => {
        const roomId = nextRoomId();
        const now = Date.now();
        const room: RoomRecord = {
          id: roomId,
          name: payload.name,
          scenarioId: payload.loadFromSave?.scenarioId ?? payload.scenarioId ?? "modern-world",
          password: payload.password,
          maxPlayers: Math.min(8, Math.max(2, payload.maxPlayers)),
          status: "lobby",
          hostPlayerId: payload.playerId,
          gameState: payload.loadFromSave?.gameState ?? null,
          dayOffset: payload.loadFromSave?.dayOffset ?? 0,
          fogOfWar: payload.loadFromSave ? false : (payload.fogOfWar ?? false),
          difficulty:
            payload.loadFromSave?.gameState &&
            typeof payload.loadFromSave.gameState === "object" &&
            payload.loadFromSave.gameState !== null &&
            "difficulty" in payload.loadFromSave.gameState &&
            ["easy", "normal", "hard", "very_hard"].includes(
              String((payload.loadFromSave.gameState as { difficulty?: unknown }).difficulty),
            )
              ? ((payload.loadFromSave.gameState as { difficulty: "easy" | "normal" | "hard" | "very_hard" }).difficulty)
              : "normal",
          createdAt: now,
          updatedAt: now,
          players: new Map([
            [
              payload.playerId,
              {
                playerId: payload.playerId,
                name: payload.playerName,
                countryIso3: payload.loadFromSave?.playerCountryIso3 ?? null,
                ready: false,
                isAdmin: true,
                joinedAt: now,
                color: null,
                lastSeen: now,
              },
            ],
          ]),
          banned: new Map(),
        };
        setRoom(room);
        socket.join(roomChannel(roomId));
        bindPresence(roomId, payload.playerId);
        broadcastRoomList();
        ack({ room: toRoomRow(room), playerId: payload.playerId });
      },
    );

    socket.on(
      "room:join",
      (
        payload: { roomId: string; playerName: string; password: string | null; playerId: string },
        ack: (res: { room: ReturnType<typeof toRoomRow>; playerId: string } | { error: string }) => void,
      ) => {
        const room = getRoom(payload.roomId);
        if (!room) return ack({ error: "Oda bulunamadı" });
        if (room.password && room.password !== payload.password) return ack({ error: "Şifre yanlış" });
        if (room.status !== "lobby") return ack({ error: "Oyun zaten başladı" });
        const existing = room.players.get(payload.playerId);
        if (!existing && room.players.size >= room.maxPlayers) return ack({ error: "Oda dolu" });

        const now = Date.now();
        const record: PlayerRecord = {
          playerId: payload.playerId,
          name: payload.playerName,
          countryIso3: existing?.countryIso3 ?? null,
          ready: existing?.ready ?? false,
          isAdmin: existing?.isAdmin ?? false,
          joinedAt: existing?.joinedAt ?? now,
          color: existing?.color ?? null,
          lastSeen: now,
        };
        room.players.set(payload.playerId, record);
        room.updatedAt = now;
        setRoom(room);
        socket.join(roomChannel(room.id));
        bindPresence(room.id, payload.playerId);
        broadcastRoom(room);
        broadcastRoomList();
        ack({ room: toRoomRow(room), playerId: payload.playerId });
      },
    );

    socket.on(
      "room:fetch",
      (
        payload: { roomId: string },
        ack: (res: { room: ReturnType<typeof toRoomRow>; players: ReturnType<typeof toPlayerRows> } | null) => void,
      ) => {
        const room = getRoom(payload.roomId);
        if (!room) return ack(null);
        ack({ room: toRoomRow(room), players: toPlayerRows(room) });
      },
    );

    /** Joins the room's broadcast channel and immediately replies with current state
     * (room + players + banned) so the caller doesn't race the next mutation broadcast. */
    socket.on("room:watch", (payload: { roomId: string; playerId?: string }) => {
      socket.join(roomChannel(payload.roomId));
      if (payload.playerId) bindPresence(payload.roomId, payload.playerId);
      const room = getRoom(payload.roomId);
      if (room) {
        socket.emit("room:state", {
          room: toRoomRow(room),
          players: toPlayerRows(room),
          banned: toBannedMap(room),
        });
      }
    });

    socket.on("room:leave", (payload: { roomId: string; playerId: string }) => {
      socket.leave(roomChannel(payload.roomId));
      activeSocketByPlayer.delete(playerKey(payload.roomId, payload.playerId));
      removePlayer(payload.roomId, payload.playerId);
    });

    socket.on("room:heartbeat", (_payload: { roomId: string; playerId: string }, ack?: () => void) => {
      // Presence is now driven by real socket 'disconnect' events (see below),
      // so this is a harmless no-op kept only so the client's existing
      // heartbeat call site doesn't need to change.
      ack?.();
    });

    socket.on("room:setReady", (payload: { roomId: string; playerId: string; ready: boolean }) => {
      const room = getRoom(payload.roomId);
      const player = room?.players.get(payload.playerId);
      if (!room || !player) return;
      player.ready = payload.ready;
      room.updatedAt = Date.now();
      broadcastRoom(room);
    });

    socket.on("room:selectCountry", (payload: { roomId: string; playerId: string; countryIso3: string }) => {
      const room = getRoom(payload.roomId);
      const player = room?.players.get(payload.playerId);
      if (!room || !player) return;
      player.countryIso3 = payload.countryIso3;
      room.updatedAt = Date.now();
      broadcastRoom(room);
    });

    socket.on(
      "room:setDifficulty",
      (payload: { roomId: string; playerId: string; difficulty: RoomRecord["difficulty"] }) => {
        const room = getRoom(payload.roomId);
        const player = room?.players.get(payload.playerId);
        if (!room || !player || !player.isAdmin) return;
        if (!["easy", "normal", "hard", "very_hard"].includes(payload.difficulty)) return;
        room.difficulty = payload.difficulty;
        room.updatedAt = Date.now();
        setRoom(room);
        broadcastRoom(room);
      },
    );

    socket.on(
      "room:setFogOfWar",
      (payload: { roomId: string; playerId: string; fogOfWar: boolean }) => {
        const room = getRoom(payload.roomId);
        const player = room?.players.get(payload.playerId);
        if (!room || !player || !player.isAdmin || room.status !== "lobby") return;
        room.fogOfWar = Boolean(payload.fogOfWar);
        room.updatedAt = Date.now();
        setRoom(room);
        broadcastRoom(room);
      },
    );

    socket.on("room:setColor", (payload: { roomId: string; playerId: string; color: string | null }) => {
      const room = getRoom(payload.roomId);
      const player = room?.players.get(payload.playerId);
      if (!room || !player) return;
      player.color = payload.color;
      room.updatedAt = Date.now();
      broadcastRoom(room);
    });

    socket.on(
      "room:startGame",
      (payload: { roomId: string; gameState: unknown; dayOffset: number }, ack?: () => void) => {
        const room = getRoom(payload.roomId);
        if (!room) return ack?.();
        room.status = "playing";
        room.gameState = payload.gameState;
        room.dayOffset = payload.dayOffset;
        room.updatedAt = Date.now();
        setRoom(room);
        broadcastRoom(room);
        broadcastRoomList();
        ack?.();
      },
    );

    socket.on("room:persistState", (payload: { roomId: string; state: unknown; dayOffset: number }) => {
      const room = getRoom(payload.roomId);
      if (!room) return;
      room.gameState = payload.state;
      room.dayOffset = payload.dayOffset;
      room.updatedAt = Date.now();
      // Not broadcast — this is a background autosave, not a lobby-visible change.
      // Clients already have the freshest state via the live game channel.
    });

    // ── Admin management ─────────────────────────────────────────────────
    socket.on("room:transferAdmin", (payload: { roomId: string; fromPlayerId: string; toPlayerId: string }) => {
      const room = getRoom(payload.roomId);
      if (!room) return;
      const from = room.players.get(payload.fromPlayerId);
      const to = room.players.get(payload.toPlayerId);
      if (from) from.isAdmin = false;
      if (to) to.isAdmin = true;
      room.updatedAt = Date.now();
      broadcastRoom(room);
    });

    socket.on("room:kick", (payload: { roomId: string; targetPlayerId: string }) => {
      removePlayer(payload.roomId, payload.targetPlayerId);
    });

    socket.on(
      "room:ban",
      (payload: { roomId: string; targetPlayerId: string; targetName: string; bannedByPlayerId: string }) => {
        const room = getRoom(payload.roomId);
        if (room) {
          room.banned.set(payload.targetPlayerId, {
            name: payload.targetName,
            bannedBy: payload.bannedByPlayerId,
            at: Date.now(),
          });
        }
        removePlayer(payload.roomId, payload.targetPlayerId);
      },
    );

    // ── Live game channel (host-authoritative relay) ────────────────────
    // The server never interprets `msg` — it's an opaque payload from
    // @workspace/game-engine on the client. We only route it:
    //   • "state"/"delta" (host → everyone else): broadcast to the room.
    //   • anything else (a player's request, e.g. attack/moveArmy/setPaused):
    //     relay to the host's socket only — mirrors the old Firebase setup
    //     where only the host listened on the requests path.
    socket.on("game:join", (payload: { roomId: string; playerId: string; isHost: boolean }) => {
      socket.join(roomChannel(payload.roomId));
      bindPresence(payload.roomId, payload.playerId);
      if (payload.isHost) gameHostSocket.set(payload.roomId, socket.id);
    });

    socket.on("game:leave", (payload: { roomId: string }) => {
      if (gameHostSocket.get(payload.roomId) === socket.id) gameHostSocket.delete(payload.roomId);
    });

    socket.on("game:send", (payload: { roomId: string; msg: { type: string; targetPlayerId?: string } }) => {
      const { roomId, msg } = payload;
      if (msg.type === "state" || msg.type === "delta") {
        // Host → everyone else (broadcast).
        // `volatile` drops the packet when the recipient's send buffer is full
        // instead of queuing it — prevents stale-packet backlog on slow/congested
        // connections. Clients recover via the next delta or the full-state checkpoint.
        socket.volatile.to(roomChannel(roomId)).emit("game:message", msg);
      } else if (msg.type === "ARMY_MOVE_COMMAND") {
        // Host → everyone else (reliable, non-volatile).
        // These are one-time command packets emitted when an army starts moving or
        // advances to the next province. Clients use them to animate locally without
        // needing a continuous stream of coordinate updates. Must not be dropped
        // (unlike delta), since a missed command means a frozen army for one step.
        socket.to(roomChannel(roomId)).emit("game:message", msg);
      } else if (msg.type === "MOVE_REJECTED" && msg.targetPlayerId) {
        // Host → specific non-host client (targeted rejection)
        const targetSocketId = activeSocketByPlayer.get(playerKey(roomId, msg.targetPlayerId));
        if (targetSocketId) io.to(targetSocketId).emit("game:message", msg);
      } else {
        // Non-host request → host only (e.g. moveArmy, attack, setPaused, …)
        const hostSocketId = gameHostSocket.get(roomId);
        if (hostSocketId) io.to(hostSocketId).emit("game:message", msg);
      }
    });

    // ── Chat ──────────────────────────────────────────────────────────────
    socket.on(
      "chat:send",
      (payload: { roomId: string; playerId: string; playerName: string; text: string }) => {
        const record = { id: nextChatId(), playerId: payload.playerId, playerName: payload.playerName, text: payload.text, createdAt: Date.now() };
        pushChat(payload.roomId, record);
        io.to(roomChannel(payload.roomId)).emit("chat:new", toChatRow(payload.roomId, record));
      },
    );

    socket.on(
      "chat:history",
      (payload: { roomId: string }, ack: (rows: ReturnType<typeof toChatRow>[]) => void) => {
        ack(getChats(payload.roomId).map((c) => toChatRow(payload.roomId, c)));
      },
    );

    // ── Saved games ───────────────────────────────────────────────────────
    socket.on(
      "savedGames:list",
      (payload: { ownerPlayerId: string; mode: "multiplayer" | "singleplayer" }, ack: (rows: ReturnType<typeof toSavedGameRow>[]) => void) => {
        const rows = listSavedGameRecords(payload.ownerPlayerId)
          .filter((s) => s.mode === payload.mode)
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(0, 20)
          .map(toSavedGameRow);
        ack(rows);
      },
    );

    socket.on(
      "savedGames:save",
      (
        payload: {
          ownerPlayerId: string;
          name: string;
          mode: "multiplayer" | "singleplayer";
          scenarioId: string;
          playerCountryIso3: string | null;
          state: unknown;
          dayOffset: number;
        },
        ack: (row: ReturnType<typeof toSavedGameRow>) => void,
      ) => {
        const now = Date.now();
        const record = {
          id: nextSavedGameId(),
          ownerPlayerId: payload.ownerPlayerId,
          name: payload.name,
          mode: payload.mode,
          scenarioId: payload.scenarioId,
          playerCountryIso3: payload.playerCountryIso3,
          gameState: payload.state,
          dayOffset: payload.dayOffset,
          createdAt: now,
          updatedAt: now,
        };
        putSavedGame(record);
        ack(toSavedGameRow(record));
      },
    );

    socket.on("savedGames:delete", (payload: { ownerPlayerId: string; id: string }, ack?: () => void) => {
      deleteSavedGameRecord(payload.ownerPlayerId, payload.id);
      ack?.();
    });

    // ── Presence cleanup ──────────────────────────────────────────────────
    socket.on("disconnect", () => {
      if (gameHostSocket.get(boundRoomId ?? "") === socket.id && boundRoomId) {
        gameHostSocket.delete(boundRoomId);
      }
      if (!boundRoomId || !boundPlayerId) return;
      const roomId = boundRoomId;
      const playerId = boundPlayerId;
      setTimeout(() => {
        // Only remove if no newer socket re-registered this player in the meantime.
        if (activeSocketByPlayer.get(playerKey(roomId, playerId)) !== socket.id) return;
        activeSocketByPlayer.delete(playerKey(roomId, playerId));
        removePlayer(roomId, playerId);
      }, DISCONNECT_GRACE_MS);
    });
  });

  logger.info({ path: "/api/socket.io" }, "Multiplayer Socket.io server attached");
  return io;
}
