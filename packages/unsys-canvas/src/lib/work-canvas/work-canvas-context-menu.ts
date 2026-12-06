import {
  unsysCanvasCommandShortcutLabel,
  unsysCanvasCommandsFor,
  type UnsysCanvasHostCommand,
} from "@/lib/work-canvas/work-canvas-commands";

/**
 * Commands in Excalidraw's own right-click menu.
 *
 * Excalidraw (0.18.0-c0a0ca3, and every published build checked) has no prop,
 * action registry or plugin hook for custom context-menu items. Its menu
 * items are a hard-coded list of internal actions, and each label is passed
 * through its i18n table, so a custom action would render with an empty label.
 *
 * The one stable seam is the rendered DOM: the menu is a `ul.context-menu`
 * inside `div.popover.context-menu-popover` and every row uses
 * `.context-menu-item`, `.context-menu-item__label`, `.context-menu-item__shortcut`
 * and `hr.context-menu-item-separator`. We watch the board host for that list
 * and insert a Commands block at the top, styled by Excalidraw's own CSS.
 * If a future Excalidraw renames those classes the block simply does not
 * appear, and the shortcuts and the command rail keep working. The package
 * pins the Excalidraw build exactly, and tests assert the class names against
 * the installed build so an upgrade fails loudly.
 */
export const UNSYS_CANVAS_CONTEXT_MENU_LABEL = "Commands";
/** Second block, shown when the selection is one text with LaTeX in it. */
export const UNSYS_CANVAS_CONTEXT_MENU_TERMS_LABEL = "Pull out term";

export const UNSYS_CANVAS_CONTEXT_MENU_SELECTORS = {
  list: "ul.context-menu",
  popover: ".context-menu-popover",
  item: "context-menu-item",
  label: "context-menu-item__label",
  shortcut: "context-menu-item__shortcut",
  separator: "context-menu-item-separator",
  /** Only on the menu for a canvas click, never for a selection. */
  canvasOnlyTestId: "selectAll",
} as const;

export type UnsysCanvasContextMenuEntry = {
  id: string;
  label: string;
  shortcut: string;
  title: string;
};

/** Every registry command (built-ins plus host commands) as menu rows. */
export function unsysCanvasContextMenuEntries(
  extras: readonly UnsysCanvasHostCommand[] = [],
): UnsysCanvasContextMenuEntry[] {
  return unsysCanvasCommandsFor(null, extras).map((command) => ({
    id: command.id,
    label: command.label,
    shortcut: unsysCanvasCommandShortcutLabel(command.shortcut),
    title: command.tooltip,
  }));
}

/** True for the menu Excalidraw opens on a selection (not on empty canvas). */
export function unsysCanvasContextMenuIsForSelection(list: Element): boolean {
  return !list.querySelector(
    `[data-testid="${UNSYS_CANVAS_CONTEXT_MENU_SELECTORS.canvasOnlyTestId}"]`,
  );
}

const SECTION_ATTR = "data-unsys-canvas-context-section";
const ROW_ATTR = "data-unsys-canvas-context-command";

function buildSection(
  doc: Document,
  entries: readonly UnsysCanvasContextMenuEntry[],
  onRun: (id: string) => void,
  options?: { label?: string; separator?: boolean; testIdPrefix?: string },
): HTMLElement[] {
  const S = UNSYS_CANVAS_CONTEXT_MENU_SELECTORS;
  const nodes: HTMLElement[] = [];
  const header = doc.createElement("li");
  header.setAttribute(SECTION_ATTR, "header");
  header.textContent = options?.label ?? UNSYS_CANVAS_CONTEXT_MENU_LABEL;
  header.style.cssText =
    "padding:0.25rem 1.25rem;font-size:0.65rem;letter-spacing:0.08em;text-transform:uppercase;opacity:0.55;pointer-events:none;";
  nodes.push(header);
  for (const entry of entries) {
    const li = doc.createElement("li");
    li.setAttribute(SECTION_ATTR, "item");
    li.setAttribute("data-testid", `${options?.testIdPrefix ?? "unsys-canvas-command-"}${entry.id}`);
    const button = doc.createElement("button");
    button.type = "button";
    button.className = S.item;
    button.setAttribute(ROW_ATTR, entry.id);
    if (entry.title) button.title = entry.title;
    const label = doc.createElement("div");
    label.className = S.label;
    label.textContent = entry.label;
    const kbd = doc.createElement("kbd");
    kbd.className = S.shortcut;
    kbd.textContent = entry.shortcut;
    button.append(label, kbd);
    li.append(button);
    li.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      onRun(entry.id);
    });
    nodes.push(li);
  }
  if (options?.separator === false) return nodes;
  // Native Excalidraw divider, with extra vertical space so Commands
  // don't sit flush against Cut / Copy / Paste. The mid-gray rule
  // (#adb5bd) is visible on both light and dark popup backgrounds.
  const wrap = doc.createElement("li");
  wrap.setAttribute(SECTION_ATTR, "separator");
  wrap.style.cssText =
    "list-style:none;padding:0.75rem 0;pointer-events:none;line-height:0;";
  const hr = doc.createElement("hr");
  hr.className = S.separator;
  hr.style.cssText = "margin:0;";
  wrap.append(hr);
  nodes.push(wrap);
  return nodes;
}

