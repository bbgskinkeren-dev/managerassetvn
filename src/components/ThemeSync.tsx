"use client";
import { useEffect } from "react";
import { isDarkNow, type Theme } from "@/lib/theme";

// Menerapkan kelas `theme-dark` pada #theme-root. Mode "system" mengikuti perangkat, termasuk saat berubah.
export default function ThemeSync({ mode }: { mode: Theme }) {
  useEffect(() => {
    const el = document.getElementById("theme-root"); if (!el) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => el.classList.toggle("theme-dark", isDarkNow(mode, mq.matches));
    apply();
    if (mode !== "system") return;
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [mode]);
  return null;
}
