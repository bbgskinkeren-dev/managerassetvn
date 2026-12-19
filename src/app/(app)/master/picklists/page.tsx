import Link from "next/link";
import { Trash2, Eye, EyeOff } from "lucide-react";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { str } from "@/lib/format";
import { fail, done } from "@/lib/go";
import { LISTS, isListKey, cleanText, nextSort, canHide, canDelete, PickError } from "@/lib/picklists";
import { PageHead, Flash, Pill } from "@/components/ui";

const BACK = "/master/picklists";
const guard = async () => { const c = await getCtx(); if (!c.can.write) fail(BACK, "Peran Anda tidak boleh mengubah daftar pilihan."); return c; };

async function listValues(s: any, orgId: string, key: string) {
  const { data: pl } = await s.from("picklists").select("id").eq("org_id", orgId).eq("key", key).maybeSingle();
  if (!pl) fail(BACK, "Daftar tidak ditemukan.");
  const { data } = await s.from("picklist_values").select("id,display_text,sort_value,visible,is_system").eq("org_id", orgId).eq("picklist_id", pl!.id).order("sort_value").order("display_text");
  return { plId: pl!.id as string, rows: (data ?? []) as any[] };
}

async function add(key: string, fd: FormData) {
  "use server";
  const { supabase: s, org } = await guard(); if (!isListKey(key)) fail(BACK, "Daftar tidak dikenal.");
  const { plId, rows } = await listValues(s, org.id, key);
  let t: string; try { t = cleanText(String(fd.get("text") ?? ""), rows.map((r) => r.display_text)); } catch (e) { fail(BACK, e instanceof PickError ? e.message : "Teks tidak valid."); return; }
  const { error } = await s.from("picklist_values").insert({ org_id: org.id, picklist_id: plId, display_text: t, sort_value: nextSort(rows.map((r) => r.sort_value)), visible: true, is_system: false });
  if (error) fail(BACK, error.message);
  revalidatePath(BACK); done(BACK, "Nilai ditambahkan.");
}

async function save(key: string, id: string, fd: FormData) {
  "use server";
  const { supabase: s, org } = await guard(); if (!isListKey(key)) fail(BACK, "Daftar tidak dikenal.");
  const { rows } = await listValues(s, org.id, key);
  let t: string; try { t = cleanText(String(fd.get("text") ?? ""), rows.map((r) => r.display_text), id, rows.map((r) => r.id)); } catch (e) { fail(BACK, e instanceof PickError ? e.message : "Teks tidak valid."); return; }
  const sort = Math.floor(Number(str(fd, "sort") ?? 0)); if (!Number.isFinite(sort) || sort < 0 || sort > 9999) fail(BACK, "Urutan harus 0-9999.");
  const { error } = await s.from("picklist_values").update({ display_text: t, sort_value: sort, updated_at: new Date().toISOString() }).eq("org_id", org.id).eq("id", id);
  if (error) fail(BACK, error.message);
  revalidatePath(BACK); done(BACK, "Disimpan.");
}

async function toggle(key: string, id: string) {
  "use server";
  const { supabase: s, org } = await guard(); if (!isListKey(key)) fail(BACK, "Daftar tidak dikenal.");
  const { rows } = await listValues(s, org.id, key); const v = rows.find((r) => r.id === id);
  if (!v) fail(BACK, "Nilai tidak ditemukan.");
  if (v!.visible && !canHide(v!)) fail(BACK, "Nilai sistem tidak boleh disembunyikan.");
  const { error } = await s.from("picklist_values").update({ visible: !v!.visible, updated_at: new Date().toISOString() }).eq("org_id", org.id).eq("id", id);
  if (error) fail(BACK, error.message);
  revalidatePath(BACK); done(BACK, v!.visible ? "Disembunyikan dari pilihan baru." : "Ditampilkan lagi.");
}

