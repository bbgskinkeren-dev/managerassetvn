import { parseNumber, parseDate, parseBool, unguard } from "./csv.ts";

export type Kind = "assets" | "personnel" | "vendors";
export type RefName = "asset_types" | "locations" | "vendors" | "pgroups" | "status" | "condition" | "method" | "job" | "pstatus";
export type Col = { label: string; field: string; kind?: "text" | "num" | "date" | "bool" | "email" | "ref"; ref?: RefName; req?: boolean; example?: string };

const t = (label: string, field: string, example = "", req = false): Col => ({ label, field, example, req });
const n = (label: string, field: string, example = ""): Col => ({ label, field, kind: "num", example });
const d = (label: string, field: string, example = ""): Col => ({ label, field, kind: "date", example });
const r = (label: string, field: string, ref: RefName, example = ""): Col => ({ label, field, kind: "ref", ref, example });

export const SPECS: Record<Kind, { title: string; table: string; numberField: string; max: number; cols: Col[] }> = {
  assets: {
    title: "Aset", table: "assets", numberField: "asset_number", max: 2000,
    cols: [
      t("Nomor Aset", "asset_number", "(kosong = otomatis)"), t("Nama", "name", "Laptop Kerja 14 inci", true),
      r("Tipe", "asset_type_id", "asset_types", "Komputer"), r("Lokasi", "location_id", "locations", "Kantor Pusat"),
      t("Pabrikan", "manufacturer"), t("Merek", "brand", "Lenovo"), t("Model", "model", "ThinkPad E14"), t("Nomor Seri", "serial_number", "SN123456"),
      r("Status", "status_id", "status", "Aktif"), r("Kondisi", "condition_id", "condition", "Baik"), t("Catatan", "notes"),
      r("Vendor", "vendor_id", "vendors"), t("Kode Akun", "account_code"), t("Nomor PO", "po_number"),
      n("Harga Beli", "purchase_price", "15000000"), n("Nilai Pasar", "market_value"), n("Nilai Sisa", "scrap_value", "1500000"),
      d("Tanggal Beli", "purchased_on", "2026-01-15"), d("Mulai Dipakai", "in_service_on", "2026-01-20"), d("Garansi Berakhir", "warranty_ends_on", "2028-01-15"),
      n("Masa Manfaat (tahun)", "recovery_period_years", "5"), r("Metode Depresiasi", "depreciation_method_id", "method"),
      { label: "Ikut Audit", field: "include_in_audit", kind: "bool", example: "Ya" },
    ],
  },
  personnel: {
    title: "Personel", table: "personnel", numberField: "personnel_number", max: 2000,
    cols: [
      t("Nomor Personel", "personnel_number", "(kosong = otomatis)"), t("Nama Depan", "first_name", "Budi", true), t("Nama Belakang", "last_name", "Santoso"),
      { label: "Email", field: "email", kind: "email", example: "budi@contoh.id" }, t("Telepon Kantor", "work_phone"), t("Telepon Rumah", "home_phone"), t("Ponsel", "mobile_phone", "0812xxxx"),
      r("Jabatan", "job_title_id", "job"), r("Grup", "group_id", "pgroups"), r("Status", "status_id", "pstatus", "Aktif"), t("Catatan", "notes"),
    ],
  },
  vendors: {
    title: "Vendor", table: "vendors", numberField: "vendor_number", max: 2000,
    cols: [
      t("Nomor Vendor", "vendor_number", "(kosong = otomatis)"), t("Nama", "name", "Toko Komputer Maju", true), t("Telepon", "phone"), t("Situs Web", "website"),
      t("Kontak", "contact_name"), { label: "Email", field: "email", kind: "email" }, t("Alamat 1", "address1"), t("Alamat 2", "address2"),
      t("Kota", "city"), t("Provinsi", "state"), t("Kode Pos", "postal_code"), t("Negara", "country", "Indonesia"), t("Catatan", "notes"),
    ],
  },
};

export const isKind = (k: string): k is Kind => k in SPECS;

/** Kunci tabel referensi. byName: nama (huruf kecil) -> daftar id (lebih dari 1 = ambigu). */
export type Refs = Partial<Record<RefName, { byName: Map<string, string[]>; byId: Map<string, string> }>>;
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export const mkRef = (rows: { id: string; names: string[] }[]) => {
  const byName = new Map<string, string[]>(), byId = new Map<string, string>();
  for (const x of rows) {
    byId.set(x.id, x.names[0]);
    for (const nm of new Set(x.names.filter(Boolean).map((v) => v.trim().toLowerCase()))) byName.set(nm, [...(byName.get(nm) ?? []), x.id]);
  }
  return { byName, byId };
};

