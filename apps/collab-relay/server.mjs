import { createUnsysCanvasCollabRelay } from "./relay.mjs";

const relay = createUnsysCanvasCollabRelay();
await relay.listen();
console.log(`Unsys Canvas collab relay listening on ws://${relay.host}:${relay.port}`);
