export function assertOnAsk(onAsk: unknown): void {
  if (typeof onAsk !== "function") {
    throw new Error("UnsysCanvas requires an onAsk handler; the package does not call any LLM.");
  }
}

/** Prefer `runModel`. `onAsk` remains for hosts that have not migrated. */
export function assertCanvasModel(input: { onAsk?: unknown; runModel?: unknown }): void {
  if (typeof input.runModel === "function" || typeof input.onAsk === "function") return;
  throw new Error("UnsysCanvas requires a runModel or onAsk handler; the package does not call any LLM.");
}
