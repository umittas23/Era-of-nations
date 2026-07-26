---
    name: Firebase to Socket.io multiplayer migration
    description: Era of Nations multiplayer moved from Firebase RTDB to a Socket.io in-memory relay hosted in artifacts/api-server.
    ---

    - Multiplayer transport is now a single Socket.io connection from era-of-nations to artifacts/api-server, mounted at path "/api/socket.io" (matches the api-server artifact's "/api" path-prefix in artifact.toml, so the shared proxy routes the WS upgrade correctly). Client connects via `io(window.location.origin, { path: "/api/socket.io" })` — never hardcode a domain/port for this.
    - The relay server (artifacts/api-server/src/multiplayer/) is pure in-memory — no DB, nothing persists across an api-server restart (rooms, chat, saved games all vanish). This was an explicit user requirement, not an oversight.
    - `multiplayerApi.ts` on the client kept its exact old exported function/type surface (createRoom, joinGameChannel, etc.) so Lobby/CreateRoom/JoinRoom/MultiplayerGame.tsx needed zero changes — only the internals swapped from Firebase calls to socket.emit/emitWithAck. Reuse this pattern for future transport swaps: preserve the call surface, swap internals.
    - Presence/disconnect: Socket.io's real `disconnect` event replaced Firebase's onDisconnect + heartbeat-staleness sweep. A player is removed from their room ~5s after disconnect (grace period so a refresh/brief drop doesn't kick them), tracked via a global `playerId -> last socket.id` map in socket.ts so a reconnect before the grace timer fires cancels the removal.
    - Host-authority relay logic on the server is content-agnostic: it never parses game state (kept as `unknown`), it just branches on `msg.type`: "state"/"delta" broadcast to the room except sender, everything else (a player request like attack/setPaused) routes only to the room's registered host socket (tracked via `game:join` with `isHost`).
    