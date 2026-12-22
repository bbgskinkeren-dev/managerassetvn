import Dropdown from "@/components/Dropdown";
import { treeSelect } from "@/lib/treeLoad";
import Link from "next/link";
import { Plus, Search, Download, Upload, Eye, Pencil, ArrowRightFromLine, ArrowLeftToLine, Tag, LayoutGrid, List, Package } from "lucide-react";
import { cookies } from "next/headers";
import { setView } from "./view";
import { getCtx, lookup } from "@/lib/ctx";
import { likeSafe, hariIni, rupiah } from "@/lib/format";
import { PageHead, Flash, Pill, Empty, Pager, Select } from "@/components/ui";
import { loadCustom } from "@/lib/customLoad";
import { CATALOG, cellText, cleanColumns, idsNeeded, selectList, sortFor, type Maps } from "@/lib/gridColumns";

const PER = 25;
const ACT = "grid place-items-center w-8 h-8 rounded-full border border-slate-200 text-brand-navy hover:bg-slate-100";

export default async function Assets({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; type?: string; loc?: string; f?: string; sort?: string; dir?: string; err?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { supabase: s, org, can } = await getCtx();
  const page = Math.max(1, Number(sp.page) || 1);
  const q = likeSafe(sp.q ?? "");
  const today = hariIni();

  const cu = await loadCustom(s, org.id);
  const keys = cleanColumns(null, new Set(cu.fields.map((f) => f.id))); // kolom standar (panel pilih kolom dihapus, Update 37)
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

  const view = (await cookies()).get("asset_view")?.value === "card" ? "card" : "list";
  const here = page > 1 ? `${base}&page=${page}` : base;
  // tampilan card: foto terbaru + harga untuk aset di halaman ini saja
  const photo = new Map<string, string>(), price = new Map<string, number | null>();
  if (view === "card" && rows.length) {
    const ids = rows.map((r) => r.id);
    const [ph, pr] = await Promise.all([
      s.from("attachments").select("id,record_id").eq("org_id", org.id).eq("record_type", "asset").eq("is_picture", true).in("record_id", ids).order("created_at", { ascending: false }),
      s.from("assets").select("id,purchase_price").eq("org_id", org.id).in("id", ids),
    ]);
    for (const a of (ph.data ?? []) as any[]) if (!photo.has(a.record_id)) photo.set(a.record_id, a.id);
    for (const a of (pr.data ?? []) as any[]) price.set(a.id, a.purchase_price);
  }
  const actions = (r: any) => (<>
                    <Link href={`/assets/${r.id}`} className={ACT} title="Lihat detail" aria-label={`Lihat detail ${r.name}`}><Eye className="w-3.5 h-3.5" /></Link>
                    {can.write && sp.f !== "disposed" && <Link href={`/assets/${r.id}/edit`} className={ACT} title="Ubah" aria-label={`Ubah ${r.name}`}><Pencil className="w-3.5 h-3.5" /></Link>}
                    {can.circulate && sp.f !== "disposed" && (r.is_checked_out
                      ? <Link href={`/circulation?tab=in&nomor=${encodeURIComponent(r.asset_number)}`} className={ACT} title="Pengembalian" aria-label={`Pengembalian ${r.name}`}><ArrowLeftToLine className="w-3.5 h-3.5" /></Link>
                      : <Link href={`/circulation?tab=out&nomor=${encodeURIComponent(r.asset_number)}`} className={ACT} title="Serah terima" aria-label={`Serah terima ${r.name}`}><ArrowRightFromLine className="w-3.5 h-3.5" /></Link>)}
                    <Link href={`/labels?nomor=${encodeURIComponent(r.asset_number)}`} className={ACT} title="Cetak label" aria-label={`Cetak label ${r.name}`}><Tag className="w-3.5 h-3.5" /></Link>
  </>);
  const viewBtn = (v: "list" | "card", label: string, Icon: typeof List) => (
    <form action={setView.bind(null, v, here)}>
      <button aria-pressed={view === v} className={`flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-bold ${view === v ? "bg-brand-navy text-white" : "text-brand-navy"}`}><Icon className="w-3.5 h-3.5" />{label}</button>
    </form>);

  return (
    <>
      <PageHead title="Aset" sub="Cari, filter, dan buka detail aset." action={<div className="flex flex-wrap gap-2"><Link href={`/labels?${sp.type ? `type=${sp.type}` : sp.loc ? `loc=${sp.loc}` : ""}`} className="btn-ghost">Label</Link><a href={`/export/assets?${keep.toString()}`} className="btn-ghost"><Download className="w-4 h-4" />Ekspor CSV</a>{can.write && <><Link href="/import?kind=assets" className="btn-ghost"><Upload className="w-4 h-4" />Impor</Link><Link href="/assets/new" className="btn-navy"><Plus className="w-4 h-4" />Aset baru</Link></>}</div>} />
      <Flash sp={sp} />
      <form className="card !p-4 mb-4 grid gap-3 md:grid-cols-[1fr_180px_180px_160px_auto]">
        <div className="relative"><Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" /><input name="q" defaultValue={sp.q} placeholder="Cari nama, nomor, seri, merek..." className="input pl-9" /></div>
        <Select name="type" empty="Semua tipe" value={sp.type} options={(ft.data ?? []).map((x: any) => ({ id: x.id, label: x.name }))} />
        <Select name="loc" empty="Semua lokasi" value={sp.loc} options={(fl.data ?? []).map((x: any) => ({ id: x.id, label: x.name }))} />
        <Dropdown name="f" defaultValue={sp.f ?? ""} className="input"><option value="">Aktif</option><option value="out">Dipakai</option><option value="overdue">Terlambat</option><option value="disposed">Dilepas</option></Dropdown>
        <button className="btn-navy">Terapkan</button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="text-xs text-brand-muted">{view === "card" && <>Urutkan: <Link href={sortHref("number")} className="font-bold hover:underline">Nomor</Link> - <Link href={sortHref("name")} className="font-bold hover:underline">Nama</Link></>}</div>
        <div className="flex gap-1 bg-white rounded-full p-1 border border-slate-200">{viewBtn("card", "Card", LayoutGrid)}{viewBtn("list", "List", List)}</div>
      </div>
      <div className={view === "card" ? "" : "card !p-2"}>
        {rows.length === 0 ? <Empty>Tidak ada aset.</Empty> : view === "card" ? (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rows.map((r: any) => {
              const late = r.is_checked_out && r.due_date && r.due_date < today;
              const status = cellText("status", r, maps), who = cellText("custodian", r, maps);
              const chips = [r.brand, r.model, cellText("location", r, maps)].filter((x) => x && x !== "-");
              return (
                <li key={r.id} className="card !p-3 flex flex-col gap-2">
                  <Link href={`/assets/${r.id}`} className="relative block aspect-[16/10] rounded-2xl overflow-hidden bg-brand-shell" aria-label={`Lihat detail ${r.name}`}>
                    {photo.has(r.id)
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={`/files/${photo.get(r.id)}`} alt={r.name} loading="lazy" className="w-full h-full object-cover" />
                      : <span className="w-full h-full grid place-items-center text-brand-muted"><Package className="w-10 h-10" /></span>}
                    {status !== "-" && <span className="absolute top-2 left-2"><Pill tone="lime">{status}</Pill></span>}
                  </Link>
                  <div className="text-[11px] font-semibold uppercase text-brand-muted">{[r.asset_number, cellText("type", r, maps)].filter((x) => x !== "-").join(" • ")}</div>
                  <Link href={`/assets/${r.id}`} className="font-extrabold break-words hover:underline">{r.name}</Link>
                  <div className="flex flex-wrap gap-1.5">{chips.map((c, i) => <Pill key={i}>{c}</Pill>)}</div>
                  <div className="text-xs">{who !== "-" ? <>Dipegang: <b>{who}</b> {late && <Pill tone="rose">Terlambat</Pill>}</> : <span className="text-brand-muted">Belum dipegang</span>}</div>
                  <div className="mt-auto border-t border-slate-100 pt-2">
                    <div className="text-[11px] text-brand-muted">Harga beli</div>
                    <div className="font-extrabold">{rupiah(price.get(r.id))}</div>
                    <div className="flex justify-end gap-1.5 mt-1">{actions(r)}</div>
                  </div>
                </li>);
            })}
          </ul>
        ) : (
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
                  <td className="td"><div className="flex justify-end gap-1.5">{actions(r)}</div></td>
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
