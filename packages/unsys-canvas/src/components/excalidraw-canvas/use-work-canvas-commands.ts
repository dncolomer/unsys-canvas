"use client";

import { useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import {
  sessionHarnessExploreLine,
  sessionHarnessHereLine,
} from "@/lib/session-harness";
import type { CanvasBranchModel } from "@/lib/session-branch-model";
import {
  unsysCanvasCommandDraft,
  UNSYS_CANVAS_ASK_SELECTION_PROMPT,
  unsysCanvasAddedElementIds,
  applyUnsysCanvasCommandErrorNotice,
  formatUnsysCanvasCommandError,
  unsysCanvasCommandEventInputs,
  unsysCanvasAutoLayoutEnabled,
  unsysCanvasCommandNeedsSelection,
  unsysCanvasEmptyNearbyOriginWithReserved,
  unsysCanvasFiniteOrigin,
  unsysCanvasPlacedHarnessNext,
  unsysCanvasRevealScroll,
  unsysCanvasThinkingOverlayStyle,
  applyUnsysCanvasAskReply,
  expandUnsysCanvasCommandSelection,
  layoutUnsysCanvasBoard,
  mergeUnsysCanvasTurnOntoLiveWorkCanvas,
  runUnsysCanvasCommand,
  UNSYS_CANVAS_AUTO_LAYOUT_APP_STATE_KEY,
  type UnsysCanvasAskKind,
  type UnsysCanvasCommandId,
  type UnsysCanvasHostCommand,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
  type UnsysCanvasSkeleton,
} from "@/lib/work-canvas/work-canvas";
import { syncUnsysDictatedTextOnWorkCanvas } from "@/lib/work-canvas/work-canvas-dictate";
import type { UnsysCanvasEventCollector, UnsysCanvasEvent } from "@/lib/work-canvas/work-canvas-idle";
import type { CanvasPolicyInference } from "@/lib/session-policy-infer";
import type { MarkMode } from "@/lib/session-marks";
import {
  commitScene,
  liveWorkCanvasScene,
  type LiveExcalidrawAPI,
} from "@/components/excalidraw-canvas/excalidraw-api";
import type { WorkCanvasThinkingChip } from "@/components/excalidraw-canvas/use-work-canvas-thinking";

export function useWorkCanvasCommands(input: {
  apiRef: MutableRefObject<LiveExcalidrawAPI | null>;
  applyingRemoteRef: MutableRefObject<boolean>;
  canvasEventCollectorRef: MutableRefObject<UnsysCanvasEventCollector>;
  emitCanvasEvents: (events: UnsysCanvasEvent[]) => void;
  onAskRef: MutableRefObject<
    | ((input: {
        prompt: string;
        selectedElements: UnsysCanvasElement[];
        scene: UnsysCanvasScene;
        kind?: UnsysCanvasAskKind;
      }) => Promise<{
        text: string;
        elements?: UnsysCanvasSkeleton[] | null;
        origin?: { x?: number; y?: number } | null;
        raw?: string | null;
      }>)
    | undefined
  >;
  thinkingChipsRef: MutableRefObject<WorkCanvasThinkingChip[]>;
  reservedThinkingOrigins: (exceptTurnId?: string) => { x: number; y: number }[];
  projectThinkingChip: (
    turnId: string,
    origin: { x: number; y: number },
    appState: ReturnType<LiveExcalidrawAPI["getAppState"]>,
  ) => WorkCanvasThinkingChip;
  upsertThinkingChip: (chip: WorkCanvasThinkingChip) => void;
  removeThinkingChip: (turnId: string) => void;
  markModeRef: MutableRefObject<MarkMode | undefined>;
  harnessSuggestionRef: MutableRefObject<string | null>;
  harnessInferencesRef: MutableRefObject<readonly CanvasPolicyInference[]>;
  sessionBranchRef: MutableRefObject<CanvasBranchModel | null>;
  commandText: string;
  setCommandText: Dispatch<SetStateAction<string>>;
  setAutoLayoutEnabled: Dispatch<SetStateAction<boolean>>;
  setAskInFlight: Dispatch<SetStateAction<number>>;
  askInFlightRef: MutableRefObject<number>;
  getLiveTranscript?: () => string;
  onDictateActive?: (active: boolean) => void;
  extraCommands?: readonly UnsysCanvasHostCommand[];
}) {
  const {
    apiRef,
    applyingRemoteRef,
    canvasEventCollectorRef,
    emitCanvasEvents,
    onAskRef,
    thinkingChipsRef,
    reservedThinkingOrigins,
    projectThinkingChip,
    upsertThinkingChip,
    removeThinkingChip,
    sessionBranchRef,
    commandText,
    setCommandText,
    setAutoLayoutEnabled,
    setAskInFlight,
    askInFlightRef,
    getLiveTranscript,
    onDictateActive,
    extraCommands = [],
  } = input;
  const extraCommandsRef = useRef(extraCommands);
  extraCommandsRef.current = extraCommands;
  const handleQuickActionRef = useRef<
    (id: UnsysCanvasCommandId, selected?: UnsysCanvasElement[]) => void
  >(() => {});
  const toggleAutoLayoutRef = useRef<() => void>(() => {});
  const askSeqRef = useRef(0);
  const applyChainRef = useRef(Promise.resolve());
  const dictateElementIdRef = useRef<string | null>(null);
  const emitCanvasEventsRef = useRef(emitCanvasEvents);
  emitCanvasEventsRef.current = emitCanvasEvents;
  const getLiveTranscriptRef = useRef(getLiveTranscript);
  getLiveTranscriptRef.current = getLiveTranscript;
  const onDictateActiveRef = useRef(onDictateActive);
  onDictateActiveRef.current = onDictateActive;
  const commitLiveDictateRef = useRef<() => UnsysCanvasElement[]>(() => []);

  const selectedCanvasElements = useCallback((): UnsysCanvasElement[] => {
    const api = apiRef.current;
    const appState = api?.getAppState() ?? {};
    const selectedIds = appState.selectedElementIds ?? {};
    return (api?.getSceneElements() ?? []).filter(
      (el) => el?.id && selectedIds[el.id] && !el.isDeleted,
    );
  }, [apiRef]);

  const enqueueCanvasAskApply = useCallback((task: () => void) => {
    const run = applyChainRef.current.then(task, task);
    applyChainRef.current = run.catch(() => {});
    return run;
  }, []);

  const runCanvasAsk = useCallback(
    async (askInput: {
      prompt: string;
      selectedElements: UnsysCanvasElement[];
      kind?: UnsysCanvasAskKind;
    }) => {
      const ask = onAskRef.current;
      const api = apiRef.current;
      const prompt = askInput.prompt.trim();
      if (!ask || !api || !prompt) return false;
      const turnId = `ask-${Date.now()}-${++askSeqRef.current}`;
      const liveElements = [...(api.getSceneElements() ?? [])];
      const origin = unsysCanvasEmptyNearbyOriginWithReserved({
        elements: liveElements,
        reserved: reservedThinkingOrigins(),
        near: askInput.selectedElements.length ? askInput.selectedElements : liveElements,
        box: unsysCanvasThinkingOverlayStyle(),
      });
      const liveAppState = api.getAppState() ?? {};
      removeThinkingChip("ask");
      upsertThinkingChip(projectThinkingChip(turnId, origin, liveAppState));
      askInFlightRef.current += 1;
      setAskInFlight(askInFlightRef.current);
      const applyReply = (payload: {
        text: string;
        raw?: string | null;
        elements?: UnsysCanvasSkeleton[] | null;
        origin?: { x?: number; y?: number } | null;
      }) => {
        const live = liveWorkCanvasScene(api);
        const liveChip = thinkingChipsRef.current.find((chip) => chip.turnId === turnId);
        const placeAt = liveChip ? { x: liveChip.x, y: liveChip.y } : origin;
        const next = applyUnsysCanvasAskReply({
          kind: askInput.kind,
          live,
          selectedElements: askInput.selectedElements,
          payload: {
            text: payload.text,
            raw: payload.raw,
            elements: payload.elements,
            origin: liveChip ? placeAt : payload.origin,
            turnId,
          },
          fallbackOrigin: placeAt,
          reserved: reservedThinkingOrigins(turnId),
        });
        const addedIds = new Set(unsysCanvasAddedElementIds(live, next));
        const added = next.elements.filter((el) => addedIds.has(el.id) && !el.isDeleted);
        const selectAdded = askInput.kind !== "concepts";
        const selectedElementIds = selectAdded
          ? Object.fromEntries(added.map((el) => [el.id, true]))
          : Object.fromEntries(
              askInput.selectedElements
                .filter((el) => el.id && !el.isDeleted)
                .map((el) => [el.id, true]),
            );
        const reveal = unsysCanvasRevealScroll(added, api.getAppState() ?? live.appState);
        // no-op: viewport reveal tracked via canvas diff
        commitScene(
          api,
          {
            elements: next.elements,
            appState: {
              selectedElementIds,
              ...(reveal ?? {}),
            },
            ...(next.files ? { files: next.files } : {}),
          },
          { applyingRemote: applyingRemoteRef },
        );
        canvasEventCollectorRef.current.syncWithoutEmit({
          elements: next.elements,
          appState: api.getAppState() ?? {},
          files: api.getFiles() ?? {},
        });
        emitCanvasEventsRef.current(
          canvasEventCollectorRef.current.commandComplete(askInput.kind ?? "ask", {
            inputs: unsysCanvasCommandEventInputs({
              commandId: String(askInput.kind || "ask"),
              selectedElements: askInput.selectedElements,
              prompt: askInput.prompt,
            }),
            outputs: {
              ok: true,
              text: payload.text,
              addedElementIds: [...addedIds],
            },
          }),
        );
      };
      try {
        const scene = liveWorkCanvasScene(api);
        // Pretty tidies in code. The model only proofreads wording, so it is
        // skipped when there is no text, and a model failure never blocks the tidy.
        const prettyNeedsModel =
          askInput.kind === "pretty" &&
          expandUnsysCanvasCommandSelection(scene, askInput.selectedElements).some(
            (el) => el.type === "text" && String(el.originalText || el.text || "").trim(),
          );
        let reply: Awaited<ReturnType<typeof ask>> | undefined;
        if (askInput.kind === "pretty" && !prettyNeedsModel) {
          reply = { text: "", raw: "", elements: null, origin: null };
        } else if (askInput.kind === "pretty") {
          try {
            reply = await ask({
              prompt,
              selectedElements: askInput.selectedElements,
              scene,
              kind: askInput.kind,
            });
          } catch (err) {
            console.warn(
              "[ExcalidrawCanvas] Pretty proofreading skipped:",
              err instanceof Error ? err.message : String(err),
            );
            reply = { text: "", raw: "", elements: null, origin: null };
          }
        } else {
          reply = await ask({
            prompt,
            selectedElements: askInput.selectedElements,
            scene,
            kind: askInput.kind,
          });
        }
        await enqueueCanvasAskApply(() => {
          applyReply({
            text: reply?.text || (askInput.kind && askInput.kind !== "ask" ? "" : "No reply"),
            raw: reply?.raw,
            elements: reply?.elements,
            origin: unsysCanvasFiniteOrigin(reply?.origin),
          });
        });
        return true;
      } catch (err) {
        console.error(
          "[ExcalidrawCanvas] Ask XAI failed:",
          err instanceof Error ? err.message : String(err),
        );
        const message = formatUnsysCanvasCommandError(err, { commandId: askInput.kind });
        await enqueueCanvasAskApply(() => {
          const live = liveWorkCanvasScene(api);
          const liveChip = thinkingChipsRef.current.find((chip) => chip.turnId === turnId);
          const placeAt = liveChip ? { x: liveChip.x, y: liveChip.y } : origin;
          const next = applyUnsysCanvasCommandErrorNotice({
            live,
            message,
            fallbackOrigin: placeAt,
            reserved: reservedThinkingOrigins(turnId),
          });
          const addedIds = new Set(unsysCanvasAddedElementIds(live, next));
          const added = next.elements.filter((el) => addedIds.has(el.id) && !el.isDeleted);
          const reveal = unsysCanvasRevealScroll(added, api.getAppState() ?? live.appState);
          commitScene(
            api,
            {
              elements: next.elements,
              appState: {
                selectedElementIds: Object.fromEntries(added.map((el) => [el.id, true])),
                ...(reveal ?? {}),
              },
              ...(next.files ? { files: next.files } : {}),
            },
            { applyingRemote: applyingRemoteRef },
          );
          canvasEventCollectorRef.current.syncWithoutEmit({
            elements: next.elements,
            appState: api.getAppState() ?? {},
            files: api.getFiles() ?? {},
          });
          emitCanvasEventsRef.current(
            canvasEventCollectorRef.current.commandComplete(askInput.kind ?? "ask", {
              inputs: unsysCanvasCommandEventInputs({
                commandId: String(askInput.kind || "ask"),
                selectedElements: askInput.selectedElements,
                prompt: askInput.prompt,
              }),
              outputs: {
                ok: false,
                text: message,
                addedElementIds: [...addedIds],
              },
            }),
          );
        });
        return false;
      } finally {
        removeThinkingChip(turnId);
        askInFlightRef.current = Math.max(0, askInFlightRef.current - 1);
        setAskInFlight(askInFlightRef.current);
      }
    },
    [
      apiRef,
      applyingRemoteRef,
      askInFlightRef,
      canvasEventCollectorRef,
      enqueueCanvasAskApply,
      onAskRef,
      projectThinkingChip,
      removeThinkingChip,
      reservedThinkingOrigins,
      setAskInFlight,
      thinkingChipsRef,
      upsertThinkingChip,
    ],
  );

  const handleQuickAction = useCallback(
    (action: UnsysCanvasCommandId, selectedOverride?: UnsysCanvasElement[]) => {
      const api = apiRef.current;
      let selected = selectedOverride?.length ? selectedOverride : selectedCanvasElements();
      if (!api) {
        return;
      }
      if (action === "draw" && !selectedOverride?.length) {
        const committed = commitLiveDictateRef.current();
        if (committed.length) selected = committed;
      }
      if (action === "ask") {
        if (!selected.length) return;
        emitCanvasEventsRef.current(
          canvasEventCollectorRef.current.command("ask", {
            selectedElements: selected,
            inputs: unsysCanvasCommandEventInputs({
              commandId: "ask",
              selectedElements: selected,
              prompt: UNSYS_CANVAS_ASK_SELECTION_PROMPT,
            }),
            outputs: { askKind: "ask" },
          }),
        );
        void runCanvasAsk({
          prompt: UNSYS_CANVAS_ASK_SELECTION_PROMPT,
          selectedElements: selected,
          kind: "ask",
        });
        return;
      }
      if (unsysCanvasCommandNeedsSelection(action) && !selected.length) {
        return;
      }
      const extra = extraCommandsRef.current.find((command) => command.id === action);
      if (extra?.run) {
        const live = liveWorkCanvasScene(api);
        emitCanvasEventsRef.current(
          canvasEventCollectorRef.current.command(action, {
            extra: true,
            selectedElements: selected,
            inputs: unsysCanvasCommandEventInputs({ commandId: action, selectedElements: selected }),
            outputs: { local: true },
          }),
        );
        void extra.run({ selectedElements: selected, scene: live });
        return;
      }
      const live = liveWorkCanvasScene(api);
      const model = sessionBranchRef.current;
      const placedNext = unsysCanvasPlacedHarnessNext(live);
      const explore = sessionHarnessExploreLine({
        model,
        placedIds: placedNext.ids,
        placedTexts: placedNext.texts,
      });
      const outcome = runUnsysCanvasCommand({
        action,
        scene: live,
        selectedElements: selected,
        focusText: sessionHarnessHereLine(model),
        nextText: explore.text,
        nextSameAsHere: explore.sameAsHere,
        nextHiddenStateId: explore.toId,
      });
      const emitCommand = (commandId: UnsysCanvasCommandId, prompt: string) => {
        const inputs = unsysCanvasCommandEventInputs({
          commandId,
          selectedElements: outcome.selected,
          prompt,
        });
        const powEvents = canvasEventCollectorRef.current.command(commandId, {
          prompt,
          selectedElements: outcome.selected,
          inputs,
          outputs: {
            askKind: outcome.ask?.kind ?? null,
            local: !outcome.ask,
            notice: outcome.notice,
          },
        });
        emitCanvasEventsRef.current(powEvents);
      };
      const applyLocalCanvasEdit = (
        scene: UnsysCanvasScene,
        parts: UnsysCanvasElement[],
        emit: boolean,
      ) => {
        const selectedElementIds = Object.fromEntries(parts.map((part) => [part.id, true]));
        const reveal = unsysCanvasRevealScroll(parts, api.getAppState() ?? {});
        // no-op: viewport reveal tracked via canvas diff
        commitScene(
          api,
          {
            elements: scene.elements,
            appState: {
              selectedElementIds,
              ...(reveal ?? {}),
            },
            ...(scene.files ? { files: scene.files } : {}),
          },
          { applyingRemote: applyingRemoteRef },
        );
        canvasEventCollectorRef.current.syncWithoutEmit({
          elements: scene.elements,
          appState: {
            ...(api.getAppState() ?? {}),
            selectedElementIds,
          },
          files: api.getFiles() ?? {},
        });
        if (emit) emitCommand(action, outcome.prompt);
      };
      if (outcome.changed) {
        applyLocalCanvasEdit(outcome.scene, outcome.parts, !outcome.ask);
      }
      if (outcome.ask) {
        emitCommand(action, outcome.ask.prompt);
        void runCanvasAsk({
          prompt: outcome.ask.prompt,
          selectedElements: outcome.selected,
          kind: outcome.ask.kind,
        });
        return;
      }
      if (outcome.changed) return;
      if (outcome.notice) {
        const notice = mergeUnsysCanvasTurnOntoLiveWorkCanvas(
          live,
          { text: outcome.notice },
          {
            fallbackOrigin: unsysCanvasEmptyNearbyOriginWithReserved({
              elements: live.elements,
              near: outcome.selected.length ? outcome.selected : selected,
            }),
          },
        );
        const addedIds = new Set(unsysCanvasAddedElementIds(live, notice));
        applyLocalCanvasEdit(
          notice,
          notice.elements.filter((el) => addedIds.has(el.id) && !el.isDeleted),
          false,
        );
      }
    },
    [
      apiRef,
      applyingRemoteRef,
      canvasEventCollectorRef,
      extraCommandsRef,
      runCanvasAsk,
      selectedCanvasElements,
      sessionBranchRef,
    ],
  );
  handleQuickActionRef.current = handleQuickAction;

  const toggleAutoLayout = useCallback(() => {
    const api = apiRef.current;
    if (!api) return;
    const live = liveWorkCanvasScene(api);
    const nextEnabled = !unsysCanvasAutoLayoutEnabled(live.appState);
    const laid = nextEnabled ? layoutUnsysCanvasBoard(live) : live;
    commitScene(
      api,
      {
        elements: laid.elements,
        appState: { ...laid.appState, [UNSYS_CANVAS_AUTO_LAYOUT_APP_STATE_KEY]: nextEnabled },
        ...(laid.files ? { files: laid.files } : {}),
      },
      { applyingRemote: applyingRemoteRef },
    );
    setAutoLayoutEnabled(nextEnabled);
    canvasEventCollectorRef.current.syncWithoutEmit({
      elements: laid.elements,
      appState: { ...(api.getAppState() ?? {}), [UNSYS_CANVAS_AUTO_LAYOUT_APP_STATE_KEY]: nextEnabled },
      files: api.getFiles() ?? {},
    });
  }, [apiRef, applyingRemoteRef, canvasEventCollectorRef, setAutoLayoutEnabled]);
  toggleAutoLayoutRef.current = toggleAutoLayout;

  const writeDictatedText = useCallback(
    (text: string, emitPow: boolean): UnsysCanvasElement[] => {
      const api = apiRef.current;
      if (!api) return [];
      const clean = text.trim();
      const live = liveWorkCanvasScene(api, true);
      const previousId = dictateElementIdRef.current;
      const result = syncUnsysDictatedTextOnWorkCanvas(live, clean, previousId, {
        persistEmpty: !emitPow,
      });
      dictateElementIdRef.current = emitPow ? null : result.elementId;
      const selected = result.elementId
        ? result.scene.elements.filter((el) => el.id === result.elementId && !el.isDeleted)
        : [];
      if (!result.changed && !emitPow) return selected;
      const selectedElementIds =
        emitPow && result.elementId ? { [result.elementId]: true } : {};
      if (result.changed || emitPow) {
        commitScene(
          api,
          {
            elements: result.scene.elements,
            appState: { selectedElementIds },
          },
          {
            applyingRemote: applyingRemoteRef,
          },
        );
        canvasEventCollectorRef.current.syncWithoutEmit({
          elements: result.scene.elements,
          appState: api.getAppState() ?? {},
          files: api.getFiles() ?? {},
        });
      }
      if (!emitPow || !clean) return emitPow ? selected : [];
      const powEvents = canvasEventCollectorRef.current.dictate({
        text: clean,
        elementId: result.elementId,
      });
      emitCanvasEventsRef.current(powEvents);
      return selected;
    },
    [apiRef, applyingRemoteRef, canvasEventCollectorRef],
  );
  commitLiveDictateRef.current = () => {
    if (!dictateElementIdRef.current) return [];
    const text = (getLiveTranscriptRef.current?.() ?? "").trim();
    const committed = writeDictatedText(text, true);
    onDictateActiveRef.current?.(false);
    return committed;
  };

  const submitCommand = useCallback(() => {
    const draft = unsysCanvasCommandDraft(commandText);
    if (!draft.slash || !draft.exactId) return;
    if (unsysCanvasCommandNeedsSelection(draft.exactId) && selectedCanvasElements().length === 0) {
      return;
    }
    emitCanvasEventsRef.current(
      canvasEventCollectorRef.current.prompt(commandText, { commandId: draft.exactId }),
    );
    setCommandText("");
    handleQuickAction(draft.exactId);
  }, [commandText, handleQuickAction, selectedCanvasElements, setCommandText]);

  return {
    selectedCanvasElements,
    handleQuickAction,
    handleQuickActionRef,
    toggleAutoLayout,
    toggleAutoLayoutRef,
    writeDictatedText,
    submitCommand,
  };
}
