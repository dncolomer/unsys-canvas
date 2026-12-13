"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CanvasCommandRail,
  CanvasRailToggle,
  CanvasTopicCard,
  UnsysCanvas,
  createUnsysCanvasWebsocketTransport,
  emptyUnsysCanvasScene,
  unsysCanvasBookmarkBoardIdentity,
  encodeUnsysCanvasHash,
  isUnsysCanvasCollabHash,
  isUnsysCanvasRelayUrl,
  readUnsysCanvasHashFromLocation,
  replaceUnsysCanvasLocationHash,
  type UnsysCanvasHandle,
  type UnsysCanvasModelRequest,
  type UnsysCanvasScene,
} from "unsys-canvas";
import { UnsysCanvasBoardMenu } from "@/components/unsys-canvas-board-menu";
import { unsysCanvasBoardHash } from "@/lib/unsys-canvas-boards";
import { useUnsysCanvasAutosave } from "@/lib/use-unsys-canvas-autosave";
import { UnsysCanvasSettings } from "@/components/unsys-canvas-settings";
import {
  readUnsysCanvasCapturePrefs,
  readUnsysCanvasCollabRelay,
  readUnsysCanvasLocalSettings,
  readUnsysCanvasRailCollapsed,
  writeUnsysCanvasRailCollapsed,
} from "@/lib/ai/local-settings";
import { capturePrefsToSchemaMeta } from "@/lib/capture-schema-meta";
import { demoCaptureStore } from "@/lib/demo-capture-store";
import { DEFAULT_MODEL } from "@/lib/xai-models";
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [capturePrefs, setCapturePrefs] = useState(() => readUnsysCanvasCapturePrefs());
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
  const canvasRef = useRef<UnsysCanvasHandle | null>(null);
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
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      const presence = canvasRef.current?.presence;
      if (!presence) {
        if (tries > 40) window.clearInterval(timer);
        return;
      }
      window.clearInterval(timer);
      presence.upsert({
        actorId: "demo-ada",
        label: "Ada",
        kind: "human",
        color: "#70b1ec",
        x: 160,
        y: 120,
      });
      presence.upsert({
        actorId: "demo-ben",
        label: "Ben",
        kind: "human",
        color: "#e8a838",
        x: 420,
        y: 240,
      });
    }, 200);
    return () => window.clearInterval(timer);
  }, [boardReady, boardEpoch]);

  useEffect(() => {
    setRailCollapsed(readUnsysCanvasRailCollapsed());
    setCollabRelay(readUnsysCanvasCollabRelay());
    setCapturePrefs(readUnsysCanvasCapturePrefs());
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

  const autosave = useUnsysCanvasAutosave({ scene, flushHash, enabled: boardReady });
  const captureConfig = useMemo(
    () => ({
      enabled: capturePrefs.enabled,
      label: capturePrefs.label,
      schema: capturePrefsToSchemaMeta(capturePrefs),
      modelId: DEFAULT_MODEL,
      store: demoCaptureStore(),
      onOpenSettings: () => setSettingsOpen(true),
    }),
    [capturePrefs],
  );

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
      <CanvasRailToggle collapsed={railCollapsed} onToggle={toggleRailCollapsed} />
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
          <UnsysCanvasSettings
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            onChange={() => {
              setCollabRelay(readUnsysCanvasCollabRelay());
              setCapturePrefs(readUnsysCanvasCapturePrefs());
            }}
          />
          <div className="shrink-0">
            <CanvasCommandRail dictateListening={speech.listening} />
          </div>
        </>
      )}
    </aside>
  );

  return (
    <div data-unsys-canvas-host className="h-screen min-h-0 w-full">
      <UnsysCanvas
        canvasRef={canvasRef}
        boardId={`unsys-canvas-${boardEpoch}`}
        bookmarkBoardId={unsysCanvasBookmarkBoardIdentity({
          id: autosave.currentId,
          hash: typeof window === "undefined" ? "" : unsysCanvasBoardHash(window.location.hash),
        })}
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
        topRight={(context) => <UnsysCanvasBoardMenu context={context} autosave={autosave} />}
        inviteHint="Invite uses the hosted collaboration relay by default. Override the URL in Settings if you want to use your own."
        capture={captureConfig}
        slots={{ rail }}
      />
    </div>
  );
}
