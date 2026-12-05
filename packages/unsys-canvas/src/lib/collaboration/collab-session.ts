import { decryptUnsysCanvasCollabJson, encryptUnsysCanvasCollabJson } from "@/lib/collaboration/collab-crypto";
import { reconcileUnsysCanvasScene } from "@/lib/collaboration/collab-reconcile";
import type {
  UnsysCanvasCollabPlainMessage,
  UnsysCanvasCollabPointerPayload,
  UnsysCanvasCollabScenePayload,
  UnsysCanvasCollabUser,
  UnsysCanvasCollaborationSocket,
  UnsysCanvasCollaborationTransport,
  UnsysCanvasCollaborator,
} from "@/lib/collaboration/collab-types";

export type UnsysCanvasCollabSessionHandlers = {
  onRemoteScene?: (scene: UnsysCanvasCollabScenePayload, from: UnsysCanvasCollabUser) => void;
  onCollaborators?: (collaborators: Map<string, UnsysCanvasCollaborator>) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: unknown) => void;
};

export type UnsysCanvasCollabSessionOptions = {
  roomId: string;
  key: string;
  user: UnsysCanvasCollabUser;
  transport: UnsysCanvasCollaborationTransport;
  handlers?: UnsysCanvasCollabSessionHandlers;
  getLocalScene?: () => UnsysCanvasCollabScenePayload | null;
  getEditingIds?: () => Iterable<string> | null;
};

function isPlainMessage(value: unknown): value is UnsysCanvasCollabPlainMessage {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const rec = value as Record<string, unknown>;
  if (rec.v !== 1 || typeof rec.from !== "string" || !rec.from) return false;
  if (rec.type !== "hello" && rec.type !== "scene" && rec.type !== "pointer") return false;
  return true;
}

function collaboratorFromUser(
  user: UnsysCanvasCollabUser,
  extra?: Partial<UnsysCanvasCollaborator>,
): UnsysCanvasCollaborator {
  return {
    id: user.id,
    username: user.name,
    color: user.color,
    userState: "active",
    ...extra,
  };
}

export class UnsysCanvasCollabSession {
  readonly roomId: string;
  readonly user: UnsysCanvasCollabUser;
  private readonly key: string;
  private readonly transport: UnsysCanvasCollaborationTransport;
  private readonly handlers: UnsysCanvasCollabSessionHandlers;
  private readonly getLocalScene?: () => UnsysCanvasCollabScenePayload | null;
  private readonly getEditingIds?: () => Iterable<string> | null;
  private socket: UnsysCanvasCollaborationSocket | null = null;
  private collaborators = new Map<string, UnsysCanvasCollaborator>();
  private closed = false;

  constructor(options: UnsysCanvasCollabSessionOptions) {
    this.roomId = options.roomId;
    this.key = options.key;
    this.user = options.user;
    this.transport = options.transport;
    this.handlers = options.handlers ?? {};
    this.getLocalScene = options.getLocalScene;
    this.getEditingIds = options.getEditingIds;
  }

  start(): void {
    if (this.socket || this.closed) return;
    this.socket = this.transport.open(this.roomId, {
      onOpen: () => {
        void this.sendHello();
        this.handlers.onOpen?.();
      },
      onMessage: (bytes) => {
        void this.handleBytes(bytes);
      },
      onClose: () => {
        this.handlers.onClose?.();
      },
      onError: (error) => {
        this.handlers.onError?.(error);
      },
    });
  }

  close(): void {
    this.closed = true;
    this.socket?.close();
    this.socket = null;
    this.collaborators = new Map();
    this.emitCollaborators();
  }

  async broadcastScene(scene: UnsysCanvasCollabScenePayload): Promise<void> {
    await this.send({
      v: 1,
      from: this.user.id,
      type: "scene",
      user: this.user,
      scene: {
        elements: scene.elements ?? [],
        files: scene.files ?? {},
      },
    });
  }

  async broadcastPointer(pointer: UnsysCanvasCollabPointerPayload): Promise<void> {
    await this.send({
      v: 1,
      from: this.user.id,
      type: "pointer",
      user: this.user,
      pointer,
    });
  }

  private async sendHello(): Promise<void> {
    await this.send({ v: 1, from: this.user.id, type: "hello", user: this.user });
    const scene = this.getLocalScene?.();
    if (scene?.elements?.length) await this.broadcastScene(scene);
  }

  private async send(message: UnsysCanvasCollabPlainMessage): Promise<void> {
    if (!this.socket || this.closed) return;
    try {
      const packed = await encryptUnsysCanvasCollabJson(this.key, message);
      this.socket.send(packed);
    } catch (error) {
      this.handlers.onError?.(error);
    }
  }

  private async handleBytes(bytes: Uint8Array): Promise<void> {
    if (this.closed) return;
    let parsed: unknown;
    try {
      parsed = await decryptUnsysCanvasCollabJson(this.key, bytes);
    } catch {
      return;
    }
    if (!isPlainMessage(parsed) || parsed.from === this.user.id) return;
    this.touchCollaborator(parsed);
    if (parsed.type === "hello") {
      const scene = this.getLocalScene?.();
      if (scene) await this.broadcastScene(scene);
      return;
    }
    if (parsed.type === "pointer") {
      this.collaborators.set(
        parsed.from,
        collaboratorFromUser(parsed.user, {
          pointer: parsed.pointer.pointer,
          button: parsed.pointer.button,
          selectedElementIds: parsed.pointer.selectedElementIds,
        }),
      );
      this.emitCollaborators();
      return;
    }
    if (parsed.type === "scene") {
      const local = this.getLocalScene?.() ?? { elements: [], files: {} };
      const remote = {
        elements: parsed.scene.elements ?? [],
        files: parsed.scene.files ?? {},
      };
      const merged = reconcileUnsysCanvasScene(local, remote, {
        editingIds: this.getEditingIds?.() ?? null,
      });
      this.handlers.onRemoteScene?.(merged, parsed.user);
    }
  }

  private touchCollaborator(message: UnsysCanvasCollabPlainMessage): void {
    const prev = this.collaborators.get(message.from);
    this.collaborators.set(message.from, {
      ...collaboratorFromUser(message.user),
      pointer: prev?.pointer,
      button: prev?.button,
      selectedElementIds: prev?.selectedElementIds,
    });
    this.emitCollaborators();
  }

  private emitCollaborators(): void {
    this.handlers.onCollaborators?.(new Map(this.collaborators));
  }
}
