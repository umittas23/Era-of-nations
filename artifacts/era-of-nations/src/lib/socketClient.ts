import { io, type Socket } from "socket.io-client";

// artifacts/api-server is mounted at the "/api" path prefix by the shared
// proxy (see artifacts/api-server/.replit-artifact/artifact.toml). Using
// window.location.origin + that same path prefix works unmodified in both
// the Replit dev preview (proxied through an iframe) and after publishing —
// never hardcode a domain or port here.
const SOCKET_PATH = "/api/socket.io";

/** How long to wait for a socket ack before giving up. */
const ACK_TIMEOUT_MS = 10_000;

/** How long to wait for the socket to connect before failing an emit. */
const CONNECT_TIMEOUT_MS = 8_000;

let _socket: Socket | null = null;

/** Lazily-created, module-level singleton — one WebSocket connection per browser tab. */
export function getSocket(): Socket {
  if (!_socket) {
    _socket = io(window.location.origin, {
      path: SOCKET_PATH,
      // Force pure WebSocket — no HTTP long-polling fallback.
      // Polling adds significant latency (the "10-20 s delay") because each
      // poll response must wait for the TCP round-trip before the next batch
      // can be sent. WebSocket sends frames the moment they are ready.
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
  }
  return _socket;
}

/**
 * Returns a promise that resolves once the socket is connected.
 * Rejects after CONNECT_TIMEOUT_MS if connection never established.
 */
function waitForConnect(socket: Socket): Promise<void> {
  if (socket.connected) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off("connect", onConnect);
      reject(new Error("Sunucuya bağlanılamadı. İnternet bağlantınızı kontrol edin."));
    }, CONNECT_TIMEOUT_MS);

    function onConnect() {
      clearTimeout(timer);
      resolve();
    }
    socket.once("connect", onConnect);
  });
}

/**
 * Promise-based request/response over the socket, mirroring the old async Firebase calls.
 * Waits for the socket to connect first, then emits with an ack timeout so callers
 * always get a resolved/rejected promise (never an infinite hang).
 */
export async function emitWithAck<T>(event: string, payload: unknown): Promise<T> {
  const socket = getSocket();
  await waitForConnect(socket);
  // socket.io v4 built-in timeout: rejects if no ack arrives within ACK_TIMEOUT_MS
  return socket.timeout(ACK_TIMEOUT_MS).emitWithAck(event, payload) as Promise<T>;
}

const LOCAL_PLAYER_ID_KEY = "eon-local-player-id";

/** Stable, anonymous per-browser identity used to own rooms and saved games. */
export function getLocalPlayerId(): string {
  let id = localStorage.getItem(LOCAL_PLAYER_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(LOCAL_PLAYER_ID_KEY, id);
  }
  return id;
}

/** Observable connection state — call getSocket() to access the socket directly. */
export function isSocketConnected(): boolean {
  return _socket?.connected ?? false;
}
