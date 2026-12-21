"use client";
import Dropdown from "@/components/Dropdown";
import { useEffect, useRef, useState } from "react";
import { PRESETS, presetById, perPage, plan } from "@/lib/labelLayout";

type Opt = { id: string; label: string };
export default function LabelForm({ types, locations, init }: { types: Opt[]; locations: Opt[]; init: { source: string; nums: string; type: string; loc: string } }) {
  const [source, setSource] = useState(init.source);
  const [preset, setPreset] = useState("a4-24");
  const [start, setStart] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [count, setCount] = useState<string | null>(null);
  const prev = useRef<string | null>(null);
  useEffect(() => () => { if (prev.current) URL.revokeObjectURL(prev.current); }, []);

  const p = presetById(preset)!;
  const per = perPage(p);
  const startRC = (() => { const s = Math.min(Math.max(1, start || 1), per) - 1; return `baris ${Math.floor(s / p.cols) + 1}, kolom ${(s % p.cols) + 1}`; })();
  void plan;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const r = await fetch("/labels/pdf", { method: "POST", body: new FormData(e.currentTarget) });
      if (!r.ok) { setErr(await r.text()); return; }
      const blob = await r.blob();
      if (prev.current) URL.revokeObjectURL(prev.current);
      const u = URL.createObjectURL(blob); prev.current = u; setUrl(u); setCount(r.headers.get("X-Label-Count"));
    } catch { setErr("Gagal menghubungi server."); } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[420px_1fr]">
      <form onSubmit={submit} className="card space-y-4">
        <fieldset className="space-y-2">
          <legend className="label">Aset yang dicetak</legend>
          <div className="flex flex-wrap gap-4 text-sm">
            {[["nums", "Nomor aset"], ["type", "Satu tipe"], ["loc", "Satu lokasi"]].map(([v, l]) => (
              <label key={v} className="flex items-center gap-1.5"><input type="radio" name="source" value={v} checked={source === v} onChange={() => setSource(v)} />{l}</label>
            ))}
          </div>
          {source === "nums" && <textarea name="nums" rows={5} defaultValue={init.nums} placeholder={"AST-00001\nAST-00002\n(tempel atau scan, satu per baris)"} className="input font-mono text-xs" />}
          {source === "type" && <Dropdown name="type" defaultValue={init.type} className="input"><option value="">Pilih tipe (termasuk turunannya)</option>{types.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</Dropdown>}
          {source === "loc" && <Dropdown name="loc" defaultValue={init.loc} className="input"><option value="">Pilih lokasi (termasuk turunannya)</option>{locations.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</Dropdown>}
        </fieldset>

        <fieldset>
          <legend className="label">Jenis kode</legend>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-1.5"><input type="radio" name="code" value="bar" defaultChecked />Barcode batang</label>
            <label className="flex items-center gap-1.5"><input type="radio" name="code" value="qr" />QR code (kotak)</label>
          </div>
        </fieldset>

        <label className="block"><span className="label">Kertas label A4</span>
          <Dropdown name="preset" value={preset} onChange={(e) => { setPreset(e.target.value); setStart(1); }} className="input">{PRESETS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Dropdown>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">Mulai dari posisi</span><input name="start" type="number" min={1} max={per} value={start} onChange={(e) => setStart(Number(e.target.value))} className="input" />
            <span className="block text-[11px] text-brand-muted mt-1">1-{per}: {startRC}. Untuk lembar yang sudah terpakai sebagian.</span></label>
          <label className="block"><span className="label">Salinan per aset</span><input name="copies" type="number" min={1} max={50} defaultValue={1} className="input" /></label>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-1.5"><input type="checkbox" name="show_name" defaultChecked />Nama aset</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" name="show_org" />Nama organisasi</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" name="border" />Garis kotak</label>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Kalibrasi posisi (mm)</summary>
          <div className="grid grid-cols-2 gap-3 mt-2">
            <label className="block"><span className="label">Geser kanan (+) / kiri (-)</span><input name="dx" type="number" step="0.1" defaultValue={0} className="input" /></label>
            <label className="block"><span className="label">Geser bawah (+) / atas (-)</span><input name="dy" type="number" step="0.1" defaultValue={0} className="input" /></label>
          </div>
          <p className="text-[11px] text-brand-muted mt-2">Cetak dulu di kertas HVS dengan "Garis kotak" aktif, tumpuk ke lembar stiker lalu arahkan ke cahaya. Kalau meleset, geser di sini.</p>
        </details>
        <button disabled={busy} className="btn-navy w-full">{busy ? "Membuat PDF..." : "Buat PDF label"}</button>
        {err && <p role="alert" className="text-sm font-semibold text-rose-700">{err}</p>}
        <p className="text-[11px] text-brand-muted">Saat mencetak, pilih ukuran kertas A4 dan skala 100% (jangan "Fit to page"), margin tidak ada/default.</p>
      </form>

      <div className="card !p-3 min-h-[420px]">
        {url ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">{count} label siap.</span>
              <a href={url} target="_blank" rel="noreferrer" className="btn-ghost">Buka / cetak</a>
              <a href={url} download="label-aset.pdf" className="btn-ghost">Unduh PDF</a>
            </div>
            <iframe src={url} title="Pratinjau label" className="w-full h-[70vh] rounded-xl border border-slate-200 hidden md:block" />
            <p className="md:hidden text-xs text-brand-muted">Pratinjau tidak tampil di layar kecil. Pakai Buka / cetak atau Unduh.</p>
          </div>
        ) : <div className="text-center text-sm text-brand-muted py-20">Pratinjau PDF tampil di sini.</div>}
      </div>
    </div>
  );
}
