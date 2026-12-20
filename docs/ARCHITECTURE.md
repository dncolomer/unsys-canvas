# Architecture: commands and the host LLM

The `unsys-canvas` package owns **all command behavior**. A host supplies a thin model function (and credentials). It does not fork prompt files, parsers, or placement.

```
┌─────────────────────────────────────────────────────────┐
│ unsys-canvas                                            │
│  registry: id, label, shortcut, gesture, cheat sheet,   │
│            context extract, prompt, parse, placement    │
│  board: apply reply next to selection (Refactor only    │
│         replaces)                                       │
│  prompt box: docked composer; Keep question on canvas   │
│  (default on) places Q then A next to the selection     │
│  events: command:run / command:complete                 │
│  optional: presence.upsert / travelTo (collaborators)   │
│  optional: Extended Commands UI → commandBridge only    │
│  optional: spawnRegion, teamId, boardEditPolicy stamps  │
└──────────────┬──────────────────────────▲───────────────┘
               │ runModel({ commandId,    │ { text }
               │   messages, schema,      │
               │   context, signal })     │
               ▼                          │
┌─────────────────────────────────────────────────────────┐
│ Host                                                    │
│  credentials, provider, extra LLM commands,             │
│  event→catalog, commandBridge, presence, write policy   │
└─────────────────────────────────────────────────────────┘
```

The package still does not invent proof-of-work, Uncertain Systems session logic, or match-server policy. Opening or editing Extended Command fields is not a board event. Only Run calls `commandBridge`. Presence never inserts scene elements. LLM `commands` stay the catalog used for prompts; `commandsConfig` is a separate optional host surface.

Hosts import `FieldSpec`, `CommandDef`, and `ProblemCommandsConfig` from `unsys-canvas` or `unsys-canvas/core`. OpenLesson and Battleground mount `UnsysCanvas` with `commandsConfig` + `commandBridge`; they must not reimplement the field UI.

## Registry

`getUnsysCanvasCommand(id)` / `listUnsysCanvasCommandDefinitions(extras)` is the source of truth for each command:

| Field | Role |
| --- | --- |
| `id`, `label`, `shortcut`, `slash` | Catalog, rail, right-click menu |
| `gesture`, `gestureHint` | Pointer (laser) mapping and cheat sheet |
| `needsSelection`, `placement` | `beside` vs `replace` (only Refactor replaces) |
| `extractContext` | Compact selected/live marks (no open prompt field except Ask) |
| `buildPrompt` | System + user messages, `responseFormat` / schema, token budget |
| `parseResponse` | Validate / salvage the model string |
| `run` | Optional local host handler (no model) |

Built-in catalog: Simplify, Subdivide, Concepts, Do/run, Refactor, Pretty, Connect. Hidden model kinds (`ask`, `check`, `selective-compress`, …) live in the same registry so a host API route cannot invent prompts.

Host extras use **the same definition shape** via the `commands` prop (and the same object passed into `handleCanvasModelRequest({ extras })` on the server).

## Host contract: `runModel`

```ts
runModel: (request: {
  commandId: string;
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  responseFormat: "json" | "json_schema" | "text";
  jsonSchema?: { name: string; schema: unknown };
  maxTokens: number;
  timeoutMs: number;
  signal?: AbortSignal;
  context: UnsysCanvasCommandContextPayload;
}) => Promise<{ text: string }>
```

The host must not rebuild prompts from `commandId`. It sends `messages` to a provider and returns the assistant string. The package parses and places.

`onAsk` still works (deprecated). Prefer `runModel`.

### Browser xAI

`createUnsysCanvasXaiBrowserRunner({ getApiKey, getBaseUrl, model })` — GitHub Pages / Settings key. The package never reads env secrets.

### Server route (key stays on the server)

The client must **not** post `messages`. Post `{ commandId, context }` only.

```ts
import { handleCanvasModelRequest } from "unsys-canvas/core";

const result = await handleCanvasModelRequest(await req.json(), {
  runModel: async (request) => {
    const reply = await yourProvider.chat(request.messages);
    return { text: reply };
  },
  extras: hostCommands, // same specs as the `commands` prop
});
```

