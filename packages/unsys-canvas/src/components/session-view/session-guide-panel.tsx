"use client";

import { useState } from "react";
import {
  CommandMark,
  UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS,
  UNSYS_CANVAS_COMMAND_SIDEBAR_MARK_CLASS,
  UNSYS_CANVAS_COMMAND_STRIPE_CLASS,
  UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS,
} from "@/components/excalidraw-canvas/command-plate";
import { CanvasCommandCheatsheet } from "@/components/session-view/session-command-cheatsheet";
import { useCanvasCommandApi } from "@/components/session-view/session-command-bridge";
import {
  UNSYS_CANVAS_CHEATSHEET_LABEL,
  unsysCanvasCommandNeedsSelection,
  unsysCanvasCommandShortcutLabel,
  unsysCanvasCommandsFor,
} from "@/lib/work-canvas/work-canvas-commands";
import { useExtraCommands } from "@/components/extra-commands-context";
import { useExtendedCommands } from "@/components/session-view/extended-commands-context";
import { ExtendedCommandsPanel } from "@/components/session-view/extended-commands-panel";
import { UNSYS_CANVAS_COMMANDS_TAB_ID } from "@/lib/extended-commands";
import { WorkCanvasAutoDictationSettings } from "@/components/session-view/work-canvas-auto-dictation-settings";
import { WorkCanvasBoardTools } from "@/components/session-view/work-canvas-board-tools";
import { CANVAS_HELP, SESSION_INSTRUCTIONS, type SessionGuideId } from "@/lib/session-instructions";

const TAB_CLASS =
  "flex min-w-0 items-center justify-center rounded-none px-1 py-1 text-center font-mono text-[10px] font-semibold uppercase tracking-[0.08em]";

type GuideTab = string;

/**
 * Sidebar focus for Learn, Calibrate, and Verification.
 * Learn and Verification run canvas commands from this rail.
 * Calibrate has no canvas, so this panel is Help only.
 * Calibrate and Verification have no Harness tab.
 */
