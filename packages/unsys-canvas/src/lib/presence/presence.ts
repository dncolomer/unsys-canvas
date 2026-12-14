import { unsysCanvasCollabColorForId } from "@/lib/collaboration/collab-colors";
import type { UnsysCanvasCollaborator } from "@/lib/collaboration/collab-types";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export type UnsysCanvasPresenceUpsert = {
  actorId: string;
  label: string;
  kind?: string;
  color?: string;
  x: number;
  y: number;
};

export type UnsysCanvasPresenceCursor = {
  actorId: string;
  label: string;
  kind: string;
  color?: string;
  x: number;
  y: number;
};

export type UnsysCanvasPresenceApi = {
  upsert: (cursor: UnsysCanvasPresenceUpsert) => void;
  travelTo: (actorId: string, target: string) => void;
};

export type UnsysCanvasHandle = {
  presence: UnsysCanvasPresenceApi;
};

function presenceColor(color: string | undefined, actorId: string) {
  if (color && color.trim()) {
    return { background: color, stroke: color };
  }
  return unsysCanvasCollabColorForId(actorId);
}

export function unsysCanvasPresenceToCollaborator(
  cursor: UnsysCanvasPresenceCursor,
): UnsysCanvasCollaborator {
  return {
    id: cursor.actorId,
    username: cursor.label,
    userState: "active",
    color: presenceColor(cursor.color, cursor.actorId),
    pointer: { x: cursor.x, y: cursor.y, tool: "pointer" },
    button: "up",
  };
}

export function unsysCanvasPresenceCollaborators(
  cursors: Iterable<UnsysCanvasPresenceCursor>,
): Map<string, UnsysCanvasCollaborator> {
  const map = new Map<string, UnsysCanvasCollaborator>();
  for (const cursor of cursors) {
    map.set(cursor.actorId, unsysCanvasPresenceToCollaborator(cursor));
  }
  return map;
}

export function mergeUnsysCanvasCollaborators(
  ...maps: Array<Map<string, UnsysCanvasCollaborator> | null | undefined>
): Map<string, UnsysCanvasCollaborator> {
  const out = new Map<string, UnsysCanvasCollaborator>();
  for (const map of maps) {
    if (!map) continue;
    for (const [id, collaborator] of map) out.set(id, collaborator);
  }
  return out;
}

export function unsysCanvasElementCenter(
  el: Pick<UnsysCanvasElement, "x" | "y" | "width" | "height">,
): { x: number; y: number } {
  return {
    x: Number(el.x) + Number(el.width || 0) / 2,
    y: Number(el.y) + Number(el.height || 0) / 2,
  };
}

export type UnsysCanvasPresenceTravelResult = "object" | "control" | "unknown";

export function travelUnsysCanvasPresence(input: {
  cursors: Map<string, UnsysCanvasPresenceCursor>;
  actorId: string;
  target: string;
  elements?: readonly UnsysCanvasElement[] | null;
  focusControl?: (controlId: string) => boolean;
}): { cursors: Map<string, UnsysCanvasPresenceCursor>; result: UnsysCanvasPresenceTravelResult } {
  const actorId = String(input.actorId || "").trim();
  const target = String(input.target || "").trim();
  const next = new Map(input.cursors);
  if (!actorId || !target) return { cursors: next, result: "unknown" };

  const existing = next.get(actorId);
  const object = (input.elements ?? []).find((el) => el.id === target && !el.isDeleted);
  if (object) {
    const center = unsysCanvasElementCenter(object);
    next.set(actorId, {
      actorId,
      label: existing?.label || actorId,
      kind: existing?.kind || "actor",
      color: existing?.color,
      x: center.x,
      y: center.y,
    });
    return { cursors: next, result: "object" };
  }

  const focused = input.focusControl?.(target) === true;
  if (focused || target.startsWith("sidepanel.")) {
    if (!existing) {
      next.set(actorId, {
        actorId,
        label: actorId,
        kind: "actor",
        x: 0,
        y: 0,
      });
    }
    return { cursors: next, result: focused ? "control" : "control" };
  }

  return { cursors: next, result: "unknown" };
}

export class UnsysCanvasPresenceStore {
  private cursors = new Map<string, UnsysCanvasPresenceCursor>();
  private listeners = new Set<() => void>();

  upsert(input: UnsysCanvasPresenceUpsert): UnsysCanvasPresenceCursor {
    const actorId = String(input.actorId || "").trim();
    if (!actorId) {
      throw new Error("presence.upsert requires actorId");
    }
    const cursor: UnsysCanvasPresenceCursor = {
      actorId,
      label: String(input.label || actorId),
      kind: String(input.kind || "actor"),
      color: input.color,
      x: Number(input.x) || 0,
      y: Number(input.y) || 0,
    };
    this.cursors.set(actorId, cursor);
    this.emit();
    return cursor;
  }

  travelTo(
    actorId: string,
    target: string,
    opts?: {
      elements?: readonly UnsysCanvasElement[] | null;
      focusControl?: (controlId: string) => boolean;
    },
  ): UnsysCanvasPresenceTravelResult {
    const moved = travelUnsysCanvasPresence({
      cursors: this.cursors,
      actorId,
      target,
      elements: opts?.elements,
      focusControl: opts?.focusControl,
    });
    this.cursors = moved.cursors;
    this.emit();
    return moved.result;
  }

  list(): UnsysCanvasPresenceCursor[] {
    return [...this.cursors.values()];
  }

  collaborators(): Map<string, UnsysCanvasCollaborator> {
    return unsysCanvasPresenceCollaborators(this.cursors.values());
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }
}

export function focusUnsysCanvasControl(controlId: string, root?: ParentNode | null): boolean {
  if (typeof document === "undefined") return false;
  const host = root ?? document;
  const escaped =
    typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(controlId)
      : controlId.replace(/"/g, '\\"');
  const node = host.querySelector(`[data-unsys-canvas-control="${escaped}"]`);
  if (node instanceof HTMLElement) {
    node.focus();
    return true;
  }
  return false;
}
