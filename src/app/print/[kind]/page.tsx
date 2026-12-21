import { notFound } from "next/navigation";
import { getCtx } from "@/lib/ctx";
import { hariIni, tglJam } from "@/lib/format";
import { isKind, parseParams } from "@/lib/reports";
import { loadReport } from "@/lib/reportData";
import ReportTable from "@/components/ReportTable";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cetak laporan", robots: { index: false } };

/** Halaman cetak berdiri sendiri (tanpa menu). Browser: Cetak > Simpan sebagai PDF. */
export default async function PrintReport({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ kind }, sp] = await Promise.all([params, searchParams]);
  if (!isKind(kind)) notFound();
  const { supabase: s, org } = await getCtx();
  const [r, { data: set }] = await Promise.all([
    loadReport(s, org, kind, parseParams((k) => sp[k], hariIni())),
    s.from("org_settings").select("report_header,report_footer,logo_path").eq("org_id", org.id).maybeSingle(),
  ]);
  return (
    <div className="bg-white text-slate-900 min-h-screen p-6 print:p-0">
      <style>{`@page { size: A4 landscape; margin: 12mm } @media print { body { background: #fff !important } .no-print { display: none !important } }`}</style>
      <div className="no-print flex items-center justify-between mb-4 max-w-[1100px] mx-auto">
        <p className="text-xs text-slate-600">Di jendela cetak pilih <b>Simpan sebagai PDF</b>, kertas A4, skala 100%.</p>
        <PrintButton />
      </div>
      <div className="max-w-[1100px] mx-auto print:max-w-none">
        <header className="mb-3 border-b-2 border-slate-800 pb-2">
          <div className="flex items-center gap-3">
            {set?.logo_path && /* eslint-disable-next-line @next/next/no-img-element */ <img src="/org-logo" alt="" className="h-14 w-auto max-w-[180px] object-contain shrink-0" />}
            <div>
              <div className="text-xs font-bold uppercase tracking-wider">{org.name}</div>
              {set?.report_header && <div className="text-[11px] whitespace-pre-line">{set.report_header}</div>}
            </div>
          </div>
          <h1 className="text-xl font-extrabold mt-1">{r.title}</h1>
          {r.subtitle.map((l, i) => <p key={i} className="text-[11px] text-slate-600">{l}</p>)}
        </header>
        <ReportTable r={r} print />
        <footer className="mt-3 pt-2 border-t border-slate-400 text-[10px] text-slate-600 flex justify-between gap-4">
          <span className="whitespace-pre-line">{set?.report_footer ?? ""}</span>
          <span>Dicetak {tglJam(new Date().toISOString())} - {r.rows.length} baris</span>
        </footer>
      </div>
    </div>
  );
}
