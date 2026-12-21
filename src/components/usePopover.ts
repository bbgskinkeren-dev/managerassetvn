"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Panel mengambang di top layer (Popover API): lolos dari overflow/transform, tetap di dalam DOM (tema gelap ikut). */
export function usePopover(minWidth = 0) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const a = anchor.current, p = panel.current;
    if (!open || !a || !p) return;
    p.showPopover?.();
    const place = () => {
      const r = a.getBoundingClientRect();
      p.style.minWidth = `${Math.max(r.width, minWidth)}px`;
      const h = p.offsetHeight, w = p.offsetWidth;
      const up = r.bottom + h + 8 > window.innerHeight && r.top > h + 8;
      p.style.top = `${up ? r.top - h - 6 : r.bottom + 6}px`;
      p.style.left = `${Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8))}px`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(p);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { ro.disconnect(); window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  }, [open, minWidth]);

  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => {
      const t = e.target as Node;
      if (!anchor.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("pointerdown", out);
    document.addEventListener("focusin", out);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("focusin", out); };
  }, [open]);

  return { open, setOpen, anchor, panel };
}
