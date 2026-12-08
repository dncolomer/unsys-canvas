import type { UnsysCanvasCaptureStoreError, UnsysCanvasKvAdapter } from "@/lib/capture/types";

export function createMemoryKvAdapter(initial: Record<string, unknown> = {}): UnsysCanvasKvAdapter & {
  data: Record<string, unknown>;
} {
  const data = { ...initial };
  return {
    data,
    async get(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : undefined;
    },
    async set(key, value) {
      data[key] = value;
    },
    async delete(key) {
      delete data[key];
    },
    async keys() {
      return Object.keys(data);
    },
  };
}

function classifyKvError(err: unknown): UnsysCanvasCaptureStoreError {
  const name = err && typeof err === "object" && "name" in err ? String((err as { name: unknown }).name) : "";
  const message = err instanceof Error ? err.message : String(err || "");
  if (name === "QuotaExceededError" || /quota/i.test(message)) return "quota";
  if (name === "SecurityError" || /private|incognito|denied/i.test(message)) return "private";
  if (typeof indexedDB === "undefined") return "unavailable";
  return "unknown";
}

export function createIndexedDbKvAdapter(options?: {
  indexedDB?: IDBFactory | null;
  dbName?: string;
  storeName?: string;
}): UnsysCanvasKvAdapter & { lastError: UnsysCanvasCaptureStoreError | null } {
  const dbName = options?.dbName ?? "unsys-canvas-capture";
  const storeName = options?.storeName ?? "kv";
  const factory = options?.indexedDB ?? (typeof indexedDB !== "undefined" ? indexedDB : null);
  const memory = createMemoryKvAdapter();
  const adapter: UnsysCanvasKvAdapter & { lastError: UnsysCanvasCaptureStoreError | null } = {
    lastError: factory ? null : "unavailable",
    async get(key) {
      const db = await open();
      if (!db) return memory.get(key);
      try {
        return await withStore(db, "readonly", (store) => requestValue(store.get(key)));
      } catch (err) {
        adapter.lastError = classifyKvError(err);
        return memory.get(key);
      }
    },
    async set(key, value) {
      const db = await open();
      if (!db) {
        await memory.set(key, value);
        return;
      }
      try {
        await withStore(db, "readwrite", (store) => requestValue(store.put(value, key)));
        adapter.lastError = null;
      } catch (err) {
        adapter.lastError = classifyKvError(err);
        await memory.set(key, value);
        throw Object.assign(new Error("Capture storage failed."), { code: adapter.lastError });
      }
    },
    async delete(key) {
      const db = await open();
      if (!db) return memory.delete(key);
      try {
        await withStore(db, "readwrite", (store) => requestValue(store.delete(key)));
      } catch (err) {
        adapter.lastError = classifyKvError(err);
        await memory.delete(key);
      }
    },
    async keys() {
      const db = await open();
      if (!db) return memory.keys();
      try {
        return await withStore(db, "readonly", (store) => requestValue(store.getAllKeys()) as Promise<IDBValidKey[]>).then(
          (keys) => keys.map((key) => String(key)),
        );
      } catch (err) {
        adapter.lastError = classifyKvError(err);
        return memory.keys();
      }
    },
  };

  async function open(): Promise<IDBDatabase | null> {
    if (!factory) {
      adapter.lastError = "unavailable";
      return null;
    }
    try {
      const req = factory.open(dbName, 1);
      return await new Promise<IDBDatabase>((resolve, reject) => {
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("indexedDB open failed"));
      });
    } catch (err) {
      adapter.lastError = classifyKvError(err);
      return null;
    }
  }

  function withStore<T>(
    db: IDBDatabase,
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => Promise<T>,
  ): Promise<T> {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    return fn(store).finally(() => {
      try {
        db.close();
      } catch {
        /* ignore */
      }
    });
  }

  function requestValue<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("indexedDB request failed"));
    });
  }

  return adapter;
}

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}
