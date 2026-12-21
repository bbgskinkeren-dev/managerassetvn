import Dropdown from "@/components/Dropdown";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { str } from "@/lib/format";
import { fail, done } from "@/lib/go";
import { loadCustom } from "@/lib/customLoad";
import { KINDS, PER_TYPE_MAX, FieldError, chain, cleanField, type CField, type TypeRef } from "@/lib/customFields";
import { PageHead, Flash, Field, Empty, Pill } from "@/components/ui";

const UUID = /^[0-9a-f-]{36}$/i;
const back = (t: string) => `/master/fields?type=${t}`;
const kindLabel = (k: string) => KINDS.find((x) => x.id === k)?.label ?? k;
function dbErr(e: any): string {
  if (e?.code === "23505") return "Nama field sudah ada di tipe ini.";
  if (e?.code === "23514") return e.message?.includes("maksimal 30") ? `Maksimal ${PER_TYPE_MAX} field per tipe.` : (e.message ?? "Input tidak sah.");
  if (e?.code === "23503") return "Tipe aset tidak ditemukan.";
  return e?.message ?? "Gagal.";
}
async function guard(t: string) { const c = await getCtx(); if (!c.can.write) fail(back(t), "Peran Anda tidak boleh mengubah."); return c; }
const pathOf = (id: string, types: TypeRef[]) => chain(id, types).map((x) => types.find((t) => t.id === x)?.name ?? "?").join(" > ");

async function addField(t: string, fd: FormData) {
  "use server"; const { supabase, org } = await guard(t);
  let v; try { v = cleanField((k) => str(fd, k)); } catch (e) { fail(back(t), e instanceof FieldError ? e.message : "Input tidak valid."); }
  const { error } = await supabase.from("custom_fields").insert({ org_id: org.id, asset_type_id: t, ...v! });
  if (error) fail(back(t), dbErr(error)); revalidatePath("/master/fields"); done(back(t), "Field ditambahkan.");
}
async function saveField(t: string, id: string, kind: string, fd: FormData) {
  "use server"; const { supabase, org } = await guard(t);
  let v; try { v = cleanField((k) => str(fd, k), { kindFixed: kind as any }); } catch (e) { fail(back(t), e instanceof FieldError ? e.message : "Input tidak valid."); }
  const { kind: _k, ...rest } = v!; // jenis tidak boleh berubah (nilai lama jadi tak cocok)
  const { data, error } = await supabase.from("custom_fields").update(rest).eq("org_id", org.id).eq("id", id).select("id");
  if (error) fail(back(t), dbErr(error)); if (!data?.length) fail(back(t), "Tidak ditemukan.");
  revalidatePath("/master/fields"); done(back(t), "Field disimpan.");
}
async function delField(t: string, id: string) {
  "use server"; const { supabase, org } = await guard(t);
  const { error } = await supabase.from("custom_fields").delete().eq("org_id", org.id).eq("id", id);
  if (error) fail(back(t), dbErr(error)); revalidatePath("/master/fields"); done(back(t), "Field dihapus. Nilai lama di aset tidak tampil lagi.");
}

