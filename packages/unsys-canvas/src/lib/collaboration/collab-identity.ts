import { defaultUnsysCanvasCollabName, unsysCanvasCollabColorForId } from "@/lib/collaboration/collab-colors";
import type { UnsysCanvasCollabUser } from "@/lib/collaboration/collab-types";

const USER_ID_KEY = "unsys-canvas.collabUserId";
const USER_NAME_KEY = "unsys-canvas.collabName";

function randomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function storageGet(storage: Storage | undefined, key: string): string {
  try {
    return String(storage?.getItem(key) || "").trim();
  } catch {
    return "";
  }
}

function storageSet(storage: Storage | undefined, key: string, value: string): void {
  try {
    if (!storage) return;
    if (value) storage.setItem(key, value);
    else storage.removeItem(key);
  } catch {
    /* storage blocked */
  }
}

export function readUnsysCanvasCollabUserId(
  sessionStorageRef: Storage | undefined = typeof sessionStorage === "undefined" ? undefined : sessionStorage,
): string {
  const existing = storageGet(sessionStorageRef, USER_ID_KEY);
  if (existing) return existing;
  const id = randomId();
  storageSet(sessionStorageRef, USER_ID_KEY, id);
  return id;
}

export function readUnsysCanvasCollabUsername(
  localStorageRef: Storage | undefined = typeof localStorage === "undefined" ? undefined : localStorage,
): string {
  return storageGet(localStorageRef, USER_NAME_KEY);
}

export function writeUnsysCanvasCollabUsername(
  name: string,
  localStorageRef: Storage | undefined = typeof localStorage === "undefined" ? undefined : localStorage,
): void {
  storageSet(localStorageRef, USER_NAME_KEY, String(name || "").trim());
}

export function resolveUnsysCanvasCollabUser(name?: string | null): UnsysCanvasCollabUser {
  const id = readUnsysCanvasCollabUserId();
  const resolved = String(name || readUnsysCanvasCollabUsername() || "").trim() || defaultUnsysCanvasCollabName(id);
  return {
    id,
    name: resolved,
    color: unsysCanvasCollabColorForId(id),
  };
}
