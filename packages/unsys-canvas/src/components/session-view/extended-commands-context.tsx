"use client";

import { createContext, useContext, type ReactNode } from "react";
import type {
  UnsysCanvasCommandBridge,
  UnsysCanvasCommandBridgeActor,
  UnsysCanvasCommandsConfig,
} from "@/lib/extended-commands";

export type UnsysCanvasExtendedCommandsContextValue = {
  config: UnsysCanvasCommandsConfig | null;
  bridge: UnsysCanvasCommandBridge | null;
  boardId?: string | null;
  actor?: UnsysCanvasCommandBridgeActor;
};

const ExtendedCommandsContext = createContext<UnsysCanvasExtendedCommandsContextValue>({
  config: null,
  bridge: null,
});

export function ExtendedCommandsProvider({
  config,
  bridge,
  boardId,
  actor,
  children,
}: {
  config?: UnsysCanvasCommandsConfig | null;
  bridge?: UnsysCanvasCommandBridge | null;
  boardId?: string | null;
  actor?: UnsysCanvasCommandBridgeActor;
  children: ReactNode;
}) {
  return (
    <ExtendedCommandsContext.Provider
      value={{ config: config ?? null, bridge: bridge ?? null, boardId, actor }}
    >
      {children}
    </ExtendedCommandsContext.Provider>
  );
}

export function useExtendedCommands(): UnsysCanvasExtendedCommandsContextValue {
  return useContext(ExtendedCommandsContext);
}
