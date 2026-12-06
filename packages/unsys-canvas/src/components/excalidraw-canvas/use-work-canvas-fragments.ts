"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import {
  UNSYS_CANVAS_FRAGMENT_MIME,
  buildUnsysCanvasFragment,
  unsysCanvasClientToScene,
  unsysCanvasDetachCopiedPieces,
  unsysCanvasFragmentHost,
  unsysCanvasFragmentWidth,
  unsysCanvasLatexTermSource,
  unsysCanvasLatexTermsForText,
  unsysCanvasTermSourceFromSelection,
  type UnsysCanvasFragmentExtractEvent,
  type UnsysCanvasLatexTermEntry,
} from "@/lib/work-canvas/work-canvas-fragments";
import { unsysCanvasEmptyNearbyOrigin } from "@/lib/work-canvas/work-canvas-place";
import { wrapUnsysCanvasText, type UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";
import type { UnsysCanvasContextMenuEntry } from "@/lib/work-canvas/work-canvas-context-menu";
import { commitScene, type LiveExcalidrawAPI } from "@/components/excalidraw-canvas/excalidraw-api";

type DragPayload = { sourceId: string; text: string };

function editingId(api: LiveExcalidrawAPI | null): string {
  const state = (api?.getAppState() ?? {}) as Record<string, unknown>;
  const raw = state.editingTextElement ?? state.editingElement;
  if (raw && typeof raw === "object" && "id" in raw) return String((raw as { id?: unknown }).id || "");
  return typeof raw === "string" ? raw : "";
}

function hasFragment(dt: DataTransfer | null): boolean {
  return Boolean(dt && Array.from(dt.types ?? []).includes(UNSYS_CANVAS_FRAGMENT_MIME));
}

/**
 * Fragments on the live board:
 * - drag highlighted text out of the board's text editor onto the board,
 * - "Pull out term" entries for the selected LaTeX text,
 * - piece copies (Alt-drag inside a reply) leave the reply's group.
 * Excalidraw's own file and image drop is untouched: only drags carrying
 * UNSYS_CANVAS_FRAGMENT_MIME are intercepted.
 */
export function useWorkCanvasFragments(input: {
  hostRef: RefObject<HTMLDivElement | null>;
  apiRef: RefObject<LiveExcalidrawAPI | null>;
  isLoaded: boolean;
  disabled?: boolean;
  onExtract: (event: UnsysCanvasFragmentExtractEvent) => void;
}) {
  const { hostRef, apiRef, isLoaded } = input;
  const onExtractRef = useRef(input.onExtract);
  onExtractRef.current = input.onExtract;
  const disabledRef = useRef(Boolean(input.disabled));
  disabledRef.current = Boolean(input.disabled);
  const pendingRef = useRef<DragPayload | null>(null);
  const termsRef = useRef<{ source: UnsysCanvasElement; entries: UnsysCanvasLatexTermEntry[] } | null>(
    null,
  );

  const append = useCallback(
    (elements: UnsysCanvasElement[]) => {
      const api = apiRef.current;
      if (!api) return false;
      // A user action: no applyingRemote lock, so the event feed, persist and
      // collaboration broadcast all see the new elements.
      return commitScene(
        api,
        { elements: [...(api.getSceneElementsIncludingDeleted?.() ?? api.getSceneElements()), ...elements] },
        { remote: false },
      );
    },
    [apiRef],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !isLoaded) return;
    const doc = host.ownerDocument;
    const onDragStart = (event: DragEvent) => {
      if (disabledRef.current) return;
      const target = event.target;
      if (!(target instanceof HTMLTextAreaElement) || !host.contains(target)) return;
      const text = target.value.slice(target.selectionStart ?? 0, target.selectionEnd ?? 0);
      const sourceId = editingId(apiRef.current);
      if (!text.trim() || !sourceId || !event.dataTransfer) return;
      const payload = { sourceId, text };
      pendingRef.current = payload;
      event.dataTransfer.setData(UNSYS_CANVAS_FRAGMENT_MIME, JSON.stringify(payload));
      // Copy, never move: the source text must stay as it is.
      event.dataTransfer.effectAllowed = "copy";
    };
    const onDragOver = (event: DragEvent) => {
      if (!hasFragment(event.dataTransfer)) return;
      if (event.target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFragment(event.dataTransfer)) return;
      // Dropping back inside the editor is ordinary text editing.
      if (event.target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      event.stopPropagation();
      let payload = pendingRef.current;
      try {
        const raw = event.dataTransfer?.getData(UNSYS_CANVAS_FRAGMENT_MIME);
        if (raw) payload = JSON.parse(raw) as DragPayload;
      } catch {
        // keep pendingRef payload
      }
      pendingRef.current = null;
      const api = apiRef.current;
      if (!api || !payload?.text?.trim()) return;
      const elements = [...(api.getSceneElements() ?? [])];
      const source = elements.find((el) => el.id === payload!.sourceId);
      if (!source) return;
      const at = unsysCanvasClientToScene(event, api.getAppState());
      const built = buildUnsysCanvasFragment({
        source,
        host: unsysCanvasFragmentHost(elements, source),
        text: payload.text,
        at,
        via: "drag",
      });
      if (!built) return;
      if (append(built.elements)) onExtractRef.current(built.event);
    };
    const onDragEnd = () => {
      pendingRef.current = null;
    };
    doc.addEventListener("dragstart", onDragStart, true);
    doc.addEventListener("dragend", onDragEnd, true);
    host.addEventListener("dragover", onDragOver, true);
    host.addEventListener("drop", onDrop, true);
    return () => {
      doc.removeEventListener("dragstart", onDragStart, true);
      doc.removeEventListener("dragend", onDragEnd, true);
      host.removeEventListener("dragover", onDragOver, true);
      host.removeEventListener("drop", onDrop, true);
    };
  }, [append, apiRef, hostRef, isLoaded]);

  /** Menu rows for the selection's LaTeX terms (cached for onTerm). */
  const getTermEntries = useCallback((): UnsysCanvasContextMenuEntry[] => {
    termsRef.current = null;
    if (disabledRef.current) return [];
    const api = apiRef.current;
    if (!api) return [];
    const elements = [...(api.getSceneElements() ?? [])];
    const source = unsysCanvasTermSourceFromSelection(elements, api.getAppState()?.selectedElementIds);
    if (!source) return [];
    const entries = unsysCanvasLatexTermsForText(String(source.originalText || source.text || ""));
    if (!entries.length) return [];
    termsRef.current = { source, entries };
    return entries.map((entry) => ({
      id: entry.id,
      label: entry.label,
      shortcut: "",
      title: `Place ${entry.tex} next to the selection`,
    }));
  }, [apiRef]);

  const pullOutTerm = useCallback(
    (id: string) => {
      const cached = termsRef.current;
      const api = apiRef.current;
      const entry = cached?.entries.find((item) => item.id === id);
      if (!cached || !entry || !api) return;
      const elements = [...(api.getSceneElements() ?? [])];
      const source = elements.find((el) => el.id === cached.source.id) ?? cached.source;
      const host = unsysCanvasFragmentHost(elements, source);
      const text = unsysCanvasLatexTermSource(entry);
      const fontSize = Number(source.fontSize) || 20;
      const size = wrapUnsysCanvasText(text, unsysCanvasFragmentWidth(text, fontSize), fontSize);
      const at = unsysCanvasEmptyNearbyOrigin({
        elements,
        near: [host],
        box: { width: Math.max(80, size.width), height: Math.max(40, size.height) + 16 },
      });
      const built = buildUnsysCanvasFragment({ source, host, text, at, via: "term" });
      if (!built) return;
      if (append(built.elements)) {
        api.updateScene({ appState: { selectedElementIds: { [built.fragment.id]: true } } });
        onExtractRef.current(built.event);
      }
    },
    [append, apiRef],
  );

  /**
   * Run after a user change with no pointer held: piece copies leave the
   * reply's group. Returns the elements written, or null.
   */
  const detachCopiedPieces = useCallback(
    (elements: readonly UnsysCanvasElement[], commit: (next: UnsysCanvasElement[]) => void) => {
      const result = unsysCanvasDetachCopiedPieces(elements);
      if (!result) return null;
      commit(result.elements);
      for (const event of result.events) onExtractRef.current(event);
      return result.elements;
    },
    [],
  );

  return { getTermEntries, pullOutTerm, detachCopiedPieces };
}
