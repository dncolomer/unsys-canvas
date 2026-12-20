"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import {
  commitScene,
  type LiveExcalidrawAPI,
} from "@/components/excalidraw-canvas/excalidraw-api";
import { unsysCanvasSceneToViewport, unsysCanvasZoomValue } from "@/lib/work-canvas/work-canvas-chrome";
import { unsysCanvasXaiNoteElements } from "@/lib/work-canvas/work-canvas-place";
import type { UnsysCanvasElement, UnsysCanvasScene } from "@/lib/work-canvas/work-canvas-scene";
import type { UnsysCanvasAskKind } from "@/lib/work-canvas/work-canvas-commands";
import {
  parseUnsysCanvasFrontierVectors,
  unsysCanvasApplyFrontierWakeView,
  unsysCanvasCaptureFrontierOpacities,
  unsysCanvasCompressFrontierPrior,
  unsysCanvasFrontierAdvanceHot,
  unsysCanvasFrontierAheadOrigin,
  unsysCanvasFrontierHotIds,
  unsysCanvasRestoreFrontierWakeView,
  unsysCanvasFrontierWakeNeedsApply,
  UNSYS_CANVAS_FRONTIER_CUSTOM_DATA_KEY,
  UNSYS_CANVAS_FRONTIER_PAUSE_MS,
  type UnsysCanvasFrontierVector,
} from "@/lib/thinking-mode/frontier";
import {
  parseUnsysCanvasProbeSpec,
  unsysCanvasEvalProbeExpression,
  unsysCanvasFormatProbeValue,
  unsysCanvasProbeParams,
  unsysCanvasTranslateProbePrompt,
  type UnsysCanvasProbeSlider,
  type UnsysCanvasProbeSpec,
} from "@/lib/thinking-mode/probe-math";
import {
  parseUnsysCanvasSurpriseSignals,
  UNSYS_CANVAS_SURPRISE_PAUSE_MS,
  type UnsysCanvasSurpriseSignal,
} from "@/lib/thinking-mode/surprise-margin";
import type { UnsysCanvasThinkingModeId } from "@/lib/thinking-mode/types";
import type { FrontierVectorScreen } from "@/components/thinking-mode/frontier-layer";

type AskFn = (input: {
  prompt: string;
  selectedElements: UnsysCanvasElement[];
  scene: UnsysCanvasScene;
  kind?: UnsysCanvasAskKind;
}) => Promise<{ text: string; raw?: string | null }>;

async function runAsk(
  ask: AskFn,
  input: {
    prompt: string;
    selectedElements: UnsysCanvasElement[];
    scene: UnsysCanvasScene;
    kind?: UnsysCanvasAskKind;
  },
): Promise<{ text: string; raw?: string | null } | null> {
  try {
    return await ask(input);
  } catch {
    return null;
  }
}

function liveOf(api: LiveExcalidrawAPI | null): UnsysCanvasElement[] {
  return [...(api?.getSceneElements() ?? [])];
}

function stampNote(
  api: LiveExcalidrawAPI | null,
  applyingRemoteRef: MutableRefObject<boolean>,
  text: string,
  origin: { x: number; y: number },
  extra?: Record<string, unknown>,
) {
  if (!api || !text.trim()) return;
  const note = unsysCanvasXaiNoteElements({
    text,
    x: origin.x,
    y: origin.y,
    customData: extra ?? null,
  });
  if (!note.elements.length) return;
  commitScene(
    api,
    { elements: [...liveOf(api), ...note.elements] },
    { applyingRemote: applyingRemoteRef, scrollTo: note.elements },
  );
}

