import { replaceUnsysCanvasLocationHash } from "@/lib/work-canvas/work-canvas-url";
import type { UnsysCanvasCollabRoom } from "@/lib/collaboration/collab-types";

/** Live-collaboration fragment. Distinct from `#tc1.` scene snapshots. */
export const UNSYS_CANVAS_COLLAB_HASH_PREFIX = "uc1." as const;

const ROOM_ID_BYTES = 12;
const KEY_BYTES = 32;

export function bytesToUnsysCanvasCollabB64(bytes: Uint8Array): string {
  const chunk = 0x2000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function unsysCanvasCollabB64ToBytes(value: string): Uint8Array | null {
  const trimmed = String(value || "").trim();
  if (!trimmed || /[^A-Za-z0-9_-]/.test(trimmed)) return null;
  try {
    const padded = trimmed.replace(/-/g, "+").replace(/_/g, "/");
    const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
    const binary = atob(padded + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export function generateUnsysCanvasCollabRoomId(): string {
  const bytes = new Uint8Array(ROOM_ID_BYTES);
  crypto.getRandomValues(bytes);
  return bytesToUnsysCanvasCollabB64(bytes);
}

export function generateUnsysCanvasCollabKey(): string {
  const bytes = new Uint8Array(KEY_BYTES);
  crypto.getRandomValues(bytes);
  return bytesToUnsysCanvasCollabB64(bytes);
}

export function generateUnsysCanvasCollabRoom(): UnsysCanvasCollabRoom {
  return {
    roomId: generateUnsysCanvasCollabRoomId(),
    key: generateUnsysCanvasCollabKey(),
  };
}

export function buildUnsysCanvasCollabHash(room: UnsysCanvasCollabRoom): string {
  const roomId = String(room.roomId || "").trim();
  const key = String(room.key || "").trim();
  if (!roomId || !key) return "";
  return `#${UNSYS_CANVAS_COLLAB_HASH_PREFIX}${roomId}.${key}`;
}

export function parseUnsysCanvasCollabHash(
  hash: string | null | undefined,
): UnsysCanvasCollabRoom | null {
  const raw = String(hash || "").trim();
  const body = raw.startsWith("#") ? raw.slice(1) : raw;
  if (!body.startsWith(UNSYS_CANVAS_COLLAB_HASH_PREFIX)) return null;
  const rest = body.slice(UNSYS_CANVAS_COLLAB_HASH_PREFIX.length);
  const dot = rest.indexOf(".");
  if (dot <= 0 || dot === rest.length - 1) return null;
  const roomId = rest.slice(0, dot);
  const key = rest.slice(dot + 1);
  if (!unsysCanvasCollabB64ToBytes(roomId) || !unsysCanvasCollabB64ToBytes(key)) return null;
  const keyBytes = unsysCanvasCollabB64ToBytes(key);
  if (!keyBytes || keyBytes.byteLength < 16) return null;
  return { roomId, key };
}

export function isUnsysCanvasCollabHash(hash: string | null | undefined): boolean {
  return parseUnsysCanvasCollabHash(hash) !== null;
}

export function readUnsysCanvasCollabHashFromLocation(
  hash: string | null | undefined = typeof window === "undefined" ? "" : window.location.hash,
): UnsysCanvasCollabRoom | null {
  return parseUnsysCanvasCollabHash(hash);
}

export function replaceUnsysCanvasCollabLocationHash(room: UnsysCanvasCollabRoom): string {
  const next = buildUnsysCanvasCollabHash(room);
  replaceUnsysCanvasLocationHash(next);
  return next;
}

/**
 * Shareable board URL. The encryption key stays in the fragment so it is
 * not sent to a relay or to HTTP access logs.
 */
export function buildUnsysCanvasCollabShareUrl(
  room: UnsysCanvasCollabRoom,
  href: string | null | undefined = typeof window === "undefined" ? "" : window.location.href,
): string {
  const url = String(href || "");
  const hash = buildUnsysCanvasCollabHash(room);
  const hashAt = url.indexOf("#");
  const base = hashAt >= 0 ? url.slice(0, hashAt) : url;
  return `${base}${hash}`;
}
