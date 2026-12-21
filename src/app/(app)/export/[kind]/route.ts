import { getCtx, lookup } from "@/lib/ctx";
import { toCsv, type Cell } from "@/lib/csv";
import { SPECS, isKind } from "@/lib/import";
import { fetchAll, loadRefs, refNames } from "@/lib/refs";
import { hariIni, likeSafe } from "@/lib/format";

export const dynamic = "force-dynamic";
const CAP = 50000;
const FILE: Record<string, string> = { assets: "aset", personnel: "personel", vendors: "vendor" };

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!isKind(kind)) return new Response("Jenis tidak dikenal", { status: 404 });
  const { supabase: s, org } = await getCtx();
  const sp = new URL(req.url).searchParams;
  const spec = SPECS[kind];
  const refs = await loadRefs(s, org.id, refNames(spec.cols));
  const q = likeSafe(sp.get("q") ?? "");

  const rows = await fetchAll((a, b) => {
    let qb = s.from(spec.table).select("*").eq("org_id", org.id).is("deleted_at", null);
    if (kind === "assets") {
      qb = sp.get("f") === "disposed" ? qb.not("disposed_on", "is", null) : qb.is("disposed_on", null);
      if (q) qb = qb.or(`name.ilike.%${q}%,asset_number.ilike.%${q}%,serial_number.ilike.%${q}%,brand.ilike.%${q}%,model.ilike.%${q}%`);
      if (sp.get("type")) qb = qb.eq("asset_type_id", sp.get("type"));
      if (sp.get("loc")) qb = qb.eq("location_id", sp.get("loc"));
      if (sp.get("f") === "out") qb = qb.eq("is_checked_out", true);
      if (sp.get("f") === "overdue") qb = qb.eq("is_checked_out", true).lt("due_date", hariIni());
    } else if (kind === "personnel" && q) qb = qb.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,personnel_number.ilike.%${q}%,email.ilike.%${q}%`);
    else if (kind === "vendors" && q) qb = qb.or(`name.ilike.%${q}%,vendor_number.ilike.%${q}%,contact_name.ilike.%${q}%`);
    return qb.order(spec.numberField).range(a, b);
  }, CAP);

  const head: string[] = spec.cols.map((c) => c.label);
  let extraHead: string[] = [], extra: (r: any) => Cell[] = () => [];
  if (kind === "assets") {
    const pe = await lookup(s, "personnel", rows.map((r: any) => r.custodian_id), "id,first_name,last_name");
    extraHead = ["Dipinjam", "Dipegang Oleh", "Jatuh Tempo"];
    extra = (r) => { const p = pe.get(r.custodian_id); return [r.is_checked_out ? "Ya" : "Tidak", p ? `${p.first_name} ${p.last_name ?? ""}`.trim() : "", r.due_date]; };
  }
  const body: Cell[][] = rows.map((r: any) => [
    ...spec.cols.map((c): Cell => {
      const v = r[c.field];
      if (v == null) return c.kind === "bool" ? "" : "";
      if (c.kind === "ref") return refs[c.ref!]?.byId.get(v) ?? "";
      if (c.kind === "bool") return v ? "Ya" : "Tidak";
      return v;
    }),
    ...extra(r),
  ]);
  const csv = toCsv([[...head, ...extraHead], ...body]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${FILE[kind]}-${hariIni()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
