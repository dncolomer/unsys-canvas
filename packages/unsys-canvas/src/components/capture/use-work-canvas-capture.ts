"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createCaptureStore } from "@/lib/capture/store";
import { createIndexedDbKvAdapter } from "@/lib/capture/idb";
import { UnsysCanvasCaptureRecorder } from "@/lib/capture/recorder";
import type { UnsysCanvasCaptureProps } from "@/lib/capture/capture-config";
import type { UnsysCanvasEvent } from "@/lib/events";
import { unsysCanvasProblemAsSeen } from "@/lib/capture/board-text";

function defaultStore() {
  return createCaptureStore(createIndexedDbKvAdapter());
}

export function useWorkCanvasCapture(input: {
  capture?: UnsysCanvasCaptureProps | null;
  scene?: unknown;
}) {
  const capture = input.capture ?? null;
  const recorderRef = useRef<UnsysCanvasCaptureRecorder | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const sceneRef = useRef(input.scene);
  sceneRef.current = input.scene;

  if (capture && !recorderRef.current) {
    recorderRef.current = new UnsysCanvasCaptureRecorder({
      store: capture.store ?? defaultStore(),
      modelId: capture.modelId ?? "",
    });
  }
  const recorder = recorderRef.current;
  if (recorder && capture?.modelId) recorder.modelId = capture.modelId;

  useEffect(() => {
    if (!recorder) return;
    const enabled = Boolean(capture?.enabled);
    if (enabled && !recorder.enabled) {
      void recorder.start({
        label: capture?.label,
        schema: capture?.schema
          ? { ...capture.schema, extraFields: capture.schema.extraFields ?? {} }
          : { mode: "none", extraFields: {} },
        scene: sceneRef.current,
        problemAsSeen: unsysCanvasProblemAsSeen(sceneRef.current),
      });
    } else if (!enabled && recorder.enabled) {
      void recorder.end();
    }
  }, [capture?.enabled, capture?.label, capture?.schema, recorder]);

  useEffect(() => {
    const current = recorder;
    return () => {
      void current?.end();
    };
  }, [recorder]);

  const ingest = useCallback(
    (events: UnsysCanvasEvent[]) => {
      if (!events.length || !recorder?.enabled) return;
      void recorder.append(events);
    },
    [recorder],
  );

  const toggleLog = useCallback(() => {
    setLogOpen((open) => !open);
  }, []);

  return {
    logOpen,
    setLogOpen,
    toggleLog,
    recorder,
    ingest,
    onOpenSettings: capture?.onOpenSettings,
  };
}
