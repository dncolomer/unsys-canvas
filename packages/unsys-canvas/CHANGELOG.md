# Changelog

## Unreleased

Spatial thinking harness: sticky region scope, Mermaid + ink graph in prompts, ghost notes and forks, Thinking rail tab (no floating bar), slash commands in the prompt box, per-feature toggles, tension radar, semantic tethers, natural-language Quick math, named region bookmarks, KaTeX `$0$`/`$1/2$` pairing fix, grouped placement collision, and board-vocab dictation cleanup.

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
