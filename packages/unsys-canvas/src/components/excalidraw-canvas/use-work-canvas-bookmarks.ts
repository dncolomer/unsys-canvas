"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  copyStoredUnsysCanvasBookmarks,
  deleteUnsysCanvasBookmark,
  emptyUnsysCanvasBookmarksState,
  hydrateUnsysCanvasBookmarks,
  nextFreeUnsysCanvasBookmarkSlot,
  renameUnsysCanvasBookmark,
  jumpBackUnsysCanvasBookmark,
  jumpUnsysCanvasBookmark,
  readStoredUnsysCanvasBookmarks,
  readUnsysCanvasBookmarks,
  saveUnsysCanvasBookmark,
  unsysCanvasBookmarkBySlot,
  unsysCanvasBookmarkKeyAction,
  unsysCanvasViewportSceneRect,
  unsysCanvasViewportSnapshot,
  windowUnsysCanvasBookmarkStorage,
  writeStoredUnsysCanvasBookmarks,
  type UnsysCanvasBookmark,
  type UnsysCanvasBookmarkSlot,
  type UnsysCanvasBookmarkStorage,
  type UnsysCanvasBookmarksState,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas";
import {
  commitScene,
  followViewport,
  type LiveExcalidrawAPI,
} from "@/components/excalidraw-canvas/excalidraw-api";
import type { UnsysCanvasEvent, UnsysCanvasEventCollector } from "@/lib/events";

const JUMP_ANIMATION = { duration: 320 } as const;