export default async function Fields({ searchParams }: { searchParams: Promise<{ type?: string; err?: string; ok?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, can } = await getCtx();
  const { types, fields } = await loadCustom(s, org.id);
  const sel = sp.type && UUID.test(sp.type) && types.some((t) => t.id === sp.type) ? sp.type : null;
  const sorted = [...types].sort((a, b) => pathOf(a.id, types).localeCompare(pathOf(b.id, types), "id"));
  const own = (id: string): CField[] => fields.filter((f) => f.asset_type_id === id).sort((a, b) => a.sort_value - b.sort_value || a.label.localeCompare(b.label, "id"));
  const inherited = sel ? chain(sel, types).slice(0, -1).flatMap((tid) => own(tid).map((f) => ({ f, from: types.find((t) => t.id === tid)?.name ?? "?" }))) : [];

  const Def = ({ r }: { r?: CField }) => (<>
    <div className="grid sm:grid-cols-3 gap-2">
      <Field label="Nama field"><input name="label" required maxLength={60} defaultValue={r?.label ?? ""} className="input" /></Field>
      <Field label="Jenis" hint={r ? "Tidak bisa diubah." : undefined}>
        {r ? <input value={kindLabel(r.kind)} disabled className="input" /> : <Dropdown name="kind" defaultValue="text" className="input">{KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</Dropdown>}
      </Field>
      <Field label="Urutan"><input name="sort_value" inputMode="numeric" defaultValue={r?.sort_value ?? 0} className="input" /></Field>
    </div>
    {(!r || r.kind === "list") && <Field label="Pilihan (satu per baris, untuk jenis Daftar pilihan)"><textarea name="options" rows={3} defaultValue={r?.options.join("\n") ?? ""} className="input" /></Field>}
    <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="required" defaultChecked={r?.required ?? false} /> Wajib diisi</label>
  </>);

  return (<>
    <PageHead title="Field kustom" sub="Kolom tambahan per tipe aset. Berlaku juga untuk tipe turunannya. Tampil di form dan detail aset." action={<Link href="/master" className="btn-ghost">Master data</Link>} /><Flash sp={sp} />
    {types.length === 0 ? <div className="card"><Empty>Belum ada tipe aset. Buat dulu di Master data.</Empty></div> : (
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="card lg:col-span-4"><h2 className="font-bold mb-2">Tipe aset</h2>
          <ul className="space-y-1 max-h-[480px] overflow-y-auto">{sorted.map((t) => { const n = own(t.id).length; const on = t.id === sel; return (
            <li key={t.id}><Link href={back(t.id)} className={`flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-sm ${on ? "bg-brand-navy text-white" : "bg-brand-shell"}`}><span className="truncate">{pathOf(t.id, types)}</span>{n > 0 && <Pill tone="sky">{n}</Pill>}</Link></li>); })}</ul>
        </section>
        <section className="card lg:col-span-8 space-y-3">
          {!sel ? <Empty>Pilih tipe aset di kiri.</Empty> : (<>
            <h2 className="font-bold">{pathOf(sel, types)}</h2>
            {inherited.length > 0 && (<div><p className="text-xs text-brand-muted mb-1">Diwarisi dari tipe induk (ubah di tipe asalnya):</p>
              <ul className="space-y-1">{inherited.map(({ f, from }) => <li key={f.id} className="text-sm bg-brand-shell rounded-xl px-3 py-1.5 flex justify-between"><span>{f.label}{f.required && " *"}</span><span className="text-brand-muted text-xs">{kindLabel(f.kind)} - {from}</span></li>)}</ul></div>)}
            {can.write && own(sel).length < PER_TYPE_MAX && (<form action={addField.bind(null, sel)} className="space-y-2 border-y border-slate-100 py-3"><h3 className="text-sm font-bold">Tambah field</h3><Def /><button className="btn-navy w-full">Tambah</button></form>)}
            {own(sel).length === 0 ? <Empty>Belum ada field di tipe ini.</Empty> : (<ul className="space-y-2">{own(sel).map((r) => (
              <li key={r.id} className="bg-brand-shell rounded-2xl px-3 py-2"><details>
                <summary className="cursor-pointer flex flex-wrap items-center justify-between gap-2 text-sm font-semibold"><span>{r.label}{r.required && " *"}</span><Pill tone="sky">{kindLabel(r.kind)}</Pill></summary>
                {can.write ? (<div className="mt-2 space-y-2">
                  <form action={saveField.bind(null, sel, r.id, r.kind)} className="space-y-2"><Def r={r} /><button className="btn-navy">Simpan</button></form>
                  <form action={delField.bind(null, sel, r.id)}><button className="btn-danger"><Trash2 className="w-3.5 h-3.5" />Hapus</button></form></div>)
                  : <p className="text-sm mt-2">{r.kind === "list" ? r.options.join(", ") : kindLabel(r.kind)}</p>}
              </details></li>))}</ul>)}
          </>)}
        </section>
      </div>)}
  </>);
}
