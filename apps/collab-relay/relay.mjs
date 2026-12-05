import { createServer } from "node:http";
import { WebSocketServer } from "ws";

const DEFAULT_PORT = 3399;
const MAX_PAYLOAD = 8_000_000;

export function createUnsysCanvasCollabRelay(options = {}) {
  const port = Number(options.port ?? process.env.PORT ?? DEFAULT_PORT);
  const host = String(options.host ?? process.env.HOST ?? "0.0.0.0");
  const rooms = new Map();

  const server = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end("Unsys Canvas collaboration relay\n");
  });

  const wss = new WebSocketServer({ server, maxPayload: MAX_PAYLOAD });

  function leave(ws, roomId) {
    if (!roomId) return;
    const peers = rooms.get(roomId);
    if (!peers) return;
    peers.delete(ws);
    if (peers.size === 0) rooms.delete(roomId);
  }

  wss.on("connection", (ws) => {
    let roomId = null;
    ws.on("message", (data, isBinary) => {
      if (!isBinary) {
        try {
          const parsed = JSON.parse(String(data));
          if (parsed?.type === "join" && typeof parsed.roomId === "string" && parsed.roomId.trim()) {
            leave(ws, roomId);
            roomId = parsed.roomId.trim().slice(0, 128);
            let peers = rooms.get(roomId);
            if (!peers) {
              peers = new Set();
              rooms.set(roomId, peers);
            }
            peers.add(ws);
          }
        } catch {
          /* ignore non-join text */
        }
        return;
      }
      if (!roomId) return;
      const peers = rooms.get(roomId);
      if (!peers) return;
      for (const peer of peers) {
        if (peer !== ws && peer.readyState === peer.OPEN) {
          peer.send(data, { binary: true });
        }
      }
    });
    ws.on("close", () => leave(ws, roomId));
    ws.on("error", () => leave(ws, roomId));
  });

  return {
    host,
    port,
    server,
    wss,
    rooms,
    listen() {
      return new Promise((resolve) => {
        server.listen(port, host, () => resolve({ host, port }));
      });
    },
    close() {
      return new Promise((resolve, reject) => {
        for (const ws of wss.clients) {
          try {
            ws.close();
          } catch {
            /* ignore */
          }
        }
        wss.close();
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}
