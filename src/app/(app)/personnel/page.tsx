import Link from "next/link";
import { Plus, Search, Download, Upload } from "lucide-react";
import { getCtx, lookup } from "@/lib/ctx";
import { likeSafe } from "@/lib/format";
import { PageHead, Flash, Empty, Pager, Pill } from "@/components/ui";
const PER = 25;
export default async function PersonnelList({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; err?: string; ok?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, can } = await getCtx();
  const page = Math.max(1, Number(sp.page) || 1); const q = likeSafe(sp.q ?? "");
  let qb = s.from("personnel").select("id,personnel_number,first_name,last_name,email,status_id,job_title_id", { count: "exact" }).eq("org_id", org.id).is("deleted_at", null);
  if (q) qb = qb.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,personnel_number.ilike.%${q}%,email.ilike.%${q}%`);
  const { data, count } = await qb.order("first_name").range((page - 1) * PER, page * PER - 1);
  const rows = data ?? [];
  const pv = await lookup(s, "picklist_values", rows.flatMap((r: any) => [r.status_id, r.job_title_id]), "id,display_text,code");
  return (<>
    <PageHead title="Karyawan" action={<div className="flex flex-wrap gap-2"><a href={`/export/personnel?q=${encodeURIComponent(sp.q ?? "")}`} className="btn-ghost"><Download className="w-4 h-4" />Ekspor CSV</a>{can.write && <><Link href="/import?kind=personnel" className="btn-ghost"><Upload className="w-4 h-4" />Impor</Link><Link href="/personnel/new" className="btn-navy"><Plus className="w-4 h-4" />Karyawan baru</Link></>}</div>} />
    <Flash sp={sp} />
    <form className="card !p-4 mb-4 flex gap-3"><div className="relative flex-1"><Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" /><input name="q" defaultValue={sp.q} placeholder="Cari nama, nomor, email..." className="input pl-9" /></div><button className="btn-navy">Cari</button></form>
    <div className="card !p-2">{rows.length === 0 ? <Empty>Belum ada karyawan.</Empty> : (
      <div className="overflow-x-auto"><table className="w-full min-w-[640px]"><thead><tr><th className="th">Nomor</th><th className="th">Nama</th><th className="th">Jabatan</th><th className="th">Email</th><th className="th">Status</th></tr></thead><tbody>
        {rows.map((r: any) => (<tr key={r.id} className="hover:bg-brand-shell/60"><td className="td font-mono text-xs">{r.personnel_number}</td><td className="td"><Link href={`/personnel/${r.id}`} className="font-bold hover:underline">{r.first_name} {r.last_name}</Link></td>
          <td className="td">{pv.get(r.job_title_id)?.display_text ?? "-"}</td><td className="td">{r.email ?? "-"}</td><td className="td">{pv.get(r.status_id) ? <Pill tone={pv.get(r.status_id).code === "active" ? "emerald" : "slate"}>{pv.get(r.status_id).display_text}</Pill> : "-"}</td></tr>))}
      </tbody></table></div>)}
      <div className="px-3 pb-2"><Pager base={`/personnel?q=${encodeURIComponent(sp.q ?? "")}`} page={page} per={PER} total={count ?? 0} /></div></div>
  </>);
}
