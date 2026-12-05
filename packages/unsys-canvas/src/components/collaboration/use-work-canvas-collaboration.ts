"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildUnsysCanvasCollabShareUrl,
  generateUnsysCanvasCollabRoom,
  parseUnsysCanvasCollabHash,
  replaceUnsysCanvasCollabLocationHash,
} from "@/lib/collaboration/collab-url";
import type { UnsysCanvasCollabRoom } from "@/lib/collaboration/collab-types";
import {
  readUnsysCanvasCollabUsername,
  resolveUnsysCanvasCollabUser,
  writeUnsysCanvasCollabUsername,
} from "@/lib/collaboration/collab-identity";
import { UnsysCanvasCollabSession } from "@/lib/collaboration/collab-session";
import type {
  UnsysCanvasCollabPointerPayload,
  UnsysCanvasCollabScenePayload,
  UnsysCanvasCollaborationAdapter,
  UnsysCanvasCollaborator,
} from "@/lib/collaboration/collab-types";
import { unsysCanvasPersistSignature } from "@/lib/work-canvas/work-canvas-scene";
import type { UnsysCanvasFiles, UnsysCanvasScene } from "@/lib/work-canvas/work-canvas";

const SCENE_THROTTLE_MS = 80;
const POINTER_THROTTLE_MS = 40;
const TOAST_MS = 2200;

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "true");
    field.style.position = "fixed";
    field.style.left = "-9999px";
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand("copy");
    field.remove();
    return ok;
  } catch {
    return false;
  }
}

