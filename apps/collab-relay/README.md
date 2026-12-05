# Unsys Canvas collab relay

Tiny WebSocket relay for live boards. It only stores room membership and forwards **opaque binary frames**. Scene bytes are end-to-end encrypted in the `unsys-canvas` package; the encryption key stays in the URL fragment (`#uc1.<room>.<key>`).

## Run locally

From the repo root (after `npm install`):

```bash
npm start -w unsys-canvas-collab-relay
```

Default listen address: `ws://0.0.0.0:3399` (override with `HOST` / `PORT`).

The public demo defaults to the hosted Railway relay. To use a local relay instead, open **Settings**, paste `ws://127.0.0.1:3399`, save, then click **Invite**.

## Production

The public demo relay is hosted on Railway at `wss://unsys-canvas-collab-relay-production.up.railway.app`. You can also run this process behind TLS (`wss://`) on any host you control. No database, no accounts, no board storage. Restarting the process drops live rooms; clients reconnect from the share URL if anyone is still in the room.
