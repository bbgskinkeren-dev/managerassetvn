import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { str } from "@/lib/format";
import { fail, done } from "@/lib/go";
import { canSetParent, descendantIds, flatten, treeOptions, type TNode } from "@/lib/tree";
import { PageHead, Flash, Field, Select, Empty, Pager, PER_PAGE, pageOf } from "@/components/ui";

const TABLES = { asset_types: "Tipe aset", locations: "Lokasi", personnel_groups: "Grup karyawan" } as const;
type T = keyof typeof TABLES;
const SLUG: Record<T, string> = { asset_types: "types", locations: "locations", personnel_groups: "groups" };
const url = (t: T) => `/master/${SLUG[t]}`;
// dipakai oleh: [tabel, kolom] (hapus ditolak bila masih dipakai; aset/karyawan terhapus tidak dihitung)
const USED_BY: Record<T, [string, string][]> = {
  asset_types: [["assets", "asset_type_id"]], locations: [["assets", "location_id"]], personnel_groups: [["personnel", "group_id"], ["assets", "owner_group_id"]],
};
const MSG = (e: any) => (e?.code === "23505" ? "Nama atau barcode itu sudah dipakai." : e?.message ?? "Gagal.");

async function rowsOf(s: any, t: T, orgId: string): Promise<TNode[]> {
  const { data } = await s.from(t).select("id,name,parent_id").eq("org_id", orgId).limit(5000); return (data ?? []) as TNode[];
}

async function add(table: T, fd: FormData) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.write) fail(url(table), "Peran Anda tidak boleh mengubah master.");
  const name = (str(fd, "name") ?? "").replace(/\s+/g, " "); if (!name || name.length > 120) fail(url(table), "Nama 1-120 karakter.");
  const parent = str(fd, "parent_id");
  if (parent && !(await rowsOf(supabase, table, org.id)).some((r) => r.id === parent)) fail(url(table), "Induk tidak ditemukan.");
  const row: Record<string, unknown> = { org_id: org.id, name, parent_id: parent };
  if (table === "locations") row.barcode = str(fd, "barcode");
  const { error } = await supabase.from(table).insert(row);
  if (error) fail(url(table), MSG(error));
  revalidatePath(url(table)); done(url(table), "Ditambahkan.");
}

async function save(table: T, id: string, fd: FormData) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.write) fail(url(table), "Peran Anda tidak boleh mengubah master.");
  const name = (str(fd, "name") ?? "").replace(/\s+/g, " "); if (!name || name.length > 120) fail(url(table), "Nama 1-120 karakter.");
  const parent = str(fd, "parent_id");
  const rows = await rowsOf(supabase, table, org.id);
  if (!rows.some((r) => r.id === id)) fail(url(table), "Data tidak ditemukan.");
  if (!canSetParent(rows, id, parent)) fail(url(table), "Induk tidak boleh diri sendiri, turunannya, atau tidak ada.");
  const patch: Record<string, unknown> = { name, parent_id: parent };
  if (table === "locations") patch.barcode = str(fd, "barcode");
  const { error } = await supabase.from(table).update(patch).eq("org_id", org.id).eq("id", id);
  if (error) fail(url(table), MSG(error));
  revalidatePath(url(table)); done(url(table), "Disimpan.");
}

async function remove(table: T, id: string) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.write) fail(url(table), "Peran Anda tidak boleh mengubah master.");
  const kids = await supabase.from(table).select("id", { count: "exact", head: true }).eq("org_id", org.id).eq("parent_id", id);
  if ((kids.count ?? 0) > 0) fail(url(table), `Masih punya ${kids.count} anak. Pindahkan atau hapus anaknya dulu.`);
  for (const [tbl, col] of USED_BY[table]) {
    const c = await supabase.from(tbl).select("id", { count: "exact", head: true }).eq("org_id", org.id).eq(col, id).is("deleted_at", null);
    if ((c.count ?? 0) > 0) fail(url(table), `Masih dipakai ${c.count} ${tbl === "assets" ? "aset" : "karyawan"}. Pindahkan dulu.`);
  }
  const { error } = await supabase.from(table).delete().eq("org_id", org.id).eq("id", id);
  if (error) fail(url(table), MSG(error)); revalidatePath(url(table)); done(url(table), "Dihapus.");
}

export default async function MasterTree({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ err?: string; ok?: string; page?: string }> }) {
  const { kind } = await params; const sp = await searchParams;
  const t = (Object.keys(TABLES) as T[]).find((k) => SLUG[k] === kind); if (!t) notFound();
  const { supabase: s, org, can } = await getCtx();
  const cols = t === "locations" ? "id,name,parent_id,barcode" : "id,name,parent_id";
  const { data } = await s.from(t).select(cols).eq("org_id", org.id).limit(5000);
  const rows = (data ?? []) as unknown as (TNode & { barcode?: string | null })[];
  const tree = flatten(rows);
  const page = pageOf(sp.page, tree.length);
  return (<>
    <PageHead title={TABLES[t]} sub="Bertingkat lewat induk: pilih induk untuk membuat anak; ubah induk untuk memindahkan satu cabang." action={<Link href="/master" className="btn-ghost">Master data</Link>} /><Flash sp={sp} />
    <div className="grid lg:grid-cols-3 gap-5 items-start">
      {can.write && (<section className="card">
        <form action={add.bind(null, t)} className="space-y-2">
            <Field label="Nama"><input name="name" required maxLength={120} className="input" /></Field>
            <Field label="Induk"><Select name="parent_id" options={treeOptions(rows)} empty="(akar)" /></Field>
            {t === "locations" && <Field label="Barcode lokasi"><input name="barcode" className="input" /></Field>}
            <button className="btn-navy w-full">Tambah</button></form>
      </section>)}
      <section className={`card space-y-3 ${can.write ? "lg:col-span-2" : "lg:col-span-3"}`}><h2 className="font-bold">Daftar <span className="text-xs font-semibold text-brand-muted">({rows.length})</span></h2>
          {rows.length === 0 ? <Empty>Kosong.</Empty> : (<ul className="space-y-1.5" role="tree">{tree.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((r) => {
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
          <Pager base={url(t)} page={page} per={PER_PAGE} total={tree.length} />
      </section>
    </div></>);
}