export function useWorkCanvasBookmarks(input: {
  apiRef: MutableRefObject<LiveExcalidrawAPI | null>;
  applyingRemoteRef: MutableRefObject<boolean>;
  canvasEventCollectorRef: MutableRefObject<UnsysCanvasEventCollector>;
  emitCanvasEvents: (events: UnsysCanvasEvent[]) => void;
  sceneRef: MutableRefObject<UnsysCanvasScene | null>;
  initialSceneRef?: MutableRefObject<UnsysCanvasScene | null>;
  boardId?: string | null;
  bookmarkBoardId?: string | null;
  bookmarkStorage?: UnsysCanvasBookmarkStorage | null;
  disabled?: boolean;
}) {
  const {
    apiRef,
    applyingRemoteRef,
    canvasEventCollectorRef,
    emitCanvasEvents,
    sceneRef,
    initialSceneRef,
    boardId,
    bookmarkBoardId,
    bookmarkStorage,
    disabled = false,
  } = input;
  const identity = String(bookmarkBoardId || "").trim();
  const storageRef = useRef<UnsysCanvasBookmarkStorage | null | undefined>(bookmarkStorage);
  storageRef.current = bookmarkStorage;
  const identityRef = useRef(identity);
  const [state, setState] = useState<UnsysCanvasBookmarksState>(() =>
    emptyUnsysCanvasBookmarksState(),
  );
  const stateRef = useRef(state);
  stateRef.current = state;

  const resolveStorage = useCallback((): UnsysCanvasBookmarkStorage | null => {
    if (storageRef.current !== undefined) return storageRef.current;
    return windowUnsysCanvasBookmarkStorage();
  }, []);

  const hydrate = useCallback(() => {
    const appState = sceneRef.current?.appState ?? initialSceneRef?.current?.appState;
    const stored = readStoredUnsysCanvasBookmarks(identity, resolveStorage());
    const next = hydrateUnsysCanvasBookmarks({ appState, storedItems: stored });
    stateRef.current = next;
    setState(next);
    return next;
  }, [identity, initialSceneRef, resolveStorage, sceneRef]);

  useEffect(() => {
    const prev = identityRef.current;
    const storage = resolveStorage();
    if (prev && identity && prev !== identity) {
      copyStoredUnsysCanvasBookmarks(prev, identity, storage);
    }
    identityRef.current = identity;
    if (identity && stateRef.current.items.length) {
      writeStoredUnsysCanvasBookmarks(identity, stateRef.current.items, storage);
    }
    hydrate();
  }, [boardId, hydrate, identity, resolveStorage]);

  const persist = useCallback(
    (next: UnsysCanvasBookmarksState, opts?: { store?: boolean }) => {
      const store = opts?.store !== false;
      stateRef.current = next;
      setState(next);
      if (!store) return;
      writeStoredUnsysCanvasBookmarks(identityRef.current, next.items, resolveStorage());
      const api = apiRef.current;
      if (!api) return;
      commitScene(
        api,
        {
          appState: {
            unsysCanvasBookmarks: {
              items: next.items,
            },
          },
        },
        { remote: false, applyingRemote: applyingRemoteRef },
      );
    },
    [apiRef, applyingRemoteRef, resolveStorage],
  );

  const applyView = useCallback(
    (view: { scrollX: number; scrollY: number; zoom: number }, elementId?: string) => {
      const api = apiRef.current;
      if (!api) return;
      if (elementId) {
        const target = (api.getSceneElements() ?? []).filter((el) => el.id === elementId && !el.isDeleted);
        if (target.length) {
          followViewport(api, target, { fit: "scale-down", animation: JUMP_ANIMATION });
          return;
        }
      }
      const appState = api.getAppState() ?? {};
      const width = Number(appState.width) || 0;
      const height = Number(appState.height) || 0;
      const zoom = view.zoom || 1;
      if (width > 0 && height > 0 && typeof api.setViewport === "function") {
        api.setViewport({
          target: {
            // Scene point at the canvas top-left corner is (-scrollX, -scrollY); offsetLeft/Top are page offsets
            // and must not be subtracted (that shifted jumps by the sidebar width).
            x: -view.scrollX,
            y: -view.scrollY,
            width: width / zoom,
            height: height / zoom,
          },
          fit: "contain",
          animation: JUMP_ANIMATION,
        });
        return;
      }
      commitScene(
        api,
        { appState: { zoom: { value: zoom }, scrollX: view.scrollX, scrollY: view.scrollY } },
        { remote: false },
      );
    },
    [apiRef],
  );

  const saveSlot = useCallback(
    (slot: UnsysCanvasBookmarkSlot, name?: string | null) => {
      const api = apiRef.current;
      if (!api || disabled) return null;
      const appState = api.getAppState() ?? {};
      const selectedIds = Object.keys(appState.selectedElementIds ?? {}).filter(
        (id) => appState.selectedElementIds?.[id],
      );
      const selected = (api.getSceneElements() ?? []).filter(
        (el) => selectedIds.includes(el.id) && !el.isDeleted,
      );
      const frame = selected.find((el) => el.type === "frame");
      const result = saveUnsysCanvasBookmark(stateRef.current, {
        slot,
        view: unsysCanvasViewportSnapshot(appState),
        name,
        elementId: selected[0]?.id ?? null,
        frameId: frame?.id ?? null,
      });
      persist(result.state);
      emitCanvasEvents(
        canvasEventCollectorRef.current.bookmarkSave({
          id: result.bookmark.id,
          slot: result.bookmark.slot,
          name: result.bookmark.name,
          zoom: result.bookmark.zoom,
          scrollX: result.bookmark.scrollX,
          scrollY: result.bookmark.scrollY,
          elementId: result.bookmark.elementId ?? null,
        }),
      );
      return result.bookmark;
    },
    [apiRef, canvasEventCollectorRef, disabled, emitCanvasEvents, persist],
  );

  const jumpSlot = useCallback(
    (slot: number) => {
      const api = apiRef.current;
      if (!api || disabled) return false;
      const bookmark = unsysCanvasBookmarkBySlot(stateRef.current, slot);
      if (!bookmark) return false;
      const from = unsysCanvasViewportSnapshot(api.getAppState() ?? {});
      persist(jumpUnsysCanvasBookmark(stateRef.current, bookmark, from), { store: false });
      applyView(bookmark, bookmark.elementId);
      emitCanvasEvents(
        canvasEventCollectorRef.current.bookmarkJump({
          id: bookmark.id,
          slot: bookmark.slot,
          name: bookmark.name,
          from,
          to: {
            scrollX: bookmark.scrollX,
            scrollY: bookmark.scrollY,
            zoom: bookmark.zoom,
            elementId: bookmark.elementId ?? null,
          },
        }),
      );
      return true;
    },
    [apiRef, applyView, canvasEventCollectorRef, disabled, emitCanvasEvents, persist],
  );

  const jumpBack = useCallback(() => {
    const api = apiRef.current;
    if (!api || disabled) return false;
    const from = unsysCanvasViewportSnapshot(api.getAppState() ?? {});
    const result = jumpBackUnsysCanvasBookmark(stateRef.current, from);
    if (!result) return false;
    persist(result.state, { store: false });
    applyView(result.target);
    emitCanvasEvents(
      canvasEventCollectorRef.current.bookmarkJump({
        id: "back",
        slot: 0,
        from,
        to: result.target,
      }),
    );
    return true;
  }, [apiRef, applyView, canvasEventCollectorRef, disabled, emitCanvasEvents, persist],
  );

  /** Save the current view in the lowest free slot; null when all nine are used. */
  const saveNext = useCallback(
    (name?: string | null) => {
      const slot = nextFreeUnsysCanvasBookmarkSlot(stateRef.current);
      if (!slot) return null;
      return saveSlot(slot, name);
    },
    [saveSlot],
  );

  const renameSlot = useCallback(
    (slot: number, name: string) => {
      if (disabled) return;
      persist(renameUnsysCanvasBookmark(stateRef.current, slot, name));
    },
    [disabled, persist],
  );

  const deleteSlot = useCallback(
    (slot: number) => {
      if (disabled) return;
      persist(deleteUnsysCanvasBookmark(stateRef.current, slot));
    },
    [disabled, persist],
  );

  useEffect(() => {
    if (disabled) return;
    // Capture phase on window: Excalidraw handles keydown on `document` and stops digit keys while the board has
    // focus, so a bubble listener never sees them. Only Alt combinations are claimed; plain digits go to Excalidraw.
    const onKey = (event: KeyboardEvent) => {
      const action = unsysCanvasBookmarkKeyAction(event, event.target as HTMLElement | null);
      if (!action) return;
      event.preventDefault();
      if (action.kind === "back") jumpBack();
      else if (action.kind === "save") saveSlot(action.slot);
      else jumpSlot(action.slot);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [disabled, jumpBack, jumpSlot, saveSlot]);

  const syncFromScene = useCallback((scene: UnsysCanvasScene | null | undefined) => {
    const next = readUnsysCanvasBookmarks(scene?.appState);
    const prev = stateRef.current;
    const items = next.items.length ? next.items : prev.items;
    const merged: UnsysCanvasBookmarksState = { items, lastView: prev.lastView };
    if (JSON.stringify(prev.items) === JSON.stringify(merged.items) && prev.lastView === merged.lastView) {
      return prev;
    }
    stateRef.current = merged;
    setState(merged);
    return merged;
  }, []);

  const ensureOnScene = useCallback(
    (scene: UnsysCanvasScene): UnsysCanvasScene => {
      const current = readUnsysCanvasBookmarks(scene.appState);
      const held = stateRef.current;
      if (current.items.length || !held.items.length) return scene;
      return {
        ...scene,
        appState: {
          ...scene.appState,
          unsysCanvasBookmarks: { items: held.items },
        },
      };
    },
    [],
  );

  return {
    bookmarks: state.items as UnsysCanvasBookmark[],
    bookmarksState: state,
    saveSlot,
    saveNext,
    renameSlot,
    deleteSlot,
    jumpSlot,
    jumpBack,
    syncFromScene,
    ensureOnScene,
    viewportRect: unsysCanvasViewportSceneRect,
  };
}
