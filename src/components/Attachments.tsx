import { FileText, Trash2, Download } from "lucide-react";
import { Empty } from "@/components/ui";
import { tgl } from "@/lib/format";
import { sizeLabel, MAX_PER_RECORD } from "@/lib/attach";
import { deleteAttachment } from "@/app/(app)/attachments/actions";
import UploadForm from "./UploadForm";

/** Panel foto + lampiran untuk satu data. Server component; tulis hanya admin/manager. */
export default async function Attachments({ supabase, orgId, type, recordId, back, canWrite }: {
  supabase: any; orgId: string; type: "asset" | "personnel" | "vendor" | "service"; recordId: string; back: string; canWrite: boolean;
}) {
  const { data } = await supabase.from("attachments").select("id,file_name,size_bytes,is_picture,created_at")
    .eq("org_id", orgId).eq("record_type", type).eq("record_id", recordId).order("created_at", { ascending: false }).limit(MAX_PER_RECORD);
  const rows: any[] = data ?? [];
  const pics = rows.filter((r) => r.is_picture), docs = rows.filter((r) => !r.is_picture);
  return (
    <section className="card">
      <h2 className="font-bold mb-2">Foto &amp; lampiran</h2>
      {rows.length === 0 && <Empty>Belum ada foto atau lampiran.</Empty>}
      {pics.length > 0 && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-3">
          {pics.map((p) => (
            <li key={p.id} className="relative group">
              <a href={`/files/${p.id}`} target="_blank" rel="noopener" title={p.file_name}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/files/${p.id}`} alt={p.file_name} loading="lazy" className="w-full aspect-square object-cover rounded-2xl border border-slate-200" />
              </a>
              {canWrite && (
                <form action={deleteAttachment.bind(null, p.id, back)} className="absolute top-1.5 right-1.5">
                  <button aria-label={`Hapus ${p.file_name}`} className="w-7 h-7 rounded-full bg-white/90 text-rose-700 border border-rose-200 grid place-items-center"><Trash2 className="w-3.5 h-3.5" /></button>
                </form>)}
            </li>))}
        </ul>)}
      {docs.length > 0 && (
        <ul className="space-y-2">
          {docs.map((d) => (
            <li key={d.id} className="p-3 bg-brand-shell rounded-2xl flex items-center gap-3">
              <FileText className="w-4 h-4 shrink-0 text-brand-muted" />
              <div className="min-w-0 flex-1">
                <a href={`/files/${d.id}`} target="_blank" rel="noopener" className="font-semibold text-sm hover:underline break-all">{d.file_name}</a>
                <div className="text-[11px] text-brand-muted">{sizeLabel(d.size_bytes)} - {tgl(d.created_at)}</div>
              </div>
              <a href={`/files/${d.id}?dl=1`} aria-label={`Unduh ${d.file_name}`} className="btn-ghost h-8 px-2"><Download className="w-3.5 h-3.5" /></a>
              {canWrite && (
                <form action={deleteAttachment.bind(null, d.id, back)}>
                  <button aria-label={`Hapus ${d.file_name}`} className="btn-danger h-8 px-2"><Trash2 className="w-3.5 h-3.5" /></button>
                </form>)}
            </li>))}
        </ul>)}
      {canWrite && <UploadForm recordType={type} recordId={recordId} back={back} />}
      {canWrite && <p className="text-[11px] text-brand-muted mt-2">Maks 4 MB per file, {MAX_PER_RECORD} file per data. Foto besar diperkecil otomatis.</p>}
    </section>
  );
}
