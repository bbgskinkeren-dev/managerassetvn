"use client";
import { useActionState } from "react";
import { runImport, type ImportResult } from "./actions";

export default function ImportForm({ kind }: { kind: string }) {
  const [r, act, pending] = useActionState(runImport, null as ImportResult);
  return (
    <form action={act} className="space-y-4">
      <input type="hidden" name="kind" value={kind} />
      <input type="file" name="file" accept=".csv,text/csv" required className="input !h-auto py-2" />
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