export const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type RowError = { row: number; msg: string };
export type Built = { rows: Record<string, unknown>[]; errors: RowError[]; ignored: string[]; total: number; fatal?: string };

/**
 * Ubah hasil parseCsv jadi baris siap insert. Murni (tanpa DB) supaya bisa diuji.
 * `row` pada error = nomor baris di spreadsheet (header = 1).
 */
export function buildRows(kind: Kind, parsed: string[][], refs: Refs): Built {
  const spec = SPECS[kind];
  const out: Built = { rows: [], errors: [], ignored: [], total: 0 };
  if (parsed.length === 0) return { ...out, fatal: "File kosong." };
  const head = parsed[0].map((h) => norm(unguard(h)));
  const idx = new Map<string, number>(); // field -> kolom
  const known = new Set<string>();
  for (const c of spec.cols) known.add(norm(c.label));
  for (const c of spec.cols) { const i = head.indexOf(norm(c.label)); if (i >= 0) idx.set(c.field, i); }
  out.ignored = parsed[0].filter((h, i) => h.trim() && !known.has(head[i]));
  for (const c of spec.cols) if (c.req && !idx.has(c.field)) return { ...out, fatal: `Kolom wajib "${c.label}" tidak ada di baris judul.` };

  const seen = new Set<string>();
  parsed.slice(1).forEach((cells, k) => {
    const row = k + 2;
    if (cells.every((x) => x.trim() === "")) return;
    out.total++;
    const rec: Record<string, unknown> = {};
    const errs: string[] = [];
    for (const c of spec.cols) {
      const raw = unguard((cells[idx.get(c.field) ?? -1] ?? "").trim());
      if (!idx.has(c.field)) { if (c.kind === "bool") rec[c.field] = true; else rec[c.field] = c.field === spec.numberField ? "" : null; continue; }
      if (raw === "") {
        if (c.req) errs.push(`"${c.label}" wajib diisi`);
        rec[c.field] = c.kind === "bool" ? true : c.field === spec.numberField ? "" : null;
        continue;
      }
      switch (c.kind) {
        case "num": { const v = parseNumber(raw); if (v === undefined) errs.push(`"${c.label}" bukan angka: ${raw}`); else if (c.field === "recovery_period_years" && v !== null && v <= 0) errs.push(`"${c.label}" harus lebih dari 0`); else rec[c.field] = v; break; }
        case "date": { const v = parseDate(raw); if (v === undefined) errs.push(`"${c.label}" bukan tanggal valid (pakai yyyy-mm-dd atau dd/mm/yyyy): ${raw}`); else rec[c.field] = v; break; }
        case "bool": { const v = parseBool(raw); if (v === undefined) errs.push(`"${c.label}" harus Ya atau Tidak: ${raw}`); else rec[c.field] = v ?? true; break; }
        case "email": if (!RE_EMAIL.test(raw)) errs.push(`"${c.label}" tidak valid: ${raw}`); else rec[c.field] = raw; break;
        case "ref": {
          const ids = refs[c.ref!]?.byName.get(raw.toLowerCase());
          if (!ids) errs.push(`${c.label} "${raw}" tidak ditemukan (buat dulu di Master/Pengaturan)`);
          else if (ids.length > 1) errs.push(`${c.label} "${raw}" ambigu (ada ${ids.length} dengan nama sama)`);
          else rec[c.field] = ids[0];
          break;
        }
        default: rec[c.field] = raw;
      }
    }
    const no = String(rec[spec.numberField] ?? "");
    if (no) {
      const key = no.toLowerCase();
      if (seen.has(key)) errs.push(`nomor "${no}" dobel di file`); else seen.add(key);
    }
    if (errs.length) out.errors.push({ row, msg: errs.join("; ") }); else out.rows.push(rec);
  });
  if (out.total === 0) out.fatal = "Tidak ada baris data.";
  else if (out.total > spec.max) out.fatal = `Maksimal ${spec.max} baris per impor (file punya ${out.total}). Pecah file.`;
  return out;
}
