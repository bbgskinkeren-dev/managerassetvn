import Link from "next/link";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { str } from "@/lib/format";
import { fail, done } from "@/lib/go";
import { canSetParent, descendantIds, flatten, treeOptions, type TNode } from "@/lib/tree";
import { PageHead, Flash, Field, Select, Empty } from "@/components/ui";

const TABLES = { asset_types: "Tipe aset", locations: "Lokasi", personnel_groups: "Grup personel" } as const;
type T = keyof typeof TABLES;
// dipakai oleh: [tabel, kolom] (hapus ditolak bila masih dipakai; aset/personel terhapus tidak dihitung)
const USED_BY: Record<T, [string, string][]> = {
  asset_types: [["assets", "asset_type_id"]], locations: [["assets", "location_id"]], personnel_groups: [["personnel", "group_id"], ["assets", "owner_group_id"]],
};
const MSG = (e: any) => (e?.code === "23505" ? "Nama atau barcode itu sudah dipakai." : e?.message ?? "Gagal.");

async function rowsOf(s: any, t: T, orgId: string): Promise<TNode[]> {
  const { data } = await s.from(t).select("id,name,parent_id").eq("org_id", orgId).limit(5000); return (data ?? []) as TNode[];
}

async function add(table: T, fd: FormData) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.write) fail("/master", "Peran Anda tidak boleh mengubah master.");
  const name = (str(fd, "name") ?? "").replace(/\s+/g, " "); if (!name || name.length > 120) fail("/master", "Nama 1-120 karakter.");
  const parent = str(fd, "parent_id");
  if (parent && !(await rowsOf(supabase, table, org.id)).some((r) => r.id === parent)) fail("/master", "Induk tidak ditemukan.");
  const row: Record<string, unknown> = { org_id: org.id, name, parent_id: parent };
  if (table === "locations") row.barcode = str(fd, "barcode");
  const { error } = await supabase.from(table).insert(row);
  if (error) fail("/master", MSG(error));
  revalidatePath("/master"); done("/master", "Ditambahkan.");
}

async function save(table: T, id: string, fd: FormData) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.write) fail("/master", "Peran Anda tidak boleh mengubah master.");
  const name = (str(fd, "name") ?? "").replace(/\s+/g, " "); if (!name || name.length > 120) fail("/master", "Nama 1-120 karakter.");
  const parent = str(fd, "parent_id");
  const rows = await rowsOf(supabase, table, org.id);
  if (!rows.some((r) => r.id === id)) fail("/master", "Data tidak ditemukan.");
  if (!canSetParent(rows, id, parent)) fail("/master", "Induk tidak boleh diri sendiri, turunannya, atau tidak ada.");
  const patch: Record<string, unknown> = { name, parent_id: parent };
  if (table === "locations") patch.barcode = str(fd, "barcode");
  const { error } = await supabase.from(table).update(patch).eq("org_id", org.id).eq("id", id);
  if (error) fail("/master", MSG(error));
  revalidatePath("/master"); done("/master", "Disimpan.");
}

async function remove(table: T, id: string) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.write) fail("/master", "Peran Anda tidak boleh mengubah master.");
  const kids = await supabase.from(table).select("id", { count: "exact", head: true }).eq("org_id", org.id).eq("parent_id", id);
  if ((kids.count ?? 0) > 0) fail("/master", `Masih punya ${kids.count} anak. Pindahkan atau hapus anaknya dulu.`);
  for (const [tbl, col] of USED_BY[table]) {
    const c = await supabase.from(tbl).select("id", { count: "exact", head: true }).eq("org_id", org.id).eq(col, id).is("deleted_at", null);
    if ((c.count ?? 0) > 0) fail("/master", `Masih dipakai ${c.count} ${tbl === "assets" ? "aset" : "personel"}. Pindahkan dulu.`);
  }
  const { error } = await supabase.from(table).delete().eq("org_id", org.id).eq("id", id);
  if (error) fail("/master", MSG(error)); revalidatePath("/master"); done("/master", "Dihapus.");
}

