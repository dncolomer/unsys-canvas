"use client";

import { useMemo, type ComponentType } from "react";
import {
  unsysCanvasSearchEntries,
  type UnsysCanvasBookmark,
  type UnsysCanvasHostCommand,
} from "@/lib/work-canvas/work-canvas";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";
import type { LiveExcalidrawAPI } from "@/components/excalidraw-canvas/excalidraw-api";

export type UnsysCanvasPaletteActions = {
  runCommand: (id: string) => void;
  askSelection: () => void;
  focusPrompt: () => void;
  startDictate: () => void;
  jumpToElements: (ids: string[]) => void;
  jumpBookmark: (slot: number) => void;
  saveBookmark: (slot?: number) => void;
  jumpBack: () => void;
  toggleMinimap: () => void;
  toggleCaptureLog: () => void;
};

type PaletteItem = {
  label: string;
  keywords?: string[];
  category: string;
  order?: number;
  shortcut?: string | null;
  predicate?: boolean;
  perform: () => void;
};

export type UnsysCommandPaletteHost = {
  CommandPalette: ComponentType<{ customCommandPaletteItems?: PaletteItem[] }>;
  useExcalidrawAPI: () => LiveExcalidrawAPI | null | undefined;
  useExcalidrawStateValue: (key: string) => unknown;
};

function selectedCount(ids: Record<string, boolean> | undefined): number {
  return Object.keys(ids ?? {}).filter((id) => ids?.[id]).length;
}

export function UnsysCommandPalette({
  extrasRef,
  bookmarksRef,
  actionsRef,
  host,
}: {
  extrasRef: { current: readonly UnsysCanvasHostCommand[] };
  bookmarksRef: { current: readonly UnsysCanvasBookmark[] };
  actionsRef: { current: UnsysCanvasPaletteActions };
  host: UnsysCommandPaletteHost;
}) {
  const { CommandPalette, useExcalidrawAPI, useExcalidrawStateValue } = host;
  const api = useExcalidrawAPI();
  const openDialog = useExcalidrawStateValue("openDialog") as { name?: string } | null | undefined;
  const selectedElementIds = useExcalidrawStateValue("selectedElementIds") as
    | Record<string, boolean>
    | undefined;
  const open = openDialog?.name === "commandPalette";

  const items = useMemo(() => {
    const elements = (api?.getSceneElements?.() ?? []) as UnsysCanvasElement[];
    const hasSelection = selectedCount(selectedElementIds) > 0;
    const entries = unsysCanvasSearchEntries({
      extras: extrasRef.current,
      elements,
      bookmarks: bookmarksRef.current,
      hasSelection,
    });
    return entries.map((entry) => ({
      label: entry.label,
      keywords: [...entry.keywords, entry.hint ?? "", entry.kind],
      category:
        entry.kind === "command"
          ? "Commands"
          : entry.kind === "text"
            ? "On the board"
            : entry.kind === "bookmark"
              ? "Bookmarks"
              : "Ask",
      order: entry.kind === "ask" ? 0 : entry.kind === "command" ? 1 : entry.kind === "bookmark" ? 2 : 3,
      shortcut: entry.shortcut ?? null,
      predicate: true,
      perform: () => {
        const actions = actionsRef.current;
        if (entry.kind === "command" && entry.commandId) actions.runCommand(entry.commandId);
        else if (entry.kind === "dictate") actions.startDictate();
        else if (entry.kind === "ask") actions.askSelection();
        else if (entry.kind === "text" && entry.elementIds?.length) actions.jumpToElements(entry.elementIds);
        else if (entry.kind === "bookmark" && entry.bookmarkSlot) actions.jumpBookmark(entry.bookmarkSlot);
      },
    }));
  }, [actionsRef, api, bookmarksRef, extrasRef, open, selectedElementIds]);

  const extra = useMemo(
    () => [
      {
        label: "Bookmark this view",
        keywords: ["bookmark", "save", "view"],
        category: "Bookmarks",
        order: 2,
        shortcut: "⌥⇧1–9",
        predicate: true,
        perform: () => actionsRef.current.saveBookmark(),
      },
      {
        label: "Jump back",
        keywords: ["bookmark", "back", "previous"],
        category: "Bookmarks",
        order: 2,
        shortcut: "⌥0",
        predicate: true,
        perform: () => actionsRef.current.jumpBack(),
      },
      {
        label: "Toggle mini-map",
        keywords: ["minimap", "map", "overview"],
        category: "App",
        order: 1,
        shortcut: null,
        predicate: true,
        perform: () => actionsRef.current.toggleMinimap(),
      },
      {
        label: "Show capture log",
        keywords: ["capture", "log", "session", "events"],
        category: "App",
        order: 1,
        shortcut: "⇧⌘D",
        predicate: true,
        perform: () => actionsRef.current.toggleCaptureLog(),
      },
    ],
    [actionsRef],
  );

  return <CommandPalette customCommandPaletteItems={[...items, ...extra]} />;
}
