import { createCaptureStore, createIndexedDbKvAdapter } from "unsys-canvas/core";

let store: ReturnType<typeof createCaptureStore> | null = null;

export function demoCaptureStore() {
  if (!store) store = createCaptureStore(createIndexedDbKvAdapter());
  return store;
}
