"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CanvasCommandRail,
  CanvasTopicCard,
  CommandMark,
  UnsysCanvas,
  UNSYS_CANVAS_COMMAND_STRIPE_CLASS,
  UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS,
  createUnsysCanvasWebsocketTransport,
  emptyUnsysCanvasScene,
  encodeUnsysCanvasHash,
  isUnsysCanvasCollabHash,
  isUnsysCanvasRelayUrl,
  readUnsysCanvasHashFromLocation,
  replaceUnsysCanvasLocationHash,
  type UnsysCanvasModelRequest,
  type UnsysCanvasScene,
} from "unsys-canvas";
import { UnsysCanvasBoardsMenu } from "@/components/unsys-canvas-boards-menu";
import { UnsysCanvasSaveBoard } from "@/components/unsys-canvas-save-board";
import { UnsysCanvasSettings } from "@/components/unsys-canvas-settings";
import {
  readUnsysCanvasCollabRelay,
  readUnsysCanvasLocalSettings,
  readUnsysCanvasRailCollapsed,
  writeUnsysCanvasRailCollapsed,
} from "@/lib/ai/local-settings";
import { createDemoCanvasRunModel } from "@/lib/canvas-chat-client";
import { useUnsysCanvasSpeech } from "@/lib/unsys-canvas-speech";
import { SYSTEM_AESTHETIC_IMAGES } from "@/lib/aesthetics";
import { withPublicBase } from "@/lib/public-path";

const HASH_WRITE_MS = 400;

