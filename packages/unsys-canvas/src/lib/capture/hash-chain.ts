import { UNSYS_CANVAS_CAPTURE_GENESIS_HASH } from "@/lib/capture/types";

export function canonicalJson(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value === "number" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value !== "object") return JSON.stringify(String(value));
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(rec[key])}`).join(",")}}`;
}

export function captureEventBody(event: {
  seq: number;
  ts: number;
  type: string;
  payload: Record<string, unknown>;
}): string {
  return canonicalJson({
    seq: event.seq,
    ts: event.ts,
    type: event.type,
    payload: event.payload ?? {},
  });
}

async function sha256Hex(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("Web Crypto is required for capture hashes.");
  const bytes = new TextEncoder().encode(text);
  const digest = await subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function nextCaptureHash(
  previousHash: string | null | undefined,
  event: { seq: number; ts: number; type: string; payload: Record<string, unknown> },
  digest: (text: string) => Promise<string> = sha256Hex,
): Promise<string> {
  const prev = previousHash || UNSYS_CANVAS_CAPTURE_GENESIS_HASH;
  return digest(`${prev}${captureEventBody(event)}`);
}

export async function verifyCaptureHashChain(
  events: readonly { seq: number; ts: number; type: string; payload: Record<string, unknown>; hash: string }[],
  digest: (text: string) => Promise<string> = sha256Hex,
): Promise<{ ok: boolean; brokenAt: number | null }> {
  let prev = UNSYS_CANVAS_CAPTURE_GENESIS_HASH;
  for (let i = 0; i < events.length; i += 1) {
    const event = events[i]!;
    const expected = await nextCaptureHash(prev, event, digest);
    if (expected !== event.hash) return { ok: false, brokenAt: i };
    prev = event.hash;
  }
  return { ok: true, brokenAt: null };
}

export function truncateCaptureHash(hash: string, length = 8): string {
  return String(hash || "").slice(0, length);
}
