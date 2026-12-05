# Unsys Canvas

MIT **React package** (`unsys-canvas` on npm, currently 0.2.0) for thinking on an [Excalidraw](https://docs.excalidraw.com/) board, plus a public demo on GitHub Pages.

The package draws the board, holds the scene, shows the sidebar, and **defines every command** (prompts, parse, placement). It emits raw, detailed board changes. Every host supplies a thin model runner through **`runModel`** (or the older **`onAsk`**); there is no default LLM. Theming is a `style` prop only (CSS variables `--unsys-canvas-sidebar-*`). The package knows nothing about Uncertain Systems sessions, proof of work, the uncertainty model, or the embeddings service. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the host boundary and migration notes.

- Package: [`packages/unsys-canvas`](packages/unsys-canvas)
- Demo: [`apps/demo`](apps/demo)
- Live demo: [https://dncolomer.github.io/unsys-canvas/](https://dncolomer.github.io/unsys-canvas/)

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
| `style` | | Sidebar tokens, optional `backgroundImage`, board settings. Missing fields use defaults. The package does not fetch styles. |
| `slots` | | Replace the rail (`slots.rail`, or `null` to hide it) or fill `topic`, `commands`, `footer`, `actions`. Collapsing is the host’s choice (`railCollapsed` / `onRailCollapsedChange`). |
| `commands` | | Extra command catalog entries merged with the built-in set. |

Built-in commands: **Simplify**, **Subdivide**, **Concepts**, **Do/run**, **Refactor**, **Pretty**. `/` (with a selection), right-click, or the `/` control next to the selection opens the command picker. Pointer gestures: `?` Simplify, line Concepts, two lines Subdivide, loop Do/run, zigzag Refactor, check Pretty.

### Scene format

JSON `{ elements, appState, files }` plus hash encoding `#tc1…` (gzip + base64url, payload `{ v: 1, elements, appState, files }`). Older Think Canvas hash links keep working.

### Event types

Monotonic `seq`, `ts` (epoch ms), `type`, and `payload`:

`element:added`, `element:updated`, `element:deleted`, `element:moved`, `element:resized`, `text:edited`, `selection:changed`, `tool:changed`, `viewport:changed`, `command:run`, `command:complete`, `prompt:submit`, `dictate:start`, `dictate:stop`, `dictate:text`, `laser:gesture`, `latex:render`, `undo`, `redo`.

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
