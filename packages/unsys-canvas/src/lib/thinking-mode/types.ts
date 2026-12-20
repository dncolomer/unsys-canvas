/**
 * Switchable thinking modes (harnesses). Each mode is a distinct human+LLM
 * interaction loop. Open World is the untouched default board.
 */

export const UNSYS_CANVAS_THINKING_MODE_IDS = [
  "open-world",
  "frontier",
  "probe-deck",
  "surprise-margin",
] as const;

export type UnsysCanvasThinkingModeId = (typeof UNSYS_CANVAS_THINKING_MODE_IDS)[number];

export const UNSYS_CANVAS_DEFAULT_THINKING_MODE: UnsysCanvasThinkingModeId = "open-world";

export const UNSYS_CANVAS_THINKING_MODE_STORAGE_KEY = "unsys-canvas.thinkingMode";

export type UnsysCanvasThinkingModeDefinition = {
  id: UnsysCanvasThinkingModeId;
  label: string;
  tagline: string;
  description: string;
};

export const UNSYS_CANVAS_THINKING_MODE_CATALOG: readonly UnsysCanvasThinkingModeDefinition[] = [
  {
    id: "open-world",
    label: "Open World",
    tagline: "Freeform board",
    description: "The default board: draw, run sidebar commands, use the prompt box, and laser gestures. Nothing extra.",
  },
  {
    id: "frontier",
    label: "Frontier",
    tagline: "Living horizon",
    description:
      "Your latest marks stay sharp. Older work recedes into a dim wake, still editable. After a pause, Project ahead places one or two translucent next-step vectors just in front of you.",
  },
  {
    id: "probe-deck",
    label: "Probe Deck",
    tagline: "Hunch to observation",
    description:
      "The bottom bar becomes a generic probe. Submit a hunch and get one observation: a falsification card, a comparison table, a mechanism diagram, or (only when quantitative) a live curve with sliders.",
  },
  {
    id: "surprise-margin",
    label: "Surprise Margin",
    tagline: "Pure human ink",
    description:
      "The prompt bar and heavy command chrome hide. Ink owns the board. A slim right-edge strip holds at most three one-line signals you can pull onto the board, or ignore.",
  },
];

export type UnsysCanvasThinkingModeOverlays = {
  frontier: boolean;
  probeDeck: boolean;
  surpriseMargin: boolean;
};

export type UnsysCanvasThinkingModeProps = {
  /**
   * Controlled harness. Pass this to lock the board to one mode
   * (for example `thinkingMode="open-world"`). When set, storage is not read.
   */
  thinkingMode?: UnsysCanvasThinkingModeId | null;
  /** Used on first paint when `thinkingMode` is omitted. */
  defaultThinkingMode?: UnsysCanvasThinkingModeId;
  /** Restrict which harnesses the badge, picker, and Alt+. cycle offer. */
  availableThinkingModes?: readonly UnsysCanvasThinkingModeId[] | null;
  /** Alias of `availableThinkingModes`. */
  allowedModes?: readonly UnsysCanvasThinkingModeId[] | null;
  onThinkingModeChange?: (mode: UnsysCanvasThinkingModeId) => void;
  /**
   * Persist the uncontrolled mode. Default true. Ignored when `thinkingMode`
   * is passed. The package reads storage after mount so SSR stays stable.
   */
  persistThinkingMode?: boolean;
  thinkingModeStorageKey?: string;
  /**
   * Show the Settings picker, board badge, and Alt+. cycle. Default true.
   * False hides every mode-switch control, including when several modes
   * remain in `availableThinkingModes`.
   */
  showThinkingModeSwitcher?: boolean;
  /** @deprecated Use `showThinkingModeSwitcher`. Same meaning. */
  showThinkingModeBadge?: boolean;
};

export function isUnsysCanvasThinkingModeId(value: unknown): value is UnsysCanvasThinkingModeId {
  return (
    typeof value === "string" &&
    (UNSYS_CANVAS_THINKING_MODE_IDS as readonly string[]).includes(value)
  );
}

export function unsysCanvasThinkingModeDefinition(
  id: UnsysCanvasThinkingModeId | null | undefined,
): UnsysCanvasThinkingModeDefinition {
  const key = isUnsysCanvasThinkingModeId(id) ? id : UNSYS_CANVAS_DEFAULT_THINKING_MODE;
  return UNSYS_CANVAS_THINKING_MODE_CATALOG.find((item) => item.id === key) ?? UNSYS_CANVAS_THINKING_MODE_CATALOG[0]!;
}

export function resolveUnsysCanvasThinkingModes(
  available: readonly UnsysCanvasThinkingModeId[] | null | undefined,
): UnsysCanvasThinkingModeId[] {
  const allowed = new Set<UnsysCanvasThinkingModeId>(UNSYS_CANVAS_THINKING_MODE_IDS);
  const picked: UnsysCanvasThinkingModeId[] = [];
  for (const id of available ?? UNSYS_CANVAS_THINKING_MODE_IDS) {
    if (!allowed.has(id) || picked.includes(id)) continue;
    picked.push(id);
  }
  if (!picked.length) return [...UNSYS_CANVAS_THINKING_MODE_IDS];
  return picked;
}

export function unsysCanvasThinkingModeSwitcherVisible(
  input: Pick<
    UnsysCanvasThinkingModeProps,
    "showThinkingModeSwitcher" | "showThinkingModeBadge" | "availableThinkingModes" | "allowedModes"
  > = {},
): boolean {
  if (input.showThinkingModeSwitcher === false) return false;
  if (input.showThinkingModeBadge === false) return false;
  const available = resolveUnsysCanvasThinkingModes(
    input.availableThinkingModes ?? input.allowedModes,
  );
  return available.length > 1;
}

export function unsysCanvasThinkingModeOverlays(
  mode: UnsysCanvasThinkingModeId | null | undefined,
): UnsysCanvasThinkingModeOverlays {
  const id = isUnsysCanvasThinkingModeId(mode) ? mode : UNSYS_CANVAS_DEFAULT_THINKING_MODE;
  return {
    frontier: id === "frontier",
    probeDeck: id === "probe-deck",
    surpriseMargin: id === "surprise-margin",
  };
}

export function clampUnsysCanvasThinkingMode(
  id: unknown,
  available: readonly UnsysCanvasThinkingModeId[],
): UnsysCanvasThinkingModeId {
  if (isUnsysCanvasThinkingModeId(id) && available.includes(id)) return id;
  if (available.includes(UNSYS_CANVAS_DEFAULT_THINKING_MODE)) return UNSYS_CANVAS_DEFAULT_THINKING_MODE;
  return available[0] ?? UNSYS_CANVAS_DEFAULT_THINKING_MODE;
}

export function nextUnsysCanvasThinkingMode(
  current: UnsysCanvasThinkingModeId,
  available: readonly UnsysCanvasThinkingModeId[],
): UnsysCanvasThinkingModeId {
  const list = available.length ? available : [...UNSYS_CANVAS_THINKING_MODE_IDS];
  const index = list.indexOf(current);
  return list[(index + 1) % list.length] ?? list[0]!;
}
