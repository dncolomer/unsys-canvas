"use client";

import { useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import {
  sessionHarnessExploreLine,
  sessionHarnessHereLine,
} from "@/lib/session-harness";
import { stripLearnerFacingWrappers } from "@/lib/session-format-wrapper";
import type { CanvasBranchModel } from "@/lib/session-branch-model";
import {
  unsysCanvasCommandDraft,
  UNSYS_CANVAS_ASK_SELECTION_PROMPT,
  unsysCanvasAddedElementIds,
  applyUnsysCanvasCommandErrorNotice,
  formatUnsysCanvasCommandError,
  formatUnsysCanvasUnparseableReply,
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
  unsysCanvasViewportCenter,
  UNSYS_CANVAS_AUTO_LAYOUT_APP_STATE_KEY,
  type UnsysCanvasAskKind,
  type UnsysCanvasCommandId,
  type UnsysCanvasHostCommand,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
  type UnsysCanvasSkeleton,
} from "@/lib/work-canvas/work-canvas";
import {
  placeUnsysCanvasPromptAnswer,
  placeUnsysCanvasPromptQuestion,
  unsysCanvasPromptPlacement,
} from "@/lib/work-canvas/work-canvas-prompt";
import type { UnsysCanvasEventCollector, UnsysCanvasEvent } from "@/lib/work-canvas/work-canvas-idle";
import { isUnsysCanvasCaptureLogSlash } from "@/lib/capture/shortcut";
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
  extraCommands?: readonly UnsysCanvasHostCommand[];
  onFocusLatest?: () => void;
  onCaptureLogCommand?: () => void;
  resolveSelection?: (live: UnsysCanvasElement[]) => UnsysCanvasElement[];
  onSpatialCommand?: (id: string, rest: string) => boolean;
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
    extraCommands = [],
    onFocusLatest,
    onCaptureLogCommand,
    resolveSelection,
    onSpatialCommand,
  } = input;
  const resolveSelectionRef = useRef(resolveSelection);
  resolveSelectionRef.current = resolveSelection;
  const onSpatialCommandRef = useRef(onSpatialCommand);
  onSpatialCommandRef.current = onSpatialCommand;
  const onFocusLatestRef = useRef(onFocusLatest);
  onFocusLatestRef.current = onFocusLatest;
  const extraCommandsRef = useRef(extraCommands);
  extraCommandsRef.current = extraCommands;
  const handleQuickActionRef = useRef<
    (id: UnsysCanvasCommandId, selected?: UnsysCanvasElement[], extraPrompt?: string) => void
  >(() => {});
  const toggleAutoLayoutRef = useRef<() => void>(() => {});
  const askSeqRef = useRef(0);
  const applyChainRef = useRef(Promise.resolve());
  const promptTurnRef = useRef<
    Record<string, { questionHostId: string | null; selectedIds: string[]; keepQuestion: boolean }>
  >({});
  const emitCanvasEventsRef = useRef(emitCanvasEvents);
  emitCanvasEventsRef.current = emitCanvasEvents;

  const selectedCanvasElements = useCallback((): UnsysCanvasElement[] => {
    const api = apiRef.current;
    const appState = api?.getAppState() ?? {};
    const selectedIds = appState.selectedElementIds ?? {};
    const live = (api?.getSceneElements() ?? []).filter(
      (el) => el?.id && selectedIds[el.id] && !el.isDeleted,
    );
    return resolveSelectionRef.current ? resolveSelectionRef.current(live) : live;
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
      fromPromptBox?: boolean;
      keepQuestion?: boolean;
    }) => {
      const ask = onAskRef.current;
      const api = apiRef.current;
      const prompt = askInput.prompt.trim();
      if (!ask || !api || !prompt) return false;
      const turnId = `ask-${Date.now()}-${++askSeqRef.current}`;
      const liveAppState = api.getAppState() ?? {};
      const viewportCenter = unsysCanvasViewportCenter(liveAppState);
      let liveElements = [...(api.getSceneElements() ?? [])];
      let questionHostId: string | null = null;
      if (askInput.fromPromptBox && askInput.keepQuestion) {
        const placedQuestion = placeUnsysCanvasPromptQuestion({
          scene: liveWorkCanvasScene(api),
          text: prompt,
          selectedElements: askInput.selectedElements,
          viewportCenter,
          turnId,
        });
        if (placedQuestion.host) {
          questionHostId = placedQuestion.host.id;
          commitScene(
            api,
            {
              elements: placedQuestion.scene.elements,
              ...(placedQuestion.scene.files ? { files: placedQuestion.scene.files } : {}),
            },
            { applyingRemote: applyingRemoteRef },
          );
          canvasEventCollectorRef.current.syncWithoutEmit({
            elements: placedQuestion.scene.elements,
            appState: api.getAppState() ?? {},
            files: api.getFiles() ?? {},
          });
          liveElements = [...placedQuestion.scene.elements];
        }
      }
      if (askInput.fromPromptBox) {
        promptTurnRef.current[turnId] = {
          questionHostId,
          selectedIds: askInput.selectedElements.map((el) => el.id).filter(Boolean),
          keepQuestion: Boolean(askInput.keepQuestion),
        };
      }
      const overlay = unsysCanvasThinkingOverlayStyle();
      const near = questionHostId
        ? liveElements.filter((el) => el.id === questionHostId)
        : askInput.selectedElements.length
          ? askInput.selectedElements
          : [];
      const origin = askInput.fromPromptBox
        ? unsysCanvasPromptPlacement({
            selection: near,
            box: overlay,
            obstacles: liveElements,
            viewportCenter,
          })
        : unsysCanvasEmptyNearbyOriginWithReserved({
            elements: liveElements,
            reserved: reservedThinkingOrigins(),
            near: askInput.selectedElements.length ? askInput.selectedElements : liveElements,
            box: overlay,
          });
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
        const promptTurn = promptTurnRef.current[turnId];
        let next: UnsysCanvasScene;
        if (promptTurn) {
          const answer = stripLearnerFacingWrappers(String(payload.text || "")).trim();
          const questionHost = promptTurn.questionHostId
            ? live.elements.find((el) => el.id === promptTurn.questionHostId && !el.isDeleted)
            : null;
          const selected = askInput.selectedElements.filter((el) =>
            live.elements.some((liveEl) => liveEl.id === el.id && !liveEl.isDeleted),
          );
          if (!answer) {
            next = applyUnsysCanvasCommandErrorNotice({
              live,
              message: formatUnsysCanvasUnparseableReply(askInput.kind ?? "ask"),
              fallbackOrigin: placeAt,
              reserved: reservedThinkingOrigins(turnId),
            });
          } else {
            next = placeUnsysCanvasPromptAnswer({
              scene: live,
              text: answer,
              selectedElements: selected,
              bindFrom: questionHost ? [questionHost] : selected,
              viewportCenter: unsysCanvasViewportCenter(api.getAppState() ?? live.appState),
              turnId,
            }).scene;
          }
          delete promptTurnRef.current[turnId];
        } else {
          next = applyUnsysCanvasAskReply({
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
        }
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
    (action: UnsysCanvasCommandId, selectedOverride?: UnsysCanvasElement[], extraPrompt?: string) => {
      const api = apiRef.current;
      let selected = selectedOverride?.length ? selectedOverride : selectedCanvasElements();
      if (!api) {
        return;
      }
      if (action === "focus-latest") {
        onFocusLatestRef.current?.();
        return;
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
        const steer = String(extraPrompt || "").trim();
        const prompt = steer ? `${outcome.ask.prompt}\n\nSteer: ${steer}` : outcome.ask.prompt;
        emitCommand(action, prompt);
        void runCanvasAsk({
          prompt,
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

  const submitPrompt = useCallback(
    (text: string, opts: { selected: UnsysCanvasElement[]; keepQuestion: boolean }) => {
      const prompt = text.trim();
      if (!prompt) return;
      if (isUnsysCanvasCaptureLogSlash(prompt)) {
        onCaptureLogCommand?.();
        return;
      }
      const draft = unsysCanvasCommandDraft(prompt, extraCommandsRef.current);
      if (draft.slash && draft.exactId) {
        if (onSpatialCommandRef.current?.(draft.exactId, draft.rest)) return;
        if (unsysCanvasCommandNeedsSelection(draft.exactId) && opts.selected.length === 0) {
          return;
        }
        emitCanvasEventsRef.current(
          canvasEventCollectorRef.current.prompt(prompt, { commandId: draft.exactId }),
        );
        handleQuickAction(draft.exactId, opts.selected.length ? opts.selected : undefined, draft.rest);
        return;
      }
      emitCanvasEventsRef.current(
        canvasEventCollectorRef.current.prompt(prompt, { commandId: "ask", keepQuestion: opts.keepQuestion }),
      );
      void runCanvasAsk({
        prompt,
        selectedElements: opts.selected,
        kind: "ask",
        fromPromptBox: true,
        keepQuestion: opts.keepQuestion,
      });
    },
    [canvasEventCollectorRef, handleQuickAction, onCaptureLogCommand, runCanvasAsk],
  );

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
    submitPrompt,
    submitCommand,
  };
}
