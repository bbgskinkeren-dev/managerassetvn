import { CATALOG, cfKey } from "@/lib/gridColumns";
import type { CField } from "@/lib/customFields";
import { saveColumns, resetColumns } from "@/app/(app)/assets/columns";

/** Pilih kolom + urutan (angka) daftar aset. Tanpa JS klien: form biasa. Kolom Nama selalu ada. */
export default function ColumnsPanel({ keys, custom, back }: { keys: string[]; custom: CField[]; back: string }) {
  const all = [...CATALOG.map((c) => ({ key: c.key, label: c.label })), ...custom.map((f) => ({ key: cfKey(f.id), label: `${f.label} (kustom)` }))];
  const pos = new Map(keys.map((k, i) => [k, i + 1]));
  return (
    <details className="card !p-4 mb-4">
      <summary className="cursor-pointer text-sm font-bold">Kolom tabel</summary>
      <form action={saveColumns} className="mt-3 space-y-3">
        <input type="hidden" name="back" value={back} />
        <p className="text-xs text-brand-muted">Centang kolom yang tampil. Isi angka untuk urutan (1 = paling kiri); kosong = ikut urutan bawaan. Hanya berlaku untuk akun Anda di organisasi ini.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1.5">
          {all.map((c) => (
            <div key={c.key} className="flex items-center gap-2 text-sm">
              <input type="checkbox" id={`col_${c.key}`} name={`col_${c.key}`} defaultChecked={pos.has(c.key)} disabled={c.key === "name"} />
              {c.key === "name" && <input type="hidden" name="col_name" value="on" />}
              <label htmlFor={`col_${c.key}`} className="flex-1 truncate">{c.label}</label>
              <input name={`pos_${c.key}`} inputMode="numeric" defaultValue={pos.get(c.key) ?? ""} aria-label={`Urutan ${c.label}`} className="input !w-14 !py-1 text-center" />
            </div>))}
        </div>
        <div className="flex gap-2"><button className="btn-navy">Simpan kolom</button><button formAction={resetColumns} className="btn-ghost">Kembalikan standar</button></div>
      </form>
    </details>
  );
}
