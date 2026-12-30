"use client";

import { useCanvasCommandApi } from "@/components/session-view/session-command-bridge";
import {
  UNSYS_CANVAS_AUTO_DICTATION_DENIED,
  UNSYS_CANVAS_AUTO_DICTATION_LABEL,
  UNSYS_CANVAS_AUTO_DICTATION_LISTENING,
  UNSYS_CANVAS_AUTO_DICTATION_UNSUPPORTED,
} from "@/lib/work-canvas/work-canvas-auto-dictation";

/**
 * Optional mic on/off in Settings. Off until the learner presses Dictate
 * or checks this box. Canvas recording does not turn the microphone on.
 */
export function WorkCanvasAutoDictationSettings({ disabled = false }: { disabled?: boolean }) {
  const board = useCanvasCommandApi()?.board;
  if (!board) return null;
  const title = board.autoDictationUnsupported
    ? UNSYS_CANVAS_AUTO_DICTATION_UNSUPPORTED
    : board.autoDictationDenied
      ? UNSYS_CANVAS_AUTO_DICTATION_DENIED
      : UNSYS_CANVAS_AUTO_DICTATION_LABEL;
  return (
    <label
      data-unsys-canvas-auto-dictation
      title={title}
      className="flex min-w-0 cursor-pointer flex-col gap-0.5 font-mono text-[11px] leading-snug"
    >
      <span className="flex min-w-0 items-center gap-2">
        <input
          type="checkbox"
          data-unsys-canvas-auto-dictation-input
          checked={board.autoDictation}
          disabled={disabled || board.autoDictationUnsupported}
          onChange={(event) => {
            if (disabled) return;
            board.setAutoDictation(event.target.checked);
          }}
          className="h-3 w-3 shrink-0 accent-current"
        />
        <span className="min-w-0">{UNSYS_CANVAS_AUTO_DICTATION_LABEL}</span>
        {board.autoDictationListening ? (
          <span data-unsys-canvas-auto-dictation-listening className="ml-auto text-[10px] opacity-55">
            {UNSYS_CANVAS_AUTO_DICTATION_LISTENING}
          </span>
        ) : null}
      </span>
      {board.autoDictationDenied ? (
        <span data-unsys-canvas-auto-dictation-denied className="pl-5 text-[10px] opacity-50">
          {UNSYS_CANVAS_AUTO_DICTATION_DENIED}
        </span>
      ) : null}
      {board.autoDictationUnsupported ? (
        <span className="pl-5 text-[10px] opacity-50">{UNSYS_CANVAS_AUTO_DICTATION_UNSUPPORTED}</span>
      ) : (
        <span className="pl-5 text-[10px] leading-snug opacity-45">
          Off until you press Dictate. Canvas recording does not use the microphone.
          Speech becomes a Voice note, not the selected text.
        </span>
      )}
    </label>
  );
}
