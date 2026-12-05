import type { UnsysCanvasCollabUserColor } from "@/lib/collaboration/collab-types";

const PALETTE: UnsysCanvasCollabUserColor[] = [
  { background: "#70b1ec", stroke: "#3b88c3" },
  { background: "#e8a838", stroke: "#c47c12" },
  { background: "#a987eb", stroke: "#7a5cc5" },
  { background: "#75c7c0", stroke: "#3a9e96" },
  { background: "#e86868", stroke: "#c24545" },
  { background: "#9dd655", stroke: "#6ea62e" },
];

export function unsysCanvasCollabColorForId(id: string): UnsysCanvasCollabUserColor {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 33 + id.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length]!;
}

export function defaultUnsysCanvasCollabName(userId: string): string {
  const tail = userId.replace(/[^A-Za-z0-9]/g, "").slice(-4).toUpperCase() || "BOARD";
  return `Guest-${tail}`;
}
