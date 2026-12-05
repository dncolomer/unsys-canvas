import { describe, expect, it } from "vitest";
import { readRepo } from "../helpers/surface-source";
import {
  DEFAULT_UNSYS_CANVAS_COLLAB_RELAY_URL,
  readUnsysCanvasCollabRelay,
  writeUnsysCanvasCollabRelay,
} from "@/lib/ai/local-settings";
import { isUnsysCanvasCollabHash, isUnsysCanvasRelayUrl } from "unsys-canvas/core";

describe("demo live collaboration wiring", () => {
  it("stores a relay URL in the browser and treats only ws(s) URLs as live", () => {
    const data: Record<string, string> = {};
    const storage = {
      getItem: (key: string) => (Object.prototype.hasOwnProperty.call(data, key) ? data[key]! : null),
      setItem: (key: string, value: string) => {
        data[key] = value;
      },
      removeItem: (key: string) => {
        delete data[key];
      },
    };
    (globalThis as { window?: { localStorage: typeof storage } }).window = { localStorage: storage };
    (globalThis as { localStorage?: typeof storage }).localStorage = storage;
    writeUnsysCanvasCollabRelay("ws://127.0.0.1:3399");
    expect(readUnsysCanvasCollabRelay()).toBe("ws://127.0.0.1:3399");
    expect(isUnsysCanvasRelayUrl(readUnsysCanvasCollabRelay())).toBe(true);
    expect(isUnsysCanvasRelayUrl("https://example.test")).toBe(false);
    writeUnsysCanvasCollabRelay("");
    expect(readUnsysCanvasCollabRelay()).toBe(DEFAULT_UNSYS_CANVAS_COLLAB_RELAY_URL);
    expect(DEFAULT_UNSYS_CANVAS_COLLAB_RELAY_URL).toMatch(/^wss:\/\//);
  });

  it("keeps collaboration keys in the hash and does not rewrite them as scene snapshots", () => {
    const app = readRepo("components/unsys-canvas-app.tsx");
    expect(app).toContain("isUnsysCanvasCollabHash");
    expect(app).toContain("createUnsysCanvasWebsocketTransport");
    expect(app).toContain("invite");
    expect(app).toContain("inviteHint");
    expect(readRepo("lib/ai/local-settings.ts")).toContain("NEXT_PUBLIC_COLLAB_RELAY_URL");
    expect(isUnsysCanvasCollabHash("#uc1.abc.def")).toBe(false);
    expect(isUnsysCanvasCollabHash("#tc1.payload")).toBe(false);
  });
});
