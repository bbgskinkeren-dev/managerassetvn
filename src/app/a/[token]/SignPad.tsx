"use client";
import { useRef, useState } from "react";
import { signBa } from "./actions";

export default function SignPad({ token, history }: { token: string; history: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false), [drawn, setDrawn] = useState(false), [busy, setBusy] = useState(false);
  const [pin, setPin] = useState(""), [msg, setMsg] = useState("");
  const draw = (e: React.PointerEvent<HTMLCanvasElement>, start: boolean) => {
    const c = ref.current!, r = c.getBoundingClientRect(), g = c.getContext("2d")!;
    const x = (e.clientX - r.left) * (c.width / r.width), y = (e.clientY - r.top) * (c.height / r.height);
    if (start) { c.setPointerCapture(e.pointerId); g.lineWidth = 3; g.lineCap = "round"; g.beginPath(); g.moveTo(x, y); }
    else if (c.hasPointerCapture(e.pointerId)) { g.lineTo(x, y); g.stroke(); setDrawn(true); }
  };
  const clear = () => { const c = ref.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setDrawn(false); };
  const save = async () => {
    setBusy(true); setMsg("");
    try { setMsg(await signBa(token, history, pin, ref.current!.toDataURL("image/png"))); } catch { setMsg("Gagal menyimpan, coba lagi."); }
    setBusy(false);
  };
  if (!open) return <button type="button" className="btn-navy mt-2" onClick={() => setOpen(true)}>Tanda tangan</button>;
  return (
    <div className="mt-2 space-y-2">
      <canvas ref={ref} width={600} height={220} className="w-full bg-white border border-slate-300 rounded-xl touch-none" onPointerDown={(e) => draw(e, true)} onPointerMove={(e) => draw(e, false)} />
      <input className="input" inputMode="numeric" maxLength={6} placeholder="PIN 6 digit dari petugas" value={pin} onChange={(e) => setPin(e.target.value)} />
      <div className="flex gap-2"><button type="button" className="btn-navy" disabled={busy || !drawn || pin.length !== 6} onClick={save}>Simpan TTD</button><button type="button" className="btn-ghost" onClick={clear}>Hapus</button></div>
      {msg && <p className="text-sm text-rose-600">{msg}</p>}
    </div>
  );
}
