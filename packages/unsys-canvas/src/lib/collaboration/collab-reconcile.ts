import type {
  UnsysCanvasCollabReconcileOptions,
  UnsysCanvasCollabScenePayload,
} from "@/lib/collaboration/collab-types";
import type { UnsysCanvasElement, UnsysCanvasFiles, UnsysCanvasScene } from "@/lib/work-canvas/work-canvas-scene";

function versionOf(el: UnsysCanvasElement | null | undefined): number {
  return Number(el?.version) || 0;
}

function versionNonceOf(el: UnsysCanvasElement | null | undefined): number {
  return Number(el?.versionNonce) || 0;
}

/**
 * Excalidraw live-collab rule: keep the local element when its version is
 * higher, or when versions match and its versionNonce is lower. Elements the
 * local user is currently editing always win so in-progress drags do not snap.
 */
export function shouldDiscardRemoteUnsysCanvasElement(
  local: UnsysCanvasElement | undefined,
  remote: UnsysCanvasElement,
  editingIds?: ReadonlySet<string> | null,
): boolean {
  if (editingIds?.has(remote.id)) return true;
  if (!local) return false;
  if (editingIds?.has(local.id)) return true;
  if (versionOf(local) > versionOf(remote)) return true;
  if (versionOf(local) === versionOf(remote) && versionNonceOf(local) < versionNonceOf(remote)) {
    return true;
  }
  return false;
}

export function reconcileUnsysCanvasElements(
  local: readonly UnsysCanvasElement[] | null | undefined,
  remote: readonly UnsysCanvasElement[] | null | undefined,
  options?: UnsysCanvasCollabReconcileOptions,
): UnsysCanvasElement[] {
  const localList = Array.isArray(local) ? local.filter((el) => el && typeof el.id === "string") : [];
  const remoteList = Array.isArray(remote) ? remote.filter((el) => el && typeof el.id === "string") : [];
  const editingIds = options?.editingIds ? new Set(options.editingIds) : null;
  const localMap = new Map(localList.map((el) => [el.id, el]));
  const added = new Set<string>();
  const next: UnsysCanvasElement[] = [];

  for (const remoteEl of remoteList) {
    const localEl = localMap.get(remoteEl.id);
    if (shouldDiscardRemoteUnsysCanvasElement(localEl, remoteEl, editingIds)) {
      if (localEl && !added.has(localEl.id)) {
        next.push(localEl);
        added.add(localEl.id);
      }
      continue;
    }
    next.push(remoteEl);
    added.add(remoteEl.id);
  }

  for (const localEl of localList) {
    if (added.has(localEl.id)) continue;
    next.push(localEl);
    added.add(localEl.id);
  }

  return next;
}

export function reconcileUnsysCanvasFiles(
  local: UnsysCanvasFiles | null | undefined,
  remote: UnsysCanvasFiles | null | undefined,
): UnsysCanvasFiles {
  return { ...(local ?? {}), ...(remote ?? {}) };
}

export function unsysCanvasEditingElementIds(
  appState: Record<string, unknown> | null | undefined,
): string[] {
  if (!appState) return [];
  const ids: string[] = [];
  for (const key of [
    "editingTextElement",
    "editingElement",
    "resizingElement",
    "newElement",
    "draggingElement",
  ]) {
    const value = appState[key];
    if (value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string") {
      ids.push((value as { id: string }).id);
    }
  }
  return ids;
}

export function reconcileUnsysCanvasScene(
  local: Pick<UnsysCanvasScene, "elements" | "files"> | null | undefined,
  remote: UnsysCanvasCollabScenePayload | null | undefined,
  options?: UnsysCanvasCollabReconcileOptions,
): UnsysCanvasCollabScenePayload {
  return {
    elements: reconcileUnsysCanvasElements(local?.elements, remote?.elements, options),
    files: reconcileUnsysCanvasFiles(local?.files, remote?.files ?? {}),
  };
}
