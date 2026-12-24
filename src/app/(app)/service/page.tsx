import Link from "next/link";
import { getCtx } from "@/lib/ctx";
import { fetchAll } from "@/lib/refs";
import { hariIni, tambahHari, tgl, rupiah } from "@/lib/format";
import { stateOf, totalCost, STATE_LABEL } from "@/lib/service";
import { PageHead, Pill, Empty, Stat, Pager, PER_PAGE, pageOf } from "@/components/ui";

const TONE = { done: "emerald", overdue: "rose", planned: "sky" } as const;

export default async function ServiceOverview({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams;
  const { supabase: s, org } = await getCtx(); const today = hariIni(), horizon = tambahHari(today, 30);
  const open = await fetchAll((a, b) => s.from("service_entries").select("id,asset_id,description,due_on,labor_cost,parts_cost,tax_cost,completed_on,next_due_on").eq("org_id", org.id).is("completed_on", null).lte("due_on", horizon).order("due_on").range(a, b), 2000);
  const ids = [...new Set(open.map((r: any) => r.asset_id))] as string[];
  const amap = new Map<string, any>();
  for (let i = 0; i < ids.length; i += 100) { const { data } = await s.from("assets").select("id,asset_number,name").eq("org_id", org.id).is("deleted_at", null).is("disposed_on", null).in("id", ids.slice(i, i + 100)); (data ?? []).forEach((a: any) => amap.set(a.id, a)); }
  const rows = open.filter((r: any) => amap.has(r.asset_id));
  const late = rows.filter((r: any) => r.due_on < today).length;
  const page = pageOf(sp.page, rows.length);
  return (<>
    <PageHead title="Servis" sub="Terlambat dan jatuh tempo 30 hari ke depan. Tambah atau selesaikan servis dari detail aset."
      action={<div className="flex gap-2"><Link className="btn-ghost" href="/reports/service_planned">Laporan terjadwal</Link><Link className="btn-ghost" href="/reports/service_done">Laporan selesai</Link></div>} />
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4 max-w-xl"><Stat label="Terlambat" value={late} tone={late ? "text-rose-700" : ""} /><Stat label="Akan jatuh tempo (30 hari)" value={rows.length - late} /></div>
    <section className="card !p-2">
      {rows.length === 0 ? <Empty>Tidak ada servis terlambat atau dekat jatuh tempo.</Empty> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[560px]"><thead><tr><th className="th">Aset</th><th className="th">Keterangan</th><th className="th">Jatuh tempo</th><th className="th">Status</th></tr></thead><tbody>
          {rows.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((r: any) => { const a = amap.get(r.asset_id), st = stateOf(r, today); return (
            <tr key={r.id} className="hover:bg-brand-shell/60"><td className="td"><Link href={`/assets/${r.asset_id}`} className="font-bold hover:underline">{a.name}</Link><div className="text-[11px] text-brand-muted font-mono">{a.asset_number}</div></td>
              <td className="td">{r.description ?? "-"}{totalCost(r) > 0 && <div className="text-[11px] text-brand-muted">{rupiah(totalCost(r))}</div>}</td><td className="td">{tgl(r.due_on)}</td><td className="td"><Pill tone={TONE[st]}>{STATE_LABEL[st]}</Pill></td></tr>); })}
        </tbody></table></div>)}
      <div className="px-3 pb-2"><Pager base="/service" page={page} per={PER_PAGE} total={rows.length} /></div>
    </section>
  </>);
}
