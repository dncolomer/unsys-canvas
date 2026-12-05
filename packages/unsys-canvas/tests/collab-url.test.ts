import { describe, expect, it } from "vitest";
import {
  UNSYS_CANVAS_COLLAB_HASH_PREFIX,
  buildUnsysCanvasCollabHash,
  buildUnsysCanvasCollabShareUrl,
  generateUnsysCanvasCollabRoom,
  isUnsysCanvasCollabHash,
  parseUnsysCanvasCollabHash,
} from "@/lib/collaboration/collab-url";
import { UNSYS_CANVAS_HASH_PREFIX } from "@/lib/work-canvas/work-canvas-url";
import {
  decryptUnsysCanvasCollabJson,
  encryptUnsysCanvasCollabJson,
} from "@/lib/collaboration/collab-crypto";
import { UnsysCanvasCollabSession } from "@/lib/collaboration/collab-session";
import { createUnsysCanvasMemoryTransportHub } from "@/lib/collaboration/memory-transport";
import { serializeUnsysCanvasScene } from "@/lib/work-canvas/work-canvas";

describe("unsys-canvas collaboration URL and key", () => {
  it("round-trips a room id and encryption key in the fragment only", () => {
    const room = generateUnsysCanvasCollabRoom();
    const hash = buildUnsysCanvasCollabHash(room);
    expect(hash.startsWith(`#${UNSYS_CANVAS_COLLAB_HASH_PREFIX}`)).toBe(true);
    expect(hash.includes("?")).toBe(false);
    expect(parseUnsysCanvasCollabHash(hash)).toEqual(room);
    expect(parseUnsysCanvasCollabHash(hash.slice(1))).toEqual(room);
    expect(isUnsysCanvasCollabHash(hash)).toBe(true);
  });

  it("puts the key in the fragment of a share URL, never the query string", () => {
    const room = { roomId: generateUnsysCanvasCollabRoom().roomId, key: generateUnsysCanvasCollabRoom().key };
    const share = buildUnsysCanvasCollabShareUrl(room, "https://example.test/board/?from=demo#tc1.old");
    const url = new URL(share);
    expect(url.searchParams.toString()).toBe("from=demo");
    expect(url.hash.startsWith(`#${UNSYS_CANVAS_COLLAB_HASH_PREFIX}`)).toBe(true);
    expect(url.hash).toContain(room.key);
    expect(url.search).not.toContain(room.key);
    expect(parseUnsysCanvasCollabHash(url.hash)).toEqual(room);
  });

  it("rejects missing pieces, truncated keys, and scene snapshot hashes", () => {
    expect(parseUnsysCanvasCollabHash("")).toBeNull();
    expect(parseUnsysCanvasCollabHash("#uc1.")).toBeNull();
    expect(parseUnsysCanvasCollabHash("#uc1.onlyroom")).toBeNull();
    expect(parseUnsysCanvasCollabHash("#uc1.abc.%%")).toBeNull();
    expect(parseUnsysCanvasCollabHash(`#${UNSYS_CANVAS_HASH_PREFIX}payload`)).toBeNull();
    expect(isUnsysCanvasCollabHash("#tc1.abc")).toBe(false);
  });

  it("encrypts payloads so a relay cannot read the board", async () => {
    const key = generateUnsysCanvasCollabRoom().key;
    const packed = await encryptUnsysCanvasCollabJson(key, { secret: "board" });
    expect(new TextDecoder().decode(packed).includes("board")).toBe(false);
    expect(await decryptUnsysCanvasCollabJson(key, packed)).toEqual({ secret: "board" });
    const other = generateUnsysCanvasCollabRoom().key;
    await expect(decryptUnsysCanvasCollabJson(other, packed)).rejects.toThrow();
  });
});

describe("unsys-canvas collaboration session", () => {
  it("delivers an encrypted scene from one peer to another", async () => {
    const hub = createUnsysCanvasMemoryTransportHub();
    const room = generateUnsysCanvasCollabRoom();
    const scene = serializeUnsysCanvasScene({
      elements: [{ type: "text", id: "note", text: "from-peer", originalText: "from-peer", x: 4, y: 8 }],
      appState: {},
      files: {},
    });
    const received = new Promise<string>((resolve) => {
      const guest = new UnsysCanvasCollabSession({
        roomId: room.roomId,
        key: room.key,
        user: { id: "guest", name: "Guest", color: { background: "#000", stroke: "#fff" } },
        transport: hub.createTransport(),
        handlers: {
          onRemoteScene: (next) => {
            const text = next.elements.find((el) => el.id === "note");
            resolve(String(text?.text || text?.originalText || ""));
          },
        },
      });
      guest.start();
    });
    const host = new UnsysCanvasCollabSession({
      roomId: room.roomId,
      key: room.key,
      user: { id: "host", name: "Host", color: { background: "#111", stroke: "#eee" } },
      transport: hub.createTransport(),
      getLocalScene: () => ({ elements: scene.elements, files: scene.files }),
    });
    host.start();
    await host.broadcastScene({ elements: scene.elements, files: scene.files });
    expect(await received).toContain("from-peer");
  });
});
