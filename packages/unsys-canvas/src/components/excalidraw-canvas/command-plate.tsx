"use client";

import {
  UNSYS_CANVAS_COMMANDS,
  type UnsysCanvasCommandId,
} from "@/lib/work-canvas/work-canvas-commands";

export const UNSYS_CANVAS_COMMAND_BUTTON_CLASS =
  "pointer-events-auto relative flex h-full flex-col min-w-0 items-center justify-center gap-1 whitespace-normal rounded-none border border-white/45 bg-black px-1.5 pb-1.5 pt-3 text-center font-mono text-[11px] leading-tight text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:border-white hover:bg-neutral-950 disabled:cursor-not-allowed disabled:border-neutral-800 disabled:bg-neutral-950 disabled:text-neutral-600 disabled:opacity-100 disabled:shadow-none disabled:hover:border-neutral-800 disabled:hover:bg-neutral-950 disabled:hover:text-neutral-600";

export const UNSYS_CANVAS_COMMAND_RAIL_CLASS =
  "pointer-events-auto relative flex min-h-9 w-full min-w-0 flex-row items-center justify-start gap-1.5 whitespace-nowrap rounded-none border border-white/45 bg-black px-1.5 py-2 text-left font-mono text-[11px] leading-tight text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:border-white hover:bg-neutral-950 disabled:cursor-not-allowed disabled:border-neutral-800 disabled:bg-neutral-950 disabled:text-neutral-600 disabled:opacity-100 disabled:shadow-none disabled:hover:border-neutral-800 disabled:hover:bg-neutral-950 disabled:hover:text-neutral-600";

/** Sidebar Commands tab: compact row. The topic still takes leftover rail height. */
export const UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS =
  "pointer-events-auto relative flex min-h-9 w-full min-w-0 flex-row items-center justify-start gap-1.5 overflow-hidden whitespace-nowrap rounded-none border border-white/35 bg-black px-1.5 py-1.5 text-left font-mono text-[11px] leading-tight text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] hover:border-white hover:bg-neutral-950 disabled:cursor-not-allowed disabled:border-neutral-800 disabled:bg-neutral-950 disabled:text-neutral-600 disabled:opacity-100 disabled:shadow-none disabled:hover:border-neutral-800 disabled:hover:bg-neutral-950 disabled:hover:text-neutral-600";

/** Commit stays inverted so it reads as the primary command. */
export const UNSYS_CANVAS_COMMAND_SIDEBAR_COMMIT_CLASS =
  "pointer-events-auto relative flex h-full min-h-0 w-full flex-col min-w-0 items-center justify-center gap-0.5 overflow-hidden whitespace-normal rounded-none border border-white bg-white px-1 py-0.5 pt-1.5 text-center font-mono text-[clamp(7px,10cqh,10px)] leading-tight text-neutral-950 shadow-[inset_0_1px_0_rgba(0,0,0,0.12)] hover:bg-neutral-200 disabled:cursor-not-allowed disabled:border-neutral-800 disabled:bg-neutral-950 disabled:text-neutral-600 disabled:opacity-100 disabled:shadow-none disabled:hover:border-neutral-800 disabled:hover:bg-neutral-950 disabled:hover:text-neutral-600 [container-type:size]";

/** Full-width commit bar in the Commands bottom subsection. Twice a command tile. */
export const UNSYS_CANVAS_COMMAND_SIDEBAR_COMMIT_BAR_CLASS =
  "pointer-events-auto relative flex min-h-[3.25rem] w-full min-w-0 flex-row items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-none border border-white bg-white px-2 py-2 text-center font-mono text-[12px] leading-tight text-neutral-950 shadow-[inset_0_1px_0_rgba(0,0,0,0.12)] hover:bg-neutral-200 disabled:cursor-not-allowed disabled:border-neutral-800 disabled:bg-neutral-950 disabled:text-neutral-600 disabled:opacity-100 disabled:shadow-none disabled:hover:border-neutral-800 disabled:hover:bg-neutral-950 disabled:hover:text-neutral-600";

export const UNSYS_CANVAS_COMMAND_SIDEBAR_MARK_CLASS = "h-3.5 w-3.5 shrink-0";

/** Collapsed rail: square icon-only command. */
export const UNSYS_CANVAS_COMMAND_STRIPE_CLASS =
  "pointer-events-auto relative flex h-10 w-10 shrink-0 items-center justify-center rounded-none border border-white/35 bg-black text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] hover:border-white hover:bg-neutral-950 disabled:cursor-not-allowed disabled:border-neutral-800 disabled:bg-neutral-950 disabled:text-neutral-600 disabled:opacity-100 disabled:shadow-none disabled:hover:border-neutral-800 disabled:hover:bg-neutral-950 disabled:hover:text-neutral-600";

