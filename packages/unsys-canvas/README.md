# unsys-canvas

MIT React package: think on an Excalidraw board with a **host-supplied** LLM (`runModel`, or deprecated `onAsk`). Published as [`unsys-canvas`](https://www.npmjs.com/package/unsys-canvas) (currently 0.2.0).

```bash
npm install unsys-canvas
```

Peer dependencies: `react`, `react-dom`, and `@excalidraw/excalidraw@0.18.0-c0a0ca3`.

```ts
import { UnsysCanvas } from "unsys-canvas";
import "unsys-canvas/styles.css";
```

The package owns the command registry (prompts, parse, placement) and emits raw board changes. Theming is a `style` prop. There is no default LLM. Live collaboration is an opt-in `collaboration` transport plus Invite. See the [repository README](https://github.com/dncolomer/unsys-canvas) and [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

## License

MIT
