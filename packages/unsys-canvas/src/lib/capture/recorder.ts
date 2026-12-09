import { unsysCanvasProblemAsSeen } from "@/lib/capture/board-text";
import { captureSchemaFilterSource, filterCaptureEvents } from "@/lib/capture/filter";
import { buildCaptureSessionExport, captureSchemaLabel } from "@/lib/capture/export";
import { nextCaptureHash } from "@/lib/capture/hash-chain";
import { stripCaptureEventPayload } from "@/lib/capture/secrets";
import type { UnsysCanvasCaptureStore } from "@/lib/capture/store";
import {
  UNSYS_CANVAS_CAPTURE_GENESIS_HASH,
  UNSYS_CANVAS_CAPTURE_IDLE_MS,
  UNSYS_CANVAS_CAPTURE_TAIL_CAP,
  type UnsysCanvasCaptureRuntimeSnapshot,
  type UnsysCanvasCaptureSchemaMeta,
  type UnsysCanvasCaptureSessionExport,
  type UnsysCanvasCaptureStoreError,
  type UnsysCanvasCapturedEvent,
} from "@/lib/capture/types";
import type { UnsysCanvasEvent } from "@/lib/events";

export type UnsysCanvasCaptureRecorderOptions = {
  store: UnsysCanvasCaptureStore;
  modelId?: string;
  now?: () => number;
  createId?: () => string;
  idleMs?: number;
  schedule?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  unschedule?: (id: ReturnType<typeof setTimeout>) => void;
};

type OpenReply = {
  turnSeq: number;
  addedElementIds: string[];
  placedAt: number;
  remaining: Set<string>;
};

export class UnsysCanvasCaptureRecorder {
  private readonly store: UnsysCanvasCaptureStore;
  private readonly now: () => number;
  private readonly createId: () => string;
  private readonly idleMs: number;
  private readonly schedule: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  private readonly unschedule: (id: ReturnType<typeof setTimeout>) => void;
  private listeners = new Set<() => void>();
  private cachedSnapshot: UnsysCanvasCaptureRuntimeSnapshot | null = null;
  private writeChain: Promise<void> = Promise.resolve();
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private lastActivityAt = 0;
  private lastBoardActivityAt = 0;
  private idleEmitted = false;
  private prevHash = UNSYS_CANVAS_CAPTURE_GENESIS_HASH;
  private seq = 0;
  private session: UnsysCanvasCaptureSessionExport | null = null;
  private openReplies: OpenReply[] = [];
  private lastPromptAt = 0;
  enabled = false;
  modelId = "";
  storageError: UnsysCanvasCaptureStoreError | null = null;

