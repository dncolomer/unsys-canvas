"use client";

import { type CSSProperties, type ReactNode } from "react";
import {
  ExcalidrawCanvas,
  type ExcalidrawCanvasProps,
} from "@/components/ExcalidrawCanvas";
import { ExtraCommandsProvider } from "@/components/extra-commands-context";
import { SpatialToolsProvider } from "@/components/session-view/spatial-tools-context";
import type { UnsysCanvasSpatialFeatures } from "@/lib/work-canvas/work-canvas-spatial-features";
import { CanvasCommandBridgeProvider } from "@/components/session-view/session-command-bridge";
import { ExtendedCommandsProvider } from "@/components/session-view/extended-commands-context";
import type {
  ProblemCommandsConfig,
  UnsysCanvasCommandBridge,
  UnsysCanvasCommandBridgeActor,
} from "@/lib/extended-commands";
import { CanvasCommandRail } from "@/components/session-view/session-guide-panel";
import { CanvasRailToggle } from "@/components/session-view/rail-toggle";
import {
  parseUnsysCanvasStyle,
  unsysCanvasResolvedTheme,
  unsysCanvasSidebarStyleCssVars,
  type UnsysCanvasStyle,
} from "@/lib/canvas-style";
import type { UnsysCanvasHostCommand } from "@/lib/work-canvas/work-canvas-commands";
import type {
  UnsysCanvasAskKind,
  UnsysCanvasElement,
  UnsysCanvasScene,
  UnsysCanvasSkeleton,
  UnsysCanvasRunModel,
} from "@/lib/work-canvas/work-canvas";
import type { UnsysCanvasEvent } from "@/lib/events";
import type { UnsysCanvasCaptureProps } from "@/lib/capture/capture-config";
import { assertCanvasModel } from "@/lib/require-onask";
import "@/styles/sidebar-theme.css";

export type UnsysCanvasSlots = {
  /** Replace the entire left rail. `null` hides it. */
  rail?: ReactNode | null;
  topic?: ReactNode;
  commands?: ReactNode;
  footer?: ReactNode;
  actions?: ReactNode;
};

export type UnsysCanvasAskInput = {
  prompt: string;
  selectedElements: UnsysCanvasElement[];
  scene: UnsysCanvasScene;
  kind?: UnsysCanvasAskKind;
};

export type UnsysCanvasAskResult = {
  text: string;
  elements?: UnsysCanvasSkeleton[] | null;
  origin?: { x?: number; y?: number } | null;
  raw?: string | null;
};

export type UnsysCanvasProps = {
  scene?: UnsysCanvasScene | null;
  initialScene?: UnsysCanvasScene | null;
  onSceneChange: (scene: UnsysCanvasScene) => void;
  onEvent?: (events: UnsysCanvasEvent[]) => void;
  onCanvasEvents?: (events: UnsysCanvasEvent[]) => void;
  /** @deprecated Prefer `runModel`. Kept so existing hosts keep working. */
  onAsk?: (input: UnsysCanvasAskInput) => Promise<UnsysCanvasAskResult>;
  /** Thin LLM execution. The package builds prompts from the command registry. */
  runModel?: UnsysCanvasRunModel;
  style?: UnsysCanvasStyle | null;
  slots?: UnsysCanvasSlots;
  commands?: readonly UnsysCanvasHostCommand[];
  spatialFeatures?: UnsysCanvasSpatialFeatures | null;
  railCollapsed?: boolean;
  onRailCollapsedChange?: (collapsed: boolean) => void;
  boardId?: string | null;
  askBusy?: boolean;
  dictateTranscript?: string;
  dictateListening?: boolean;
  getLiveTranscript?: () => string;
  onDictateActive?: (active: boolean) => void;
  className?: string;
  capture?: UnsysCanvasCaptureProps | null;
  /**
   * Optional host-owned structured commands. Separate from the LLM `commands`
   * catalog. Omitted: the Commands rail is unchanged.
   */
  commandsConfig?: ProblemCommandsConfig | null;
  commandBridge?: UnsysCanvasCommandBridge | null;
  actor?: UnsysCanvasCommandBridgeActor;
} & Omit<
  ExcalidrawCanvasProps,
  | "initialSceneData"
  | "onSceneChange"
  | "onAsk"
  | "runModel"
  | "onEvent"
  | "style"
  | "sidebarStyle"
  | "extraCommands"
  | "markMode"
