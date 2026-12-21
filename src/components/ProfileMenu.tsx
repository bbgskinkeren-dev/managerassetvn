"use client";
import { useEffect, useRef, useState } from "react";
import { Building2, LogOut, Sun, Moon, Monitor } from "lucide-react";
import Link from "next/link";
import { THEMES, THEME_LABEL, type Theme } from "@/lib/theme";

const THEME_ICON = { light: Sun, dark: Moon, system: Monitor } as const;

// Satu tombol bulat (inisial). Klik: kartu berisi email, peran, organisasi, dan tombol Keluar.
export default function ProfileMenu({ email, role, orgName, signOutAction, theme, setThemeAction, canPick }: { canPick: boolean; email: string; role: string; orgName: string; signOutAction: () => void | Promise<void>; theme: Theme; setThemeAction: (fd: FormData) => void | Promise<void> }) {
  const [open, setOpen] = useState(false); const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent | TouchEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", down); document.addEventListener("touchstart", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("touchstart", down); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label={`Profil ${email}`} title={email}
        className="w-[42px] h-[42px] rounded-full bg-brand-navy text-brand-lime font-extrabold text-sm flex items-center justify-center shadow-md hover:scale-105 active:scale-95 transition-transform motion-reduce:transition-none">
        {email[0]?.toUpperCase() ?? "?"}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-[50px] z-50 w-64 bg-white rounded-2xl border border-slate-200/70 shadow-[0_16px_40px_-12px_rgba(17,34,77,0.35)] p-3 space-y-2">
          <div className="px-1"><div className="text-sm font-bold break-all">{email}</div><div className="text-xs text-brand-muted">{role} | {orgName}</div></div>
          <form action={setThemeAction} aria-label="Tema tampilan">
            <div className="label px-1">Tema</div>
            <div className="flex gap-1 p-1 rounded-xl bg-brand-shell">
              {THEMES.map((t) => { const Icon = THEME_ICON[t]; const on = theme === t; return (
                <button key={t} name="theme" value={t} aria-pressed={on} title={THEME_LABEL[t]}
                  className={`flex-1 h-9 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors motion-reduce:transition-none ${on ? "bg-brand-navy text-white shadow-sm" : "hover:bg-slate-200"}`}>
                  <Icon className="w-3.5 h-3.5" />{t === "system" ? "Sistem" : THEME_LABEL[t]}
                </button>); })}
            </div>
          </form>
          {canPick && (
            <Link href="/pilih" role="menuitem" className="w-full h-10 rounded-xl bg-brand-shell hover:bg-slate-200 text-sm font-bold flex items-center justify-center gap-2"><Building2 className="w-4 h-4" /> Perusahaan</Link>
          )}
          <form action={signOutAction}>
            <button role="menuitem" className="w-full h-10 rounded-xl bg-brand-shell hover:bg-slate-200 text-sm font-bold flex items-center justify-center gap-2"><LogOut className="w-4 h-4" /> Keluar</button>
          </form>
        </div>
      )}
    </div>
  );
}
