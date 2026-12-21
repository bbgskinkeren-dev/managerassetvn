import Dropdown from "@/components/Dropdown";
import { treeSelect } from "@/lib/treeLoad";
import Link from "next/link";
import { Plus, Search, Download, Upload, Eye, Pencil, ArrowRightFromLine, ArrowLeftToLine, Tag } from "lucide-react";
import { getCtx, lookup } from "@/lib/ctx";
import { likeSafe, hariIni } from "@/lib/format";
import { PageHead, Flash, Pill, Empty, Pager, Select } from "@/components/ui";
import ColumnsPanel from "@/components/ColumnsPanel";
import { loadCustom } from "@/lib/customLoad";
import { CATALOG, cellText, cleanColumns, idsNeeded, selectList, sortFor, type Maps } from "@/lib/gridColumns";

const PER = 25;
const ACT = "grid place-items-center w-8 h-8 rounded-full border border-slate-200 text-brand-navy hover:bg-slate-100";

export default async function Assets({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; type?: string; loc?: string; f?: string; sort?: string; dir?: string; err?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { supabase: s, org, can, user } = await getCtx();
  const page = Math.max(1, Number(sp.page) || 1);
  const q = likeSafe(sp.q ?? "");
  const today = hariIni();

  const [{ data: view }, cu] = await Promise.all([
    s.from("grid_views").select("columns").eq("org_id", org.id).eq("user_id", user.id).eq("grid", "assets").maybeSingle(),
    loadCustom(s, org.id),
  ]);
  const keys = cleanColumns(view?.columns, new Set(cu.fields.map((f) => f.id)));
  const srt = sortFor(sp.sort, sp.dir, keys);

  let qb = s.from("assets").select(selectList(keys), { count: "exact" })
    .eq("org_id", org.id).is("deleted_at", null);
  qb = sp.f === "disposed" ? qb.not("disposed_on", "is", null) : qb.is("disposed_on", null);
  if (q) qb = qb.or(`name.ilike.%${q}%,asset_number.ilike.%${q}%,serial_number.ilike.%${q}%,brand.ilike.%${q}%,model.ilike.%${q}%`);
  if (sp.type) qb = qb.eq("asset_type_id", sp.type);
  if (sp.loc) qb = qb.eq("location_id", sp.loc);
  if (sp.f === "out") qb = qb.eq("is_checked_out", true);
  if (sp.f === "overdue") qb = qb.eq("is_checked_out", true).lt("due_date", today);
  qb = qb.order(srt.col, { ascending: srt.asc, nullsFirst: false });
  if (srt.col !== "asset_number") qb = qb.order("asset_number");
  const { data, count } = await qb.range((page - 1) * PER, page * PER - 1);
  const rows = (data ?? []) as any[];

  const need = idsNeeded(keys, rows);
  const [types, locs, st, pe, ve, ft, fl] = await Promise.all([
    lookup(s, "asset_types", need.types), lookup(s, "locations", need.locs),
    lookup(s, "picklist_values", need.pick, "id,display_text"), lookup(s, "personnel", need.people, "id,first_name,last_name"),
    lookup(s, "vendors", need.vendors),
    treeSelect(s, "asset_types", org.id), treeSelect(s, "locations", org.id),
  ]);

  const keep = new URLSearchParams(); for (const k of ["q", "type", "loc", "f"] as const) if (sp[k]) keep.set(k, sp[k]!);
  const withSort = new URLSearchParams(keep); if (srt.key) { withSort.set("sort", srt.key); if (!srt.asc) withSort.set("dir", "desc"); }
  const base = `/assets?${withSort.toString()}`;
  const maps: Maps = { types, locs, pick: st, vendors: ve, people: pe, custom: new Map(cu.fields.map((f) => [f.id, f])) };
  const colDef = new Map(CATALOG.map((c) => [c.key, c]));
  const label = (k: string) => colDef.get(k)?.label ?? maps.custom.get(k.slice(3))?.label ?? k;
  const sortHref = (k: string) => { const u = new URLSearchParams(keep); u.set("sort", k); if (srt.key === k && srt.asc) u.set("dir", "desc"); return `/assets?${u.toString()}`; };

  return (
    <>
      <PageHead title="Aset" sub="Cari, filter, dan buka detail aset." action={<div className="flex flex-wrap gap-2"><Link href={`/labels?${sp.type ? `type=${sp.type}` : sp.loc ? `loc=${sp.loc}` : ""}`} className="btn-ghost">Label</Link><a href={`/export/assets?${keep.toString()}`} className="btn-ghost"><Download className="w-4 h-4" />Ekspor CSV</a>{can.write && <><Link href="/import?kind=assets" className="btn-ghost"><Upload className="w-4 h-4" />Impor</Link><Link href="/assets/new" className="btn-navy"><Plus className="w-4 h-4" />Aset baru</Link></>}</div>} />
      <Flash sp={sp} />
      <form className="card !p-4 mb-4 grid gap-3 md:grid-cols-[1fr_180px_180px_160px_auto]">
        <div className="relative"><Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" /><input name="q" defaultValue={sp.q} placeholder="Cari nama, nomor, seri, merek..." className="input pl-9" /></div>
        <Select name="type" empty="Semua tipe" value={sp.type} options={(ft.data ?? []).map((x: any) => ({ id: x.id, label: x.name }))} />
        <Select name="loc" empty="Semua lokasi" value={sp.loc} options={(fl.data ?? []).map((x: any) => ({ id: x.id, label: x.name }))} />
        <Dropdown name="f" defaultValue={sp.f ?? ""} className="input"><option value="">Aktif</option><option value="out">Dipinjam</option><option value="overdue">Terlambat</option><option value="disposed">Dilepas</option></Dropdown>
        <button className="btn-navy">Terapkan</button>
      </form>
      <ColumnsPanel keys={keys} custom={cu.fields} back={base} />
      <div className="card !p-2">
        {rows.length === 0 ? <Empty>Tidak ada aset.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full" style={{ minWidth: Math.max(640, keys.length * 130 + 160) }}><thead><tr>
            {keys.map((k) => (<th key={k} className="th">{colDef.get(k)?.sort ? <Link href={sortHref(k)} className="hover:underline">{label(k)}{srt.key === k ? (srt.asc ? " ▲" : " ▼") : ""}</Link> : label(k)}</th>))}
            <th className="th !text-right">Aksi</th>
          </tr></thead><tbody>
            {rows.map((r: any) => {
              const late = r.is_checked_out && r.due_date && r.due_date < today;
              return (
                <tr key={r.id} className="hover:bg-brand-shell/60">
                  {keys.map((k) => {
                    if (k === "number") return <td key={k} className="td font-mono text-xs">{r.asset_number}</td>;
                    if (k === "name") return <td key={k} className="td"><Link href={`/assets/${r.id}`} className="font-bold hover:underline">{r.name}</Link><div className="text-[11px] text-brand-muted">{[r.brand, r.model].filter(Boolean).join(" ")}</div></td>;
                    if (k === "status") { const v = cellText(k, r, maps); return <td key={k} className="td">{v !== "-" ? <Pill tone="sky">{v}</Pill> : "-"}</td>; }
                    if (k === "custodian") { const v = cellText(k, r, maps); return <td key={k} className="td">{v !== "-" ? <>{v} {late && <Pill tone="rose">Terlambat</Pill>}</> : "-"}</td>; }
                    return <td key={k} className="td">{cellText(k, r, maps)}</td>;
                  })}
                  <td className="td"><div className="flex justify-end gap-1.5">
                    <Link href={`/assets/${r.id}`} className={ACT} title="Lihat detail" aria-label={`Lihat detail ${r.name}`}><Eye className="w-3.5 h-3.5" /></Link>
                    {can.write && sp.f !== "disposed" && <Link href={`/assets/${r.id}/edit`} className={ACT} title="Ubah" aria-label={`Ubah ${r.name}`}><Pencil className="w-3.5 h-3.5" /></Link>}
                    {can.circulate && sp.f !== "disposed" && (r.is_checked_out
                      ? <Link href={`/circulation?tab=in&nomor=${encodeURIComponent(r.asset_number)}`} className={ACT} title="Check-in" aria-label={`Check-in ${r.name}`}><ArrowLeftToLine className="w-3.5 h-3.5" /></Link>
                      : <Link href={`/circulation?tab=out&nomor=${encodeURIComponent(r.asset_number)}`} className={ACT} title="Check-out" aria-label={`Check-out ${r.name}`}><ArrowRightFromLine className="w-3.5 h-3.5" /></Link>)}
                    <Link href={`/labels?nomor=${encodeURIComponent(r.asset_number)}`} className={ACT} title="Cetak label" aria-label={`Cetak label ${r.name}`}><Tag className="w-3.5 h-3.5" /></Link>
                  </div></td>
                </tr>
              );
            })}
          </tbody></table></div>
        )}
        <div className="px-3 pb-2"><Pager base={base} page={page} per={PER} total={count ?? 0} /></div>
      </div>
    </>
  );
}
