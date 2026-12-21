import Link from "next/link";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { getCtx } from "@/lib/ctx";
import { tgl, hariIni } from "@/lib/format";
import { PageHead, Flash, Empty, Pill } from "@/components/ui";
import Attachments from "@/components/Attachments";
import PersonnelForm from "../Form"; import { personnelOpts } from "../opts"; import { savePersonnel, deletePersonnel } from "../actions";
export default async function PersonnelDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; ok?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]); const { supabase: s, org, can } = await getCtx();
  const { data: p } = await s.from("personnel").select("*").eq("org_id", org.id).eq("id", id).is("deleted_at", null).maybeSingle(); if (!p) notFound();
  const { data: held } = await s.from("assets").select("id,asset_number,name,due_date").eq("org_id", org.id).eq("custodian_id", id).is("deleted_at", null).order("due_date");
  const today = hariIni();
  return (<>
    <PageHead title={`${p.first_name} ${p.last_name ?? ""}`} sub={p.personnel_number} action={can.write && <form action={deletePersonnel.bind(null, id)}><button className="btn-danger"><Trash2 className="w-3.5 h-3.5" />Hapus</button></form>} />
    <Flash sp={sp} />
    <div className="grid lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7">{can.write ? <PersonnelForm action={savePersonnel.bind(null, id)} p={p} {...await personnelOpts(s, org.id, { job: p.job_title_id, status: p.status_id })} /> : <div className="card text-sm">{p.email ?? "-"} - {p.mobile_phone ?? "-"}</div>}</div>
      <section className="card lg:col-span-5"><h2 className="font-bold mb-2">Aset dipegang</h2>
        {(held ?? []).length === 0 ? <Empty>Tidak memegang aset.</Empty> : (<ul className="space-y-2">{held!.map((a: any) => (
          <li key={a.id} className="p-3 bg-brand-shell rounded-2xl flex justify-between items-center"><div><Link href={`/assets/${a.id}`} className="font-bold text-sm hover:underline">{a.name}</Link><div className="text-[11px] text-brand-muted">{a.asset_number}</div></div>
            <Pill tone={a.due_date && a.due_date < today ? "rose" : "slate"}>{tgl(a.due_date)}</Pill></li>))}</ul>)}
        {can.circulate && (held ?? []).length > 0 && <Link className="btn-lime mt-3" href="/circulation?tab=in">Pengembalian</Link>}
      </section>
    </div>
    <div className="mt-5"><Attachments supabase={s} orgId={org.id} type="personnel" recordId={id} back={`/personnel/${id}`} canWrite={can.write} /></div></>);
}
