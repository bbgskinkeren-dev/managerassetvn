import Link from "next/link";
import { Plus, Search, Download, Upload } from "lucide-react";
import { getCtx } from "@/lib/ctx";
import { likeSafe } from "@/lib/format";
import { PageHead, Flash, Empty, Pager } from "@/components/ui";
const PER = 25;
export default async function Vendors({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; err?: string; ok?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, can } = await getCtx();
  const page = Math.max(1, Number(sp.page) || 1); const q = likeSafe(sp.q ?? "");
  let qb = s.from("vendors").select("id,vendor_number,name,contact_name,phone,email", { count: "exact" }).eq("org_id", org.id).is("deleted_at", null);
  if (q) qb = qb.or(`name.ilike.%${q}%,vendor_number.ilike.%${q}%,contact_name.ilike.%${q}%`);
  const { data, count } = await qb.order("name").range((page - 1) * PER, page * PER - 1); const rows = data ?? [];
  return (<>
    <PageHead title="Vendor" action={<div className="flex flex-wrap gap-2"><a href={`/export/vendors?q=${encodeURIComponent(sp.q ?? "")}`} className="btn-ghost"><Download className="w-4 h-4" />Ekspor CSV</a>{can.write && <><Link href="/import?kind=vendors" className="btn-ghost"><Upload className="w-4 h-4" />Impor</Link><Link href="/vendors/new" className="btn-navy"><Plus className="w-4 h-4" />Vendor baru</Link></>}</div>} /><Flash sp={sp} />
    <form className="card !p-4 mb-4 flex gap-3"><div className="relative flex-1"><Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" /><input name="q" defaultValue={sp.q} placeholder="Cari nama, nomor, kontak..." className="input pl-9" /></div><button className="btn-navy">Cari</button></form>
    <div className="card !p-2">{rows.length === 0 ? <Empty>Belum ada vendor.</Empty> : (<div className="overflow-x-auto"><table className="w-full min-w-[600px]"><thead><tr><th className="th">Nomor</th><th className="th">Nama</th><th className="th">Kontak</th><th className="th">Telp</th><th className="th">Email</th></tr></thead><tbody>
      {rows.map((r: any) => (<tr key={r.id} className="hover:bg-brand-shell/60"><td className="td font-mono text-xs">{r.vendor_number}</td><td className="td"><Link href={`/vendors/${r.id}`} className="font-bold hover:underline">{r.name}</Link></td><td className="td">{r.contact_name ?? "-"}</td><td className="td">{r.phone ?? "-"}</td><td className="td">{r.email ?? "-"}</td></tr>))}</tbody></table></div>)}
      <div className="px-3 pb-2"><Pager base={`/vendors?q=${encodeURIComponent(sp.q ?? "")}`} page={page} per={PER} total={count ?? 0} /></div></div></>);
}
