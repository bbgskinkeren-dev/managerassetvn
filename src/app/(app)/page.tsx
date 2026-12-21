import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getCtx, lookup } from "@/lib/ctx";
import { hariIni, tambahHari, tglJam, ENTRY_LABEL } from "@/lib/format";
import { Stat, Pill, Empty } from "@/components/ui";

const AUDIT_DAYS = 90;

export default async function Home() {
  const { supabase: s, org } = await getCtx();
  const today = hariIni();
  const cnt = async (q: any) => (await q).count ?? 0;
  const base = () => s.from("assets").select("id", { count: "exact", head: true }).eq("org_id", org.id).is("deleted_at", null).is("disposed_on", null);

  const [total, out, overdue, auditLate, people, vendors, hist, dueSoon] = await Promise.all([
    cnt(base()),
    cnt(base().eq("is_checked_out", true)),
    cnt(base().eq("is_checked_out", true).lt("due_date", today)),
    cnt(base().eq("include_in_audit", true).or(`audited_on.is.null,audited_on.lt.${tambahHari(today, -AUDIT_DAYS)}`)),
    cnt(s.from("personnel").select("id", { count: "exact", head: true }).eq("org_id", org.id).is("deleted_at", null)),
    cnt(s.from("vendors").select("id", { count: "exact", head: true }).eq("org_id", org.id).is("deleted_at", null)),
    s.from("asset_history").select("id,asset_id,entry_type,description,actor_name,created_at").eq("org_id", org.id).order("created_at", { ascending: false }).limit(8),
    s.from("assets").select("id,asset_number,name,due_date,custodian_id").eq("org_id", org.id).eq("is_checked_out", true).is("deleted_at", null).is("disposed_on", null).lt("due_date", today).order("due_date").limit(6),
  ]);

  const h = hist.data ?? [];
  const late = dueSoon.data ?? [];
  const [an, pn] = await Promise.all([lookup(s, "assets", h.map((x: any) => x.asset_id), "id,name,asset_number"), lookup(s, "personnel", late.map((x: any) => x.custodian_id), "id,first_name,last_name")]);
  const inHand = total - out;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <section className="lg:col-span-4 relative overflow-hidden rounded-bento p-6 text-white bg-gradient-to-b from-brand-navy via-brand-navy to-brand-teal min-h-[300px] flex flex-col justify-between shadow-lg">
        <div className="absolute -top-10 -right-10 w-44 h-44 rounded-full border-[18px] border-brand-lime opacity-90 pointer-events-none" />
        <span className="relative bg-white/10 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-semibold border border-white/15 w-fit">{org.name}</span>
        <div className="relative">
          <div className="text-5xl tracking-tight flex items-baseline gap-2"><span className="font-bold">{total}</span><span className="text-2xl font-normal text-slate-200">Aset</span></div>
          <p className="text-xs text-slate-200 mt-1">{inHand} tersedia - {out} sedang dipinjam</p>
        </div>
        <Link href="/assets/new" className="relative w-full bg-white hover:bg-slate-50 text-brand-navy p-1.5 pl-5 rounded-full flex items-center justify-between shadow-lg font-bold text-xs">
          <span>Tambah Aset Baru</span>
          <span className="w-9 h-9 rounded-full bg-brand-lime flex items-center justify-center"><ArrowUpRight className="w-4 h-4" /></span>
        </Link>
      </section>

      <section className="lg:col-span-4 card space-y-4">
        <h2 className="text-base font-bold">Ringkasan</h2>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Sedang dipinjam" value={out} />
          <Stat label="Terlambat kembali" value={overdue} tone={overdue ? "text-rose-600" : ""} />
          <Stat label={`Audit > ${AUDIT_DAYS} hari`} value={auditLate} tone={auditLate ? "text-amber-600" : ""} />
          <Stat label="Personel / Vendor" value={`${people} / ${vendors}`} />
        </div>
        <div className="card-ice !p-4 text-[11px] font-semibold leading-relaxed">Aset dihitung tanpa yang sudah dihapus. Audit terlambat = belum pernah diaudit atau terakhir lebih dari {AUDIT_DAYS} hari lalu.</div>
      </section>

      <section className="lg:col-span-4 card">
        <h2 className="text-base font-bold mb-2">Terlambat dikembalikan</h2>
        {late.length === 0 ? <Empty>Tidak ada keterlambatan.</Empty> : (
          <ul className="space-y-2">
            {late.map((a: any) => {
              const p = pn.get(a.custodian_id);
              return (
                <li key={a.id} className="p-3 bg-brand-shell rounded-2xl border border-slate-200/50">
                  <div className="flex justify-between items-center"><span className="text-[10px] font-bold text-brand-muted uppercase">{a.asset_number}</span><Pill tone="rose">Jatuh tempo {a.due_date}</Pill></div>
                  <Link href={`/assets/${a.id}`} className="text-sm font-bold hover:underline">{a.name}</Link>
                  <div className="text-[11px] text-brand-muted">{p ? `${p.first_name} ${p.last_name ?? ""}` : "-"}</div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="lg:col-span-12 card">
        <h2 className="text-base font-bold mb-2">Aktivitas terbaru</h2>
        {h.length === 0 ? <Empty>Belum ada aktivitas.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[520px]"><thead><tr><th className="th">Waktu</th><th className="th">Jenis</th><th className="th">Aset</th><th className="th">Oleh</th></tr></thead><tbody>
            {h.map((x: any) => (
              <tr key={x.id}><td className="td">{tglJam(x.created_at)}</td><td className="td"><Pill tone="sky">{ENTRY_LABEL[x.entry_type] ?? x.entry_type}</Pill></td>
                <td className="td"><Link className="font-semibold hover:underline" href={`/assets/${x.asset_id}`}>{an.get(x.asset_id)?.name ?? x.asset_id}</Link></td><td className="td">{x.actor_name ?? "-"}</td></tr>
            ))}
          </tbody></table></div>
        )}
      </section>
    </div>
  );
}
