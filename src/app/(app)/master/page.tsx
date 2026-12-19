import Link from "next/link";
import { Trash2 } from "lucide-react";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { str } from "@/lib/format";
import { fail, done } from "@/lib/go";
import { PageHead, Flash, Field, Select, Empty } from "@/components/ui";

const TABLES = { asset_types: "Tipe aset", locations: "Lokasi", personnel_groups: "Grup personel" } as const;
type T = keyof typeof TABLES;

async function add(table: T, fd: FormData) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.write) fail("/master", "Peran Anda tidak boleh mengubah master.");
  const row: Record<string, unknown> = { org_id: org.id, name: str(fd, "name"), parent_id: str(fd, "parent_id") };
  if (table === "locations") row.barcode = str(fd, "barcode");
  const { error } = await supabase.from(table).insert(row);
  if (error) fail("/master", error.code === "23505" ? "Nilai sudah ada." : error.message);
  revalidatePath("/master"); done("/master", "Ditambahkan.");
}
async function remove(table: T, id: string) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.write) fail("/master", "Peran Anda tidak boleh mengubah master.");
  const { error } = await supabase.from(table).delete().eq("org_id", org.id).eq("id", id);
  if (error) fail("/master", error.message); revalidatePath("/master"); done("/master", "Dihapus.");
}

export default async function Master({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, can } = await getCtx();
  const data = await Promise.all((Object.keys(TABLES) as T[]).map(async (t) => [t, (await s.from(t).select("id,name,parent_id").eq("org_id", org.id).order("name")).data ?? []] as const));
  return (<>
    <PageHead title="Master data" sub="Tipe aset, lokasi, dan grup personel (bisa bertingkat lewat induk)." action={<div className="flex gap-2"><Link href="/master/fields" className="btn-ghost">Field kustom</Link><Link href="/master/agreements" className="btn-ghost">Perjanjian dan kontrak</Link><Link href="/master/picklists" className="btn-ghost">Daftar pilihan</Link></div>} /><Flash sp={sp} />
    <div className="grid lg:grid-cols-3 gap-5">
      {data.map(([t, rows]) => (
        <section key={t} className="card space-y-3"><h2 className="font-bold">{TABLES[t]}</h2>
          {can.write && (<form action={add.bind(null, t)} className="space-y-2">
            <Field label="Nama"><input name="name" required className="input" /></Field>
            <Field label="Induk"><Select name="parent_id" options={rows.map((r: any) => ({ id: r.id, label: r.name }))} empty="(akar)" /></Field>
            {t === "locations" && <Field label="Barcode lokasi"><input name="barcode" className="input" /></Field>}
            <button className="btn-navy w-full">Tambah</button></form>)}
          {rows.length === 0 ? <Empty>Kosong.</Empty> : (<ul className="space-y-1.5 max-h-[320px] overflow-y-auto">{rows.map((r: any) => (
            <li key={r.id} className="flex items-center justify-between bg-brand-shell rounded-xl px-3 py-2 text-sm"><span>{r.parent_id ? "- " : ""}{r.name}</span>
              {can.write && <form action={remove.bind(null, t, r.id)}><button aria-label={`Hapus ${r.name}`} className="text-rose-600 hover:bg-rose-50 rounded-full p-1.5"><Trash2 className="w-3.5 h-3.5" /></button></form>}</li>))}</ul>)}
        </section>))}
    </div></>);
}
