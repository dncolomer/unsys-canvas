"use client";

export function CanvasCollabToast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      data-unsys-canvas-collab-toast
      className="pointer-events-none absolute right-3 top-14 z-30 border border-white/40 bg-black px-3 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
      role="status"
    >
      {message}
    </div>
  );
}

/** Position of the default Invite button: pinned to the board's top-right corner. */
export const CANVAS_INVITE_FLOATING_CLASS = "absolute right-3 top-3 z-30";

/** What the host receives to build its own top-right menu around Invite. */
export type UnsysCanvasTopRightContext = {
  /** Copies a live-board link, asking for a display name the first time. */
  invite: () => void;
  /** False when no collaboration adapter is configured. */
  canInvite: boolean;
  /** The `inviteHint` prop, for a disabled Invite control. */
  inviteHint: string | null;
};

export function CanvasInviteButton({
  disabled,
  hint,
  onClick,
  floating = true,
  className,
}: {
  disabled?: boolean;
  hint?: string | null;
  onClick: () => void;
  /** Pin to the board's top-right corner. Pass `false` when a host menu places it. */
  floating?: boolean;
  /** Extra classes, for example to restyle the button inside a host menu. */
  className?: string;
}) {
  return (
    <button
      type="button"
      data-unsys-canvas-invite
      aria-label="Invite"
      title={disabled ? hint || "Invite needs a collaboration relay." : "Copy a live board link"}
      disabled={disabled}
      onClick={onClick}
      className={`${floating ? `${CANVAS_INVITE_FLOATING_CLASS} ` : ""}border border-white/45 bg-black px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:border-white hover:bg-neutral-950 disabled:cursor-not-allowed disabled:border-neutral-800 disabled:text-neutral-500${className ? ` ${className}` : ""}`}
    >
      Invite
    </button>
  );
}

export function CanvasCollabNamePrompt({
  value,
  onChange,
  onSubmit,
  onCancel,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      data-unsys-canvas-collab-name
      className="absolute inset-0 z-40 flex items-start justify-end bg-black/40 p-3"
    >
      <form
        className="w-72 border border-white/40 bg-black p-3 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-white/70">
          Display name
          <input
            data-unsys-canvas-collab-name-input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            autoComplete="nickname"
            className="mt-2 w-full border border-white/30 bg-neutral-950 px-2 py-1.5 font-mono text-[12px] text-white"
          />
        </label>
        <div className="mt-3 flex justify-end gap-2">
          <button
            type="button"
            className="border border-white/30 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-white/70 hover:text-white"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="border border-white bg-white px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-black hover:bg-neutral-200"
          >
            Join
          </button>
        </div>
      </form>
    </div>
  );
}
