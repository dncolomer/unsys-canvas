import { UNSYS_CANVAS_CAPTURE_ALWAYS_KEEP } from "@/lib/capture/types";
import type { UnsysCanvasEvent } from "@/lib/events";

export function filterCaptureEvents(
  events: readonly UnsysCanvasEvent[],
  schema?: { includeEventTypes?: string[] | null; excludeEventTypes?: string[] | null } | null,
): UnsysCanvasEvent[] {
  const include = new Set((schema?.includeEventTypes ?? []).map((item) => item.trim()).filter(Boolean));
  const exclude = new Set((schema?.excludeEventTypes ?? []).map((item) => item.trim()).filter(Boolean));
  return events.filter((event) => {
    if (UNSYS_CANVAS_CAPTURE_ALWAYS_KEEP.includes(event.type)) return true;
    if (include.size && !include.has(event.type)) return false;
    if (exclude.has(event.type)) return false;
    return true;
  });
}

export function captureSchemaFilterSource(meta: {
  mode?: string;
  custom?: { includeEventTypes?: string[]; excludeEventTypes?: string[] } | null;
} | null | undefined): { includeEventTypes?: string[]; excludeEventTypes?: string[] } | null {
  if (meta?.mode === "custom" && meta.custom) {
    return {
      includeEventTypes: meta.custom.includeEventTypes,
      excludeEventTypes: meta.custom.excludeEventTypes,
    };
  }
  return null;
}
