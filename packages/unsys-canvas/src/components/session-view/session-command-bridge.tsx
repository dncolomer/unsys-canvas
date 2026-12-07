"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { UnsysCanvasCommandId } from "@/lib/work-canvas/work-canvas-commands";

export type CanvasDictateApi = {
  transcript: string;
  getLiveTranscript?: () => string;
  onActive?: (active: boolean) => void;
  /** Focus the prompt box and start or stop the microphone. */
  start?: () => void;
};

export type CanvasPromptApi = {
  focus: () => void;
  blur: () => void;
  toggleMic: () => void;
  isFocused: () => boolean;
};

export type CanvasCommandApi = {
  selectionActive: boolean;
  run: (id: UnsysCanvasCommandId) => void;
  dictate: CanvasDictateApi | null;
  prompt: CanvasPromptApi | null;
  /** Laser pointer mode. Click on, click again off. */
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
