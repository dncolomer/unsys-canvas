# Changelog

## 0.8.0

Thinking Mode (Harness) is a first-class switchable interaction loop. Open World is the default board and is unchanged.

- Settings and a quiet board badge switch among Open World, Frontier, Probe Deck, and Surprise Margin.
- Hosts pass `thinkingMode`, `defaultThinkingMode`, `availableThinkingModes` (alias `allowedModes`), `showThinkingModeSwitcher`, and `onThinkingModeChange` (or let the package persist the uncontrolled mode). `showThinkingModeSwitcher={false}` or a single allowed mode hides the Settings picker, board badge, and Alt+. cycle.
- Frontier dims the older wake, compresses it as a prior, and can project one or two next-step vectors ahead of the hot marks.
- Probe Deck is a generic hunch bar. The model (or a local quantitative shortcut) returns one observation: test, table, diagram, or on-demand curve with named sliders (safe evaluator, no `eval`).
- Surprise Margin hides the prompt bar; a right-edge strip holds at most three one-line signals you can pull onto the board.
- Leaving Surprise Margin no longer crashes the board (laser toolbar slot only inserts before a direct-child divider).
- Inline KaTeX now renders `$0$`, `$1$`, and `$1/2$`, and no longer leaks leftover `$` around `"$1$, when $s=1$"`.

## 0.7.0

Clean styling baseline is now the package default. Hosts no longer need to override grid, board colors, or Excalidraw theme to get a readable light or dark board.

### Grid off by default

- `DEFAULT_UNSYS_CANVAS_BOARD_STYLE.gridMode` is `false`.
- Empty scenes and `withUnsysCanvasGridAppState` also default `gridModeEnabled` to `false`.
- Pass `style.canvas.gridMode: true`, or keep a saved scene's stored `gridModeEnabled`, to turn the grid on. The toolbar still toggles it.

### Light and dark board styles

- Dark default: zinc rail (`#111113`) and board (`#18181b`) with light ink.
- Light preset: paper rail (`#f7f7f8`) and board (`#f4f4f5`) with dark ink.
- `unsysCanvasStyleForTheme("light" | "dark")` returns the matching `style` object.
- Pass `style.theme` (`"light"` or `"dark"`) so Excalidraw chrome matches the board. Light boards keep light controls. Dark boards keep dark controls.
- The package does not read `localStorage` or `matchMedia` during render. Hosts that persist a preference should pass `theme` on `style` after they know it, including on the server.
- Light theme restyles the prompt bar, Invite, and command tiles so they stay readable on the paper board.
- Disabled command tiles (nothing selected) use the muted token in both themes, so dark labels stay readable.

### Session chrome

The package does not render a session logo, time-left counter, or theme toggle. Those stay with the host. The default rail is commands and host `slots` only.

## 0.6.0

See git history for earlier releases.
