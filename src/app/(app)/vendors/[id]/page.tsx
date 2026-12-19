import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { getCtx } from "@/lib/ctx";
import { PageHead, Flash } from "@/components/ui";
import Attachments from "@/components/Attachments";
import VendorForm from "../Form"; import { saveVendor, deleteVendor } from "../actions";
export default async function VendorDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; ok?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]); const { supabase: s, org, can } = await getCtx();
  const { data: v } = await s.from("vendors").select("*").eq("org_id", org.id).eq("id", id).is("deleted_at", null).maybeSingle(); if (!v) notFound();
  return (<><PageHead title={v.name} sub={v.vendor_number} action={can.write && <form action={deleteVendor.bind(null, id)}><button className="btn-danger"><Trash2 className="w-3.5 h-3.5" />Hapus</button></form>} /><Flash sp={sp} />
    {can.write ? <VendorForm action={saveVendor.bind(null, id)} v={v} /> : <div className="card text-sm">{v.email ?? "-"} - {v.phone ?? "-"}</div>}
    <div className="mt-5"><Attachments supabase={s} orgId={org.id} type="vendor" recordId={id} back={`/vendors/${id}`} canWrite={can.write} /></div></>);
}
