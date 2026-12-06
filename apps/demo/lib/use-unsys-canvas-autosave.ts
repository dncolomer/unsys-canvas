"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isUnsysCanvasCollabHash, unsysCanvasHasLiveElements, type UnsysCanvasScene } from "unsys-canvas";
import type { UnsysCanvasBoard } from "@/lib/unsys-canvas-boards";
import {
  autosaveUnsysCanvasBoard,
  defaultUnsysCanvasBoardTitle,
  deleteSavedUnsysCanvasBoard,
  duplicateSavedUnsysCanvasBoard,
  findSavedUnsysCanvasBoardByHash,
  firstUnsysCanvasBoardText,
  hrefAfterDeletingOpenBoard,
  readSavedUnsysCanvasBoards,
  renameSavedUnsysCanvasBoard,
  writeSavedUnsysCanvasBoards,
} from "@/lib/unsys-canvas-saved-boards";

export const UNSYS_CANVAS_AUTOSAVE_PAUSE_MS = 1500;
const SAVED_HINT_MS = 2600;

export type UnsysCanvasAutosaveStatus = "idle" | "pending" | "saved" | "error";

/** Cheap fingerprint of the live elements, so opening a board is not an edit. */
export function unsysCanvasSceneSignature(scene: UnsysCanvasScene | null | undefined): string {
  const elements = (scene?.elements ?? []) as Array<{
    id?: string;
    version?: number;
    versionNonce?: number;
    isDeleted?: boolean;
  }>;
  return elements
    .filter((el) => !el?.isDeleted)
    .map((el) => `${el.id}:${el.version ?? 0}:${el.versionNonce ?? 0}`)
    .join("|");
}

/**
 * Saves the open board on this device after a pause in editing. One entry per
 * board: the entry follows the board as it changes, so there is no Save button.
 */
export function useUnsysCanvasAutosave({
  scene,
  flushHash,
  enabled,
}: {
  scene: UnsysCanvasScene;
  flushHash: () => Promise<string>;
  enabled: boolean;
}) {
  const [boards, setBoards] = useState<UnsysCanvasBoard[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [pendingTitle, setPendingTitle] = useState<string | null>(null);
  const [status, setStatus] = useState<UnsysCanvasAutosaveStatus>("idle");
  const currentIdRef = useRef<string | null>(null);
  const pendingTitleRef = useRef<string | null>(null);
  const baselineRef = useRef<string | null>(null);
  const rebaseRef = useRef(true);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const hintTimerRef = useRef<number | null>(null);

  const setId = useCallback((id: string | null) => {
    currentIdRef.current = id;
    setCurrentId(id);
  }, []);

  const refresh = useCallback(() => {
    const list = readSavedUnsysCanvasBoards();
    setBoards(list);
    return list;
  }, []);

  const showSaved = useCallback(() => {
    setStatus("saved");
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setStatus("idle"), SAVED_HINT_MS);
  }, []);

  // Which saved board is open? Match on load and whenever the hash changes.
  const matchOpenBoard = useCallback(() => {
    const list = refresh();
    const hit = findSavedUnsysCanvasBoardByHash(list, window.location.hash);
    setId(hit ? hit.id : null);
    pendingTitleRef.current = null;
    setPendingTitle(null);
    rebaseRef.current = true;
    setStatus("idle");
  }, [refresh, setId]);

  useEffect(() => {
    if (!enabled) return;
    matchOpenBoard();
    window.addEventListener("hashchange", matchOpenBoard);
    return () => window.removeEventListener("hashchange", matchOpenBoard);
  }, [enabled, matchOpenBoard]);

  // Save after a pause. The first scene after opening a board is the baseline.
  useEffect(() => {
    if (!enabled) return;
    const signature = unsysCanvasSceneSignature(scene);
    if (rebaseRef.current) {
      rebaseRef.current = false;
      baselineRef.current = signature;
      return;
    }
    if (signature === baselineRef.current) return;
    if (!unsysCanvasHasLiveElements(scene)) return;
    setStatus("pending");
    const timer = window.setTimeout(async () => {
      const hash = await flushHash();
      if (!hash || isUnsysCanvasCollabHash(hash)) {
        setStatus("idle");
        return;
      }
      const list = readSavedUnsysCanvasBoards();
      const result = autosaveUnsysCanvasBoard(list, {
        id: currentIdRef.current,
        hash,
        title:
          currentIdRef.current || !pendingTitleRef.current
            ? undefined
            : pendingTitleRef.current,
      });
      if (!result.ok || !writeSavedUnsysCanvasBoards(result.boards)) {
        setStatus("error");
        return;
      }
      baselineRef.current = unsysCanvasSceneSignature(sceneRef.current);
      setBoards(result.boards);
      setId(result.board.id);
      showSaved();
    }, UNSYS_CANVAS_AUTOSAVE_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, scene, flushHash, setId, showSaved]);

  const current = boards.find((board) => board.id === currentId) ?? null;
  const title = current?.title ?? pendingTitle ?? "Untitled board";

  const rename = useCallback(
    (next: string) => {
      const name = next.trim();
      if (!name) return;
      const id = currentIdRef.current;
      if (!id) {
        pendingTitleRef.current = name;
        setPendingTitle(name);
        return;
      }
      const renamed = renameSavedUnsysCanvasBoard(readSavedUnsysCanvasBoards(), id, name);
      if (!renamed || !writeSavedUnsysCanvasBoards(renamed)) return;
      setBoards(renamed);
      showSaved();
    },
    [showSaved],
  );

  /** Fork the open board: the copy becomes the open board and follows your edits. */
  const duplicate = useCallback(async () => {
    const hash = await flushHash();
    if (!hash || isUnsysCanvasCollabHash(hash)) return;
    let list = readSavedUnsysCanvasBoards();
    if (!currentIdRef.current) {
      const first = autosaveUnsysCanvasBoard(list, {
        id: null,
        hash,
        title:
          pendingTitleRef.current ||
          defaultUnsysCanvasBoardTitle({ text: firstUnsysCanvasBoardText(sceneRef.current) }),
      });
      if (!first.ok) return;
      list = first.boards;
      currentIdRef.current = first.board.id;
    } else {
      const synced = autosaveUnsysCanvasBoard(list, { id: currentIdRef.current, hash });
      if (synced.ok) list = synced.boards;
    }
    const copy = duplicateSavedUnsysCanvasBoard(list, currentIdRef.current as string);
    if (!copy || !writeSavedUnsysCanvasBoards(copy.boards)) return;
    setBoards(copy.boards);
    setId(copy.board.id);
    showSaved();
  }, [flushHash, setId, showSaved]);

  const remove = useCallback((board: UnsysCanvasBoard) => {
    const result = deleteSavedUnsysCanvasBoard(board.id);
    if (!result.ok) return;
    setBoards(result.boards);
    if (currentIdRef.current === board.id) setId(null);
    const href = hrefAfterDeletingOpenBoard({
      deletedHash: result.deleted.hash,
      remaining: result.boards,
      currentHash: window.location.hash,
    });
    if (href) window.location.assign(href);
  }, [setId]);

  return { boards, refresh, current, currentId, title, status, rename, duplicate, remove };
}

export type UnsysCanvasAutosave = ReturnType<typeof useUnsysCanvasAutosave>;
