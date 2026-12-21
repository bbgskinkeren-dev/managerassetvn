"use client";
import { useEffect } from "react";

/** Scroll mouse di atas kolom angka yang fokus tidak mengubah nilainya. */
export default function NoWheelNumber() {
  useEffect(() => {
    const h = (e: WheelEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement && t.type === "number" && document.activeElement === t) t.blur();
    };
    document.addEventListener("wheel", h, { passive: true });
    return () => document.removeEventListener("wheel", h);
  }, []);
  return null;
}
