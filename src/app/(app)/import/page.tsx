import Link from "next/link";
import { Download } from "lucide-react";
import { getCtx } from "@/lib/ctx";
import { SPECS, isKind, type Kind } from "@/lib/import";
import { PageHead, Empty, Flash } from "@/components/ui";
import ImportForm from "./ImportForm";
import { deleteImportTemplate } from "./actions";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ kind?: string; err?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { supabase, org, can } = await getCtx();
  const kind: Kind = sp.kind && isKind(sp.kind) ? sp.kind : "assets";
  const spec = SPECS[kind];
  const { data: tpls } = await supabase.from("import_templates").select("id,name,mapping").eq("org_id", org.id).eq("kind", kind).order("name_key");
  const templates = (tpls ?? []).map((t: any) => ({ id: t.id as string, name: t.name as string, mapping: (t.mapping ?? {}) as Record<string, string> }));
  return (
    <>
      <PageHead title="Impor / ekspor CSV" sub="Impor data massal dari file CSV, atau unduh data sebagai CSV." />
      <Flash sp={sp} />
      <div className="flex gap-2 mb-4">
        {(Object.keys(SPECS) as Kind[]).map((k) => (
          <Link key={k} href={`/import?kind=${k}`} className={k === kind ? "btn-navy" : "btn-ghost"}>{SPECS[k].title}</Link>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="card">
          <h2 className="font-extrabold mb-3">Impor {spec.title.toLowerCase()}</h2>
          {can.write ? <ImportForm key={`${kind}:${templates.map((t) => t.id).join(",")}`} kind={kind} templates={templates} /> : <Empty>Hanya Admin dan Pengelola Aset yang bisa impor.</Empty>}
        </div>
        <div className="space-y-4">
          <div className="card">
            <h2 className="font-extrabold mb-2">Unduh</h2>
            <div className="flex flex-col gap-2">
              <a className="btn-ghost" href={`/import/template/${kind}`}><Download className="w-4 h-4" />Template kosong</a>
              <a className="btn-ghost" href={`/export/${kind}`}><Download className="w-4 h-4" />Ekspor semua {spec.title.toLowerCase()}</a>
            </div>
          </div>
          <div className="card text-xs space-y-2">
            <h2 className="font-extrabold text-sm">Template pemetaan ({templates.length})</h2>
            {templates.length === 0 ? <p className="text-brand-muted">Belum ada. Pilih file, atur pemetaan kolom, lalu simpan sebagai template untuk dipakai ulang (mis. file dari sistem lain dengan judul kolom berbeda).</p> : (
              <ul className="space-y-1">
                {templates.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">{t.name} <span className="text-brand-muted">({Object.keys(t.mapping).length} kolom)</span></span>
                    {can.write && <form action={deleteImportTemplate.bind(null, t.id, kind)}><button className="text-rose-700 font-bold hover:underline">Hapus</button></form>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="card text-xs space-y-2">
            <h2 className="font-extrabold text-sm">Aturan file</h2>
            <p>Baris pertama = judul kolom. Judul sama dengan template unduhan atau hasil ekspor otomatis terpetakan; judul lain: atur pemetaan di atas. Urutan kolom bebas, kolom yang tidak dipetakan diabaikan. Kolom wajib: {spec.cols.filter((c) => c.req).map((c) => c.label).join(", ")}.</p>
            <p>Nomor dikosongkan = dibuat otomatis. Tipe, lokasi, vendor, status, kondisi, jabatan, grup diisi dengan NAMA yang sudah ada (tidak peka huruf besar).</p>
            <p>Tanggal: yyyy-mm-dd atau dd/mm/yyyy. Angka: 1500000.50 atau 1.500.000,50. Ikut Audit: Ya/Tidak. Maksimal {spec.max} baris, 2 MB. Simpan dari Excel sebagai "CSV UTF-8".</p>
          </div>
        </div>
      </div>
    </>
  );
}
