# Unsys Canvas

MIT **React package** (`unsys-canvas` on npm, currently 0.8.0) for thinking on an [Excalidraw](https://docs.excalidraw.com/) board, plus a public demo on GitHub Pages.

The package draws the board, holds the scene, shows the sidebar, and **defines every command** (prompts, parse, placement). It emits raw, detailed board changes. Every host supplies a thin model runner through **`runModel`** (or the older **`onAsk`**); there is no default LLM. Theming is a `style` prop only (CSS variables `--unsys-canvas-sidebar-*`). The package knows nothing about Uncertain Systems sessions, proof of work, the uncertainty model, or the embeddings service. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the host boundary and migration notes.

- Package: [`packages/unsys-canvas`](packages/unsys-canvas)
- Demo: [`apps/demo`](apps/demo)
- Live demo: [https://dncolomer.github.io/unsys-canvas/](https://dncolomer.github.io/unsys-canvas/)
- Demo board menu: a floating board chip and Invite at the top right of the board. The chip shows the board name; there is no Save button, because the open board is saved on this device 1.5 s after your last edit (a quiet "Saved" hint confirms it). The chip opens rename, duplicate, new board, and the saved-boards list. The sidebar's minimize control is a small icon at its top.

## Install

```bash
npm install unsys-canvas
```

Peer dependencies (install these in the host app): `react`, `react-dom`, and `@excalidraw/excalidraw@0.18.0-c0a0ca3`.

```ts
import { UnsysCanvas } from "unsys-canvas";
import "unsys-canvas/styles.css";
```

Server-safe scene helpers, prompt builders, and the event collector live at `unsys-canvas/core` (no React).

## Public API

### `UnsysCanvas` props

| Prop | Required | What it does |
| --- | --- | --- |
| `runModel` | **yes*** | Thin LLM execution. The package builds prompts from the command registry. |
| `onAsk` | *or this* | Deprecated. Host LLM connection that still receives a short prompt + `kind`. |
| `onSceneChange` | **yes** | Save hook. Debounced persist of the live scene. |
| `scene` / `initialScene` | | Load a versioned scene (`v: 1` in the hash payload). |
| `onEvent` / `onCanvasEvents` | | Verbose raw event feed (batched high-frequency updates, nothing dropped). |
| `style` | | Sidebar tokens, optional `backgroundImage`, board settings, and optional `theme` (`"light"` or `"dark"`). Missing fields use the clean dark default (grid off). Pass `unsysCanvasStyleForTheme("light")` or `"dark"` for the matching preset. The package does not fetch styles and does not read localStorage or matchMedia during render, so SSR stays in sync when the host passes `theme`. |
| `slots` | | Replace the rail (`slots.rail`, or `null` to hide it) or fill `topic`, `commands`, `footer`, `actions`. Collapsing is the host’s choice (`railCollapsed` / `onRailCollapsedChange`); the default rail shows it as one small icon at the top (`CanvasRailToggle`, also exported for custom rails). |
| `commands` | | Extra command catalog entries merged with the built-in set. |
| `collaboration` | | Byte-pipe adapter (`open` / `send` / `close`). The package encrypts scene and pointer updates with the room key in the URL fragment (`#uc1.<room>.<key>`) and reconciles remote elements by `version` / `versionNonce`. |
| `invite` | | Show the Invite control (copies a live-board URL). Hide it when the host renders its own share UI. |
| `inviteHint` | | Tooltip on a disabled Invite control when no adapter is configured. |
| `topRight` | | `(context) => ReactNode`. A host menu pinned to the board's top-right corner. It replaces the built-in Invite button and gets `{ invite, canInvite, inviteHint }`, so the host can put Invite, Boards, a board title or anything else there. Use `<CanvasInviteButton floating={false} …/>` to keep the stock Invite look. It renders even when `invite` is false. |
| `canvasRef` | | `{ presence: { upsert, travelTo } }`. Host-driven labelled cursors on Excalidraw's collaborators map. Does not add scene objects. Viewport culling stays with Excalidraw. |
| `commandsConfig` | | Optional **Extended Commands** (typed fields, Run, output log) rendered in the existing sidebar. Separate from the LLM `commands` catalog. Omit to keep today's Commands / Help rail. |
| `commandBridge` | | Host handler for Extended Command Run. The package only renders fields and calls this; it never places handler output on the board. |
| `actor` | | Optional `{ type, id, label }` sent with each Extended Command invocation. |
| `teamId` | | When set, new elements get `customData.owner_team` and edits get `customData.last_edited_by`. |
| `boardEditPolicy` | | `"open"` (default) or `"team_locked"`. Locked boards reject local edits to objects whose `owner_team` is set and not this `teamId`, with `NOT_OWNER`. The host still enforces policy on the server. |
| `spawnRegion` | | `{ x, y, width?, height? }`. On mount the camera starts here. The host supplies coordinates. |
| `onBoardWriteRejected` | | `{ code: "NOT_OWNER", elementIds }` when `team_locked` blocks an edit. |
| `thinkingMode` | | Active thinking harness: `open-world` (default, current board), `frontier`, `probe-deck`, or `surprise-margin`. Controlled when passed. Locks the board when combined with a single allowed mode. |
| `defaultThinkingMode` | | First paint when `thinkingMode` is omitted. |
| `availableThinkingModes` | | Restrict which harnesses the badge, Settings picker, and Alt+. cycle can select. Alias: `allowedModes`. A single entry hides every switcher. |
| `showThinkingModeSwitcher` | | `false` hides the Settings picker, board badge, and Alt+. cycle even when several modes remain allowed. Default true. |
| `onThinkingModeChange` | | Fires when the badge, picker, or Alt+. changes the harness. |
| `persistThinkingMode` | | When `thinkingMode` is omitted, remember the choice on this device (default true). |

**Thinking modes.** Open World is the untouched default board. Frontier dims older marks into a wake and can Project ahead (Alt+J) one or two translucent next-step vectors. Probe Deck replaces the prompt box with a generic hunch bar: Auto/Test/Table/Diagram/Curve observations (live curve sliders only when the probe is quantitative; no `eval`). Surprise Margin hides the prompt bar; a right-edge strip holds at most three one-line signals you can pull onto the board. The demo enables all four modes with the switcher visible. A host that wants a pure Open World board (no picker, no badge) passes `thinkingMode="open-world"`, `availableThinkingModes={["open-world"]}`, and `showThinkingModeSwitcher={false}`.

Built-in commands: **Simplify**, **Subdivide**, **Concepts**, **Do/run**, **Refactor**, **Pretty**, **Connect**. Right-click a selection to run any command (built-ins and host `commands`) from the **Commands** section at the top of Excalidraw's own context menu; the selection is kept. Option/Alt + letter shortcuts and the command rail still work. Pointer gestures: `?` Simplify, line Concepts, two lines Subdivide, loop Do/run, zigzag Refactor, check Pretty. **Pretty** tidies what is selected into a neat copy to its right: shapes, their text and arrows are kept (text stays inside its shape, arrows keep their source and target) and only the layout gets neater; the model, when there is text, may only fix typos and write math as LaTeX, and nothing is ever added. **Connect:** drag one text or reply piece onto another and hover a moment (hold Shift to skip the wait); a short relation is placed between them with arrows from both. Ordinary drags stay moves.

A **prompt box** stays docked at the bottom of the board. Type or dictate into it; Run sends the question. It carries the current selection as a chip (or the whole board when nothing is selected). **Keep question on canvas** (on by default, remembered on this device) places the question next to the selection and binds the answer to it. With that off, only the answer is placed. Answers sit to the right of the selection when there is room, otherwise below, or at the viewport center with no selection.

**Search (⌘K / Ctrl+K)** opens Excalidraw's command palette with this board's commands (including host `commands`), board text and reply pieces (jump/zoom), bookmarks, and **Ask about selection** (focuses the prompt box). Canvas text search remains Excalidraw's Cmd/Ctrl+F. **Mini-map** is Excalidraw's own overview (Map icon on the left of the prompt box; click/drag to pan; the overview opens above the box). **Bookmarks:** Alt+Shift+1–9 (Option on macOS) saves this view (scroll, zoom, and a selected mark if there is one), Alt+1–9 jumps with a short animation, Alt+0 returns to where you were before the last jump. Plain number keys stay with Excalidraw's tools. The **Bookmarks** icon on the left of the prompt box does the same without keys (save to the next free slot with an optional name, jump, rename, delete, back); the list opens above the box. The listener runs in the capture phase and matches `event.code`, so it fires while the board has focus and ignores text fields. They persist in the scene with the board.

### Keyboard shortcuts and gestures

The in-app cheat sheet shows the same list.

| Keys | What it does |
| --- | --- |
| Alt+S / B / C / D / R / P (Option on a Mac) | Run Simplify, Subdivide, Concepts, Do/run, Refactor or Pretty on the selection. Connect has no letter; use right-click or drag. |
| / | Focus the prompt box at the bottom of the board. |
| Alt+M (Option on a Mac) | Start or stop dictation in the prompt box. |
| Cmd+K / Ctrl+K | Open or close search: commands, board text, reply pieces, bookmarks, Ask about selection (focuses the prompt box). |
| Alt+Shift+1–9 | Save the current view in that bookmark slot. |
| Alt+1–9 | Jump to that bookmark. |
| Alt+0 | Go back to where you were before the last jump. |
| Bookmarks button | Save to the next free slot, jump, rename, delete and go back without keys. Icon on the left of the prompt box. |
| Map button, or Toggle mini-map in search | Show or hide the overview in the top-right, under the board name and Invite. There is no key for it. |
| Alt+G (Option on a Mac), or the dock button | Show only the latest generated reply. Esc or the chip turns it off. |
| Alt+. (Option on a Mac) | Cycle thinking mode: Open World, Frontier, Probe Deck, Surprise Margin. |
| Alt+J (Option on a Mac), or Project ahead | In Frontier, project one or two next-step surprise vectors just ahead of your hot marks. |
| K | Laser pointer on or off. Draw a gesture with it to run a command. |
| Drag a piece onto another, hold about half a second | Connect the two: a short relation is placed between them with arrows. |
| Shift while dragging a piece onto another | Connect at once, without the wait. |
| Double-click / Ctrl-click | Pick one piece of a long reply. |
| Alt-drag | Copy a picked piece out of its reply. |
| Edit, highlight, drag | Drag part of a text onto the board as its own text. The original stays. |
| Right-click | Commands for the selection, and Pull out term on math pieces. Press and hold on touch. |
| Cmd+Shift+D / Ctrl+Shift+D | Show or hide the capture log. |
| Esc | Turn off latest-only view if it is on. Otherwise blur the prompt box, or close search, menus, the bookmark list, the capture log and this sheet. While editing text it ends the edit; otherwise it clears the tool or selection. |
| Typing in a text box or field | Our shortcuts stay out of the way while you type. Cmd/Ctrl+K still opens search. Cmd/Ctrl+Shift+D still toggles the capture log. |

Excalidraw's own shortcuts still apply. Plain number keys pick tools (1 select, 2 rectangle, 3 diamond, 4 ellipse, 5 arrow, 6 line, 7 draw, 8 text, 9 image, 0 eraser), Cmd/Ctrl+F finds text, Cmd/Ctrl+Z undoes and Cmd/Ctrl+Shift+Z redoes. Excalidraw's Help (?) has the full list.

**Pieces and fragments.** Long command replies are placed in pieces: one element per paragraph, list item, or display-math line, all in the reply's group. A click selects the whole reply; double-click into it (or Ctrl/Cmd-click) picks one piece, and Alt-drag copies it out of the reply. Each piece keeps its source text, LaTeX included, in `customData.unsysCanvasPiece`, so a copy renders and edits like the original. To take part of a piece, double-click to edit the text, highlight the part you want and drag it onto the board: it becomes its own text element at the drop point with a faint dashed link back to the source, and the source is not changed. For rendered LaTeX, right-click the piece and choose a term under **Pull out term** (sides of `=`, `<`, `\le`… and top-level `+`/`−` terms); it is placed next to the source as its own rendered piece.

### Scene format

JSON `{ elements, appState, files }` plus hash encoding `#tc1…` (gzip + base64url, payload `{ v: 1, elements, appState, files }`). Older Think Canvas hash links keep working.

### Event types

Monotonic `seq`, `ts` (epoch ms), `type`, and `payload`:

`element:added`, `element:updated`, `element:deleted`, `element:moved`, `element:resized`, `text:edited`, `selection:changed`, `tool:changed`, `viewport:changed`, `command:run`, `command:complete`, `prompt:submit`, `prompt:reply`, `prompt:reply-disposition`, `dictate:start`, `dictate:stop`, `dictate:text`, `laser:gesture`, `latex:render`, `fragment:extract`, `undo`, `redo`, `bookmark:save`, `bookmark:jump`, `session:start`, `session:end`, `idle`, `stroke`.

Pointer motion is stored as one `stroke` (duration and point count), not per-pixel moves. See [docs/data-capture.md](docs/data-capture.md).

`fragment:extract` payload: `{ sourceElementId, newElementId, kind: "text" | "latex", length, via: "drag" | "term" | "piece-copy" }`.

Raw only: no proof-of-work or uncertainty-model meaning.

### `runModel`

```ts
import { createUnsysCanvasXaiBrowserRunner, handleCanvasModelRequest } from "unsys-canvas/core";

runModel: (request: {
  commandId: string;
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  responseFormat: "json" | "json_schema" | "text";
  context: unknown;
  signal?: AbortSignal;
}) => Promise<{ text: string }>
```

Use `createUnsysCanvasXaiBrowserRunner` when the key is in the browser. Use `createUnsysCanvasModelProxyRunner` + `handleCanvasModelRequest` when the key stays on the server (the route accepts only known `commandId`s and validated context — not arbitrary messages).

### `onAsk` (deprecated)

```ts
onAsk: (input: {
  prompt: string;
  selectedElements: UnsysCanvasElement[];
  scene: UnsysCanvasScene;
  kind?: UnsysCanvasAskKind;
}) => Promise<{ text: string; elements?: unknown; origin?: { x?: number; y?: number }; raw?: string | null }>
```

### Live collaboration

Excalidraw's npm component can **draw** other people's cursors (`collaborators`, `isCollaborating`, `onPointerUpdate`) but does not ship a sync server. This package therefore takes a transport-agnostic adapter and a tiny self-hostable relay:

1. Host passes `collaboration={createUnsysCanvasWebsocketTransport({ url: "wss://relay.example" })}` (or any object with `open(roomId, handlers)` that sends and receives `Uint8Array` frames).
2. A user clicks **Invite**. The library writes `#uc1.<roomId>.<key>` (AES-256-GCM key in the fragment only), copies the URL, and shows a short "Link copied" toast.
3. Anyone who opens that URL joins the same room. Command results (Simplify, Subdivide, Concepts, Do, Refactor, and host extras) are normal scene elements, so they sync with the board.

The GitHub Pages demo defaults to the hosted Railway relay (`wss://unsys-canvas-collab-relay-production.up.railway.app`), so **Invite** works without local setup. Override the URL in **Settings**, or at build time with `NEXT_PUBLIC_COLLAB_RELAY_URL`. To run your own relay:

```bash
npm start -w unsys-canvas-collab-relay
```

then save `ws://127.0.0.1:3399` in Settings. Details: [`apps/collab-relay`](apps/collab-relay).

To plug in Liveblocks, PartyKit, Yjs, or WebRTC, implement `UnsysCanvasCollaborationTransport` and pass that instead of the WebSocket helper. Keep using the fragment key so a relay you do not trust cannot read the board.

## Develop this repo

```bash
git clone https://github.com/dncolomer/unsys-canvas.git
cd unsys-canvas
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the board directory, or [http://localhost:3000/board/](http://localhost:3000/board/) for a blank canvas.

```bash
npm run typecheck
npm test
npm run lint
npm run build
```

Environment variables in [`.env.example`](.env.example) are **demo-only**. The `unsys-canvas` package never reads them.

| Name | Role |
| --- | --- |
| `XAI_API_KEY` or `AI_API_KEY` | Demo chat key (Settings, or the local `/api/canvas-chat` proxy) |
| `AI_BASE_URL` | Optional OpenAI-compatible base URL |
| `AI_MODEL`, `AI_CANVAS_ASK_MODEL`, `AI_CANVAS_COMMAND_MODEL` | Optional model overrides |
| `NEXT_PUBLIC_BASE_PATH` | GitHub Pages base path (defaults to `/unsys-canvas/` when `GITHUB_PAGES=true`) |

The demo can hold a key in the browser. GitHub Pages has no API route; paste a key in Settings there. The demo’s `onAsk` is that proxy — it is not inside the package.

## Deploy

The package is published to [npm](https://www.npmjs.com/package/unsys-canvas) as `unsys-canvas`. The demo deploys to GitHub Pages from `main` via [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

## License

MIT
