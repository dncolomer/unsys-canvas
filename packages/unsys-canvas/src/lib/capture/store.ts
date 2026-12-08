import { captureSessionByteSize } from "@/lib/capture/export";
import type {
  UnsysCanvasCaptureSessionExport,
  UnsysCanvasCaptureSessionSummary,
  UnsysCanvasCaptureStoreError,
  UnsysCanvasKvAdapter,
} from "@/lib/capture/types";

const SESSION_PREFIX = "session:";
const INDEX_KEY = "index";

function sessionKey(id: string): string {
  return `${SESSION_PREFIX}${id}`;
}

function asExport(value: unknown): UnsysCanvasCaptureSessionExport | null {
  if (!value || typeof value !== "object") return null;
  const rec = value as UnsysCanvasCaptureSessionExport;
  if (typeof rec.sessionId !== "string" || !Array.isArray(rec.events)) return null;
  return rec;
}

function summaryOf(session: UnsysCanvasCaptureSessionExport): UnsysCanvasCaptureSessionSummary {
  return {
    sessionId: session.sessionId,
    label: session.label || "",
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    eventCount: session.events.length,
    byteSize: captureSessionByteSize(session),
  };
}

export function createCaptureStore(adapter: UnsysCanvasKvAdapter): {
  adapter: UnsysCanvasKvAdapter;
  lastError: UnsysCanvasCaptureStoreError | null;
  list(): Promise<UnsysCanvasCaptureSessionSummary[]>;
  get(sessionId: string): Promise<UnsysCanvasCaptureSessionExport | null>;
  put(session: UnsysCanvasCaptureSessionExport): Promise<void>;
  remove(sessionId: string): Promise<void>;
  all(): Promise<UnsysCanvasCaptureSessionExport[]>;
} {
  const store = {
    adapter,
    lastError: null as UnsysCanvasCaptureStoreError | null,
    async list() {
      const raw = await adapter.get(INDEX_KEY);
      if (!Array.isArray(raw)) return [];
      return (raw as UnsysCanvasCaptureSessionSummary[]).slice().sort((a, b) => b.startedAt - a.startedAt);
    },
    async get(sessionId: string) {
      return asExport(await adapter.get(sessionKey(sessionId)));
    },
    async put(session: UnsysCanvasCaptureSessionExport) {
      try {
        await adapter.set(sessionKey(session.sessionId), session);
        const index = await store.list();
        const next = [summaryOf(session), ...index.filter((row) => row.sessionId !== session.sessionId)];
        await adapter.set(INDEX_KEY, next);
        store.lastError = "lastError" in adapter ? (adapter as { lastError: UnsysCanvasCaptureStoreError | null }).lastError : null;
      } catch (err) {
        const code = err && typeof err === "object" && "code" in err ? String((err as { code: unknown }).code) : "";
        store.lastError =
          code === "quota" || code === "private" || code === "unavailable" || code === "unknown"
            ? (code as UnsysCanvasCaptureStoreError)
            : "unknown";
        throw err;
      }
    },
    async remove(sessionId: string) {
      await adapter.delete(sessionKey(sessionId));
      const index = await store.list();
      await adapter.set(
        INDEX_KEY,
        index.filter((row) => row.sessionId !== sessionId),
      );
    },
    async all() {
      const index = await store.list();
      const sessions: UnsysCanvasCaptureSessionExport[] = [];
      for (const row of index) {
        const session = await store.get(row.sessionId);
        if (session) sessions.push(session);
      }
      return sessions;
    },
  };
  return store;
}

export type UnsysCanvasCaptureStore = ReturnType<typeof createCaptureStore>;
