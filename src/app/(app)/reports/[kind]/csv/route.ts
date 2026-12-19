import { getCtx } from "@/lib/ctx";
import { toCsv } from "@/lib/csv";
import { hariIni } from "@/lib/format";
import { isKind, parseParams, reportRows } from "@/lib/reports";
import { loadReport } from "@/lib/reportData";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!isKind(kind)) return new Response("Laporan tidak dikenal", { status: 404 });
  const { supabase: s, org } = await getCtx();
  const sp = new URL(req.url).searchParams;
  const r = await loadReport(s, org, kind, parseParams((k) => sp.get(k), hariIni()));
  return new Response(toCsv(reportRows(r)), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="laporan-${kind}-${hariIni()}.csv"`, "Cache-Control": "no-store" },
  });
}
