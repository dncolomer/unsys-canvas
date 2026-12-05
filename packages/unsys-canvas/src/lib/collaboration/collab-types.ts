import type { UnsysCanvasElement, UnsysCanvasFiles, UnsysCanvasScene } from "@/lib/work-canvas/work-canvas-scene";

export type UnsysCanvasCollabPointerTool = "pointer" | "laser";

export type UnsysCanvasCollabPointer = {
  x: number;
  y: number;
  tool: UnsysCanvasCollabPointerTool;
};

export type UnsysCanvasCollabUserColor = {
  background: string;
  stroke: string;
};

export type UnsysCanvasCollabUser = {
  id: string;
  name: string;
  color: UnsysCanvasCollabUserColor;
};

export type UnsysCanvasCollabScenePayload = {
  elements: UnsysCanvasElement[];
  files: UnsysCanvasFiles;
};

export type UnsysCanvasCollabPointerPayload = {
  pointer: UnsysCanvasCollabPointer;
  button: "up" | "down";
  selectedElementIds?: Record<string, boolean>;
};

export type UnsysCanvasCollabPlainMessage =
  | { v: 1; from: string; type: "hello"; user: UnsysCanvasCollabUser }
  | { v: 1; from: string; type: "scene"; user: UnsysCanvasCollabUser; scene: UnsysCanvasCollabScenePayload }
  | {
      v: 1;
      from: string;
      type: "pointer";
      user: UnsysCanvasCollabUser;
      pointer: UnsysCanvasCollabPointerPayload;
    };

export type UnsysCanvasCollaborationHandlers = {
  onMessage: (bytes: Uint8Array) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: unknown) => void;
};

export type UnsysCanvasCollaborationSocket = {
  send: (bytes: Uint8Array) => void;
  close: () => void;
};

/**
 * Byte pipe for one room. Ciphertext only — the library encrypts with the
 * key from the URL fragment so a relay cannot read the board.
 */
export type UnsysCanvasCollaborationTransport = {
  open: (roomId: string, handlers: UnsysCanvasCollaborationHandlers) => UnsysCanvasCollaborationSocket;
};

/** Host-supplied collaboration adapter. Today this is a transport; session + reconcile stay in the package. */
export type UnsysCanvasCollaborationAdapter = UnsysCanvasCollaborationTransport;

export type UnsysCanvasCollaborator = {
  pointer?: UnsysCanvasCollabPointer;
  button?: "up" | "down";
  selectedElementIds?: Record<string, boolean>;
  username?: string | null;
  userState?: "active" | "pending" | "idle" | "away";
  color?: UnsysCanvasCollabUserColor;
  avatarUrl?: string | null;
  id?: string;
};

export type UnsysCanvasCollabReconcileOptions = {
  /** Local element ids currently being edited, resized, or created. Remote updates for these are ignored. */
  editingIds?: Iterable<string> | null;
};

export type UnsysCanvasCollabRoom = {
  roomId: string;
  key: string;
};

export type { UnsysCanvasElement, UnsysCanvasFiles, UnsysCanvasScene };
