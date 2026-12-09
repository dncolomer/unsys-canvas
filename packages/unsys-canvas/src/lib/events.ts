/**
 * Verbose raw board event feed. No classification or proof-of-work semantics.
 * High-frequency updates are batched by merging consecutive same-key events
 * (first `from`, last `to`) so information is not dropped.
 */

export const UNSYS_CANVAS_EVENT_TYPES = [
  "element:added",
  "element:updated",
  "element:deleted",
  "element:moved",
  "element:resized",
  "text:edited",
  "selection:changed",
  "tool:changed",
  "viewport:changed",
  "command:run",
  "command:complete",
  "prompt:submit",
  "prompt:reply",
  "prompt:reply-disposition",
  "dictate:start",
  "dictate:stop",
  "dictate:text",
  "laser:gesture",
  "latex:render",
  "fragment:extract",
  "undo",
  "redo",
  "bookmark:save",
  "bookmark:jump",
  "session:start",
  "session:end",
  "idle",
  "stroke",
] as const;

export type UnsysCanvasEventType = (typeof UNSYS_CANVAS_EVENT_TYPES)[number];

export type UnsysCanvasEvent = {
  seq: number;
  ts: number;
  type: UnsysCanvasEventType;
  payload: Record<string, unknown>;
};

type ElementSnap = {
  id: string;
  type: string;
  isDeleted?: boolean;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  angle?: number;
  text?: unknown;
  originalText?: unknown;
  [key: string]: unknown;
};