export function CanvasCommandRail({
  guide = "board",
  remainingSeconds: _remainingSeconds = 0,
  inertCommands = false,
  collapsed = false,
  dictateListening = false,
  autoDictationInHelp = true,
}: {
  guide?: SessionGuideId | string;
  remainingSeconds?: number;
  /** Protocol Settings preview: tiles look live, clicks do nothing. */
  inertCommands?: boolean;
  /** Icon-only command stripe. */
  collapsed?: boolean;
  /** Unused. Auto-dictation lives on board text. Kept so hosts can keep passing it. */
  dictateListening?: boolean;
  /** When false, the host Settings panel owns Auto-dictation. */
  autoDictationInHelp?: boolean;
}) {
  void dictateListening;
  const canvasCommands = true;
  const [tab, setTab] = useState<GuideTab>("commands");
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const bridge = useCanvasCommandApi();
  const commandsOpen = tab === "commands";
  const text = SESSION_INSTRUCTIONS[guide] ?? CANVAS_HELP;
  const extras = useExtraCommands();
  const catalog = unsysCanvasCommandsFor(guide, extras);
  const extended = useExtendedCommands();
  const extraTabs = (extended.config?.sidePanel?.tabs ?? []).filter(
    (item) => item.id && item.id !== "help",
  );
  const tabs = [
    { id: UNSYS_CANVAS_COMMANDS_TAB_ID, label: "commands" },
    ...extraTabs.filter((item) => item.id !== UNSYS_CANVAS_COMMANDS_TAB_ID),
    { id: "help", label: "help" },
  ];
  const commandTiles = (
    <div
      className={
        collapsed
          ? "flex flex-col items-center gap-0.5 px-1 pt-0.5"
          : "grid shrink-0 grid-cols-2 gap-0.5 px-1.5 pt-0.5"
      }
    >
      {catalog
        .filter((command) => {
          if (command.id === "clear-marker") {
            return inertCommands || Boolean(bridge?.markerHasStrokes);
          }
          return true;
        })
        .map((command) => {
        const needsSelection = unsysCanvasCommandNeedsSelection(command.id);
        const markerOn = command.id === "marker" && Boolean(bridge?.markerActive);
        const latestOn =
          command.id === "focus-latest" && Boolean(bridge?.focusLatestActive ?? bridge?.board?.focusLatestEnabled);
        const pressed = markerOn || latestOn;
        const ready =
          command.id === "clear-marker"
            ? inertCommands || Boolean(bridge?.markerHasStrokes)
            : inertCommands || (Boolean(bridge) && (!needsSelection || bridge?.selectionActive));
        const shortcut = command.id === "marker" ? "K" : unsysCanvasCommandShortcutLabel(command.shortcut);
        return (
          <button
            key={command.id}
            type="button"
            data-unsys-canvas-command={command.id}
            data-unsys-canvas-command-active={pressed ? "true" : undefined}
            title={`${command.tooltip}${shortcut ? ` ${shortcut}` : ""}`}
            aria-label={command.label}
            aria-pressed={command.id === "marker" || command.id === "focus-latest" ? pressed : undefined}
            disabled={!ready}
            onClick={() => {
              if (inertCommands || !ready || !bridge) return;
              bridge.run(command.id);
            }}
            className={`${collapsed ? UNSYS_CANVAS_COMMAND_STRIPE_CLASS : UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS}${
              pressed ? " border-white bg-neutral-900" : ""
            }`}
          >
            <CommandMark
              id={command.id}
              label={command.label}
              className={collapsed ? UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS : UNSYS_CANVAS_COMMAND_SIDEBAR_MARK_CLASS}
            />
            {collapsed ? null : <span className="min-w-0 truncate">{command.label}</span>}
          </button>
        );
      })}
    </div>
  );
  if (collapsed) {
    return (
      <div data-unsys-canvas-guide={guide} data-unsys-canvas-guide-collapsed="" className="flex min-h-0 flex-col overflow-y-auto bg-black text-white">
        {inertCommands ? (
          <div data-unsys-canvas-commands-inert="" className="absolute inset-0 z-10" aria-hidden />
        ) : null}
        {commandTiles}
        <WorkCanvasBoardTools collapsed inert={inertCommands} />
      </div>
    );
  }
  return (
    <div data-unsys-canvas-guide={guide} className="flex flex-col overflow-hidden bg-black text-white">
      <div data-unsys-canvas-guide-tabs className="flex shrink-0 border-b border-white/30 bg-black">
        <div
          role="tablist"
          className={
            tabs.length === 2
              ? "grid min-w-0 flex-1 grid-cols-2"
              : "flex min-w-0 flex-1 flex-wrap"
          }
        >
          {tabs.map((item) => {
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                data-unsys-canvas-guide-tab={item.id}
                aria-selected={selected}
                onClick={() => {
                  setTab(item.id);
                }}
                className={`${TAB_CLASS} min-w-[50%] flex-1 ${selected ? "bg-white text-black" : "text-white/40 hover:text-white"}`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
      {commandsOpen ? (
        <div data-unsys-canvas-commands className="relative flex min-h-0 flex-col overflow-x-visible overflow-y-auto">
          {inertCommands ? (
            <div data-unsys-canvas-commands-inert="" className="absolute inset-0 z-10" aria-hidden />
          ) : null}
          {commandTiles}
          <WorkCanvasBoardTools inert={inertCommands} />
          <ExtendedCommandsPanel tabId={UNSYS_CANVAS_COMMANDS_TAB_ID} />
        </div>
      ) : tab === "help" ? (
        <div data-unsys-canvas-instructions className="flex max-h-80 flex-col overflow-hidden">
          {autoDictationInHelp ? (
            <div
              data-unsys-canvas-help-settings
              className="shrink-0 border-b border-white/15 px-3 py-2.5"
            >
              <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-white/40">
                Settings
              </div>
              <WorkCanvasAutoDictationSettings disabled={inertCommands} />
            </div>
          ) : null}
          <div className="overflow-y-auto px-3 py-3">
            {text.split("\n\n").map((paragraph) => (
              <p key={paragraph.slice(0, 24)} className="mb-3 font-mono text-[12px] leading-snug text-white/85 last:mb-0">
                {paragraph}
              </p>
            ))}
          </div>
          {canvasCommands ? (
            <div className="shrink-0 border-t border-white/20 px-3 py-2">
              <button
                type="button"
                data-unsys-canvas-command-cheatsheet-open
                onClick={() => setCheatsheetOpen(true)}
                className="w-full border border-white/40 bg-black px-2 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-white hover:border-white hover:bg-neutral-950"
              >
                {UNSYS_CANVAS_CHEATSHEET_LABEL}
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div data-unsys-canvas-extended-tab={tab} className="relative flex flex-col overflow-hidden">
          {inertCommands ? (
            <div data-unsys-canvas-commands-inert="" className="absolute inset-0 z-10" aria-hidden />
          ) : null}
          <ExtendedCommandsPanel tabId={tab} />
        </div>
      )}
      <CanvasCommandCheatsheet
        guide={guide}
        open={cheatsheetOpen}
        onClose={() => setCheatsheetOpen(false)}
      />
    </div>
  );
}
