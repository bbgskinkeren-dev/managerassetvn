import { getCtx } from "@/lib/ctx";
import { toCsv } from "@/lib/csv";
import { SPECS, isKind } from "@/lib/import";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!isKind(kind)) return new Response("Jenis tidak dikenal", { status: 404 });
  await getCtx();
  const cols = SPECS[kind].cols;
  const csv = toCsv([cols.map((c) => c.label), cols.map((c) => c.example ?? "")]);
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="template-${kind}.csv"`, "Cache-Control": "no-store" } });
}
