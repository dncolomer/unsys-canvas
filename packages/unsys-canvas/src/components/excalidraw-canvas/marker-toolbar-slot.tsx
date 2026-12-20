"use client";

import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { UNSYS_CANVAS_MARKER_LABEL, UNSYS_CANVAS_MARKER_SHORTCUT } from "@/lib/work-canvas/work-canvas-marker";

const MARKER_ICON = (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M5 16.5l9.2-9.2a2.2 2.2 0 0 1 3.1 3.1L8.1 19.6H5v-3.1z" />
    <path d="M13.2 8.6l2.6 2.6" />
    <path d="M4.5 20.5h15" strokeOpacity="0.45" />
  </svg>
);

export function UnsysMarkerToolbarSlot({
  hostRef,
  active,
  onToggle,
}: {
  hostRef: { current: HTMLElement | null };
  active: boolean;
  onToggle: () => void;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let node = host.querySelector("[data-unsys-canvas-toolbar-marker-slot]") as HTMLElement | null;
    const place = () => {
      const toolbar = host.querySelector(".App-toolbar") as HTMLElement | null;
      if (!toolbar) return;
      if (!node) {
        node = document.createElement("div");
        node.setAttribute("data-unsys-canvas-toolbar-marker-slot", "");
        node.style.display = "contents";
      }
      const divider = toolbar.querySelector(".App-toolbar__divider");
      if (divider && node.nextSibling !== divider && node.parentElement !== toolbar) {
        toolbar.insertBefore(node, divider);
      } else if (!node.parentElement) {
        toolbar.appendChild(node);
      }
      setSlot((prev) => (prev === node ? prev : node));
    };
    place();
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        place();
      });
    };
    let observed: Node | null = null;
    const observer = new MutationObserver(() => {
      schedule();
      attach();
    });
    const attach = () => {
      const toolbar = host.querySelector(".App-toolbar");
      const target: Node = toolbar ?? host;
      if (observed === target) return;
      observer.disconnect();
      observed = target;
      observer.observe(target, {
        childList: true,
        subtree: target === host,
      });
    };
    attach();
    return () => {
      observer.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
      node?.remove();
    };
  }, [hostRef]);

  if (!slot) return null;
  return createPortal(
    <button
      type="button"
      data-unsys-canvas-toolbar-marker
      className={`ToolIcon ToolIcon_type_toggle${active ? " ToolIcon--checked" : ""}`}
      title={`${UNSYS_CANVAS_MARKER_LABEL} (${UNSYS_CANVAS_MARKER_SHORTCUT})`}
      aria-label={UNSYS_CANVAS_MARKER_LABEL}
      aria-pressed={active ? "true" : "false"}
      onClick={onToggle}
    >
      <div className="ToolIcon__icon">{MARKER_ICON}</div>
    </button>,
    slot,
  );
}
