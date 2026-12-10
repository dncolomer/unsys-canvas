# Data capture

The canvas can record a board session **in this browser**. Nothing is uploaded. Turn it on under Settings → Data capture.

## Designed for modelling learning process

The log is meant to replay *how* work unfolded, not only the final board. Later training or simulation can read the same file for any problem.

- **Deletions, undo, redo, and other revisions stay as their own events.** They are never merged into a single “last state” row.
- **Pauses are explicit.** After more than 3 seconds with no input, an `idle` event is stored with its duration.
- **Text rewriting is visible.** Edits to text elements are written about every 500ms with the text before and after that window.
- **Ask and prompt turns** store the time since the previous board activity, then a later event records whether the reply was accepted, kept, or removed.
- **Pointer motion is one stroke**, with duration and point count — not a per-pixel trail.

Raw element create/update/delete diffs, tool and selection changes, and throttled viewport changes are still recorded. Capture does not depend on a catalog or custom schema; those are metadata only.

## Session export (`formatVersion`: 1)

Download JSON from Settings. One session looks like:

```json
{
  "formatVersion": 1,
  "sessionId": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "startedAt": 1733680000000,
  "endedAt": 1733680600000,
  "label": "optional free-text label",
  "problemAsSeen": "starting board text…",
  "schema": {
    "mode": "none",
    "catalog": null,
    "problem": null,
    "custom": null,
    "extraFields": {}
  },
  "events": [
    {
      "seq": 1,
      "ts": 1733680000000,
      "type": "session:start",
      "payload": {},
      "hash": "…"
    }
  ]
}
```

`problemAsSeen` is the board text at session start. Together with `label` and optional catalog/problem ids, a later importer can match the session to a problem. The canvas never requires that match.

API keys and similar secrets are stripped before an event is hashed or stored.

## Hash chain

Each event’s `hash` is SHA-256 (hex) of:

```
<previous hash> + canonical JSON of { seq, ts, type, payload }
```

Canonical JSON sorts object keys at every level. The first event uses a previous hash of 64 zero hex digits. Changing any stored event, or its order, breaks the chain from that point on.

## Capture schema

Custom schemas are JSON files that validate against [`schemas/capture-schema.v1.json`](../schemas/capture-schema.v1.json) (JSON Schema draft 2020-12). See [`schemas/capture-schema.v1.example.json`](../schemas/capture-schema.v1.example.json).

A schema may:

- name itself (`name`, `version`)
- list extra fields to type in Settings (learner identifier, course, tags, …)
- include or exclude event types (filters apply only when saving; the collector still sees the full feed)

`schemaVersion` must be `1`. Upload the file in Settings → Data capture → Custom schema.

## Catalog metadata

Choosing **Uncertain Systems catalog** loads a list of catalogs from a URL (`NEXT_PUBLIC_CAPTURE_CATALOG_URL`). The picked catalog and problem are stored on the session as names and ids only. If the URL cannot be fetched, Settings keeps catalog mode and uses the built-in Uncertain Systems catalog.
