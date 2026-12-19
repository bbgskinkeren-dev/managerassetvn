"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { parseCsv } from "@/lib/csv";
import { SPECS, buildRows, isKind, type RowError } from "@/lib/import";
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

  const spec = SPECS[kind];
  const refs = await loadRefs(s, org.id, refNames(spec.cols));
  const built = buildRows(kind, parseCsv(await readText(f)), refs);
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