type SceneSnap = {
  elements: ElementSnap[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
};

const SKIP_KEYS = new Set(["versionNonce", "updated", "seed", "index", "boundElements"]);
/** Only viewport is merged. Deletions, undo/redo, and revisions stay as their own events. */
const HIGH_FREQ = new Set<UnsysCanvasEventType>(["viewport:changed"]);
const TEXT_THROTTLE_MS = 500;
const STROKE_GAP_MS = 80;

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function elementMap(elements: readonly ElementSnap[]): Map<string, ElementSnap> {
  const map = new Map<string, ElementSnap>();
  for (const el of elements) {
    if (el && typeof el.id === "string") map.set(el.id, el);
  }
  return map;
}

function changedProps(prev: ElementSnap | undefined, next: ElementSnap): Record<string, { from: unknown; to: unknown }> {
  const changed: Record<string, { from: unknown; to: unknown }> = {};
  const keys = new Set([...Object.keys(prev ?? {}), ...Object.keys(next)]);
  for (const key of keys) {
    if (SKIP_KEYS.has(key)) continue;
    const from = prev?.[key];
    const to = next[key];
    if (JSON.stringify(from) !== JSON.stringify(to)) {
      changed[key] = { from, to };
    }
  }
  return changed;
}

function selectedIds(appState: Record<string, unknown>): string[] {
  const raw = asRecord(appState.selectedElementIds);
  return Object.keys(raw).filter((id) => raw[id]);
}

function zoomValue(appState: Record<string, unknown>): number {
  const zoom = appState.zoom;
  if (zoom && typeof zoom === "object" && "value" in zoom) {
    return Number((zoom as { value: unknown }).value) || 1;
  }
  return Number(zoom) || 1;
}

function toolName(appState: Record<string, unknown>): string | null {
  const tool = appState.activeTool;
  if (typeof tool === "string") return tool;
  if (tool && typeof tool === "object" && "type" in tool) {
    return String((tool as { type: unknown }).type || "") || null;
  }
  return null;
}

function snapshot(scene: unknown): SceneSnap {
  const rec = asRecord(scene);
  const elements = Array.isArray(rec.elements) ? (rec.elements as ElementSnap[]) : [];
  return {
    elements,
    appState: asRecord(rec.appState),
    files: asRecord(rec.files),
  };
}

function eventKey(event: UnsysCanvasEvent): string {
  const id = typeof event.payload.id === "string" ? event.payload.id : "";
  return `${event.type}:${id}`;
}

function mergePayload(prev: Record<string, unknown>, next: Record<string, unknown>): Record<string, unknown> {
  const merged = { ...prev, ...next };
  if ("from" in prev || "from" in next) merged.from = prev.from ?? next.from;
  if ("to" in next) merged.to = next.to;
  if (prev.changed && next.changed && typeof prev.changed === "object" && typeof next.changed === "object") {
    const a = prev.changed as Record<string, { from: unknown; to: unknown }>;
    const b = next.changed as Record<string, { from: unknown; to: unknown }>;
    const changed: Record<string, { from: unknown; to: unknown }> = { ...a };
    for (const [key, value] of Object.entries(b)) {
      const earlier = a[key];
      changed[key] = { from: earlier ? earlier.from : value.from, to: value.to };
    }
    merged.changed = changed;
  }
  return merged;
}

type OpenStroke = {
  id: string;
  elementType: string;
  points: { x: number; y: number }[];
  startedAt: number;
  lastTs: number;
};

type OpenText = {
  id: string;
  type: string;
  from: unknown;
  to: unknown;
  firstTs: number;
};

export class UnsysCanvasEventCollector {
  private seq = 0;
  private prev: SceneSnap | null = null;
  private buffer: UnsysCanvasEvent[] = [];
  private lastFlush = 0;
  private readonly batchMs: number;
  private readonly now: () => number;
  private stroke: OpenStroke | null = null;
  private textPending = new Map<string, OpenText>();
  private lastPointer: { x: number; y: number; down: boolean } | null = null;
  private gestureBusy = false;

  constructor(options?: { batchMs?: number; now?: () => number }) {
    this.batchMs = options?.batchMs ?? 0;
    this.now = options?.now ?? (() => Date.now());
  }

  reset(scene?: unknown) {
    this.prev = snapshot(scene);
    this.seq = 0;
    this.buffer = [];
    this.lastFlush = 0;
    this.stroke = null;
    this.textPending.clear();
    this.lastPointer = null;
  }

  syncWithoutEmit(scene?: unknown) {
    this.prev = snapshot(scene);
  }

  private push(type: UnsysCanvasEventType, payload: Record<string, unknown>, ts = this.now()): UnsysCanvasEvent {
    this.seq += 1;
    return { seq: this.seq, ts, type, payload };
  }

  private flushStroke(at = this.now()): UnsysCanvasEvent[] {
    const stroke = this.stroke;
    this.stroke = null;
    if (!stroke || stroke.points.length < 2) return [];
    return [
      this.push(
        "stroke",
        {
          id: stroke.id,
          type: stroke.elementType,
          pointCount: stroke.points.length,
          durationMs: Math.max(0, stroke.lastTs - stroke.startedAt),
          from: stroke.points[0],
          to: stroke.points[stroke.points.length - 1],
        },
        at,
      ),
    ];
  }

  private addStrokePoint(id: string, elementType: string, point: { x: number; y: number }, ts: number) {
    if (this.stroke && (this.stroke.id !== id || ts - this.stroke.lastTs > STROKE_GAP_MS)) {
      const flushed = this.flushStroke(ts);
      this.stroke = { id, elementType, points: [point], startedAt: ts, lastTs: ts };
      return flushed;
    }
    if (!this.stroke) {
      this.stroke = { id, elementType, points: [point], startedAt: ts, lastTs: ts };
      return [];
    }
    this.stroke.points.push(point);
    this.stroke.lastTs = ts;
    return [];
  }

  private flushText(id?: string): UnsysCanvasEvent[] {
    const keys = id ? [id] : [...this.textPending.keys()];
    const events: UnsysCanvasEvent[] = [];
    for (const key of keys) {
      const pending = this.textPending.get(key);
      if (!pending) continue;
      this.textPending.delete(key);
      events.push(
        this.push(
          "text:edited",
          { id: pending.id, type: pending.type, from: pending.from, to: pending.to },
          pending.firstTs,
        ),
      );
    }
    return events;
  }

  private noteText(id: string, type: string, from: unknown, to: unknown, ts: number): UnsysCanvasEvent[] {
    const pending = this.textPending.get(id);
    if (!pending) {
      this.textPending.set(id, { id, type, from, to, firstTs: ts });
      return [];
    }
    pending.to = to;
    if (ts - pending.firstTs >= TEXT_THROTTLE_MS) {
      return this.flushText(id);
    }
    return [];
  }

  pointer(meta?: { x?: number; y?: number; button?: "up" | "down" }): UnsysCanvasEvent[] {
    const rec = asRecord(meta);
    const x = Number(rec.x) || 0;
    const y = Number(rec.y) || 0;
    const button = rec.button === "up" || rec.button === "down" ? rec.button : "down";
    const ts = this.now();
    const events: UnsysCanvasEvent[] = [];
    if (button === "down") {
      events.push(...this.addStrokePoint("pointer", "pointer", { x, y }, ts));
      this.lastPointer = { x, y, down: true };
      return events;
    }
    if (this.lastPointer?.down) {
      events.push(...this.addStrokePoint("pointer", "pointer", { x, y }, ts));
    }
    this.lastPointer = { x, y, down: false };
    events.push(...this.flushStroke(ts));
    events.push(...this.flushText());
    return events;
  }

  observeScene(scene?: unknown, opts?: { gestureBusy?: boolean }): UnsysCanvasEvent[] {
    const next = snapshot(scene);
    const prev = this.prev ?? { elements: [], appState: {}, files: {} };
    const events: UnsysCanvasEvent[] = [];
    const prevEls = elementMap(prev.elements);
    const nextEls = elementMap(next.elements);

    for (const [id, el] of nextEls) {
      const before = prevEls.get(id);
      const deleted = Boolean(el.isDeleted);
      const wasDeleted = Boolean(before?.isDeleted);
      if (!before || (wasDeleted && !deleted)) {
        if (!deleted) {
          events.push(
            this.push("element:added", {
              id,
              type: el.type,
              element: el,
            }),
          );
        }
        continue;
      }
      if (!wasDeleted && deleted) {
        events.push(...this.flushText(id));
        events.push(...this.flushStroke());
        events.push(this.push("element:deleted", { id, type: el.type, element: el }));
        continue;
      }
      if (deleted) continue;
      const changed = changedProps(before, el);
      if (!Object.keys(changed).length) continue;
      const positionOnly =
        Object.keys(changed).every((key) => key === "x" || key === "y" || key === "points") &&
        ("x" in changed || "y" in changed || "points" in changed);
      if (!positionOnly) {
        events.push(
          this.push("element:updated", {
            id,
            type: el.type,
            changed,
          }),
        );
      }
      if ("x" in changed || "y" in changed || "points" in changed) {
        const fromPoint = {
          x: Number(changed.x?.from ?? before.x) || 0,
          y: Number(changed.y?.from ?? before.y) || 0,
        };
        const toPoint = { x: Number(el.x) || 0, y: Number(el.y) || 0 };
        if (!this.stroke || this.stroke.id !== id) {
          events.push(...this.addStrokePoint(id, String(el.type), fromPoint, this.now()));
        }
        events.push(...this.addStrokePoint(id, String(el.type), toPoint, this.now()));
      }
      if ("width" in changed || "height" in changed) {
        events.push(
          this.push("element:resized", {
            id,
            type: el.type,
            from: { width: changed.width?.from ?? before.width, height: changed.height?.from ?? before.height },
            to: { width: el.width, height: el.height },
          }),
        );
      }
      if ("text" in changed || "originalText" in changed) {
        events.push(
          ...this.noteText(
            id,
            String(el.type),
            changed.text?.from ?? changed.originalText?.from ?? before.text,
            el.text ?? el.originalText,
            this.now(),
          ),
        );
      }
    }

    for (const [id, el] of prevEls) {
      if (nextEls.has(id)) continue;
      if (el.isDeleted) continue;
      events.push(...this.flushText(id));
      events.push(this.push("element:deleted", { id, type: el.type, element: el }));
    }

    const prevSel = selectedIds(prev.appState);
    const nextSel = selectedIds(next.appState);
    if (prevSel.join(",") !== nextSel.join(",")) {
      events.push(this.push("selection:changed", { from: prevSel, to: nextSel }));
    }

    const prevTool = toolName(prev.appState);
    const nextTool = toolName(next.appState);
    if (prevTool !== nextTool) {
      events.push(this.push("tool:changed", { from: prevTool, to: nextTool }));
    }

    const prevView = {
      zoom: zoomValue(prev.appState),
      scrollX: Number(prev.appState.scrollX) || 0,
      scrollY: Number(prev.appState.scrollY) || 0,
    };
    const nextView = {
      zoom: zoomValue(next.appState),
      scrollX: Number(next.appState.scrollX) || 0,
      scrollY: Number(next.appState.scrollY) || 0,
    };
    if (
      prevView.zoom !== nextView.zoom ||
      prevView.scrollX !== nextView.scrollX ||
      prevView.scrollY !== nextView.scrollY
    ) {
      events.push(this.push("viewport:changed", { from: prevView, to: nextView }));
    }

    this.prev = next;
    if (typeof opts?.gestureBusy === "boolean") this.gestureBusy = opts.gestureBusy;
    const pointerDown = this.gestureBusy || this.lastPointer?.down;
    if (!pointerDown) {
      events.push(...this.flushStroke());
    }
    return this.batch(events);
  }

  command(id?: string, meta?: unknown): UnsysCanvasEvent[] {
    const rec = asRecord(meta);
    const inputs = asRecord(rec.inputs);
    const selected = Array.isArray(rec.selectedElements) ? rec.selectedElements : [];
    const selectedElementIds = Array.isArray(inputs.selectedElementIds)
      ? inputs.selectedElementIds
      : selected
          .map((el) => (el && typeof el === "object" && "id" in el ? String((el as { id?: unknown }).id || "") : ""))
          .filter(Boolean);
    const prompt =
      typeof inputs.prompt === "string"
        ? inputs.prompt
        : typeof rec.prompt === "string"
          ? rec.prompt
          : undefined;
    const eventInputs = prompt ? { selectedElementIds, prompt } : { selectedElementIds };
    return [
      this.push("command:run", {
        id: id ?? null,
        args: rec,
        inputs: eventInputs,
        outputs: rec.outputs ?? null,
      }),
    ];
  }

  commandComplete(id?: string, meta?: unknown): UnsysCanvasEvent[] {
    const rec = asRecord(meta);
    return [
      this.push("command:complete", {
        id: id ?? null,
        inputs: rec.inputs ?? {},
        outputs: rec.outputs ?? {},
      }),
    ];
  }

  dictate(meta?: unknown): UnsysCanvasEvent[] {
    const rec = asRecord(meta);
    const type: UnsysCanvasEventType =
      rec.phase === "start" ? "dictate:start" : rec.phase === "stop" ? "dictate:stop" : "dictate:text";
    return [this.push(type, rec)];
  }

  prompt(text?: string, meta?: unknown): UnsysCanvasEvent[] {
    return [this.push("prompt:submit", { text: text ?? "", ...(asRecord(meta)) })];
  }

  laser(meta?: unknown): UnsysCanvasEvent[] {
    return [this.push("laser:gesture", asRecord(meta))];
  }

  latex(meta?: unknown): UnsysCanvasEvent[] {
    return [this.push("latex:render", asRecord(meta))];
  }

  /** A piece copied out of a reply, or text / a LaTeX term pulled out of an element. */
  fragment(meta?: unknown): UnsysCanvasEvent[] {
    return [this.push("fragment:extract", asRecord(meta))];
  }

  history(kind: "undo" | "redo", meta?: unknown): UnsysCanvasEvent[] {
    return [...this.flushText(), ...this.flushStroke(), this.push(kind, asRecord(meta))];
  }

  bookmarkSave(meta?: unknown): UnsysCanvasEvent[] {
    return [this.push("bookmark:save", asRecord(meta))];
  }

  bookmarkJump(meta?: unknown): UnsysCanvasEvent[] {
    return [this.push("bookmark:jump", asRecord(meta))];
  }

  markGestureBusy(busy?: boolean) {
    this.gestureBusy = Boolean(busy);
    if (!this.gestureBusy && this.lastPointer) this.lastPointer.down = false;
  }

  private batch(incoming: UnsysCanvasEvent[]): UnsysCanvasEvent[] {
    const now = Date.now();
    if (!this.buffer.length) this.lastFlush = now;
    for (const event of incoming) {
      const last = this.buffer[this.buffer.length - 1];
      if (last && HIGH_FREQ.has(event.type) && eventKey(last) === eventKey(event)) {
        this.buffer[this.buffer.length - 1] = {
          ...event,
          seq: last.seq,
          ts: last.ts,
          payload: mergePayload(last.payload, event.payload),
        };
      } else {
        this.buffer.push(event);
      }
    }
    if (now - this.lastFlush < this.batchMs && incoming.every((event) => HIGH_FREQ.has(event.type))) {
      return [];
    }
    const flushed = this.buffer;
    this.buffer = [];
    this.lastFlush = now;
    return flushed;
  }

  flush(): UnsysCanvasEvent[] {
    const extra = [...this.flushText(), ...this.flushStroke()];
    const flushed = [...this.buffer, ...extra];
    this.buffer = [];
    this.lastFlush = this.now();
    return flushed;
  }
}

export function unsysCanvasGestureBusy(opts?: unknown): boolean {
  const rec = asRecord(opts);
  return rec.cursorButton === "down" || rec.gestureBusy === true;
}

export function mapExcalidrawTool(_tool?: string | null): string | null {
  return _tool ?? null;
}

export function isRetiredCanvasToolName(_name?: string | null): boolean {
  return false;
}
