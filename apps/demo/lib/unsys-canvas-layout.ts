/**
 * Top-right board menu layouts the demo can show. Pick one with `?layout=a|b|c|d|e`
 * on the board URL, for example `/board/?layout=c`. Without the flag the demo uses
 * `DEFAULT_UNSYS_CANVAS_LAYOUT`.
 */
export const UNSYS_CANVAS_LAYOUTS = ["a", "b", "c", "d", "e"] as const;
export type UnsysCanvasLayout = (typeof UNSYS_CANVAS_LAYOUTS)[number];

export const DEFAULT_UNSYS_CANVAS_LAYOUT: UnsysCanvasLayout = "e";

export const UNSYS_CANVAS_LAYOUT_LABELS: Record<UnsysCanvasLayout, string> = {
  a: "Toolbar pill: Invite, Boards, Save",
  b: "One menu button with Invite, Save and Boards inside",
  c: "Invite with a split caret for Save and Boards",
  d: "Board title chip with autosave, next to Invite",
  e: "Flow: title chip, autosave, Ctrl/Cmd+K board switcher and focus mode",
};

/** Layouts that save the open board by themselves (no Save button). */
export function unsysCanvasLayoutAutosaves(layout: UnsysCanvasLayout): boolean {
  return layout === "d" || layout === "e";
}

/** Layouts with the Cmd/Ctrl+K thumbnail switcher. */
export function unsysCanvasLayoutHasSwitcher(layout: UnsysCanvasLayout): boolean {
  return layout === "e";
}

/**
 * Focus mode fades the sidebar and the menu while drawing or typing. On by default
 * in layout e; `?focus=on` or `?focus=off` overrides it in any layout.
 */
export function unsysCanvasLayoutFocusMode(
  layout: UnsysCanvasLayout,
  search: string | null | undefined,
): boolean {
  const flag = new URLSearchParams(String(search || "")).get("focus");
  if (flag === "on") return true;
  if (flag === "off") return false;
  return layout === "e";
}

export function parseUnsysCanvasLayout(search: string | null | undefined): UnsysCanvasLayout {
  const raw = new URLSearchParams(String(search || "")).get("layout");
  const value = String(raw || "").trim().toLowerCase();
  return (UNSYS_CANVAS_LAYOUTS as readonly string[]).includes(value)
    ? (value as UnsysCanvasLayout)
    : DEFAULT_UNSYS_CANVAS_LAYOUT;
}

/** Keep an explicit `?layout=` when a link opens another board. */
export function withUnsysCanvasLayoutQuery(href: string, search: string | null | undefined): string {
  const raw = new URLSearchParams(String(search || "")).get("layout");
  if (!raw) return href;
  const hashAt = href.indexOf("#");
  const path = hashAt >= 0 ? href.slice(0, hashAt) : href;
  const hash = hashAt >= 0 ? href.slice(hashAt) : "";
  if (/[?&]layout=/.test(path)) return href;
  return `${path}${path.includes("?") ? "&" : "?"}layout=${encodeURIComponent(raw)}${hash}`;
}
