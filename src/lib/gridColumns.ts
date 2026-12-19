// Kolom daftar aset per user (2F). Murni: tanpa DB.
import { rupiah, tgl } from "./format.ts";
import { display, type CField } from "./customFields.ts";

export type Col = { key: string; label: string; db: string[]; sort?: string };
// db = kolom tabel assets yang harus di-select; sort = kolom untuk ORDER BY (kosong = tidak bisa diurut)
export const CATALOG: Col[] = [
  { key: "number", label: "Nomor", db: ["asset_number"], sort: "asset_number" },
  { key: "name", label: "Nama", db: ["name", "brand", "model"], sort: "name" },
  { key: "type", label: "Tipe", db: ["asset_type_id"] },
  { key: "location", label: "Lokasi", db: ["location_id"] },
  { key: "status", label: "Status", db: ["status_id"] },
  { key: "condition", label: "Kondisi", db: ["condition_id"] },
  { key: "manufacturer", label: "Pabrikan", db: ["manufacturer"], sort: "manufacturer" },
  { key: "brand", label: "Merek", db: ["brand"], sort: "brand" },
  { key: "model", label: "Model", db: ["model"], sort: "model" },
  { key: "serial", label: "No. seri", db: ["serial_number"], sort: "serial_number" },
  { key: "custodian", label: "Dipegang", db: ["custodian_id", "is_checked_out", "due_date"] },
  { key: "due_date", label: "Jatuh tempo", db: ["due_date"], sort: "due_date" },
  { key: "audited_on", label: "Audit terakhir", db: ["audited_on"], sort: "audited_on" },
  { key: "vendor", label: "Vendor", db: ["vendor_id"] },
  { key: "purchased_on", label: "Tgl beli", db: ["purchased_on"], sort: "purchased_on" },
  { key: "purchase_price", label: "Harga beli", db: ["purchase_price"], sort: "purchase_price" },
  { key: "warranty_ends_on", label: "Garansi s.d.", db: ["warranty_ends_on"], sort: "warranty_ends_on" },
  { key: "next_service", label: "Servis berikutnya", db: ["next_service_due_on"], sort: "next_service_due_on" },
  { key: "account_code", label: "Kode akun", db: ["account_code"], sort: "account_code" },
  { key: "po_number", label: "No. PO", db: ["po_number"], sort: "po_number" },
];
export const DEFAULT_KEYS = ["number", "name", "type", "location", "status", "custodian"];
export const MAX_COLS = 40;
export const cfKey = (id: string) => `cf:${id}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const byKey = new Map(CATALOG.map((c) => [c.key, c]));

export const isCustomKey = (k: string) => k.startsWith("cf:") && UUID.test(k.slice(3));

/** Buang kunci tak dikenal / field kustom yang sudah dihapus, dedupe, paksa kolom "name" ada (tautan ke detail). Kosong -> default. */
export function cleanColumns(raw: unknown, customIds: Set<string>): string[] {
  const out: string[] = []; const seen = new Set<string>();
  if (Array.isArray(raw)) for (const k of raw) {
    if (typeof k !== "string" || seen.has(k)) continue;
    if (!(byKey.has(k) || (isCustomKey(k) && customIds.has(k.slice(3))))) continue;
    seen.add(k); out.push(k);
  }
  if (!out.length) return [...DEFAULT_KEYS];
  if (!seen.has("name")) out.splice(Math.min(1, out.length), 0, "name");
  return out.slice(0, MAX_COLS);
}

/** Baca form pilihan kolom: col_<key>=on + pos_<key>=urutan. Tanpa posisi -> setelah yang berposisi, ikut urutan katalog. */
export function parseColumnsForm(get: (k: string) => string | null | undefined, custom: CField[]): string[] {
  const all = [...CATALOG.map((c) => c.key), ...custom.map((f) => cfKey(f.id))];
  const picked = all.map((k, i) => ({ k, i, p: Number((get(`pos_${k}`) ?? "").trim()), on: get(`col_${k}`) === "on" })).filter((x) => x.on);
  const pos = (x: { p: number }) => (Number.isFinite(x.p) && x.p > 0 ? x.p : Infinity);
  picked.sort((a, b) => (pos(a) === pos(b) ? a.i - b.i : pos(a) - pos(b)));
  return cleanColumns(picked.map((x) => x.k), new Set(custom.map((f) => f.id)));
}

/** Kolom tabel assets yang perlu diambil. Selalu: id, nomor, nama, status pinjam. */
export function selectList(keys: string[]): string {
  const s = new Set(["id", "asset_number", "name", "is_checked_out", "due_date", "custodian_id"]);
  for (const k of keys) { if (isCustomKey(k)) s.add("custom"); else byKey.get(k)?.db.forEach((c) => s.add(c)); }
  return [...s].join(",");
}

/** Kolom ORDER BY dari ?sort=. Hanya kolom yang sedang tampil dan bisa diurut; selain itu nomor aset. */
export function sortFor(sort: string | undefined, dir: string | undefined, keys: string[]): { col: string; asc: boolean; key: string | null } {
  const c = sort && keys.includes(sort) ? byKey.get(sort) : undefined;
  if (!c?.sort) return { col: "asset_number", asc: true, key: null };
  return { col: c.sort, asc: dir !== "desc", key: c.key };
}

export type Maps = { types: Map<string, any>; locs: Map<string, any>; pick: Map<string, any>; vendors: Map<string, any>; people: Map<string, any>; custom: Map<string, CField> };
const nm = (m: Map<string, any>, id: string | null, f = "name") => (id ? m.get(id)?.[f] ?? "-" : "-");

/** Teks sel untuk kolom biasa (kolom name/status/custodian digambar khusus di halaman, tapi tetap punya teks di sini untuk uji/ekspor). */
export function cellText(key: string, r: any, m: Maps): string {
  if (isCustomKey(key)) { const f = m.custom.get(key.slice(3)); return f ? display(f, r.custom?.[f.id]) : "-"; }
  switch (key) {
    case "number": return r.asset_number;
    case "name": return r.name;
    case "type": return nm(m.types, r.asset_type_id);
    case "location": return nm(m.locs, r.location_id);
    case "status": return nm(m.pick, r.status_id, "display_text");
    case "condition": return nm(m.pick, r.condition_id, "display_text");
    case "vendor": return nm(m.vendors, r.vendor_id);
    case "custodian": { const p = r.custodian_id ? m.people.get(r.custodian_id) : null; return p ? `${p.first_name} ${p.last_name ?? ""}`.trim() : "-"; }
    case "due_date": case "audited_on": case "purchased_on": case "warranty_ends_on": return tgl(r[key]);
    case "next_service": return tgl(r.next_service_due_on);
    case "purchase_price": return rupiah(r.purchase_price);
    case "manufacturer": case "brand": case "model": case "account_code": case "po_number": return r[key] || "-";
    case "serial": return r.serial_number || "-";
    default: return "-";
  }
}

/** Id yang perlu di-lookup per jenis, dari baris halaman ini. */
export function idsNeeded(keys: string[], rows: any[]) {
  const has = (k: string) => keys.includes(k); const pick = (c: string) => rows.map((r) => r[c]);
  return {
    types: has("type") ? pick("asset_type_id") : [], locs: has("location") ? pick("location_id") : [],
    pick: [...(has("status") ? pick("status_id") : []), ...(has("condition") ? pick("condition_id") : [])],
    vendors: has("vendor") ? pick("vendor_id") : [], people: has("custodian") ? pick("custodian_id") : [],
  };
}
