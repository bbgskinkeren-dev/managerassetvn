"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, Upload, Trash2 } from "lucide-react";
import { shrink } from "@/lib/shrink";
import { MAX_BYTES } from "@/lib/attach";

/** Foto barang untuk form aset baru: jepret dari kamera atau pilih file. Dikirim sebagai field "photo". */
export default function PhotoField() {
  const out = useRef<HTMLInputElement>(null), pick = useRef<HTMLInputElement>(null), video = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState<string | null>(null), [cam, setCam] = useState<MediaStream | null>(null), [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (cam && video.current) video.current.srcObject = cam;
    return () => cam?.getTracks().forEach((t) => t.stop());
  }, [cam]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  function clear() { if (out.current) out.current.value = ""; if (pick.current) pick.current.value = ""; setUrl(null); }
  async function use(f: File) {
    setMsg(null); clear();
    pick.current?.setCustomValidity("Tunggu, foto sedang diproses.");
    const small = await shrink(f);
    pick.current?.setCustomValidity("");
    if (small.size > MAX_BYTES) { setMsg("Foto terlalu besar (maks 4 MB)."); return; }
    const dt = new DataTransfer(); dt.items.add(small);
    if (out.current) out.current.files = dt.files;
    setUrl(URL.createObjectURL(small));
  }
  async function open() {
    setMsg(null);
    try { setCam(await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1600 } } })); }
    catch { setMsg("Kamera tidak bisa dibuka. Izinkan akses kamera, atau pakai Upload gambar."); }
  }
  function snap() {
    const v = video.current; if (!v?.videoWidth) return;
    const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => { if (b) { setCam(null); void use(new File([b], "foto-aset.jpg", { type: "image/jpeg" })); } }, "image/jpeg", 0.85);
  }

  return (
    <div className="space-y-2">
      <div className="text-sm font-semibold">Foto barang</div>
      <input ref={out} type="file" name="photo" className="hidden" tabIndex={-1} aria-hidden />
      <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" tabIndex={-1} aria-label="Upload gambar"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void use(f); }} />
      {cam ? (<>
        <video ref={video} autoPlay playsInline muted className="w-full max-w-sm rounded-2xl bg-black" />
        <div className="flex gap-2"><button type="button" onClick={snap} className="btn-navy">Jepret</button><button type="button" onClick={() => setCam(null)} className="btn-ghost">Batal</button></div>
      </>) : (<>
        {url && /* eslint-disable-next-line @next/next/no-img-element */ <img src={url} alt="Pratinjau foto barang" className="w-full max-w-sm rounded-2xl border border-slate-200" />}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={open} className="btn-ghost"><Camera className="w-3.5 h-3.5" />Kamera</button>
          <button type="button" onClick={() => pick.current?.click()} className="btn-ghost"><Upload className="w-3.5 h-3.5" />Upload gambar</button>
          {url && <button type="button" onClick={clear} className="btn-ghost"><Trash2 className="w-3.5 h-3.5" />Hapus</button>}
        </div>
      </>)}
      {msg && <p role="alert" className="text-xs font-semibold text-rose-700">{msg}</p>}
    </div>
  );
}
