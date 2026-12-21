"use client";
import Dropdown from "@/components/Dropdown";
import { useActionState, useState } from "react";
import { EVENTS, EVENT_LABEL } from "@/lib/webhookEvents";
import { createApiKey, createEndpoint, type Made } from "@/app/(app)/settings/api/actions";

function Once({ s, what }: { s: Made; what: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-2xl bg-brand-ice border border-brand-lime px-3 py-3 space-y-2" role="status">
      <p className="text-sm font-semibold">{what} untuk &quot;{s.label}&quot; dibuat. Salin SEKARANG, tidak akan ditampilkan lagi.</p>
      <div className="font-mono text-xs break-all select-all bg-white rounded-xl px-3 py-2">{s.secret}</div>
      <button type="button" className="btn-ghost h-8" onClick={async () => { try { await navigator.clipboard.writeText(s.secret ?? ""); setCopied(true); } catch { /* salin manual */ } }}>{copied ? "Tersalin" : "Salin"}</button>
    </div>
  );
}

export function CreateKeyForm() {
  const [s, act, pending] = useActionState<Made | null, FormData>(createApiKey, null);
  return (
    <form action={act} className="space-y-2 border-t border-slate-100 pt-3">
      <div className="grid sm:grid-cols-[1fr_170px_auto] gap-2 items-end">
        <label className="block"><span className="label">Nama kunci</span><input name="name" required maxLength={60} placeholder="mis. Integrasi ERP" className="input" /></label>
        <label className="block"><span className="label">Berlaku</span><Dropdown name="days" defaultValue="0" className="input"><option value="0">Tanpa batas</option><option value="30">30 hari</option><option value="90">90 hari</option><option value="365">1 tahun</option></Dropdown></label>
        <button className="btn-navy" disabled={pending}>{pending ? "Membuat..." : "Buat kunci"}</button>
      </div>
      {s && !s.ok && <p className="text-sm text-rose-600" role="alert">{s.error}</p>}
      {s?.ok && <Once s={s} what="Kunci API" />}
    </form>
  );
}

export function CreateEndpointForm() {
  const [s, act, pending] = useActionState<Made | null, FormData>(createEndpoint, null);
  return (
    <form action={act} className="space-y-3 border-t border-slate-100 pt-3">
      <div className="grid sm:grid-cols-2 gap-2">
        <label className="block"><span className="label">URL penerima (https)</span><input name="url" type="url" required maxLength={500} placeholder="https://contoh.com/webhook" className="input" /></label>
        <label className="block"><span className="label">Keterangan (opsional)</span><input name="description" maxLength={100} className="input" /></label>
      </div>
      <fieldset><legend className="label">Peristiwa</legend>
        <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1">{EVENTS.map((e) => (
          <label key={e} className="flex items-center gap-2 text-sm"><input type="checkbox" name="events" value={e} defaultChecked /> <span>{EVENT_LABEL[e]} <span className="font-mono text-[11px] text-brand-muted">{e}</span></span></label>))}</div>
      </fieldset>
      <button className="btn-navy" disabled={pending}>{pending ? "Menyimpan..." : "Tambah endpoint"}</button>
      {s && !s.ok && <p className="text-sm text-rose-600" role="alert">{s.error}</p>}
      {s?.ok && <Once s={s} what="Secret penanda tangan" />}
    </form>
  );
}