`handleCanvasModelRequest` rejects unknown ids, local-only commands (e.g. Subdivide), and bodies that include `messages` / `system` / `systemPrompt`. Context is compacted to id, type, geometry, and text.

`createUnsysCanvasModelProxyRunner({ url, headers })` is the matching client: it sends `commandId` + `context` and ignores pre-built messages.

Server-safe entry: `unsys-canvas/core` (no React).

## Events

`command:run` fires when a command starts:

```ts
{
  id: "simplify",
  inputs: { selectedElementIds: string[], prompt?: string },
  outputs: { askKind?: string, local?: boolean, notice?: string | null } | null,
  args: { /* deprecated alias of the meta bag */ }
}
```

`command:complete` fires after a model reply is placed:

```ts
{
  id: "simplify",
  inputs: { selectedElementIds: string[], prompt?: string },
  outputs: { ok: boolean, text?: string, addedElementIds?: string[] }
}
```

Map `id` into the host catalog. Do not parse prompts on the host.

`fragment:extract` fires when part of a reply becomes its own element:

```ts
{
  sourceElementId: string,   // piece, text element, or LaTeX text it came from
  newElementId: string,      // the new element (a piece copy, or the fragment text)
  kind: "text" | "latex",
  length: number,            // characters of source text carried over
  via: "drag" | "term" | "piece-copy"
}
```

It is a raw board event, not a command. Hosts whose catalog does not know it should drop it rather than forward it as a command record.

## Migrating a host that mirrored package files

Delete the host copies of:

- `work-canvas-commands.ts`
- `work-canvas-prompts.ts`
- `work-canvas-laser-gestures.ts`
- `work-canvas-scene.ts`
- `work-canvas-xai.ts` / parse helpers

Keep:

- **Host-only commands** as `commands={[...]}` using `UnsysCanvasCommandDefinition` / `UnsysCanvasHostCommandSpec`
- **Event → catalog** mapping from `command:run` / `command:complete` `id`
- **Model credentials** and the `runModel` (or `handleCanvasModelRequest` + provider) wrapper
- Collaboration / persistence that already consume `onSceneChange` and the raw event feed

Replace host `onAsk` that called `buildUnsysCanvasCommandUserMessage` with `runModel`. If the key must stay on the server, use the proxy runner on the client and the helper in the API route.

## Live collaboration

Keep broadcasting scene + existing events. Do not fork command prompts. `command:run` / `command:complete` are the stable command records; collab should not re-run the model on every peer.

`unsys-canvas` **0.8.0**. Fresh boards open with the Excalidraw grid off. Default light and dark board styles live in the package (`unsysCanvasStyleForTheme`, or `style.theme` plus canvas tokens). The host passes the look on the `style` prop; the package does not read localStorage or matchMedia while rendering. Session chrome (logo, time-left counter, theme toggle) is host-owned. Hosts can drive labelled collaborator cursors (`canvasRef.presence`), render optional Extended Commands in the existing sidebar (`commandsConfig` + `commandBridge`), and pass `spawnRegion` / `teamId` / `boardEditPolicy` for a shared board. LLM catalog commands are unchanged. The host still supplies `runModel`. Bookmarks persist per board in localStorage, the focus-latest command is labelled Latest, and the package records optional offline data capture.

Thinking modes (`thinkingMode`, `defaultThinkingMode`, `availableThinkingModes` / `allowedModes`, `showThinkingModeSwitcher`) are package-owned harnesses. Open World is the default board. Hidden model ids `frontier-project`, `probe-observe`, `probe-translate`, `probe-consequence`, and `surprise-margin` live in the registry (`catalog: false`) so `handleCanvasModelRequest` accepts them. Probe Deck observations are `test`, `table`, `diagram`, or `curve`. Hosts may lock one mode and hide every switcher (`showThinkingModeSwitcher={false}` or a single allowed mode). The demo keeps all four modes with the switcher on.

## Right-click commands