export const UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS = "h-4 w-4 shrink-0";

export function unsysCanvasCommandIndex(
  id: string,
  catalog: readonly { id: string }[] = UNSYS_CANVAS_COMMANDS,
): string {
  const at = catalog.findIndex((command) => command.id === id);
  return String(Math.max(0, at) + 1).padStart(2, "0");
}

const ICON_PATHS: Record<string, string> = {
  focus: "M8 2v2.5M8 11.5V14M2 8h2.5M11.5 8H14M8 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z",
  "focus-latest": "M8 2v2.5M8 11.5V14M2 8h2.5M11.5 8H14M8 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z",
  next: "M2 8h9M8 4.5l4.5 3.5L8 11.5M13.5 3.5v9",
  simplify: "M3 4h10M3 8h7M3 12h4",
  breakdown: "M2 6.5h4v3H2zM10 2.5h4v3h-4zM10 10.5h4v3h-4zM6 8h4M10 8V4M10 8v6.5",
  concepts: "M2 2.5h4v3H2zM10 2.5h4v3h-4zM6 10.5h4v3H6zM4 5.5v5M12 5.5v5M8 8.5v2",
  define: "M3 2.5h10v11H3zM5.5 5.5h5M5.5 8h7M5.5 10.5h4",
  answer: "M3 3h10v7H8l-3 3v-3H3z",
  draw: "M10.5 2.5l3 3-8 8H2.5v-3zM9 4l3 3",
  refactor: "M4 3h5v2H6.5A4.5 4.5 0 1 1 3 10M12 13H7v-2h2.5A4.5 4.5 0 1 1 13 6",
  pretty: "M2.5 2.5h11v11H2.5zM5 6h6M5 8.5h6M5 11h4",
  connect: "M2.5 3h4v4h-4zM9.5 9h4v4h-4zM6.5 5.5l3 3",
  picker: "M3 4.5h10M3 8h7M3 11.5h4",
  dictate: "M8 2.5a2 2 0 0 1 2 2V8a2 2 0 1 1-4 0V4.5a2 2 0 0 1 2-2zM5 8.5a3 3 0 0 0 6 0M8 11.5V14",
  pointer: "M4.2 8.2a3.6 3.6 0 1 1 3.6-3.6l5.8 5.8a2.2 2.2 0 0 1-3.1 3.1zM9.4 9.4l2.1 2.1M7 7.2l1.3 1.3M4.8 4.8l1.8 1.8",
  commit: "M3 8h10M10 5l3 3-3 3",
  "rail-expand": "M6 3l5 5-5 5",
  "rail-collapse": "M10 3L5 8l5 5",
  boards: "M2.5 3.5h4.5v4.5H2.5zM9 3.5h4.5v4.5H9zM2.5 10h4.5v3H2.5zM9 10h4.5v3H9z",
  save: "M3 8.5V13h10V8.5M8 2.5v8M5 8l3 3 3-3",
  minimap: "M2.5 3h11v10H2.5zM5 5.5h6v5H5zM8 5.5v5",
  bookmark: "M5 2.5h6v11.5L8 11.5 5 14z",
};

/** Corner ticks, a stencil number, and a lamp. They follow the button color, including the dim disabled state. */
export function CommandPlate({ index }: { index: string }) {
  const tick = "pointer-events-none absolute h-1 w-1 border-current opacity-40";
  return (
    <>
      <span aria-hidden className={`${tick} left-0.5 top-0.5 border-l border-t`} />
      <span aria-hidden className={`${tick} right-0.5 top-0.5 border-r border-t`} />
      <span aria-hidden className={`${tick} bottom-0.5 left-0.5 border-b border-l`} />
      <span aria-hidden className={`${tick} bottom-0.5 right-0.5 border-b border-r`} />
      <span
        aria-hidden
        data-unsys-canvas-command-index={index}
        className="absolute left-1.5 top-0.5 font-mono text-[8px] leading-none tracking-[0.14em] opacity-60"
      >
        {index}
      </span>
      <span aria-hidden className="absolute right-1.5 top-1 h-1 w-1 bg-current" />
    </>
  );
}

export function CommandMark({
  id,
  className = "h-3.5 w-3.5",
}: {
  id:
    | UnsysCanvasCommandId
    | "dictate"
    | "pointer"
    | "commit"
    | "rail-expand"
    | "rail-collapse"
    | "boards"
    | "save"
    | "picker"
    | "minimap"
    | "bookmark";
  label?: string;
  className?: string;
}) {
  const d = ICON_PATHS[id] ?? ICON_PATHS.simplify;
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      data-unsys-canvas-command-mark={id}
      data-command-icon={id}
    >
      <path d={d} />
    </svg>
  );
}


