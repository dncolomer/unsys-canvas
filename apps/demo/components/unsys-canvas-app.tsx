"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CanvasCommandRail,
  CanvasRailToggle,
  CanvasTopicCard,
  UnsysCanvas,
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
import { UnsysCanvasBoardMenu } from "@/components/unsys-canvas-board-menu";
import { UnsysCanvasBoardSwitcher } from "@/components/unsys-canvas-board-switcher";
import { confirmDeleteUnsysCanvasBoard } from "@/lib/unsys-canvas-saved-boards";
import { useUnsysCanvasAutosave } from "@/lib/use-unsys-canvas-autosave";
import { useUnsysCanvasFocusMode } from "@/lib/use-unsys-canvas-focus-mode";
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
import {
  DEFAULT_UNSYS_CANVAS_LAYOUT,
  parseUnsysCanvasLayout,
  unsysCanvasLayoutAutosaves,
  unsysCanvasLayoutFocusMode,
  unsysCanvasLayoutHasSwitcher,
  type UnsysCanvasLayout,
} from "@/lib/unsys-canvas-layout";

const HASH_WRITE_MS = 400;

export function UnsysCanvasApp() {
  const [scene, setScene] = useState<UnsysCanvasScene>(() => emptyUnsysCanvasScene());
  const [boardReady, setBoardReady] = useState(false);
  const [boardEpoch, setBoardEpoch] = useState(0);
  const [busy, setBusy] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [collabRelay, setCollabRelay] = useState("");
  const [layout, setLayout] = useState<UnsysCanvasLayout>(DEFAULT_UNSYS_CANVAS_LAYOUT);
  const [layoutSearch, setLayoutSearch] = useState("");
  const [switcherOpen, setSwitcherOpen] = useState(false);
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
    setLayout(parseUnsysCanvasLayout(window.location.search));
    setLayoutSearch(window.location.search);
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

  const autosave = useUnsysCanvasAutosave({
    scene,
    flushHash,
    enabled: boardReady && unsysCanvasLayoutAutosaves(layout),
  });
  const hasSwitcher = unsysCanvasLayoutHasSwitcher(layout);
  const focusMode = useUnsysCanvasFocusMode(unsysCanvasLayoutFocusMode(layout, layoutSearch));

  // Cmd/Ctrl+K opens the board switcher. It takes the shortcut from Excalidraw's
  // "Add link"; that action stays in the right-click menu.
  useEffect(() => {
    if (!hasSwitcher) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        event.stopPropagation();
        autosave.refresh();
        setSwitcherOpen((open) => !open);
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [hasSwitcher, autosave]);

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
          <UnsysCanvasSettings onChange={() => setCollabRelay(readUnsysCanvasCollabRelay())} />
          <div className="shrink-0">
            <CanvasCommandRail dictateListening={speech.listening} />
          </div>
        </>
      )}
    </aside>
  );

  return (
    <div
      data-unsys-canvas-host
      data-unsys-canvas-focus={focusMode ? "on" : "off"}
      className="h-screen min-h-0 w-full"
    >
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
        topRight={(context) => (
          <UnsysCanvasBoardMenu
            layout={layout}
            scene={scene}
            flushHash={flushHash}
            context={context}
            autosave={autosave}
            onOpenSwitcher={() => {
              autosave.refresh();
              setSwitcherOpen(true);
            }}
          />
        )}
        inviteHint="Invite uses the hosted collaboration relay by default. Override the URL in Settings if you want to use your own."
        slots={{ rail }}
      />
      {hasSwitcher ? (
        <UnsysCanvasBoardSwitcher
          open={switcherOpen}
          onClose={() => setSwitcherOpen(false)}
          boards={autosave.boards}
          currentId={autosave.currentId}
          search={layoutSearch}
          onDelete={(board) => {
            if (confirmDeleteUnsysCanvasBoard(board.title)) autosave.remove(board);
          }}
        />
      ) : null}
    </div>
  );
}
