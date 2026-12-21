"use client";
import Dropdown from "@/components/Dropdown";
import DateField from "@/components/DateField";
import { useEffect, useState } from "react";

export type CIn = { id: string; label: string; kind: string; options: string[]; required: boolean; applies: string[]; value: string };

/** Input field kustom. Mengikuti dropdown "Tipe aset" di form yang sama; field tak berlaku disembunyikan + dinonaktifkan (tidak ikut terkirim). */
export default function CustomInputs({ fields, initialType }: { fields: CIn[]; initialType: string | null }) {
  const [type, setType] = useState<string | null>(initialType);
  useEffect(() => {
    const sel = document.querySelector<HTMLSelectElement>('select[name="asset_type_id"]');
    if (!sel) return;
    const on = () => setType(sel.value || null);
    on(); sel.addEventListener("change", on);
    return () => sel.removeEventListener("change", on);
  }, []);
  if (!fields.length) return null;
  const any = fields.some((f) => type && f.applies.includes(type));
  return (
    <div className={any ? "border-t border-slate-100 pt-3 mt-1" : "hidden"}>
      <h3 className="text-sm font-bold mb-2">Data kustom</h3>
      <div className="grid sm:grid-cols-2 gap-3">
        {fields.map((f) => {
          const on = !!type && f.applies.includes(type);
          const name = `cf_${f.id}`;
          return (
            <label key={f.id} className={on ? "block" : "hidden"}>
              <span className="label">{f.label}{f.required && " *"}</span>
              {f.kind === "list" ? (
                <Dropdown name={name} defaultValue={f.value} disabled={!on} required={f.required && on} className="input">
                  <option value="">-</option>
                  {!!f.value && !f.options.includes(f.value) && <option value={f.value}>{f.value} (tidak ada di daftar)</option>}
                  {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </Dropdown>
              ) : f.kind === "yesno" ? (
                <Dropdown name={name} defaultValue={f.value} disabled={!on} required={f.required && on} className="input"><option value="">-</option><option value="ya">Ya</option><option value="tidak">Tidak</option></Dropdown>
              ) : f.kind === "date" ? (
                <DateField name={name} defaultValue={f.value} disabled={!on} required={f.required && on} />
              ) : (
                <input name={name} defaultValue={f.value} disabled={!on} required={f.required && on} inputMode={f.kind === "number" ? "decimal" : undefined} maxLength={500} className="input" />
              )}
            </label>
          );
        })}
      </div>
    </div>
  );
}
