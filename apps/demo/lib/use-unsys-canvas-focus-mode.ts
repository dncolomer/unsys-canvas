"use client";

import { useEffect, useRef, useState } from "react";
import {
  initialUnsysCanvasFocusState,
  nextUnsysCanvasFocusState,
  type UnsysCanvasFocusEvent,
  type UnsysCanvasFocusState,
} from "@/lib/unsys-canvas-focus";

const CHROME_SELECTOR =
  "[data-unsys-canvas-sidebar],[data-unsys-canvas-top-right],[data-unsys-canvas-switcher]";

const BOARD_TEXT_SELECTOR = "textarea.excalidraw-wysiwyg,.excalidraw-textEditorContainer";

/** A press counts as drawing only when it lands on the board canvas itself. */
function pressOutsideBoard(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return true;
  if (target.closest(CHROME_SELECTOR)) return true;
  return !(target instanceof HTMLCanvasElement) && !target.closest(BOARD_TEXT_SELECTOR);
}

/** Typing counts when it goes to the board or its text editor, not to a field in our menus. */
function keyOutsideBoard(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest(CHROME_SELECTOR)) return true;
  if (target.closest(BOARD_TEXT_SELECTOR)) return false;
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

/** True while the learner is drawing or typing and the chrome should fade out. */
export function useUnsysCanvasFocusMode(enabled: boolean): boolean {
  const [focused, setFocused] = useState(false);
  const stateRef = useRef<UnsysCanvasFocusState>(initialUnsysCanvasFocusState());

  useEffect(() => {
    if (!enabled) {
      stateRef.current = nextUnsysCanvasFocusState(stateRef.current, { type: "reveal" });
      setFocused(false);
      return;
    }
    const apply = (event: UnsysCanvasFocusEvent) => {
      stateRef.current = nextUnsysCanvasFocusState(stateRef.current, event);
      setFocused(stateRef.current.focused);
    };
    const onDown = (e: PointerEvent) =>
      apply({ type: "down", t: e.timeStamp, inChrome: pressOutsideBoard(e.target) });
    const onUp = (e: PointerEvent) => apply({ type: "up", t: e.timeStamp });
    const onMove = (e: PointerEvent) =>
      apply({
        type: "move",
        t: e.timeStamp,
        x: e.clientX,
        y: e.clientY,
        width: window.innerWidth,
        height: window.innerHeight,
      });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Shift" || e.key === "Control" || e.key === "Alt" || e.key === "Meta") {
        return;
      }
      if (e.metaKey || e.ctrlKey) return;
      apply({ type: "key", t: e.timeStamp, inChrome: keyOutsideBoard(e.target) });
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [enabled]);

  return enabled && focused;
}
