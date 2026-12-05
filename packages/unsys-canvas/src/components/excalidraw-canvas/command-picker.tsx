"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CommandMark } from "@/components/excalidraw-canvas/command-plate";
import {
  UNSYS_CANVAS_COMMAND_PICKER_LABEL,
  fuzzyFilterUnsysCanvasCommands,
  unsysCanvasCommandShortcutLabel,
  type UnsysCanvasCommandDef,
  type UnsysCanvasCommandId,
  type UnsysCanvasHostCommand,
} from "@/lib/work-canvas/work-canvas-commands";

export function UnsysCanvasCommandPicker({
  open,
  left,
  top,
  query,
  extras = [],
  onQueryChange,
  onRun,
  onClose,
}: {
  open: boolean;
  left: number;
  top: number;
  query: string;
  extras?: readonly UnsysCanvasHostCommand[];
  onQueryChange: (value: string) => void;
  onRun: (id: UnsysCanvasCommandId) => void;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState(0);
  const matches = useMemo(
    () => fuzzyFilterUnsysCanvasCommands(query, null, extras),
    [extras, query],
  );
  useEffect(() => {
    setActive(0);
  }, [query, open]);
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [open]);
  if (!open) return null;
  const runAt = (index: number) => {
    const command = matches[index];
    if (!command) return;
    onRun(command.id);
  };
  return (
    <div
      data-unsys-canvas-command-picker
      role="dialog"
      aria-label={UNSYS_CANVAS_COMMAND_PICKER_LABEL}
      className="pointer-events-auto absolute z-[70] w-[16.5rem] border border-white bg-black text-white shadow-[0_12px_40px_rgba(0,0,0,0.55)]"
      style={{ left, top }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <input
        ref={inputRef}
        data-unsys-canvas-command-picker-input
        value={query}
        onChange={(event) => onQueryChange(event.target.value.replace(/^\//, ""))}
        placeholder="Filter commands"
        aria-label={UNSYS_CANVAS_COMMAND_PICKER_LABEL}
        className="w-full border-b border-white/30 bg-black px-2 py-1.5 font-mono text-[12px] text-white outline-none placeholder:text-white/35"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose();
            return;
          }
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((prev) => Math.min(matches.length - 1, prev + 1));
            return;
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((prev) => Math.max(0, prev - 1));
            return;
          }
          if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            runAt(active);
          }
        }}
      />
      <ul data-unsys-canvas-command-picker-list className="max-h-56 overflow-y-auto py-1">
        {matches.length ? (
          matches.map((command, index) => (
            <PickerRow
              key={command.id}
              command={command}
              active={index === active}
              onRun={() => onRun(command.id)}
            />
          ))
        ) : (
          <li className="px-2 py-2 font-mono text-[11px] text-white/45">No matching commands</li>
        )}
      </ul>
    </div>
  );
}

function PickerRow({
  command,
  active,
  onRun,
}: {
  command: UnsysCanvasCommandDef;
  active: boolean;
  onRun: () => void;
}) {
  const shortcut = unsysCanvasCommandShortcutLabel(command.shortcut);
  return (
    <li>
      <button
        type="button"
        data-unsys-canvas-command-picker-row={command.id}
        data-active={active ? "true" : "false"}
        onClick={onRun}
        className={`flex w-full items-center gap-2 px-2 py-1.5 text-left font-mono text-[11px] ${
          active ? "bg-white text-neutral-950" : "text-white hover:bg-white/10"
        }`}
      >
        <CommandMark id={command.id} label={command.label} className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{command.label}</span>
        {shortcut ? <kbd className="shrink-0 text-[10px] opacity-55">{shortcut}</kbd> : null}
      </button>
    </li>
  );
}

export function UnsysCanvasCommandPickerAffordance({
  visible,
  left,
  top,
  onOpen,
}: {
  visible: boolean;
  left: number;
  top: number;
  onOpen: () => void;
}) {
  if (!visible) return null;
  return (
    <button
      type="button"
      data-unsys-canvas-command-picker-affordance
      aria-label={UNSYS_CANVAS_COMMAND_PICKER_LABEL}
      title={UNSYS_CANVAS_COMMAND_PICKER_LABEL}
      className="pointer-events-auto absolute z-[60] flex h-6 w-6 items-center justify-center border border-white/50 bg-black font-mono text-[11px] text-white hover:border-white"
      style={{ left, top }}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onOpen}
    >
      /
    </button>
  );
}
