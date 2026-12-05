import type {
  UnsysCanvasCollaborationHandlers,
  UnsysCanvasCollaborationSocket,
  UnsysCanvasCollaborationTransport,
} from "@/lib/collaboration/collab-types";

type MemoryPeer = {
  id: number;
  roomId: string;
  handlers: UnsysCanvasCollaborationHandlers;
};

/**
 * In-process relay for tests and same-runtime hosts. Ciphertext still
 * flows through so encryption can be exercised without a network.
 */
export function createUnsysCanvasMemoryTransportHub(): {
  createTransport: () => UnsysCanvasCollaborationTransport;
} {
  const peers = new Map<number, MemoryPeer>();
  let nextId = 1;

  const createTransport = (): UnsysCanvasCollaborationTransport => ({
    open(roomId: string, handlers: UnsysCanvasCollaborationHandlers): UnsysCanvasCollaborationSocket {
      const id = nextId;
      nextId += 1;
      const peer: MemoryPeer = { id, roomId, handlers };
      peers.set(id, peer);
      queueMicrotask(() => {
        if (peers.get(id) === peer) handlers.onOpen?.();
      });
      return {
        send(bytes: Uint8Array) {
          const copy = new Uint8Array(bytes);
          for (const other of peers.values()) {
            if (other.id === id || other.roomId !== roomId) continue;
            other.handlers.onMessage(copy);
          }
        },
        close() {
          peers.delete(id);
          handlers.onClose?.();
        },
      };
    },
  });

  return { createTransport };
}
