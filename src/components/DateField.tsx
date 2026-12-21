"use client";
import { useEffect, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { MONTHS, addDays, fmtDMY, monthGrid, parseDMY } from "../lib/dateUi";
import { usePopover } from "./usePopover";

type Props = { name: string; defaultValue?: string | null; required?: boolean; disabled?: boolean; min?: string; max?: string; className?: string };

const todayWib = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

/** Pengganti <input type="date">: ketik dd/mm/yyyy atau pilih dari kalender. Yang terkirim = input hidden berisi ISO. */
export default function DateField({ name, defaultValue, required, disabled, min, max, className = "input" }: Props) {
  const initial = (defaultValue ?? "").slice(0, 10);
  const [iso, setIso] = useState(initial);
  const [draft, setDraft] = useState(fmtDMY(initial));
  const [error, setError] = useState("");
  const [view, setView] = useState(initial || "2000-01-01");
  const [mode, setMode] = useState<"day" | "month" | "year">("day");
  const input = useRef<HTMLInputElement>(null);
  const { open, setOpen, anchor, panel } = usePopover(280);
  const y = +view.slice(0, 4), m = +view.slice(5, 7) - 1;
  const outside = (v: string) => (!!min && v < min) || (!!max && v > max);
  const today = todayWib();

  const set = (v: string) => { setIso(v); setDraft(fmtDMY(v)); setError(""); input.current?.setCustomValidity(""); };
  const type = (t: string) => {
    setDraft(t);
    const v = t.trim() ? parseDMY(t) : "";
    const msg = v === null ? "Format tanggal: dd/mm/yyyy" : v && outside(v) ? `Di luar batas${min ? ` (mulai ${fmtDMY(min)})` : ""}${max ? ` (sampai ${fmtDMY(max)})` : ""}` : "";
    input.current?.setCustomValidity(msg);
    setIso(msg ? "" : v ?? "");
    if (!msg) setError("");
    else if (error) setError(msg);
    if (v && !msg) setView(v);
  };

  useEffect(() => { set(initial); }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const reset = () => setTimeout(() => set(initial));
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = () => { setView(iso || (max && today > max ? max : today)); setMode("day"); setOpen(true); };
  const close = () => { setOpen(false); input.current?.focus(); };
  const choose = (v: string) => { set(v); close(); };
  const shift = (n: number) => {
    const step = mode === "day" ? 1 : mode === "month" ? 12 : 144;
    const d = new Date(Date.UTC(y, m + n * step, 1));
    setView(d.toISOString().slice(0, 10));
  };
  const onGridKey = (e: React.KeyboardEvent) => {
    const n = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    if (!n) return;
    e.preventDefault();
    const next = addDays((e.target as HTMLElement).dataset.iso ?? view, n);
    setView(next);
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(`[data-iso="${next}"]`)?.focus());
  };
  const focusDay = view.slice(0, 7) === iso.slice(0, 7) && iso ? iso : view;
  const y0 = y - (((y % 12) + 12) % 12);

  return (
    <div ref={anchor} className="relative" onKeyDown={(e) => { if (open && e.key === "Escape") { e.preventDefault(); close(); } }}>
      <input type="hidden" name={name} value={iso} disabled={disabled} />
      <input
        ref={input} value={draft} onChange={(e) => type(e.target.value)} onBlur={() => { const v = parseDMY(draft); if (v && !outside(v)) setDraft(fmtDMY(v)); else setError(input.current?.validationMessage && draft ? input.current.validationMessage : ""); }}
        onKeyDown={(e) => { if (e.key === "ArrowDown" && e.altKey) { e.preventDefault(); show(); } }}
        onInvalid={(e) => { e.preventDefault(); setError(draft ? e.currentTarget.validationMessage : "Wajib diisi"); if (e.currentTarget.form?.querySelector(":invalid") === e.currentTarget) e.currentTarget.focus(); }}
        required={required} disabled={disabled} placeholder="dd/mm/yyyy" inputMode="numeric" autoComplete="off" aria-invalid={!!error || undefined}
        className={`${className} !pr-10 ${error ? "dd-bad" : ""}`}
      />
      <button type="button" disabled={disabled} onClick={(e) => { e.preventDefault(); if (open) setOpen(false); else show(); }} aria-label="Buka kalender" aria-expanded={open}
        className="absolute right-1 top-1 grid place-items-center w-8 h-8 rounded-lg text-brand-muted hover:bg-slate-200 disabled:opacity-50">
        <Calendar aria-hidden className="w-4 h-4" />
      </button>
      {error && <span role="alert" className="block text-[11px] font-semibold text-rose-600 mt-1">{error}</span>}
      {open && (
        <div ref={panel} popover="manual" role="dialog" aria-label="Kalender" className="pop !w-[280px]" onClick={(e) => e.preventDefault()}>
          <div className="flex items-center justify-between mb-2">
            <button type="button" aria-label="Sebelumnya" onClick={() => shift(-1)} className="cal-nav"><ChevronLeft className="w-4 h-4" /></button>
            <button type="button" onClick={() => setMode(mode === "day" ? "month" : mode === "month" ? "year" : "day")} className="h-8 px-3 rounded-full text-sm font-extrabold hover:bg-slate-100">
              {mode === "day" ? `${MONTHS[m]} ${y}` : mode === "month" ? y : `${y0} - ${y0 + 11}`}
            </button>
            <button type="button" aria-label="Berikutnya" onClick={() => shift(1)} className="cal-nav"><ChevronRight className="w-4 h-4" /></button>
          </div>
          {mode === "day" ? (
            <div className="grid grid-cols-7 gap-0.5 text-center" onKeyDown={onGridKey}>
              {["Sn", "Sl", "Rb", "Km", "Jm", "Sb", "Mg"].map((d) => <span key={d} className="text-[10px] font-bold text-brand-muted py-1">{d}</span>)}
              {monthGrid(y, m).map((c) => (
                <button key={c.iso} type="button" data-iso={c.iso} tabIndex={c.iso === focusDay ? 0 : -1} disabled={outside(c.iso)} onClick={() => choose(c.iso)}
                  aria-label={fmtDMY(c.iso)} aria-pressed={c.iso === iso} aria-current={c.iso === today ? "date" : undefined}
                  className={`cal-day ${c.inMonth ? "" : "cal-out"}`}>{c.day}</button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1">
              {mode === "month"
                ? MONTHS.map((label, i) => <button key={label} type="button" aria-pressed={i === m} className="cal-cell" onClick={() => { setView(`${view.slice(0, 4)}-${String(i + 1).padStart(2, "0")}-01`); setMode("day"); }}>{label.slice(0, 3)}</button>)
                : Array.from({ length: 12 }, (_, i) => y0 + i).map((n) => <button key={n} type="button" aria-pressed={n === y} className="cal-cell" onClick={() => { setView(`${n}-${view.slice(5, 7)}-01`); setMode("month"); }}>{n}</button>)}
            </div>
          )}
          <div className="flex justify-between border-t border-slate-100 mt-2 pt-2">
            <button type="button" onClick={() => choose("")} className="btn-ghost !h-8">Hapus</button>
            <button type="button" disabled={outside(today)} onClick={() => choose(today)} className="btn-lime !h-8">Hari ini</button>
          </div>
        </div>
      )}
    </div>
  );
}
