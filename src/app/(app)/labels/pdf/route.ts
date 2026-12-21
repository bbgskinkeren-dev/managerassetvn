import { getCtx } from "@/lib/ctx";
import { CAPTIONS, LabelError, renderLabels, type Caption, type LabelItem } from "@/lib/label";
import { assetFromScan } from "@/lib/scan";
import { presetById } from "@/lib/labelLayout";
import { hariIni } from "@/lib/format";

export const dynamic = "force-dynamic";
const MAX_LABELS = 2000;
const text = (msg: string, status = 400) => new Response(msg, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
const int = (v: FormDataEntryValue | null, d: number, lo: number, hi: number) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const mm = (v: FormDataEntryValue | null) => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? Math.min(20, Math.max(-20, n)) : 0; };

/** id + semua keturunannya (pohon tipe/lokasi). */
function subtree(rows: { id: string; parent_id: string | null }[], root: string): string[] {
  const kids = new Map<string, string[]>();
  rows.forEach((r) => { if (r.parent_id) kids.set(r.parent_id, [...(kids.get(r.parent_id) ?? []), r.id]); });
  const out = [root]; for (let i = 0; i < out.length; i++) out.push(...(kids.get(out[i]) ?? []));
  return out;
}

export async function POST(req: Request) {
  const { supabase: s, org } = await getCtx();
  const fd = await req.formData();
  const source = String(fd.get("source") ?? "nums");
  const copies = int(fd.get("copies"), 1, 1, 50);
  let assets: LabelItem[] = [];

  if (source === "nums") {
    const tokens = [...new Set(String(fd.get("nums") ?? "").split(/[\s,;]+/).map((x) => assetFromScan(x.trim())).filter(Boolean))];
    if (!tokens.length) return text("Isi minimal satu nomor aset.");
    if (tokens.length > MAX_LABELS) return text(`Maksimal ${MAX_LABELS} nomor.`);
    const found = new Map<string, LabelItem>();
    for (let i = 0; i < tokens.length; i += 200) {
      const { data, error } = await s.from("assets").select("asset_number,name").eq("org_id", org.id).is("deleted_at", null).in("asset_number", tokens.slice(i, i + 200));
      if (error) return text(error.message, 500);
      (data ?? []).forEach((r: any) => found.set(r.asset_number, { number: r.asset_number, name: r.name }));
    }
    const missing = tokens.filter((t) => !found.has(t));
    if (missing.length) return text(`Nomor tidak ditemukan (${missing.length}): ${missing.slice(0, 10).join(", ")}${missing.length > 10 ? ", ..." : ""}`, 422);
    assets = tokens.map((t) => found.get(t)!);
  } else if (source === "type" || source === "loc") {
    const id = String(fd.get(source === "type" ? "type" : "loc") ?? "");
    if (!id) return text(source === "type" ? "Pilih tipe aset." : "Pilih lokasi.");
    const table = source === "type" ? "asset_types" : "locations", col = source === "type" ? "asset_type_id" : "location_id";
    const { data: tree } = await s.from(table).select("id,parent_id").eq("org_id", org.id);
    const ids = subtree(tree ?? [], id);
    const { data, count, error } = await s.from("assets").select("asset_number,name", { count: "exact" }).eq("org_id", org.id).is("deleted_at", null).in(col, ids).order("asset_number").range(0, MAX_LABELS - 1);
    if (error) return text(error.message, 500);
    if ((count ?? 0) > MAX_LABELS) return text(`Terlalu banyak aset (${count}). Maksimal ${MAX_LABELS} label per PDF, persempit pilihan.`, 422);
    assets = (data ?? []).map((r: any) => ({ number: r.asset_number, name: r.name }));
    if (!assets.length) return text("Tidak ada aset di pilihan itu.", 422);
  } else return text("Sumber tidak dikenal.");

  // QR (satu-satunya jenis kode): isi link halaman publik. Aset yang halaman publiknya dimatikan tetap berisi nomor saja.
  {
    const base = (process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin).replace(/\/+$/, "");
    const links = new Map<string, string>();
    for (let i = 0; i < assets.length; i += 200) {
      const { data, error } = await s.from("assets").select("asset_number,public_token").eq("org_id", org.id).eq("public_page", true).is("deleted_at", null).in("asset_number", assets.slice(i, i + 200).map((a) => a.number));
      if (error) return text(error.message, 500);
      (data ?? []).forEach((r: any) => links.set(r.asset_number, `${base}/a/${r.public_token}?n=${encodeURIComponent(r.asset_number)}`));
    }
    assets = assets.map((a) => ({ ...a, url: links.get(a.number) }));
  }

  const items = assets.flatMap((a) => Array.from({ length: copies }, () => a));
  if (items.length > MAX_LABELS) return text(`Total ${items.length} label melebihi batas ${MAX_LABELS}. Kurangi salinan.`, 422);
  const preset = String(fd.get("preset") ?? "");
  if (!presetById(preset)) return text("Pilih ukuran kertas label.");

  try {
    const pdf = await renderLabels(items, {
      preset, start: int(fd.get("start"), 1, 1, 1000), org: org.name,
      caption: (CAPTIONS as string[]).includes(String(fd.get("caption"))) ? (String(fd.get("caption")) as Caption) : "number", border: fd.get("border") === "on", frame: fd.get("frame") === "on",
      dx: mm(fd.get("dx")), dy: mm(fd.get("dy")),
    });
    return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="label-aset-${hariIni()}.pdf"`, "Cache-Control": "no-store", "X-Label-Count": String(items.length) } });
  } catch (e) {
    if (e instanceof LabelError) return text(e.message, 422);
    return text("Gagal membuat PDF.", 500);
  }
}