export function useThinkingHarness(input: {
  mode: UnsysCanvasThinkingModeId;
  apiRef: MutableRefObject<LiveExcalidrawAPI | null>;
  applyingRemoteRef: MutableRefObject<boolean>;
  sceneDataRef: MutableRefObject<UnsysCanvasScene | null>;
  onAskRef: MutableRefObject<AskFn>;
  canvasHostRef: MutableRefObject<HTMLElement | null>;
}) {
  const { mode, apiRef, applyingRemoteRef, sceneDataRef, onAskRef } = input;
  const [inspectWake, setInspectWake] = useState(false);
  const [hotIds, setHotIds] = useState<string[]>([]);
  const [vectors, setVectors] = useState<UnsysCanvasFrontierVector[]>([]);
  const [vectorTick, setVectorTick] = useState(0);
  const [frontierBusy, setFrontierBusy] = useState(false);
  const [hunch, setHunch] = useState("");
  const [spec, setSpec] = useState<UnsysCanvasProbeSpec | null>(null);
  const [expression, setExpression] = useState("");
  const [sliders, setSliders] = useState<UnsysCanvasProbeSlider[]>([]);
  const [consequence, setConsequence] = useState<string | null>(null);
  const [probeBusy, setProbeBusy] = useState(false);
  const [signals, setSignals] = useState<UnsysCanvasSurpriseSignal[]>([]);
  const [surpriseBusy, setSurpriseBusy] = useState(false);

  const hotIdsRef = useRef<string[]>([]);
  const inspectWakeRef = useRef(false);
  const opacityByIdRef = useRef(new Map<string, number>());
  const applyingViewRef = useRef(false);
  const pauseTimerRef = useRef<number | null>(null);
  const lastFrontierSigRef = useRef("");
  const lastSurpriseSigRef = useRef("");
  const vectorsRef = useRef(vectors);
  vectorsRef.current = vectors;
  inspectWakeRef.current = inspectWake;
  hotIdsRef.current = hotIds;

  const restoreWake = useCallback(() => {
    const api = apiRef.current;
    if (!api || !opacityByIdRef.current.size) return;
    const restored = unsysCanvasRestoreFrontierWakeView(liveOf(api), opacityByIdRef.current);
    applyingViewRef.current = true;
    commitScene(api, { elements: restored }, { applyingRemote: applyingRemoteRef });
    queueMicrotask(() => {
      applyingViewRef.current = false;
    });
    opacityByIdRef.current = new Map();
  }, [apiRef, applyingRemoteRef]);

  const applyWake = useCallback(
    (elements: readonly UnsysCanvasElement[], hot: readonly string[]) => {
      const api = apiRef.current;
      if (!api || inspectWakeRef.current) return;
      const set = new Set(hot);
      unsysCanvasCaptureFrontierOpacities(elements, opacityByIdRef.current);
      if (!unsysCanvasFrontierWakeNeedsApply(elements, set) && hot.length) {
        /* still apply when opacities drifted */
      }
      const next = unsysCanvasApplyFrontierWakeView(elements, set);
      applyingViewRef.current = true;
      commitScene(api, { elements: next }, { applyingRemote: applyingRemoteRef });
      queueMicrotask(() => {
        applyingViewRef.current = false;
      });
    },
    [apiRef, applyingRemoteRef],
  );

  useEffect(() => {
    if (mode !== "frontier") {
      restoreWake();
      setVectors([]);
      if (pauseTimerRef.current) window.clearTimeout(pauseTimerRef.current);
      return;
    }
    const api = apiRef.current;
    const elements = liveOf(api);
    const hot = hotIdsRef.current.length ? hotIdsRef.current : unsysCanvasFrontierHotIds(elements);
    setHotIds(hot);
    if (!inspectWake) applyWake(elements, hot);
    else restoreWake();
  }, [applyWake, apiRef, inspectWake, mode, restoreWake]);

  const stripForPersist = useCallback(
    (elements: readonly UnsysCanvasElement[]): UnsysCanvasElement[] => {
      if (mode !== "frontier" || inspectWakeRef.current || !opacityByIdRef.current.size) {
        return elements as UnsysCanvasElement[];
      }
      return unsysCanvasRestoreFrontierWakeView(elements, opacityByIdRef.current);
    },
    [mode],
  );

  const noteSceneChange = useCallback(
    (previous: UnsysCanvasScene | null | undefined, next: UnsysCanvasScene) => {
      const prevEls = previous?.elements ?? [];
      const nextEls = next.elements ?? [];
      if (mode === "frontier") {
        if (applyingViewRef.current) return;
        const hot = unsysCanvasFrontierAdvanceHot(prevEls, nextEls, hotIdsRef.current);
        hotIdsRef.current = hot;
        setHotIds(hot);
        if (vectorsRef.current.length) setVectors([]);
        if (!inspectWakeRef.current) applyWake(nextEls, hot);
      }
      if (mode === "frontier" || mode === "surprise-margin") {
        if (pauseTimerRef.current) window.clearTimeout(pauseTimerRef.current);
      }
    },
    [applyWake, mode],
  );

  const projectAhead = useCallback(async () => {
    const api = apiRef.current;
    const scene = sceneDataRef.current;
    if (!api || !scene || frontierBusy) return;
    const elements = liveOf(api);
    const hot = hotIdsRef.current.length ? hotIdsRef.current : unsysCanvasFrontierHotIds(elements);
    const prior = unsysCanvasCompressFrontierPrior(elements, hot);
    const selected = elements.filter((el) => hot.includes(el.id));
    setFrontierBusy(true);
    try {
      const reply = await runAsk(onAskRef.current, {
        prompt: prior.prior,
        selectedElements: selected,
        scene,
        kind: "frontier-project" as UnsysCanvasAskKind,
      });
      if (!reply) return;
      const parsed = parseUnsysCanvasFrontierVectors(reply.raw || reply.text);
      const next: UnsysCanvasFrontierVector[] = parsed.map((item, index) => {
        const origin = unsysCanvasFrontierAheadOrigin(elements, hot, index);
        return {
          id: `frontier-vector-${Date.now()}-${index}`,
          text: item.text,
          kind: item.kind,
          x: origin.x,
          y: origin.y,
        };
      });
      setVectors(next);
      setVectorTick((value) => value + 1);
    } finally {
      setFrontierBusy(false);
    }
  }, [apiRef, frontierBusy, onAskRef, sceneDataRef]);

  const pullVector = useCallback(
    (id: string) => {
      const vector = vectorsRef.current.find((item) => item.id === id);
      if (!vector) return;
      stampNote(apiRef.current, applyingRemoteRef, vector.text, { x: vector.x, y: vector.y }, {
        [UNSYS_CANVAS_FRONTIER_CUSTOM_DATA_KEY]: vector.kind,
      });
      setVectors((list) => list.filter((item) => item.id !== id));
    },
    [apiRef, applyingRemoteRef],
  );

  const scheduleFrontierPulse = useCallback(() => {
    if (mode !== "frontier") return;
    if (pauseTimerRef.current) window.clearTimeout(pauseTimerRef.current);
    const sig = hotIdsRef.current.join(",");
    pauseTimerRef.current = window.setTimeout(() => {
      if (sig && sig !== lastFrontierSigRef.current) {
        lastFrontierSigRef.current = sig;
        void projectAhead();
      }
    }, UNSYS_CANVAS_FRONTIER_PAUSE_MS);
  }, [mode, projectAhead]);

  const runNumeric = useCallback(async () => {
    const api = apiRef.current;
    const scene = sceneDataRef.current;
    const selected = [...(api?.getAppState?.()?.selectedElementIds
      ? liveOf(api).filter((el) => api.getAppState()?.selectedElementIds?.[el.id])
      : [])];
    const selectedText = selected
      .map((el) => String(el.originalText || el.text || "").trim())
      .filter(Boolean)
      .join("\n");
    const seed = hunch.trim() || selectedText;
    if (!seed) return;
    const local = unsysCanvasTranslateProbePrompt(seed);
    if (local) {
      setSpec(local);
      setExpression(local.expression);
      setSliders(local.sliders);
      return;
    }
    if (!scene) return;
    setProbeBusy(true);
    try {
      const reply = await runAsk(onAskRef.current, {
        prompt: seed,
        selectedElements: selected,
        scene,
        kind: "probe-translate" as UnsysCanvasAskKind,
      });
      const parsed = parseUnsysCanvasProbeSpec(reply?.raw || reply?.text);
      if (parsed) {
        setSpec(parsed);
        setExpression(parsed.expression);
        setSliders(parsed.sliders);
      }
    } finally {
      setProbeBusy(false);
    }
  }, [apiRef, hunch, onAskRef, sceneDataRef]);

  const runConsequence = useCallback(async () => {
    const api = apiRef.current;
    const scene = sceneDataRef.current;
    if (!scene) return;
    const selected = liveOf(api).filter((el) => api?.getAppState()?.selectedElementIds?.[el.id]);
    const seed =
      hunch.trim() ||
      selected
        .map((el) => String(el.originalText || el.text || "").trim())
        .filter(Boolean)
        .join("\n");
    if (!seed) return;
    setProbeBusy(true);
    try {
      const reply = await runAsk(onAskRef.current, {
        prompt: seed,
        selectedElements: selected,
        scene,
        kind: "probe-consequence" as UnsysCanvasAskKind,
      });
      const text = String(reply?.text || "").trim();
      setConsequence(text.slice(0, 360));
    } finally {
      setProbeBusy(false);
    }
  }, [apiRef, hunch, onAskRef, sceneDataRef]);

  const stampObservation = useCallback(() => {
    const api = apiRef.current;
    const params = unsysCanvasProbeParams(sliders);
    const evaluated = expression.trim()
      ? unsysCanvasEvalProbeExpression(expression, params)
      : null;
    const lines = [
      spec?.label || "Observation",
      expression ? `$${expression}$` : "",
      evaluated?.ok ? `value ${unsysCanvasFormatProbeValue(evaluated.value)}` : "",
      consequence || "",
    ].filter(Boolean);
    const appState = api?.getAppState() ?? {};
    const zoom = unsysCanvasZoomValue(appState);
    const origin = {
      x: (-(Number(appState.scrollX) || 0) + 48 / zoom) || 80,
      y: (-(Number(appState.scrollY) || 0) + 48 / zoom) || 80,
    };
    const selected = liveOf(api).filter((el) => api?.getAppState()?.selectedElementIds?.[el.id]);
    const last = selected[selected.length - 1];
    stampNote(
      api,
      applyingRemoteRef,
      lines.join("\n"),
      last ? { x: last.x + (last.width || 120) + 28, y: last.y } : origin,
    );
  }, [apiRef, applyingRemoteRef, consequence, expression, sliders, spec?.label]);

  const refreshSurprise = useCallback(async () => {
    const api = apiRef.current;
    const scene = sceneDataRef.current;
    if (!scene || surpriseBusy) return;
    const elements = liveOf(api);
    const hot = unsysCanvasFrontierHotIds(elements);
    const prior = unsysCanvasCompressFrontierPrior(elements, hot);
    setSurpriseBusy(true);
    try {
      const reply = await runAsk(onAskRef.current, {
        prompt: prior.prior,
        selectedElements: elements.filter((el) => hot.includes(el.id)),
        scene,
        kind: "surprise-margin" as UnsysCanvasAskKind,
      });
      if (!reply) return;
      setSignals(parseUnsysCanvasSurpriseSignals(reply.raw || reply.text));
    } finally {
      setSurpriseBusy(false);
    }
  }, [apiRef, onAskRef, sceneDataRef, surpriseBusy]);

  const scheduleSurprisePulse = useCallback(() => {
    if (mode !== "surprise-margin") return;
    if (pauseTimerRef.current) window.clearTimeout(pauseTimerRef.current);
    const sig = (sceneDataRef.current?.elements ?? [])
      .filter((el) => el && !el.isDeleted)
      .map((el) => `${el.id}:${el.version}`)
      .join("|");
    pauseTimerRef.current = window.setTimeout(() => {
      if (sig && sig !== lastSurpriseSigRef.current) {
        lastSurpriseSigRef.current = sig;
        void refreshSurprise();
      }
    }, UNSYS_CANVAS_SURPRISE_PAUSE_MS);
  }, [mode, refreshSurprise, sceneDataRef]);

  const pullSignal = useCallback(
    (kind: UnsysCanvasSurpriseSignal["kind"]) => {
      const signal = signals.find((item) => item.kind === kind);
      if (!signal) return;
      const api = apiRef.current;
      const appState = api?.getAppState() ?? {};
      const width = Number(appState.width) || 800;
      const zoom = unsysCanvasZoomValue(appState);
      const origin = {
        x: (width - 220) / zoom - (Number(appState.scrollX) || 0),
        y: 80 / zoom - (Number(appState.scrollY) || 0),
      };
      stampNote(api, applyingRemoteRef, `${signal.label}\n${signal.text}`, origin);
    },
    [apiRef, applyingRemoteRef, signals],
  );

  const vectorScreens: FrontierVectorScreen[] = vectors.map((vector) => {
    const api = apiRef.current;
    const appState = api?.getAppState() ?? {};
    const screen = unsysCanvasSceneToViewport({ x: vector.x, y: vector.y }, appState);
    return { ...vector, left: screen.x, top: screen.y };
  });
  void vectorTick;

  const onSliderChange = useCallback((name: string, value: number) => {
    setSliders((list) => list.map((item) => (item.name === name ? { ...item, value } : item)));
  }, []);

  return {
    inspectWake,
    setInspectWake,
    frontierBusy,
    projectAhead,
    pullVector,
    vectorScreens,
    scheduleFrontierPulse,
    stripForPersist,
    noteSceneChange,
    applyingViewRef,
    hunch,
    setHunch,
    spec,
    expression,
    setExpression,
    sliders,
    onSliderChange,
    runNumeric,
    runConsequence,
    stampObservation,
    consequence,
    probeBusy,
    signals,
    surpriseBusy,
    refreshSurprise,
    pullSignal,
    scheduleSurprisePulse,
  };
}
