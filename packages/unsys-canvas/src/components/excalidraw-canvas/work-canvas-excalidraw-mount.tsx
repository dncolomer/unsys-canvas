"use client";

import { Component, lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import "@excalidraw/excalidraw/index.css";
import { commitOpenExcalidrawTextEditor } from "@/lib/excalidraw-text-editor";
import type { UnsysCanvasElement, UnsysCanvasFiles, UnsysCanvasScene } from "@/lib/work-canvas/work-canvas";
import type { LiveExcalidrawAPI, LiveExcalidrawAppState } from "@/components/excalidraw-canvas/excalidraw-api";
import type { UnsysCanvasPaletteActions } from "@/components/excalidraw-canvas/work-canvas-command-palette";
import type { UnsysCanvasBookmark } from "@/lib/work-canvas/work-canvas-bookmarks";
import type { UnsysCanvasHostCommand } from "@/lib/work-canvas/work-canvas-commands";

const ExcalidrawBoard = lazy(async () => {
  const mod = await import("@excalidraw/excalidraw");
  const { UnsysCommandPalette } = await import("@/components/excalidraw-canvas/work-canvas-command-palette");
  const host = {
    CommandPalette: mod.CommandPalette as never,
    useExcalidrawAPI: mod.useExcalidrawAPI as never,
    useExcalidrawStateValue: mod.useExcalidrawStateValue as never,
  };
  function Board(props: {
    bindApi: (api: unknown) => void;
    bindChange: (elements: readonly unknown[], appState: unknown, files: unknown) => void;
    bindPointerUpdate?: (payload: UnsysExcalidrawPointerUpdate) => void;
    pointerEnabled: boolean;
    initialData: UnsysCanvasScene & { scrollToContent?: boolean };
    viewModeEnabled: boolean;
    isCollaborating: boolean;
    theme: "light" | "dark";
    extrasRef: { current: readonly UnsysCanvasHostCommand[] };
    bookmarksRef: { current: readonly UnsysCanvasBookmark[] };
    paletteActionsRef: { current: UnsysCanvasPaletteActions };
  }) {
    return (
      <mod.Excalidraw
        onExcalidrawAPI={props.bindApi}
        onChange={props.bindChange}
        onPointerUpdate={props.pointerEnabled ? props.bindPointerUpdate : undefined}
        initialData={props.initialData as never}
        theme={props.theme}
        viewModeEnabled={props.viewModeEnabled}
        isCollaborating={props.isCollaborating}
        UIOptions={UNSYS_EXCALIDRAW_UI_OPTIONS}
      >
        <UnsysCommandPalette
          extrasRef={props.extrasRef}
          bookmarksRef={props.bookmarksRef}
          actionsRef={props.paletteActionsRef}
          host={host}
        />
      </mod.Excalidraw>
    );
  }
  return { default: Board };
});

const UNSYS_EXCALIDRAW_UI_OPTIONS = {
  canvasActions: {
    loadScene: false,
    export: false as const,
    saveAsImage: false,
    saveToActiveFile: false,
    toggleTheme: false,
  },
};

type UnsysExcalidrawPointerUpdate = {
  pointer: { x: number; y: number; tool: "pointer" | "laser" };
  button: "up" | "down";
  pointersMap: Map<number, unknown>;
};

type UnsysExcalidrawChange = (
  elements: readonly UnsysCanvasElement[],
  appState: LiveExcalidrawAppState,
  files: UnsysCanvasFiles,
) => void;

/**
 * Outer host always takes the latest callbacks. The inner board is memoized
 * so Excalidraw does not componentDidUpdate (and fire onChange) on every
 * parent render.
 */
function UnsysExcalidrawMount({
  onApi,
  onChange,
  onPointerUpdate,
  initialData,
  theme = "dark",
  viewModeEnabled = false,
  isCollaborating = false,
  extrasRef,
  bookmarksRef,
  paletteActionsRef,
}: {
  onApi: (api: LiveExcalidrawAPI | null) => void;
  onChange: UnsysExcalidrawChange;
  onPointerUpdate?: (payload: UnsysExcalidrawPointerUpdate) => void;
  initialData: UnsysCanvasScene & { scrollToContent?: boolean };
  theme?: "light" | "dark";
  viewModeEnabled?: boolean;
  isCollaborating?: boolean;
  extrasRef: { current: readonly UnsysCanvasHostCommand[] };
  bookmarksRef: { current: readonly UnsysCanvasBookmark[] };
  paletteActionsRef: { current: UnsysCanvasPaletteActions };
}) {
  const onApiRef = useRef(onApi);
  const onChangeRef = useRef(onChange);
  const onPointerUpdateRef = useRef(onPointerUpdate);
  const initialDataRef = useRef(initialData);
  onApiRef.current = onApi;
  onChangeRef.current = onChange;
  onPointerUpdateRef.current = onPointerUpdate;
  return (
    <UnsysExcalidrawStable
      onApiRef={onApiRef}
      onChangeRef={onChangeRef}
      onPointerUpdateRef={onPointerUpdateRef}
      initialData={initialDataRef.current}
      theme={theme}
      viewModeEnabled={viewModeEnabled}
      pointerEnabled={Boolean(onPointerUpdate)}
      isCollaborating={isCollaborating}
      extrasRef={extrasRef}
      bookmarksRef={bookmarksRef}
      paletteActionsRef={paletteActionsRef}
    />
  );
}

const UnsysExcalidrawStable = memo(function UnsysExcalidrawStable({
  onApiRef,
  onChangeRef,
  onPointerUpdateRef,
  initialData,
  theme,
  viewModeEnabled,
  pointerEnabled,
  isCollaborating,
  extrasRef,
  bookmarksRef,
  paletteActionsRef,
}: {
  onApiRef: { current: (api: LiveExcalidrawAPI | null) => void };
  onChangeRef: { current: UnsysExcalidrawChange };
  onPointerUpdateRef: { current: ((payload: UnsysExcalidrawPointerUpdate) => void) | undefined };
  initialData: UnsysCanvasScene & { scrollToContent?: boolean };
  theme: "light" | "dark";
  viewModeEnabled: boolean;
  pointerEnabled: boolean;
  isCollaborating: boolean;
  extrasRef: { current: readonly UnsysCanvasHostCommand[] };
  bookmarksRef: { current: readonly UnsysCanvasBookmark[] };
  paletteActionsRef: { current: UnsysCanvasPaletteActions };
}) {
  useLayoutEffect(() => {
    return () => {
      commitOpenExcalidrawTextEditor();
    };
  }, []);
  const bindApi = useCallback((api: unknown) => {
    onApiRef.current((api ?? null) as LiveExcalidrawAPI | null);
  }, [onApiRef]);
  const bindChange = useCallback(
    (elements: readonly unknown[], appState: unknown, files: unknown) => {
      onChangeRef.current(
        elements as readonly UnsysCanvasElement[],
        appState as LiveExcalidrawAppState,
        files as UnsysCanvasFiles,
      );
    },
    [onChangeRef],
  );
  const bindPointerUpdate = useCallback((payload: UnsysExcalidrawPointerUpdate) => {
    onPointerUpdateRef.current?.(payload);
  }, [onPointerUpdateRef]);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  if (!mounted) return null;
  return (
    <Suspense fallback={null}>
      <ExcalidrawBoard
        bindApi={bindApi}
        bindChange={bindChange}
        bindPointerUpdate={pointerEnabled ? bindPointerUpdate : undefined}
        pointerEnabled={pointerEnabled}
        initialData={initialData}
        theme={theme}
        viewModeEnabled={viewModeEnabled}
        isCollaborating={isCollaborating}
        extrasRef={extrasRef}
        bookmarksRef={bookmarksRef}
        paletteActionsRef={paletteActionsRef}
      />
    </Suspense>
  );
});

class UnsysExcalidrawErrorBoundary extends Component<{ children: ReactNode }, { crashed: boolean }> {
  override state = { crashed: false };
  static getDerivedStateFromError() {
    return { crashed: true };
  }
  override componentDidCatch(error: unknown) {
    console.error("[ExcalidrawCanvas] crashed:", error);
  }
  override render() {
    if (this.state.crashed) {
      return (
        <div
          data-unsys-canvas-excalidraw-crash
          className="flex h-full items-center justify-center bg-inherit px-4 text-center font-mono text-[11px] uppercase tracking-wider text-neutral-400"
        >
          Canvas failed to load.
        </div>
      );
    }
    return this.props.children;
  }
}

export { UnsysExcalidrawMount, UnsysExcalidrawErrorBoundary };