  constructor(options: UnsysCanvasCaptureRecorderOptions) {
    this.store = options.store;
    this.modelId = options.modelId ?? "";
    this.now = options.now ?? (() => Date.now());
    this.createId =
      options.createId ??
      (() => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `sess-${this.now()}`));
    this.idleMs = options.idleMs ?? UNSYS_CANVAS_CAPTURE_IDLE_MS;
    this.schedule = options.schedule ?? ((fn, ms) => setTimeout(fn, ms));
    this.unschedule = options.unschedule ?? ((id) => clearTimeout(id));
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): UnsysCanvasCaptureRuntimeSnapshot {
    if (this.cachedSnapshot) return this.cachedSnapshot;
    const events = this.session?.events ?? [];
    this.cachedSnapshot = {
      enabled: this.enabled,
      sessionId: this.session?.sessionId ?? null,
      eventCount: events.length,
      label: this.session?.label ?? "",
      schemaLabel: captureSchemaLabel(this.session?.schema),
      modelId: this.modelId,
      storageError: this.storageError ?? this.store.lastError,
      tail: events.slice(-UNSYS_CANVAS_CAPTURE_TAIL_CAP),
    };
    return this.cachedSnapshot;
  }

  private notify() {
    this.cachedSnapshot = null;
    for (const listener of this.listeners) listener();
  }

  private persist() {
    const session = this.session;
    if (!session) return;
    this.writeChain = this.writeChain
      .then(async () => {
        try {
          await this.store.put(session);
          this.storageError = this.store.lastError;
        } catch {
          this.storageError = this.store.lastError ?? "unknown";
        }
        this.notify();
      })
      .catch(() => {
        this.storageError = this.store.lastError ?? "unknown";
        this.notify();
      });
    return this.writeChain;
  }

  private bumpIdleTimer() {
    if (this.idleTimer) this.unschedule(this.idleTimer);
    this.idleTimer = null;
    if (!this.enabled || !this.session) return;
    this.idleTimer = this.schedule(() => {
      this.idleTimer = null;
      if (this.idleEmitted) return;
      const durationMs = this.now() - this.lastActivityAt;
      if (durationMs < this.idleMs) return;
      this.idleEmitted = true;
      void this.appendInternal([
        { seq: 0, ts: this.now(), type: "idle", payload: { durationMs } },
      ]);
    }, this.idleMs);
  }

  private expandTurns(events: UnsysCanvasEvent[]): UnsysCanvasEvent[] {
    const out: UnsysCanvasEvent[] = [];
    for (const event of events) {
      out.push(event);
      if (event.type === "prompt:submit" || event.type === "command:run") {
        this.lastPromptAt = event.ts;
      }
      if (event.type !== "command:complete") continue;
      const outputs = (event.payload.outputs as { addedElementIds?: unknown; text?: unknown } | undefined) ?? {};
      const added = Array.isArray(outputs.addedElementIds)
        ? outputs.addedElementIds.map(String)
        : Array.isArray(event.payload.addedElementIds)
          ? (event.payload.addedElementIds as unknown[]).map(String)
          : [];
      const sinceLastBoardActivityMs = this.lastPromptAt
        ? Math.max(0, this.lastPromptAt - this.lastBoardActivityAt)
        : 0;
      out.push({
        seq: 0,
        ts: event.ts,
        type: "prompt:reply",
        payload: {
          text: String(event.payload.text ?? outputs.text ?? ""),
          addedElementIds: added,
          sinceLastBoardActivityMs,
        },
      });
    }
    return out;
  }

  private followUps(events: UnsysCanvasCapturedEvent[]): UnsysCanvasEvent[] {
    const extra: UnsysCanvasEvent[] = [];
    for (const event of events) {
      if (event.type === "prompt:reply") {
        const added = Array.isArray(event.payload.addedElementIds)
          ? event.payload.addedElementIds.map(String)
          : [];
        if (added.length) {
          this.openReplies.push({
            turnSeq: event.seq,
            addedElementIds: added,
            placedAt: event.ts,
            remaining: new Set(added),
          });
        }
      }
      if (event.type === "element:deleted") {
        const id = String(event.payload.id ?? "");
        for (const reply of this.openReplies) {
          if (id && reply.remaining.delete(id) && reply.remaining.size === 0) {
            extra.push({
              seq: 0,
              ts: event.ts,
              type: "prompt:reply-disposition",
              payload: { turnSeq: reply.turnSeq, disposition: "removed" },
            });
          }
        }
        this.openReplies = this.openReplies.filter((reply) => reply.remaining.size > 0);
      }
      const continues =
        event.type === "stroke" ||
        event.type === "element:added" ||
        event.type === "text:edited" ||
        event.type === "element:updated";
      if (continues) {
        const still = this.openReplies.filter((reply) => reply.remaining.size > 0 && event.ts > reply.placedAt + 80);
        for (const reply of still) {
          extra.push({
            seq: 0,
            ts: event.ts,
            type: "prompt:reply-disposition",
            payload: { turnSeq: reply.turnSeq, disposition: "accepted" },
          });
        }
        if (still.length) {
          const accepted = new Set(still.map((row) => row.turnSeq));
          this.openReplies = this.openReplies.filter((row) => !accepted.has(row.turnSeq));
        }
      }
    }
    return extra;
  }

  private async appendInternal(events: UnsysCanvasEvent[], trackFollowUps = true) {
    if (!this.enabled || !this.session || !events.length) return;
    const schemaFilter = captureSchemaFilterSource(this.session.schema);
    const incoming: UnsysCanvasEvent[] = [];
    for (const event of this.expandTurns(events)) {
      const ts = typeof event.ts === "number" ? event.ts : this.now();
      if (!this.idleEmitted && this.lastActivityAt && ts - this.lastActivityAt >= this.idleMs && event.type !== "idle") {
        incoming.push({
          seq: 0,
          ts: this.lastActivityAt + this.idleMs,
          type: "idle",
          payload: { durationMs: ts - this.lastActivityAt },
        });
        this.idleEmitted = true;
      }
      incoming.push({ ...event, ts });
    }
    const cleaned = incoming.map((event) => ({
      ...event,
      payload: stripCaptureEventPayload(event.payload ?? {}),
    }));
    const kept = filterCaptureEvents(cleaned, schemaFilter);
    if (!kept.length) return;
    const captured: UnsysCanvasCapturedEvent[] = [];
    for (const event of kept) {
      this.seq += 1;
      const body = { seq: this.seq, ts: event.ts, type: event.type, payload: event.payload };
      const hash = await nextCaptureHash(this.prevHash, body);
      this.prevHash = hash;
      captured.push({ ...body, hash });
      this.lastActivityAt = event.ts;
      if (event.type !== "idle" && event.type !== "session:start" && event.type !== "session:end") {
        this.idleEmitted = false;
      }
      if (
        event.type.startsWith("element:") ||
        event.type === "stroke" ||
        event.type === "text:edited" ||
        event.type === "tool:changed" ||
        event.type === "selection:changed" ||
        event.type === "undo" ||
        event.type === "redo"
      ) {
        this.lastBoardActivityAt = event.ts;
      }
    }
    this.session.events = [...this.session.events, ...captured];
    const extra = trackFollowUps ? this.followUps(captured) : [];
    this.notify();
    this.bumpIdleTimer();
    await this.persist();
    if (extra.length) await this.appendInternal(extra, false);
  }

  async start(input: {
    label?: string;
    problemAsSeen?: string;
    scene?: unknown;
    schema?: UnsysCanvasCaptureSchemaMeta | null;
  }) {
    await this.end();
    this.enabled = true;
    this.seq = 0;
    this.prevHash = UNSYS_CANVAS_CAPTURE_GENESIS_HASH;
    this.openReplies = [];
    this.idleEmitted = false;
    const startedAt = this.now();
    this.lastActivityAt = startedAt;
    this.lastBoardActivityAt = startedAt;
    this.session = buildCaptureSessionExport({
      sessionId: this.createId(),
      startedAt,
      label: input.label,
      problemAsSeen: input.problemAsSeen ?? unsysCanvasProblemAsSeen(input.scene),
      schema: input.schema,
      events: [],
    });
    this.notify();
    await this.appendInternal([{ seq: 0, ts: startedAt, type: "session:start", payload: {} }]);
  }

  async append(events: UnsysCanvasEvent[]) {
    await this.appendInternal(events);
  }

  async end() {
    if (this.idleTimer) this.unschedule(this.idleTimer);
    this.idleTimer = null;
    if (!this.session || !this.enabled) {
      this.enabled = false;
      this.session = null;
      this.notify();
      return;
    }
    const endedAt = this.now();
    for (const reply of this.openReplies.filter((row) => row.remaining.size > 0)) {
      await this.appendInternal([
        {
          seq: 0,
          ts: endedAt,
          type: "prompt:reply-disposition",
          payload: { turnSeq: reply.turnSeq, disposition: "kept" },
        },
      ]);
    }
    this.openReplies = [];
    await this.appendInternal([{ seq: 0, ts: endedAt, type: "session:end", payload: {} }]);
    if (this.session) this.session.endedAt = endedAt;
    await this.persist();
    this.enabled = false;
    this.session = null;
    this.seq = 0;
    this.prevHash = UNSYS_CANVAS_CAPTURE_GENESIS_HASH;
    this.notify();
  }
}