Commands appear in a **Commands** section at the top of Excalidraw's own context menu when something is selected (the registry via `unsysCanvasCommandsFor`, so host `commands` are included, each row with its shortcut). Choosing one closes the menu and runs it on the selection captured when the menu opened. A native `hr.context-menu-item-separator` with extra vertical spacing sits between that section and Excalidraw's own items, visible in light and dark themes.

Excalidraw 0.18.0-c0a0ca3 has no supported way to add context-menu items (the list is hard-coded, and custom action labels go through its translation table and render empty). So `work-canvas-context-menu.ts` watches the board host for Excalidraw's rendered `ul.context-menu` and inserts rows that reuse its own classes. This depends on those class names and on the `selectAll` test id marking the canvas menu. If a future Excalidraw renames them, the section does not appear and shortcuts and the rail keep working. `tests/context-menu.test.ts` checks the pinned build for each of these names, so an Excalidraw bump fails loudly. The old slash picker was removed.

## Pieces and fragments

All model replies placed through `placeTurn` (Ask, Do/run and every command that writes a note) go through `unsysCanvasXaiNoteElements({ split: true })`. `unsysCanvasReplyPieces` splits a reply of 140+ characters into paragraphs, list items, `$$…$$` / `\[…\]` blocks, and the lines of math-only paragraphs (never inside a display block; at most 16 pieces, the tail merged). Two or more pieces render as one card: the header, then a stack of body rectangles with bound text, all sharing the card's group id so overlap separation and the rest of the note helpers treat it as one unit. Each piece's rectangle and text carry `customData.unsysCanvasPiece = { source, index, count, origin }`. Bodies whose text has math stay unfilled so the KaTeX overlay (painted under Excalidraw's canvases) shows, and display-math pieces get extra height. Short replies and fan-out notes keep the single-body card.

Excalidraw keeps an Alt-drag copy inside the group being edited. After each user change with no pointer held, `unsysCanvasDetachCopiedPieces` finds piece copies (`origin` differs from the element id), removes the groups they share with their original, re-keys `origin`, records `copiedFrom`, and emits `fragment:extract` (`via: "piece-copy"`). Copying a whole reply gives it new group ids and emits nothing.

Drag-out (`use-work-canvas-fragments.ts`): a capture `dragstart` on the editor textarea writes `application/x-unsys-canvas-fragment` (source id + highlighted text) and forces `effectAllowed = "copy"`, so the browser never removes the text from the source. Capture `dragover` / `drop` on the board host handle only that type, so Excalidraw's own file, image and library drops are untouched. The drop point is converted with `unsysCanvasClientToScene` (same math as Excalidraw: `(client - offset) / zoom - scroll`), and `buildUnsysCanvasFragment` creates the text plus a dashed, 40% opacity arrow from the source's edge (`customData.unsysCanvasFragmentLink`). Dropping back inside the editor stays normal text editing.

LaTeX terms: hit-testing KaTeX's DOM per term is not reliable (the overlay sits under the canvases and is pointer-transparent), so term pull-out is a right-click **Pull out term** section instead of hover outlines. `unsysCanvasLatexTopLevelTerms` tokenises the TeX and splits at depth 0 (outside braces, brackets and `\left…\right`) on relations, then on binary `+` / `−` / `\pm` (subtraction keeps its sign). `unsysCanvasLatexTermsForText` lists those terms per math span, plus whole spans when the text also has prose. The term is placed beside the source with `unsysCanvasEmptyNearbyOrigin` and wrapped in its original delimiters so it renders.

## Search, mini-map, bookmarks, Connect

Excalidraw 0.18.0-c0a0ca3 already ships a command palette (`CommandPalette` child, Cmd/Ctrl+Shift+P or Cmd/Ctrl+/), canvas text search (`searchMenu`, Cmd/Ctrl+F), zen/view modes, `setViewport` / `scrollToContent`, frames, element links, the library sidebar, and a minimap (`minimapEnabled`, `.minimap`, footer toggle). This package does not rebuild those.

**Search.** `<CommandPalette customCommandPaletteItems={…} />` is mounted inside Excalidraw. Cmd/Ctrl+K also opens it (Excalidraw's own shortcut stays). Custom rows are rebuilt when the palette opens: `unsysCanvasCommandsFor` (host extras included), board text and reply pieces (jump via `setViewport`), bookmarks, **Ask about selection** (runs Ask with “What is this?”), plus Bookmark this view / Jump back / Toggle mini-map.

**Connect.** Registry id `connect`, model command, `command:run` / `command:complete` with that id. Prompt: how the two marks relate, short. Placement: a Connect note between them and an arrow from each. Gesture: drag one text/reply piece onto another and hover ~480ms (highlight uses Excalidraw `elementsToHighlight`); Shift skips the wait. A quick drop is still a move; Alt-drag copy is unchanged. The dragged piece is restored to its start before the model runs. Two selected pieces can also run Connect from the palette, rail, or right-click menu.

**Mini-map.** Toggles Excalidraw `minimapEnabled`. The **Map** icon sits on the left of the prompt box (same widget as dictation and Run), not on the top-right menu and not on "Exit zen mode". Zen mode normally hides the footer map; with Map on, CSS keeps Excalidraw's `.minimap` visible and JS parks it in the top-right under the board-name / Invite cluster (same right inset, a small gap below, clear of the shape toolbar). Click/drag on Excalidraw's map pans. Bookmark pins overlay the overview. The bookmarks list still opens above the prompt dock.

**Bookmarks.** Stored on the scene as `appState.unsysCanvasBookmarks` so they save with the board. Alt+Shift+1–9 saves scroll+zoom (and a selected element/frame when present). Alt+1–9 jumps with `setViewport` animation. Alt+0 jumps back to the view before the last jump. Keys match `event.code` (`Digit0`–`Digit9`; `event.key` is a special character for Alt+digit on macOS) and are listened for on `window` in the capture phase, because Excalidraw handles digits on `document` and would otherwise swallow them while the board is focused. Only Alt combinations call `preventDefault`; plain digits are never intercepted, and key events from inputs, textareas, selects and contenteditable are ignored. The **Bookmarks** icon (`work-canvas-bookmark-button.tsx`, left of the prompt input, next to Map) opens a list above the widget that uses the same hook: `saveNext(name?)` (lowest free slot, no-op when all nine are used), `jumpSlot`, `renameSlot`, `deleteSlot`, `jumpBack`, so it emits the same `bookmark:save` / `bookmark:jump` events. The cheat sheet's **All shortcuts** table renders `UNSYS_CANVAS_SHORTCUT_TABLE` (`work-canvas-shortcuts.ts`), and the README table repeats it; `tests/search-bookmarks-connect.test.ts` keeps both in step. Events: `bookmark:save`, `bookmark:jump`.

## Pretty

Pretty is a faithful tidy-up, built in code from the selected marks (`work-canvas-pretty.ts`). It does not use the note card.

- **What is copied.** Every selected shape, text, arrow, line and drawing is copied with a fresh id (`customData.ilePretty`, `ilePrettyFrom` = source id). The originals stay. The result is placed to the right of the selection, top-aligned, and one link arrow joins the selection to it, as for Simplify.
- **What is kept.** Kinds and wording. Text inside a shape stays inside it (`containerId` and `boundElements` are rebuilt). Arrows keep their source and target; an arrow end that sits on a shape is bound to it. Relative order and layout are kept.
- **What gets neater.** Rows share a centre line, columns a left edge (text) or a centre (shapes); loose lines and clean rows or columns get even gaps; boxes of one kind and similar size share a size; one font family and a few font steps; straight arrows with room to be seen; arrows with a free end snap to 45 degrees when close.
- **What the model does.** It receives the marks with their structure (`inside`, `from`, `to`) and a proofreading-only system prompt, and replies `{"marks":[{"id","text"}]}`. An edit is applied only to an existing text mark and only if it still reads as the same mark (typo, spacing, or the same content as LaTeX); invented text, placeholders and any prose or shapes in the reply are ignored. With no text in the selection the model is not called, and if it fails the tidy still runs.