export function UnsysCanvasApp() {
  const [scene, setScene] = useState<UnsysCanvasScene>(() => emptyUnsysCanvasScene());
  const [boardReady, setBoardReady] = useState(false);
  const [boardEpoch, setBoardEpoch] = useState(0);
  const [busy, setBusy] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [collabRelay, setCollabRelay] = useState("");
  const collaboration = useMemo(
    () =>
      isUnsysCanvasRelayUrl(collabRelay)
        ? createUnsysCanvasWebsocketTransport({ url: collabRelay })
        : null,
    [collabRelay],
  );
  const speech = useUnsysCanvasSpeech();
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const lastWrittenHashRef = useRef<string | null>(null);
  const hashTimerRef = useRef<number | null>(null);

  const syncHash = useCallback(async (nextScene: UnsysCanvasScene) => {
    if (isUnsysCanvasCollabHash(window.location.hash)) {
      return window.location.hash || "";
    }
    const encoded = await encodeUnsysCanvasHash(nextScene);
    lastWrittenHashRef.current = encoded.hash;
    replaceUnsysCanvasLocationHash(encoded.hash);
    return encoded.hash;
  }, []);

  const flushHash = useCallback(async () => {
    if (hashTimerRef.current) {
      window.clearTimeout(hashTimerRef.current);
      hashTimerRef.current = null;
    }
    return syncHash(sceneRef.current);
  }, [syncHash]);

  const runModel = useCallback(async (request: UnsysCanvasModelRequest) => {
    setBusy(true);
    try {
      const settings = readUnsysCanvasLocalSettings();
      return await createDemoCanvasRunModel(settings)(request);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    setRailCollapsed(readUnsysCanvasRailCollapsed());
    setCollabRelay(readUnsysCanvasCollabRelay());
  }, []);

  const toggleRailCollapsed = useCallback(() => {
    setRailCollapsed((current) => {
      const next = !current;
      writeUnsysCanvasRailCollapsed(next);
      return next;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (isUnsysCanvasCollabHash(window.location.hash)) {
        lastWrittenHashRef.current = window.location.hash || "";
        setBoardReady(true);
        return;
      }
      const fromUrl = await readUnsysCanvasHashFromLocation();
      if (cancelled) return;
      if (fromUrl) {
        setScene(fromUrl);
        lastWrittenHashRef.current = window.location.hash || "";
      }
      setBoardReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!boardReady) return;
    if (hashTimerRef.current) window.clearTimeout(hashTimerRef.current);
    hashTimerRef.current = window.setTimeout(() => {
      hashTimerRef.current = null;
      void syncHash(sceneRef.current);
    }, HASH_WRITE_MS);
    return () => {
      if (hashTimerRef.current) {
        window.clearTimeout(hashTimerRef.current);
        hashTimerRef.current = null;
      }
    };
  }, [boardReady, scene, syncHash]);

  useEffect(() => {
    const onHashChange = () => {
      const current = window.location.hash || "";
      if (isUnsysCanvasCollabHash(current)) {
        lastWrittenHashRef.current = current;
        return;
      }
      if (current === (lastWrittenHashRef.current || "")) return;
      void (async () => {
        const fromUrl = await readUnsysCanvasHashFromLocation(current);
        lastWrittenHashRef.current = current;
        setScene(fromUrl ?? emptyUnsysCanvasScene());
        setBoardEpoch((value) => value + 1);
      })();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  if (!boardReady) return null;

  const rail = (
    <aside
      data-unsys-canvas-rail
      data-unsys-canvas-rail-collapsed={railCollapsed ? "true" : "false"}
      data-unsys-canvas-sidebar
      className={`flex min-h-0 shrink-0 flex-col overflow-y-auto border-r border-white/20 bg-black ${
        railCollapsed ? "w-12 items-center pb-2 pt-1" : "w-64"
      }`}
    >
      {railCollapsed ? (
        <CanvasCommandRail collapsed dictateListening={speech.listening} />
      ) : (
        <>
          <CanvasTopicCard
            id="unsys-canvas"
            title="Unsys Canvas"
            subtitle="Select marks, then Simplify, Subdivide, Concepts, Do/run, Refactor, or Pretty."
            images={SYSTEM_AESTHETIC_IMAGES}
            resolveUrl={withPublicBase}
          />
          <UnsysCanvasSettings onChange={() => setCollabRelay(readUnsysCanvasCollabRelay())} />
          <div className="shrink-0">
            <CanvasCommandRail dictateListening={speech.listening} />
          </div>
        </>
      )}
      <div
        data-unsys-canvas-rail-actions
        className={
          railCollapsed
            ? "mt-auto flex w-full flex-col items-center gap-0.5 px-1 pb-0.5 pt-1"
            : "mt-auto flex w-full shrink-0 flex-col border-t border-white/20"
        }
      >
        <button
          type="button"
          data-unsys-canvas-rail-toggle
          aria-pressed={railCollapsed}
          aria-label={railCollapsed ? "Expand sidebar" : "Minimize sidebar"}
          title={railCollapsed ? "Expand sidebar" : "Minimize sidebar"}
          onClick={toggleRailCollapsed}
          className={
            railCollapsed
              ? UNSYS_CANVAS_COMMAND_STRIPE_CLASS
              : "flex w-full shrink-0 items-center gap-2 border-b border-white/20 px-3 py-2 text-left font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/80 hover:text-white"
          }
        >
          <CommandMark
            id={railCollapsed ? "rail-expand" : "rail-collapse"}
            label={railCollapsed ? "Expand sidebar" : "Minimize sidebar"}
            className={railCollapsed ? UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS : "h-3.5 w-3.5 shrink-0"}
          />
          {railCollapsed ? null : <span>Minimize</span>}
        </button>
        <UnsysCanvasBoardsMenu railCollapsed={railCollapsed} />
        <UnsysCanvasSaveBoard
          scene={scene}
          railCollapsed={railCollapsed}
          flushHash={flushHash}
        />
      </div>
    </aside>
  );

  return (
    <div data-unsys-canvas-host className="h-screen min-h-0 w-full">
      <UnsysCanvas
        boardId={`unsys-canvas-${boardEpoch}`}
        scene={scene}
        onSceneChange={setScene}
        runModel={runModel}
        askBusy={busy}
        railCollapsed={railCollapsed}
        dictateTranscript={speech.transcript}
        dictateListening={speech.listening}
        getLiveTranscript={speech.getLiveTranscript}
        onDictateActive={speech.onDictateActive}
        collaboration={collaboration}
        invite
        inviteHint="Invite uses the hosted collaboration relay by default. Override the URL in Settings if you want to use your own."
        slots={{ rail }}
      />
    </div>
  );
}
