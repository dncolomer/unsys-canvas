# unsys-canvas

MIT React package: think on an Excalidraw board with a **host-supplied** LLM (`runModel`, or deprecated `onAsk`). Published as [`unsys-canvas`](https://www.npmjs.com/package/unsys-canvas) (currently 0.5.1)).

```bash
npm install unsys-canvas
```

Peer dependencies: `react`, `react-dom`, and `@excalidraw/excalidraw@0.18.0-c0a0ca3`.

```ts
import { UnsysCanvas } from "unsys-canvas";
import "unsys-canvas/styles.css";
```

The package owns the command registry (prompts, parse, placement) and emits raw board changes. Theming is a `style` prop. There is no default LLM. A prompt box at the bottom of the board is always available: type or dictate, then Run. Live collaboration is an opt-in `collaboration` transport plus Invite. Long replies are placed in pieces you can pick, copy, and drag parts out of. Cmd/Ctrl+K searches commands, board text, and bookmarks via Excalidraw's command palette. Connect drops one piece onto another; the mini-map and bookmarks use Excalidraw's overview plus scene-persisted views. See the [repository README](https://github.com/dncolomer/unsys-canvas) and [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

## License

MIT