async function usage(s: any, orgId: string, key: string, id: string) {
  const def = LISTS.find((l) => l.key === key)!; let n = 0;
  for (const [table, col] of def.uses) {
    const q = s.from(table).select("*", { count: "exact", head: true }).eq(col, id);
    const { count } = await q.eq("org_id", orgId);
    n += count ?? 0;
  }
  return n;
}

async function remove(key: string, id: string) {
  "use server";
  const { supabase: s, org } = await guard(); if (!isListKey(key)) fail(BACK, "Daftar tidak dikenal.");
  const { rows } = await listValues(s, org.id, key); const v = rows.find((r) => r.id === id);
  if (!v) fail(BACK, "Nilai tidak ditemukan.");
  if (v!.is_system) fail(BACK, "Nilai sistem tidak boleh dihapus.");
  const used = await usage(s, org.id, key, id);
  if (!canDelete(v!, used)) fail(BACK, `Dipakai ${used} data. Sembunyikan saja supaya data lama tetap utuh.`);
  const { error } = await s.from("picklist_values").delete().eq("org_id", org.id).eq("id", id);
  if (error) fail(BACK, error.message);
  revalidatePath(BACK); done(BACK, "Dihapus.");
}

export default async function Picklists({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, can } = await getCtx();
  const { data: pls } = await s.from("picklists").select("id,key").eq("org_id", org.id);
  const { data: vals } = await s.from("picklist_values").select("id,picklist_id,display_text,sort_value,visible,is_system").eq("org_id", org.id).order("sort_value").order("display_text");
  return (<>
    <PageHead title="Daftar pilihan" sub="Status, kondisi, metode, jabatan, jenis servis. Menyembunyikan nilai tidak mengubah data lama; hanya hilang dari pilihan baru." action={<Link href="/master" className="btn-ghost">Master data</Link>} />
    <Flash sp={sp} />
    <div className="grid lg:grid-cols-2 gap-5">
      {LISTS.map((l) => {
        const pl = (pls ?? []).find((p: any) => p.key === l.key);
        const rows = (vals ?? []).filter((v: any) => v.picklist_id === pl?.id);
        return (
          <section key={l.key} className="card space-y-2">
            <h2 className="font-bold">{l.title}</h2>
            <ul className="space-y-1.5">
              {rows.map((v: any) => (
                <li key={v.id} className={`bg-brand-shell rounded-xl px-3 py-2 flex flex-wrap items-center gap-2 ${v.visible ? "" : "opacity-60"}`}>
                  {can.write ? (
                    <form action={save.bind(null, l.key, v.id)} className="flex items-center gap-2 flex-1 min-w-[220px]">
                      <input name="text" defaultValue={v.display_text} maxLength={60} required aria-label={`Teks ${v.display_text}`} className="input !h-8 flex-1" />
                      <input name="sort" type="number" min={0} max={9999} defaultValue={v.sort_value} aria-label="Urutan" className="input !h-8 !w-16" />
                      <button className="btn-ghost h-8">Simpan</button>
                    </form>) : <span className="flex-1 text-sm">{v.display_text}</span>}
                  {v.is_system && <Pill tone="sky">Sistem</Pill>}{!v.visible && <Pill tone="amber">Tersembunyi</Pill>}
                  {can.write && !v.is_system && (<>
                    <form action={toggle.bind(null, l.key, v.id)}><button aria-label={v.visible ? `Sembunyikan ${v.display_text}` : `Tampilkan ${v.display_text}`} className="btn-ghost h-8 px-2">{v.visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</button></form>
                    <form action={remove.bind(null, l.key, v.id)}><button aria-label={`Hapus ${v.display_text}`} className="btn-danger h-8 px-2"><Trash2 className="w-3.5 h-3.5" /></button></form></>)}
                </li>))}
            </ul>
            {can.write && (
              <form action={add.bind(null, l.key)} className="flex gap-2 pt-1">
                <input name="text" required maxLength={60} placeholder="Nilai baru" aria-label={`Nilai baru ${l.title}`} className="input flex-1" />
                <button className="btn-navy">Tambah</button>
              </form>)}
          </section>);
      })}
    </div></>);
}
