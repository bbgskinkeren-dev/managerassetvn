import Link from "next/link";
import { getCtx, lookup } from "@/lib/ctx";
import { rupiah, hariIni, tgl } from "@/lib/format";
import { asOf, monthlySchedule, yearlySchedule, type Method, type DepInput } from "@/lib/depreciation";
import { PageHead, Empty, Pill, Pager, PER_PAGE, pageOf } from "@/components/ui";

const METHODS = ["straight_line", "declining_200", "declining_150", "reducing_20", "sum_of_years"];

export default async function Depreciation({ searchParams }: { searchParams: Promise<{ id?: string; view?: string; page?: string }> }) {
  const sp = await searchParams; const { supabase: s, org } = await getCtx();
  const [{ data: set }, { data: assets }] = await Promise.all([
    s.from("org_settings").select("fiscal_year_end_month").eq("org_id", org.id).maybeSingle(),
    s.from("assets").select("id,asset_number,name,purchase_price,scrap_value,recovery_period_years,in_service_on,purchased_on,depreciation_method_id")
      .eq("org_id", org.id).is("deleted_at", null).is("disposed_on", null).not("purchase_price", "is", null).not("recovery_period_years", "is", null).not("depreciation_method_id", "is", null).order("asset_number").limit(500),
  ]);
  const rows = assets ?? [];
  const pv = await lookup(s, "picklist_values", rows.map((r: any) => r.depreciation_method_id), "id,code,display_text");
  const today = hariIni(); const fy = set?.fiscal_year_end_month ?? 12;
  const input = (r: any): DepInput | null => {
    const m = pv.get(r.depreciation_method_id)?.code; const start = r.in_service_on ?? r.purchased_on;
    if (!m || !METHODS.includes(m) || !start) return null;
    return { cost: Number(r.purchase_price), salvage: Number(r.scrap_value ?? 0), lifeYears: Number(r.recovery_period_years), method: m as Method, inServiceOn: start, fiscalEndMonth: fy };
  };
  const calc = rows.map((r: any) => { const i = input(r); return { r, i, now: i ? asOf(i, today) : null }; }).filter((x) => x.i);
  const sel = calc.find((x) => x.r.id === sp.id);
  const monthly = sp.view === "bulanan";
  const page = pageOf(sp.page, calc.length);
  const total = calc.reduce((a, x) => ({ cost: a.cost + Number(x.r.purchase_price), acc: a.acc + x.now!.accumulated, bv: a.bv + x.now!.bookValue }), { cost: 0, acc: 0, bv: 0 });

  return (<>
    <PageHead title="Depresiasi" sub={`Per ${tgl(today)}. Aset tampil bila harga beli, masa manfaat, metode, dan tanggal mulai pakai/beli terisi.`} />
    <div className="grid lg:grid-cols-12 gap-5">
      <section className="card lg:col-span-7 !p-2">
        {calc.length === 0 ? <Empty>Belum ada aset dengan data depresiasi lengkap.</Empty> : (<div className="overflow-x-auto"><table className="w-full min-w-[640px]"><thead><tr><th className="th">Aset</th><th className="th">Metode</th><th className="th text-right">Harga beli</th><th className="th text-right">Akumulasi</th><th className="th text-right">Nilai buku</th></tr></thead><tbody>
          {calc.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(({ r, now }) => (<tr key={r.id} className={r.id === sp.id ? "bg-brand-ice/60" : "hover:bg-brand-shell/60"}>
            <td className="td"><Link href={`/depreciation?id=${r.id}&page=${page}`} className="font-bold hover:underline">{r.name}</Link><div className="text-[11px] text-brand-muted font-mono">{r.asset_number}</div></td>
            <td className="td"><Pill tone="sky">{pv.get(r.depreciation_method_id)?.display_text}</Pill></td>
            <td className="td text-right">{rupiah(r.purchase_price)}</td><td className="td text-right">{rupiah(now!.accumulated)}</td><td className="td text-right font-bold">{rupiah(now!.bookValue)}</td></tr>))}
          <tr><td className="td font-extrabold" colSpan={2}>Total</td><td className="td text-right font-bold">{rupiah(total.cost)}</td><td className="td text-right font-bold">{rupiah(total.acc)}</td><td className="td text-right font-extrabold">{rupiah(total.bv)}</td></tr>
        </tbody></table></div>)}
        <div className="px-3 pb-2"><Pager base={sel ? `/depreciation?id=${sel.r.id}${monthly ? "&view=bulanan" : ""}` : "/depreciation"} page={page} per={PER_PAGE} total={calc.length} /></div>
      </section>
      <section className="card lg:col-span-5">
        {!sel ? <Empty>Pilih aset untuk melihat jadwal.</Empty> : (<>
          <div className="flex items-center justify-between mb-2"><h2 className="font-bold">{sel.r.name}</h2>
            <div className="flex gap-1"><Link href={`/depreciation?id=${sel.r.id}&page=${page}`} className={`btn h-8 ${!monthly ? "bg-brand-navy text-white" : "bg-white border border-slate-200"}`}>Tahunan</Link><Link href={`/depreciation?id=${sel.r.id}&view=bulanan&page=${page}`} className={`btn h-8 ${monthly ? "bg-brand-navy text-white" : "bg-white border border-slate-200"}`}>Bulanan</Link></div></div>
          <div className="max-h-[480px] overflow-y-auto"><table className="w-full"><thead><tr><th className="th">{monthly ? "Bulan" : "Tahun fiskal"}</th><th className="th text-right">Susut</th><th className="th text-right">Akumulasi</th><th className="th text-right">Nilai buku</th></tr></thead><tbody>
            {monthly ? monthlySchedule(sel.i!).map((m) => (<tr key={`${m.year}-${m.month}`}><td className="td">{String(m.month).padStart(2, "0")}/{m.year}</td><td className="td text-right">{rupiah(m.amount)}</td><td className="td text-right">{rupiah(m.accumulated)}</td><td className="td text-right">{rupiah(m.bookValue)}</td></tr>))
              : yearlySchedule(sel.i!).map((y) => (<tr key={y.fiscalYear}><td className="td">{y.fiscalYear}<div className="text-[10px] text-brand-muted">{y.from} s.d. {y.to}</div></td><td className="td text-right">{rupiah(y.amount)}</td><td className="td text-right">{rupiah(y.accumulated)}</td><td className="td text-right">{rupiah(y.bookValue)}</td></tr>))}
          </tbody></table></div>
          <p className="text-[11px] text-brand-muted mt-2">Bulan mulai pakai dihitung penuh. Asumsi lengkap ada di src/lib/depreciation.ts.</p></>)}
      </section>
    </div></>);
}