export function useWorkCanvasCollaboration({
  enabled,
  adapter,
  getScene,
  getEditingIds,
  applyRemoteScene,
}: {
  enabled: boolean;
  adapter: UnsysCanvasCollaborationAdapter | null | undefined;
  getScene: () => UnsysCanvasScene | null;
  getEditingIds: () => Iterable<string> | null;
  applyRemoteScene: (scene: UnsysCanvasCollabScenePayload) => void;
}) {
  const adapterRef = useRef(adapter);
  adapterRef.current = adapter;
  const getSceneRef = useRef(getScene);
  getSceneRef.current = getScene;
  const getEditingIdsRef = useRef(getEditingIds);
  getEditingIdsRef.current = getEditingIds;
  const applyRemoteSceneRef = useRef(applyRemoteScene);
  applyRemoteSceneRef.current = applyRemoteScene;

  const sessionRef = useRef<UnsysCanvasCollabSession | null>(null);
  const roomRef = useRef<UnsysCanvasCollabRoom | null>(null);
  const lastPointerAtRef = useRef(0);
  const sceneTimerRef = useRef<number | null>(null);
  const lastBroadcastSigRef = useRef("");
  const pendingInviteRef = useRef(false);

  const [collaborators, setCollaborators] = useState<Map<string, UnsysCanvasCollaborator>>(
    () => new Map(),
  );
  const [isCollaborating, setIsCollaborating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [namePromptOpen, setNamePromptOpen] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, TOAST_MS);
  }, []);

  const stopSession = useCallback(() => {
    if (sceneTimerRef.current) {
      window.clearTimeout(sceneTimerRef.current);
      sceneTimerRef.current = null;
    }
    sessionRef.current?.close();
    sessionRef.current = null;
    setCollaborators(new Map());
    setIsCollaborating(false);
  }, []);

  const startSession = useCallback(
    (room: UnsysCanvasCollabRoom, username?: string) => {
      const transport = adapterRef.current;
      if (!transport) return false;
      stopSession();
      const user = resolveUnsysCanvasCollabUser(username);
      roomRef.current = room;
      const session = new UnsysCanvasCollabSession({
        roomId: room.roomId,
        key: room.key,
        user,
        transport,
        getLocalScene: () => {
          const scene = getSceneRef.current();
          if (!scene) return null;
          return { elements: scene.elements ?? [], files: scene.files ?? {} };
        },
        getEditingIds: () => getEditingIdsRef.current(),
        handlers: {
          onRemoteScene: (scene) => {
            lastBroadcastSigRef.current = unsysCanvasPersistSignature({
              elements: scene.elements,
              files: scene.files as Record<string, unknown> | undefined,
            });
            applyRemoteSceneRef.current(scene);
          },
          onCollaborators: setCollaborators,
          onOpen: () => setIsCollaborating(true),
          onClose: () => setIsCollaborating(false),
        },
      });
      sessionRef.current = session;
      session.start();
      setIsCollaborating(true);
      return true;
    },
    [stopSession],
  );

  useEffect(() => {
    if (!enabled) {
      stopSession();
      return;
    }
    const room = parseUnsysCanvasCollabHash(
      typeof window === "undefined" ? "" : window.location.hash,
    );
    if (!room) return;
    if (!adapterRef.current) return;
    startSession(room);
    return () => {
      stopSession();
    };
  }, [enabled, adapter, startSession, stopSession]);

  const broadcastScene = useCallback((scene: Pick<UnsysCanvasScene, "elements" | "files">) => {
    if (!sessionRef.current) return;
    const sig = unsysCanvasPersistSignature(scene);
    if (sig === lastBroadcastSigRef.current) return;
    lastBroadcastSigRef.current = sig;
    if (sceneTimerRef.current) window.clearTimeout(sceneTimerRef.current);
    sceneTimerRef.current = window.setTimeout(() => {
      sceneTimerRef.current = null;
      const live = getSceneRef.current();
      if (!live || !sessionRef.current) return;
      void sessionRef.current.broadcastScene({
        elements: live.elements ?? [],
        files: (live.files ?? {}) as UnsysCanvasFiles,
      });
    }, SCENE_THROTTLE_MS);
  }, []);

  const broadcastPointer = useCallback((pointer: UnsysCanvasCollabPointerPayload) => {
    const session = sessionRef.current;
    if (!session) return;
    const now = Date.now();
    if (pointer.button === "up" || now - lastPointerAtRef.current >= POINTER_THROTTLE_MS) {
      lastPointerAtRef.current = now;
      void session.broadcastPointer(pointer);
    }
  }, []);

  const finishInvite = useCallback(async () => {
    const existing = roomRef.current ?? parseUnsysCanvasCollabHash(window.location.hash);
    const room = existing ?? generateUnsysCanvasCollabRoom();
    replaceUnsysCanvasCollabLocationHash(room);
    roomRef.current = room;
    if (!sessionRef.current) startSession(room);
    const share = buildUnsysCanvasCollabShareUrl(room);
    const copied = await copyText(share);
    showToast(copied ? "Link copied" : "Copy the URL from the address bar");
  }, [showToast, startSession]);

  const invite = useCallback(() => {
    if (!adapterRef.current) return;
    const stored = readUnsysCanvasCollabUsername();
    if (!stored) {
      pendingInviteRef.current = true;
      setNameDraft(resolveUnsysCanvasCollabUser().name);
      setNamePromptOpen(true);
      return;
    }
    void finishInvite();
  }, [finishInvite]);

  const confirmName = useCallback(() => {
    const name = nameDraft.trim() || resolveUnsysCanvasCollabUser().name;
    writeUnsysCanvasCollabUsername(name);
    setNamePromptOpen(false);
    const shouldInvite = pendingInviteRef.current;
    pendingInviteRef.current = false;
    const room = roomRef.current ?? parseUnsysCanvasCollabHash(window.location.hash);
    if (room && !sessionRef.current) startSession(room, name);
    if (shouldInvite) void finishInvite();
  }, [finishInvite, nameDraft, startSession]);

  const cancelName = useCallback(() => {
    pendingInviteRef.current = false;
    setNamePromptOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      if (sceneTimerRef.current) window.clearTimeout(sceneTimerRef.current);
      sessionRef.current?.close();
    };
  }, []);

  return {
    collaborators,
    isCollaborating,
    toast,
    namePromptOpen,
    nameDraft,
    setNameDraft,
    invite,
    confirmName,
    cancelName,
    broadcastScene,
    broadcastPointer,
    canInvite: Boolean(adapter),
  };
}
