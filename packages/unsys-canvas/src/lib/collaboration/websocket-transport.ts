import type {
  UnsysCanvasCollaborationHandlers,
  UnsysCanvasCollaborationSocket,
  UnsysCanvasCollaborationTransport,
} from "@/lib/collaboration/collab-types";

export type UnsysCanvasWebsocketTransportOptions = {
  /** `ws://` or `wss://` URL of a Unsys Canvas collab relay. */
  url: string;
};

function asBytes(data: unknown): Uint8Array | null {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data instanceof Uint8Array) return data;
  if (typeof Blob !== "undefined" && data instanceof Blob) return null;
  return null;
}

/**
 * Reference transport: opaque encrypted frames over a WebSocket relay.
 * The relay only sees `roomId` plus ciphertext.
 */
export function createUnsysCanvasWebsocketTransport(
  options: UnsysCanvasWebsocketTransportOptions,
): UnsysCanvasCollaborationTransport {
  const url = String(options.url || "").trim();
  return {
    open(roomId: string, handlers: UnsysCanvasCollaborationHandlers): UnsysCanvasCollaborationSocket {
      if (!url || typeof WebSocket === "undefined") {
        queueMicrotask(() => handlers.onError?.(new Error("Collaboration relay URL is missing.")));
        return { send() {}, close() {} };
      }
      const ws = new WebSocket(url);
      ws.binaryType = "arraybuffer";
      let opened = false;
      ws.onopen = () => {
        opened = true;
        ws.send(JSON.stringify({ type: "join", roomId }));
        handlers.onOpen?.();
      };
      ws.onmessage = (event) => {
        if (typeof event.data === "string") return;
        const bytes = asBytes(event.data);
        if (bytes) handlers.onMessage(bytes);
      };
      ws.onerror = () => {
        handlers.onError?.(new Error("Collaboration relay error."));
      };
      ws.onclose = () => {
        if (opened) handlers.onClose?.();
      };
      return {
        send(bytes: Uint8Array) {
          if (ws.readyState !== WebSocket.OPEN) return;
          const copy = new Uint8Array(bytes.byteLength);
          copy.set(bytes);
          ws.send(copy);
        },
        close() {
          try {
            ws.close();
          } catch {
            /* already closed */
          }
        },
      };
    },
  };
}

export function isUnsysCanvasRelayUrl(value: string | null | undefined): boolean {
  const url = String(value || "").trim();
  return url.startsWith("ws://") || url.startsWith("wss://");
}
