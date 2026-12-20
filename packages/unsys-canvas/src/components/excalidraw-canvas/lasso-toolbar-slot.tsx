"use client";

import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

const LASSO_ICON = (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M5 8.5c1.2-3.4 5-5.2 8.4-3.6 2.2 1 3.6 3.1 3.6 5.5 0 3.2-2.4 5.6-5.5 5.6-1.4 0-2.6-.4-3.6-1.2" strokeDasharray="2.4 1.8" />
    <path d="M4.5 14.5c.8 2.4 3 4 5.5 4" />
  </svg>
);

export function UnsysLassoToolbarSlot({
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
    let node = host.querySelector("[data-unsys-canvas-toolbar-lasso-slot]") as HTMLElement | null;
    const place = () => {
      const toolbar = host.querySelector(".App-toolbar") as HTMLElement | null;
      if (!toolbar) return;
      if (!node) {
        node = document.createElement("div");
        node.setAttribute("data-unsys-canvas-toolbar-lasso-slot", "");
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
      data-unsys-canvas-toolbar-lasso
      className={`ToolIcon ToolIcon_type_toggle${active ? " ToolIcon--checked" : ""}`}
      title="Lasso select (L)"
      aria-label="Lasso select"
      aria-pressed={active ? "true" : "false"}
      onClick={onToggle}
    >
      <div className="ToolIcon__icon">{LASSO_ICON}</div>
    </button>,
    slot,
  );
}
