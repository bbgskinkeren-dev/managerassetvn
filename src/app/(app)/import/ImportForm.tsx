"use client";
import Dropdown from "@/components/Dropdown";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { runImport, saveImportTemplate, type ImportResult } from "./actions";
import { parseCsv } from "@/lib/csv";
import { SPECS, autoMap, hkey, type Kind, type Mapping } from "@/lib/import";

export type Tpl = { id: string; name: string; mapping: Mapping };
type Peek = { headers: string[]; sample: string[] };

const PEEK_BYTES = 64 * 1024;

/** Baca judul kolom + satu baris contoh dari awal file. Dipotong di baris penuh terakhir (aman untuk UTF-8). Dekode sama dengan server. */
async function peek(f: File): Promise<Peek | null> {
  const buf = new Uint8Array(await f.slice(0, PEEK_BYTES).arrayBuffer());
  let end = buf.length;
  if (f.size > PEEK_BYTES) { end = buf.lastIndexOf(10); if (end <= 0) return null; }
  const part = buf.subarray(0, end);
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(part); } catch { text = new TextDecoder("windows-1252").decode(part); }
  const rows = parseCsv(text);
  const headers = (rows[0] ?? []).map((h) => h.replace(/^\uFEFF/, "").trim());
  if (!headers.some(Boolean)) return null;
  const sample = (rows.slice(1).find((r) => r.some((x) => x.trim())) ?? []).map((x) => x.trim());
  return { headers, sample };
}

/** Terapkan template ke judul file: pakai tulisan judul yang ada di file (tak peka huruf besar). Judul yang hilang dilaporkan. */
function applyTemplate(kind: Kind, t: Tpl, headers: string[]): { mapping: Mapping; missing: string[] } {
  const mapping: Mapping = {}; const missing: string[] = [];
  const known = new Set(SPECS[kind].cols.map((c) => c.field));
  for (const [field, h] of Object.entries(t.mapping)) {
    if (!known.has(field)) continue; // field usang di template lama: dibuang, bukan dikirim ke server
    const hit = headers.find((x) => x && hkey(x) === hkey(h));
    if (hit) mapping[field] = hit; else missing.push(h);
  }
  return { mapping, missing };
}