export default async function Master({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, can } = await getCtx();
  const data = await Promise.all((Object.keys(TABLES) as T[]).map(async (t) => {
    const cols = t === "locations" ? "id,name,parent_id,barcode" : "id,name,parent_id";
    const { data: rows } = await s.from(t).select(cols).eq("org_id", org.id).limit(5000);
    return [t, (rows ?? []) as unknown as (TNode & { barcode?: string | null })[]] as const;
  }));
  return (<>
    <PageHead title="Master data" sub="Tipe aset, lokasi, dan grup personel. Bertingkat lewat induk: pilih induk untuk membuat anak; ubah induk untuk memindahkan satu cabang." action={<div className="flex gap-2"><Link href="/master/fields" className="btn-ghost">Field kustom</Link><Link href="/master/agreements" className="btn-ghost">Perjanjian dan kontrak</Link><Link href="/master/picklists" className="btn-ghost">Daftar pilihan</Link></div>} /><Flash sp={sp} />
    <div className="grid lg:grid-cols-3 gap-5">
      {data.map(([t, rows]) => { const tree = flatten(rows); return (
        <section key={t} className="card space-y-3"><h2 className="font-bold">{TABLES[t]} <span className="text-xs font-semibold text-brand-muted">({rows.length})</span></h2>
          {can.write && (<form action={add.bind(null, t)} className="space-y-2">
            <Field label="Nama"><input name="name" required maxLength={120} className="input" /></Field>
            <Field label="Induk"><Select name="parent_id" options={treeOptions(rows)} empty="(akar)" /></Field>
            {t === "locations" && <Field label="Barcode lokasi"><input name="barcode" className="input" /></Field>}
            <button className="btn-navy w-full">Tambah</button></form>)}
          {rows.length === 0 ? <Empty>Kosong.</Empty> : (<ul className="space-y-1.5 max-h-[420px] overflow-y-auto" role="tree">{tree.map((r) => {
            const row = rows.find((x) => x.id === r.id)!; const ex = new Set([r.id, ...descendantIds(rows, r.id)]);
            return (
              <li key={r.id} role="treeitem" aria-level={r.depth + 1} style={{ marginLeft: Math.min(r.depth, 8) * 14 }} className="bg-brand-shell rounded-xl text-sm">
                <details className="group">
                  <summary className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer list-none">
                    <span className="min-w-0 break-words">{r.depth > 0 && <span className="text-brand-muted">&#8627; </span>}<b className="font-semibold">{r.name}</b>{t === "locations" && row.barcode ? <span className="ml-1.5 font-mono text-[11px] text-brand-muted">{row.barcode}</span> : null}</span>
                    {can.write && <span className="text-[11px] font-bold text-brand-muted group-open:hidden">Ubah</span>}
                  </summary>
                  {can.write ? (
                    <div className="px-3 pb-3 space-y-2 border-t border-white pt-2">
                      <form action={save.bind(null, t, r.id)} className="space-y-2">
                        <Field label="Nama"><input name="name" required maxLength={120} defaultValue={r.name} className="input" /></Field>
                        <Field label="Induk" hint="Daftar tidak memuat dirinya dan turunannya."><Select name="parent_id" options={treeOptions(rows, ex)} value={r.parent_id} empty="(akar)" /></Field>
                        {t === "locations" && <Field label="Barcode lokasi"><input name="barcode" defaultValue={row.barcode ?? ""} className="input" /></Field>}
                        <button className="btn-navy w-full">Simpan</button>
                      </form>
                      <form action={remove.bind(null, t, r.id)}><button className="btn-danger w-full">Hapus</button></form>
                    </div>) : null}
                </details>
              </li>); })}</ul>)}
        </section>); })}
    </div></>);
}
