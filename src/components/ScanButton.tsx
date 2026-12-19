"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ScanLine, X } from "lucide-react";
import { acceptScan, appendCode, cameraError, cameraSupport, cleanCode, initialScan, searchHref, type ScanState } from "@/lib/scan";

type Props = {
  /** append = tambah ke textarea (terus memindai); fill = isi satu kolom lalu tutup; search = buka pencarian */
  mode: "append" | "fill" | "search";
  /** id elemen textarea/input tujuan (append, fill) */
  target?: string;
  label?: string;
  iconOnly?: boolean;
  className?: string;
};

type Ctl = { stop: () => void };

function setValue(el: HTMLInputElement | HTMLTextAreaElement, v: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function beep() {
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext; if (!AC) return;
    const c = new AC(); const o = c.createOscillator(); const g = c.createGain();
    o.frequency.value = 1100; g.gain.value = 0.08; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.09);
    o.onended = () => { c.close().catch(() => {}); };
  } catch { /* bunyi opsional */ }
  try { navigator.vibrate?.(40); } catch { /* opsional */ }
}

export default function ScanButton({ mode, target, label = "Scan kamera", iconOnly, className }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "starting" | "live">("idle");
  const [seen, setSeen] = useState<string[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const ctlRef = useRef<Ctl | null>(null);
  const stateRef = useRef<ScanState>(initialScan);
  const openRef = useRef(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  const stop = useCallback(() => {
    try { ctlRef.current?.stop(); } catch { /* sudah berhenti */ }
    ctlRef.current = null;
    const v = videoRef.current;
    const s = v?.srcObject as MediaStream | null | undefined;
    s?.getTracks().forEach((t) => t.stop());
    if (v) v.srcObject = null;
  }, []);

  const close = useCallback(() => { openRef.current = false; stop(); setOpen(false); setStatus("idle"); btnRef.current?.focus(); }, [stop]);

  const onCode = useCallback((raw: string) => {
    const code = cleanCode(raw); if (!code) return;
    const r = acceptScan(stateRef.current, code, Date.now()); stateRef.current = r.state; if (!r.accept) return;
    if (mode === "search") { beep(); close(); router.push(searchHref(code)); return; }
    const el = target ? (document.getElementById(target) as HTMLInputElement | HTMLTextAreaElement | null) : null;
    if (!el) { setMsg("Kolom tujuan tidak ditemukan."); return; }
    if (mode === "fill") { setValue(el, code); beep(); close(); return; }
    const a = appendCode(el.value, code);
    if (a.added) { setValue(el, a.text); beep(); setSeen((x) => [code, ...x].slice(0, 5)); setMsg(null); }
    else setMsg(`${code} sudah ada di daftar.`);
  }, [mode, target, router, close]);

  async function start() {
    stateRef.current = initialScan; setSeen([]); setMsg(null);
    const bad = cameraSupport({ isSecureContext: window.isSecureContext, hasGetUserMedia: !!navigator.mediaDevices?.getUserMedia });
    openRef.current = true; setOpen(true);
    if (bad) { setMsg(bad); return; }
    setStatus("starting");
    try {
      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
      const hints = new Map<number, unknown>([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.QR_CODE]], [DecodeHintType.TRY_HARDER, true]]);
      const reader = new BrowserMultiFormatReader(hints as any, { delayBetweenScanAttempts: 120 });
      await new Promise((r) => setTimeout(r)); // tunggu <video> ter-render
      const v = videoRef.current;
      if (!openRef.current || !v) return;
      const ctl = await reader.decodeFromConstraints({ audio: false, video: { facingMode: { ideal: "environment" } } }, v, (res) => { if (res) onCode(res.getText()); });
      if (!openRef.current) { ctl.stop(); return; }
      ctlRef.current = ctl; setStatus("live");
    } catch (e: any) { stop(); setStatus("idle"); setMsg(cameraError(e?.name)); }
  }

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [open, close]);
  useEffect(() => () => { openRef.current = false; stop(); }, [stop]);

  return (<>
    <button ref={btnRef} type="button" onClick={start} aria-label={label} title={label}
      className={className ?? (iconOnly ? "w-[42px] h-[42px] rounded-full bg-white border border-slate-200/70 flex items-center justify-center hover:bg-slate-100 shrink-0" : "btn-ghost")}>
      <ScanLine className="w-4 h-4" />{!iconOnly && label}
    </button>
    {open && (
      <div className="fixed inset-0 z-[100] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Scan barcode dengan kamera">
        <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between"><h2 className="font-extrabold">Scan barcode</h2>
            <button type="button" onClick={close} aria-label="Tutup" className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center"><X className="w-4 h-4" /></button></div>
          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-black">
            <video ref={videoRef} muted playsInline autoPlay className="w-full h-full object-cover" />
            {status === "live" && <div aria-hidden className="absolute inset-x-6 top-1/2 h-0.5 bg-rose-500/80" />}
            {status === "starting" && <div className="absolute inset-0 flex items-center justify-center text-white text-sm font-semibold">Membuka kamera...</div>}
          </div>
          <p className="text-[11px] text-brand-muted">{mode === "append" ? "Arahkan ke barcode. Tiap nomor baru langsung masuk daftar; kamera tetap menyala sampai Anda tekan Selesai." : "Arahkan kamera ke barcode atau QR."}</p>
          {msg && <p role="alert" className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{msg}</p>}
          {mode === "append" && seen.length > 0 && <ul aria-live="polite" className="text-xs font-mono space-y-0.5">{seen.map((c, i) => <li key={c + i} className={i === 0 ? "font-bold" : "text-brand-muted"}>+ {c}</li>)}</ul>}
          <button type="button" onClick={close} className="btn-navy w-full">Selesai</button>
        </div>
      </div>)}
  </>);
}