>;

export function UnsysCanvas({
  scene,
  initialScene,
  onSceneChange,
  onEvent,
  onCanvasEvents,
  onAsk,
  runModel,
  style,
  slots,
  commands,
  spatialFeatures = null,
  railCollapsed = false,
  onRailCollapsedChange,
  boardId = "unsys-canvas",
  className,
  capture = null,
  commandsConfig = null,
  commandBridge = null,
  actor,
  ...boardProps
}: UnsysCanvasProps) {
  // Requires runModel or onAsk; the package does not call any LLM.
  assertCanvasModel({ onAsk, runModel });
  const resolvedStyle = parseUnsysCanvasStyle(style);
  const theme = unsysCanvasResolvedTheme(resolvedStyle);
  const cssVars = unsysCanvasSidebarStyleCssVars(resolvedStyle) as CSSProperties;
  const hideRail = slots && "rail" in slots && slots.rail === null;
  const customRail = slots?.rail;
  const rail = hideRail
    ? null
    : customRail !== undefined
      ? customRail
      : (
          <aside
            data-unsys-canvas-sidebar
            data-unsys-canvas-rail
            data-unsys-canvas-rail-collapsed={railCollapsed ? "true" : "false"}
            className={`flex min-h-0 shrink-0 flex-col overflow-y-auto border-r ${
              railCollapsed ? "w-12 items-center pb-2 pt-1" : "w-64"
            }`}
            style={{
              ...cssVars,
              backgroundColor: resolvedStyle.tokens.background,
              borderColor: resolvedStyle.tokens.border,
              color: resolvedStyle.tokens.text,
              backgroundImage: resolvedStyle.backgroundImage
                ? "var(--unsys-canvas-sidebar-wash)"
                : undefined,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            {onRailCollapsedChange ? (
              <CanvasRailToggle
                collapsed={railCollapsed}
                onToggle={() => onRailCollapsedChange(!railCollapsed)}
              />
            ) : null}
            {railCollapsed ? null : slots?.topic}
            {slots?.commands ?? (
              <CanvasCommandRail collapsed={railCollapsed} dictateListening={boardProps.dictateListening} />
            )}
            {railCollapsed ? null : slots?.footer}
            {slots?.actions ? (
              <div
                data-unsys-canvas-rail-actions
                className={
                  railCollapsed
                    ? "mt-auto flex w-full flex-col items-center gap-0.5 px-1 pb-0.5 pt-1"
                    : "mt-auto flex w-full shrink-0 flex-col border-t border-white/20"
                }
              >
                {slots.actions}
              </div>
            ) : null}
          </aside>
        );

  return (
    <CanvasCommandBridgeProvider>
      <SpatialToolsProvider>
      <ExtendedCommandsProvider
        config={commandsConfig}
        bridge={commandBridge}
        boardId={boardId}
        actor={actor}
      >
      <ExtraCommandsProvider commands={commands}>
        <div
          data-unsys-canvas
          data-unsys-canvas-theme={theme}
          className={`flex h-full min-h-0 w-full overflow-hidden ${className ?? ""}`}
          style={{
            ...cssVars,
            backgroundColor: resolvedStyle.tokens.background,
            color: resolvedStyle.tokens.text,
          }}
        >
          {rail}
          <main className="min-h-0 min-w-0 flex-1">
            <ExcalidrawCanvas
              {...boardProps}
              boardId={boardId ?? "unsys-canvas"}
              initialSceneData={scene ?? initialScene ?? null}
              onSceneChange={onSceneChange}
              onEvent={onEvent ?? onCanvasEvents}
              onAsk={onAsk}
              runModel={runModel}
              style={resolvedStyle}
              extraCommands={commands}
              spatialFeatures={spatialFeatures}
              liveCanvasChrome
              capture={capture}
            />
          </main>
        </div>
      </ExtraCommandsProvider>
      </ExtendedCommandsProvider>
      </SpatialToolsProvider>
    </CanvasCommandBridgeProvider>
  );
}

export function assertOnAsk(onAsk: unknown): asserts onAsk is UnsysCanvasProps["onAsk"] {
  if (typeof onAsk !== "function") {
    throw new Error("UnsysCanvas requires an onAsk handler; the package does not call any LLM.");
  }
}
