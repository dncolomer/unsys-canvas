# unsys-canvas

MIT React package: think on an Excalidraw board with a **host-supplied** LLM (`runModel`, or deprecated `onAsk`). Published as [`unsys-canvas`](https://www.npmjs.com/package/unsys-canvas) (currently 0.8.0).

```bash
npm install unsys-canvas
```

Peer dependencies: `react`, `react-dom`, and `@excalidraw/excalidraw@0.18.0-c0a0ca3`.

```ts
import { UnsysCanvas } from "unsys-canvas";
import "unsys-canvas/styles.css";
```

The package owns the command registry (prompts, parse, placement) and emits raw board changes. Theming is a `style` prop. There is no default LLM. A prompt box at the bottom of the board is always available: type or dictate, then Run. Live collaboration is an opt-in `collaboration` transport plus Invite. Long replies are placed in pieces you can pick, copy, and drag parts out of. Cmd/Ctrl+K searches commands, board text, and bookmarks via Excalidraw's command palette. Connect drops one piece onto another; the mini-map and bookmarks use Excalidraw's overview plus scene-persisted views. See the [repository README](https://github.com/dncolomer/unsys-canvas) and [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

## Public API

Hosts mount `UnsysCanvas` and supply `runModel`. They do not reimplement field renderers.

| Export / prop | Where | What it does |
| --- | --- | --- |
| `runModel` | `UnsysCanvas` | Thin LLM execution. Built-in catalog (Simplify, Subdivide, …) is unchanged. |
| `commands` | `UnsysCanvas` | Extra **LLM** catalog entries. Not mixed with Extended Commands. |
| `commandsConfig` | `UnsysCanvas` | Optional `ProblemCommandsConfig`: sidebar tabs + `CommandDef[]` with `FieldSpec` inputs. Omit to keep today's Commands / Help rail. |
| `commandBridge` | `UnsysCanvas` | Host dispatcher. Package sends `{ command, invocation_id, board_id, actor, inputs, client_time }`. Output stays in the side-panel log, never on the board. |
| `canvasRef.presence` | `UnsysCanvas` | `upsert({ actorId, label, kind, color, x, y })` and `travelTo(actorId, target)` (object id or `sidepanel.*.run`). Labelled Excalidraw collaborator cursors; no scene objects. |
| `teamId` / `boardEditPolicy` / `spawnRegion` | `UnsysCanvas` | Shared-board stamps (`owner_team`, `last_edited_by`), `"open" \| "team_locked"` local write gate (`NOT_OWNER`), camera origin. |
| `style` / `unsysCanvasStyleForTheme` | `UnsysCanvas` | Board and rail look. Default is clean dark with the grid off. Pass `theme: "light"` or `"dark"` (or `unsysCanvasStyleForTheme`) so Excalidraw controls match the board. Hosts must pass `theme` when they persist a preference; the package does not read localStorage or matchMedia during render. |
| `thinkingMode` / `defaultThinkingMode` / `availableThinkingModes` / `showThinkingModeSwitcher` | `UnsysCanvas` | Switchable thinking harness: `open-world` (default board), `frontier`, `probe-deck`, `surprise-margin`. Omit `thinkingMode` to persist on this device. Restrict with `availableThinkingModes` (alias `allowedModes`). Pass `showThinkingModeSwitcher={false}` or a single allowed mode to hide the Settings picker, board badge, and Alt+. cycle. `UnsysCanvasThinkingModePicker` drops into host Settings and honors the same props. |
| `FieldSpec`, `CommandDef`, `ProblemCommandsConfig` | `unsys-canvas` and `unsys-canvas/core` | Stable types for host command JSON. Aliases: `UnsysCanvasFieldSpec`, `UnsysCanvasExtendedCommandDef`, `UnsysCanvasCommandsConfig`. |

Extended Commands live in this package's sidebar. Opening or editing fields is not a board event; only Run calls `commandBridge`.

## License

MIT
