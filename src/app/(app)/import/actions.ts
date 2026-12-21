"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { parseCsv } from "@/lib/csv";
import { SPECS, buildRows, isKind, cleanMapping, cleanTemplateName, type RowError, type Mapping } from "@/lib/import";
import { fail, done } from "@/lib/go";
import { loadRefs, refNames } from "@/lib/refs";

export type ImportResult = { mode: "check" | "import"; kind: string; total: number; valid: number; errors: RowError[]; ignored: string[]; inserted?: number; fatal?: string } | null;

const MAX_BYTES = 2 * 1024 * 1024;

async function readText(f: File): Promise<string> {
  const buf = await f.arrayBuffer();
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch { return new TextDecoder("windows-1252").decode(buf); } // CSV lama dari Excel
}

export async function runImport(_: ImportResult, fd: FormData): Promise<ImportResult> {
  const kind = String(fd.get("kind") ?? "");
  const mode = fd.get("mode") === "import" ? "import" : "check";
  const bad = (fatal: string): ImportResult => ({ mode, kind, total: 0, valid: 0, errors: [], ignored: [], fatal });
  if (!isKind(kind)) return bad("Jenis data tidak dikenal.");
  const { supabase: s, org, can } = await getCtx();
  if (!can.write) return bad("Peran Anda tidak boleh impor data.");
  const f = fd.get("file");
  if (!(f instanceof File) || f.size === 0) return bad("Pilih file CSV dulu.");
  if (f.size > MAX_BYTES) return bad("File terlalu besar (maks 2 MB).");

  // pemetaan kolom dari form (template atau manual); tanpa itu = cocokkan judul kolom dengan label
  let mapping: Mapping | undefined;
  const mraw = fd.get("mapping");
  if (typeof mraw === "string" && mraw.trim()) {
    let obj: unknown; try { obj = JSON.parse(mraw); } catch { return bad("Pemetaan kolom tidak valid."); }
    const m = cleanMapping(kind, obj); if (!m.ok) return bad(m.error);
    mapping = m.mapping;
  }

  const spec = SPECS[kind];
  const refs = await loadRefs(s, org.id, refNames(spec.cols));
  const built = buildRows(kind, parseCsv(await readText(f)), refs, mapping);
  const res: NonNullable<ImportResult> = { mode, kind, total: built.total, valid: built.rows.length, errors: built.errors, ignored: built.ignored, fatal: built.fatal };
  if (built.fatal) return res;

  // nomor yang sudah dipakai di database
  const nums = built.rows.map((r) => String(r[spec.numberField] ?? "")).filter(Boolean);
  if (nums.length) {
    const taken = new Set<string>();
    for (let i = 0; i < nums.length; i += 200) {
      const { data } = await s.from(spec.table).select(spec.numberField).eq("org_id", org.id).is("deleted_at", null).in(spec.numberField, nums.slice(i, i + 200));
      (data ?? []).forEach((x: any) => taken.add(String(x[spec.numberField]).toLowerCase()));
    }
    if (taken.size) {
      const keep: Record<string, unknown>[] = [];
      built.rows.forEach((r) => { const n = String(r[spec.numberField] ?? ""); if (n && taken.has(n.toLowerCase())) res.errors.push({ row: 0, msg: `nomor "${n}" sudah dipakai di database` }); else keep.push(r); });
      built.rows = keep; res.valid = keep.length;
    }
  }

  if (mode === "check" || res.errors.length) return res; // semua-atau-tidak-sama-sekali
  const { error } = await s.from(spec.table).insert(built.rows.map((r) => ({ ...r, org_id: org.id })));
  if (error) return { ...res, fatal: error.code === "23505" ? "Ada nomor yang bentrok saat simpan. Tidak ada data yang masuk." : `Gagal simpan: ${error.message}. Tidak ada data yang masuk.` };
  revalidatePath(`/${kind}`);
  return { ...res, inserted: built.rows.length };
}

export type TemplateResult = { ok: true; msg: string } | { ok: false; error: string };

/** Simpan pemetaan sebagai template. Nama sama (tak peka huruf besar) = ganti isinya. Hanya admin/manager (RLS juga menjaga). */
export async function saveImportTemplate(kind: string, name: string, mappingJson: string): Promise<TemplateResult> {
  if (!isKind(kind)) return { ok: false, error: "Jenis data tidak dikenal." };
  const { supabase: s, org, can } = await getCtx();
  if (!can.write) return { ok: false, error: "Peran Anda tidak boleh menyimpan template." };
  const n = cleanTemplateName(name); if (!n.ok) return n;
  let obj: unknown; try { obj = JSON.parse(mappingJson); } catch { return { ok: false, error: "Pemetaan kolom tidak valid." }; }
  const m = cleanMapping(kind, obj); if (!m.ok) return m;
  const { data: old } = await s.from("import_templates").select("id").eq("org_id", org.id).eq("kind", kind).eq("name_key", n.value.toLowerCase()).maybeSingle();
  const { error } = await s.from("import_templates").upsert({ org_id: org.id, kind, name: n.value, mapping: m.mapping }, { onConflict: "org_id,kind,name_key" });
  if (error) return { ok: false, error: error.code === "23514" ? error.message : `Gagal simpan template: ${error.message}` };
  revalidatePath("/import");
  return { ok: true, msg: old ? `Template "${n.value}" diganti.` : `Template "${n.value}" disimpan.` };
}

export async function deleteImportTemplate(id: string, kind: string) {
  const back = `/import?kind=${isKind(kind) ? kind : "assets"}`;
  const { supabase: s, org, can } = await getCtx();
  if (!can.write) fail(back, "Peran Anda tidak boleh menghapus template.");
  if (!/^[0-9a-f-]{36}$/i.test(id)) fail(back, "Template tidak ditemukan.");
  const { data, error } = await s.from("import_templates").delete().eq("org_id", org.id).eq("id", id).select("id");
  if (error) fail(back, error.message);
  if (!data?.length) fail(back, "Template tidak ditemukan.");
  revalidatePath("/import");
  done(back, "Template dihapus.");
}