export default function ImportForm({ kind, templates }: { kind: Kind; templates: Tpl[] }) {
  const [r, act, pending] = useActionState(runImport, null as ImportResult);
  const router = useRouter();
  const [saving, startSave] = useTransition();
  const [pk, setPk] = useState<Peek | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [tplId, setTplId] = useState("");
  const [missing, setMissing] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [peekErr, setPeekErr] = useState<string | null>(null);
  const cols = SPECS[kind].cols;

  const pick = (p: Peek, id: string) => {
    const t = templates.find((x) => x.id === id);
    if (t) { const a = applyTemplate(kind, t, p.headers); setMapping(a.mapping); setMissing(a.missing); setName(t.name); }
    else { setMapping(autoMap(kind, p.headers)); setMissing([]); }
  };

  const onFile = async (f: File | undefined) => {
    setNote(null); setPeekErr(null);
    if (!f) { setPk(null); setMapping({}); return; }
    const p = await peek(f).catch(() => null);
    if (!p) { setPk(null); setMapping({}); setPeekErr("Judul kolom tidak terbaca. Periksa file (baris pertama harus judul kolom)."); return; }
    setPk(p); pick(p, tplId);
  };
  const onTpl = (id: string) => { setTplId(id); setNote(null); if (pk) pick(pk, id); else { const t = templates.find((x) => x.id === id); setName(t?.name ?? ""); } };
  const setField = (field: string, v: string) => { setMapping((m) => { const n = { ...m }; if (v) n[field] = v; else delete n[field]; return n; }); setNote(null); };
  const save = () => startSave(async () => {
    const res = await saveImportTemplate(kind, name, JSON.stringify(mapping));
    if (res.ok) { setNote({ ok: true, text: res.msg }); router.refresh(); } else setNote({ ok: false, text: res.error });
  });
  const uniqHeaders = pk ? [...new Set(pk.headers.filter(Boolean))] : [];

  return (
    <form action={act} className="space-y-4">
      <input type="hidden" name="kind" value={kind} />
      {pk && <input type="hidden" name="mapping" value={JSON.stringify(mapping)} />}
      <input type="file" name="file" accept=".csv,text/csv" required className="input !h-auto py-2" onChange={(e) => onFile(e.target.files?.[0])} />
      {peekErr && <p className="text-xs font-semibold text-rose-700">{peekErr}</p>}

      <label className="block">
        <span className="label">Template pemetaan</span>
        <Dropdown value={tplId} onChange={(e) => onTpl(e.target.value)} className="input">
          <option value="">Otomatis (cocokkan judul kolom dengan nama field)</option>
          {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Dropdown>
      </label>
      {missing.length > 0 && <p className="text-xs font-semibold text-amber-700">Judul dari template tidak ada di file ini: {missing.join(", ")}. Pilih kolom lain di bawah atau biarkan tidak diimpor.</p>}

      {pk && (
        <details open className="rounded-2xl border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-extrabold">Pemetaan kolom ({Object.keys(mapping).length} dari {cols.length} field)</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {cols.map((c) => {
              const v = mapping[c.field] ?? "";
              const i = v ? pk.headers.indexOf(v) : -1;
              return (
                <label key={c.field} className="block text-xs">
                  <span className="font-bold">{c.label}{c.req && <span className="text-rose-700"> *</span>}</span>
                  <Dropdown value={v} onChange={(e) => setField(c.field, e.target.value)} className="input mt-1">
                    <option value="">(tidak diimpor)</option>
                    {uniqHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
                  </Dropdown>
                  {i >= 0 && pk.sample[i] && <span className="text-[11px] text-brand-muted">Contoh: {pk.sample[i].slice(0, 40)}</span>}
                </label>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
            <label className="block text-xs">
              <span className="font-bold">Simpan pemetaan ini sebagai template</span>
              <input value={name} onChange={(e) => { setName(e.target.value); setNote(null); }} maxLength={60} placeholder="Nama template" className="input mt-1" />
            </label>
            <button type="button" onClick={save} disabled={saving || !name.trim()} className="btn-ghost">{saving ? "Menyimpan..." : "Simpan template"}</button>
            <span className="text-[11px] text-brand-muted">Nama sama = isi diganti.</span>
          </div>
          {note && <p role="status" className={`mt-2 text-xs font-semibold ${note.ok ? "text-emerald-700" : "text-rose-700"}`}>{note.text}</p>}
        </details>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button name="mode" value="check" disabled={pending} className="btn-ghost">{pending ? "Memproses..." : "Periksa dulu"}</button>
        <button name="mode" value="import" disabled={pending} className="btn-navy">Impor sekarang</button>
        <span className="text-[11px] text-brand-muted">Semua-atau-tidak-sama-sekali: kalau ada satu baris salah, tidak ada yang masuk.</span>
      </div>
      {r && (
        <div role="status" className="rounded-2xl border border-slate-200 p-4 text-sm space-y-2">
          {r.fatal ? <p className="font-semibold text-rose-700">{r.fatal}</p> : r.inserted != null ? (
            <p className="font-semibold text-emerald-700">{r.inserted} baris berhasil diimpor.</p>
          ) : (
            <p className="font-semibold">{r.total} baris dibaca: {r.valid} siap, {r.errors.length} salah.{r.errors.length === 0 && r.mode === "check" && " Aman. Klik Impor sekarang."}</p>
          )}
          {r.ignored.length > 0 && <p className="text-xs text-brand-muted">Kolom diabaikan: {r.ignored.join(", ")}</p>}
          {r.errors.length > 0 && (
            <ul className="text-xs text-rose-800 space-y-1 max-h-72 overflow-auto">
              {r.errors.slice(0, 200).map((e, i) => <li key={i}>{e.row ? `Baris ${e.row}: ` : ""}{e.msg}</li>)}
              {r.errors.length > 200 && <li>...dan {r.errors.length - 200} lagi</li>}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
