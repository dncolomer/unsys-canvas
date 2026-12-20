"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { UnsysCanvasBookmark } from "@/lib/work-canvas/work-canvas-bookmarks";
import type { UnsysCanvasCommandId } from "@/lib/work-canvas/work-canvas-commands";

export type CanvasDictateApi = {
  transcript: string;
  getLiveTranscript?: () => string;
  onActive?: (active: boolean) => void;
  /** Toggle auto-dictation. Kept for hosts that still call start(). */
  start?: () => void;
};

export type CanvasPromptApi = {
  focus: () => void;
  blur: () => void;
  toggleMic: () => void;
  isFocused: () => boolean;
};

export type CanvasBoardToolsApi = {
  autoDictation: boolean;
  setAutoDictation: (value: boolean) => void;
  autoDictationListening: boolean;
  autoDictationUnsupported: boolean;
  autoDictationDenied: boolean;
  mapEnabled: boolean;
  toggleMap: () => void;
  focusLatestEnabled: boolean;
  toggleFocusLatest: () => void;
  bookmarks: readonly UnsysCanvasBookmark[];
  canGoBack: boolean;
  saveNextBookmark: (name?: string) => unknown;
  jumpBookmark: (slot: number) => void;
  renameBookmark: (slot: number, name: string) => void;
  deleteBookmark: (slot: number) => void;
  backBookmark: () => void;
};

export type CanvasCommandApi = {
  selectionActive: boolean;
  markerActive?: boolean;
  markerHasStrokes?: boolean;
  focusLatestActive?: boolean;
  run: (id: UnsysCanvasCommandId) => void;
  dictate: CanvasDictateApi | null;
  prompt: CanvasPromptApi | null;
  board?: CanvasBoardToolsApi | null;
  pointer: { active: boolean; toggle: () => void } | null;
  /** Craft insight is unmounted. Always empty. */
  craft: { open: () => void } | null;
  autoLayout: { enabled: boolean; toggle: () => void } | null;
};

const CommandContext = createContext<CanvasCommandApi | null>(null);
const PublishCommandContext = createContext<(next: CanvasCommandApi | null) => void>(() => {});

export function CanvasCommandBridgeProvider({ children }: { children: ReactNode }) {
  const [commands, setCommands] = useState<CanvasCommandApi | null>(null);
  return (
    <PublishCommandContext.Provider value={setCommands}>
      <CommandContext.Provider value={commands}>{children}</CommandContext.Provider>
    </PublishCommandContext.Provider>
  );
}

export function useCanvasCommandApi(): CanvasCommandApi | null {
  return useContext(CommandContext);
}

export function usePublishCanvasCommandApi(): (next: CanvasCommandApi | null) => void {
  return useContext(PublishCommandContext);
}
