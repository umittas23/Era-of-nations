import { createServer } from "node:http";
import app from "./app";
import { logger } from "./lib/logger";
import { setupMultiplayerSocket } from "./multiplayer/socket";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Socket.io needs a raw http.Server to attach its WebSocket upgrade handling
// to — Express's app.listen() creates one internally but doesn't expose it,
// so we create it ourselves and have Express handle plain HTTP requests.
const httpServer = createServer(app);
setupMultiplayerSocket(httpServer);

httpServer.listen(port, () => {
  logger.info({ port }, "Server listening");
});