/** Keep the popover on screen after the extra rows made it taller. */
function refitPopover(list: Element, host: Element) {
  const popover = list.closest<HTMLElement>(UNSYS_CANVAS_CONTEXT_MENU_SELECTORS.popover);
  if (!popover) return;
  const pad = 10;
  const bounds = host.getBoundingClientRect();
  const rect = popover.getBoundingClientRect();
  const room = bounds.height - pad * 2;
  if (rect.height > room) {
    popover.style.maxHeight = `${room}px`;
    popover.style.overflowY = "auto";
    popover.style.top = `${pad}px`;
    return;
  }
  const overflow = rect.bottom - (bounds.bottom - pad);
  if (overflow > 0) {
    const top = Number.parseFloat(popover.style.top) || 0;
    popover.style.top = `${Math.max(pad, top - overflow)}px`;
  }
}

export type UnsysCanvasContextMenuOptions = {
  host: HTMLElement;
  /** Current registry entries; read each time a menu opens. */
  getEntries: () => readonly UnsysCanvasContextMenuEntry[];
  /** True while something is selected and commands may run. */
  canRun: () => boolean;
  /** Run a command on the selection captured when the menu opened. */
  onRun: (id: string) => void;
  /** Close Excalidraw's menu after a command is chosen. */
  closeMenu: () => void;
  /** LaTeX terms of the selected text; read each time a menu opens. */
  getTermEntries?: () => readonly UnsysCanvasContextMenuEntry[];
  /** Pull the chosen term out as its own element. */
  onTerm?: (id: string) => void;
};

/** Install the observer. Returns a disposer. */
export function installUnsysCanvasContextMenu(options: UnsysCanvasContextMenuOptions): () => void {
  const { host } = options;
  const doc = host.ownerDocument;
  const ObserverCtor = doc.defaultView?.MutationObserver ?? globalThis.MutationObserver;
  if (!ObserverCtor) return () => {};
  const inject = () => {
    const lists = host.querySelectorAll<HTMLElement>(UNSYS_CANVAS_CONTEXT_MENU_SELECTORS.list);
    for (const list of lists) {
      if (list.querySelector(`[${SECTION_ATTR}]`)) continue;
      if (!unsysCanvasContextMenuIsForSelection(list)) continue;
      const entries = options.canRun() ? options.getEntries() : [];
      const terms = options.getTermEntries && options.onTerm ? options.getTermEntries() : [];
      if (!entries.length && !terms.length) continue;
      const nodes: HTMLElement[] = [];
      if (entries.length) {
        nodes.push(
          ...buildSection(
            doc,
            entries,
            (id) => {
              options.closeMenu();
              options.onRun(id);
            },
            { separator: !terms.length },
          ),
        );
      }
      if (terms.length) {
        nodes.push(
          ...buildSection(
            doc,
            terms,
            (id) => {
              options.closeMenu();
              options.onTerm?.(id);
            },
            { label: UNSYS_CANVAS_CONTEXT_MENU_TERMS_LABEL, testIdPrefix: "unsys-canvas-term-" },
          ),
        );
      }
      list.prepend(...nodes);
      refitPopover(list, host);
    }
  };
  const observer = new ObserverCtor(inject);
  observer.observe(host, { childList: true, subtree: true });
  inject();
  return () => observer.disconnect();
}
