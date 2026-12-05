import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { WebSocket } from "ws";
import { createUnsysCanvasCollabRelay } from "./relay.mjs";

function waitMessage(socket) {
  return new Promise((resolve, reject) => {
    const onMessage = (data) => {
      cleanup();
      resolve(data);
    };
    const onError = (error) => {
      cleanup();
      reject(error);
    };
    const cleanup = () => {
      socket.off("message", onMessage);
      socket.off("error", onError);
    };
    socket.on("message", onMessage);
    socket.on("error", onError);
  });
}

test("relays binary frames inside a room and not across rooms", async () => {
  const relay = createUnsysCanvasCollabRelay({ host: "127.0.0.1", port: 0 });
  await relay.listen();
  const { port } = relay.server.address();
  const url = `ws://127.0.0.1:${port}`;

  const a = new WebSocket(url);
  const b = new WebSocket(url);
  const c = new WebSocket(url);
  a.binaryType = "arraybuffer";
  b.binaryType = "arraybuffer";
  c.binaryType = "arraybuffer";
  await Promise.all([once(a, "open"), once(b, "open"), once(c, "open")]);

  a.send(JSON.stringify({ type: "join", roomId: "room-1" }));
  b.send(JSON.stringify({ type: "join", roomId: "room-1" }));
  c.send(JSON.stringify({ type: "join", roomId: "room-2" }));
  await new Promise((resolve) => setTimeout(resolve, 40));

  const gotB = waitMessage(b);
  const leaked = [];
  c.on("message", (data) => leaked.push(data));
  a.send(Buffer.from([1, 2, 3, 9]), { binary: true });
  const payload = Buffer.from(await gotB);
  assert.deepEqual([...payload], [1, 2, 3, 9]);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(leaked.length, 0);

  a.close();
  b.close();
  c.close();
  await relay.close();
});
