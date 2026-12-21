// Perjanjian pemakaian + kontrak servis (2D). Murni.
export class AgreementError extends Error {}
export type Getter = (k: string) => string | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s: string) => ISO.test(s) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
const norm = (s: string | null) => (s == null ? null : s.replace(/\r\n?/g, "\n").trim() || null);
const one = (s: string | null) => { const v = norm(s); return v == null ? null : v.replace(/\s*\n\s*/g, " "); };
const max = (v: string | null, n: number, label: string) => { if (v && v.length > n) throw new AgreementError(`${label} maksimal ${n} karakter.`); return v; };

export const LOAN_BODY_MAX = 4096;
export function cleanLoan(g: Getter): { name: string; body: string } {
  const name = max(one(g("name")), 120, "Nama");
  if (!name) throw new AgreementError("Isi nama perjanjian.");
  const body = max(norm(g("body")), LOAN_BODY_MAX, "Teks perjanjian") ?? "";
  return { name, body };
}

export function cleanService(g: Getter): { agreement_number: string | null; description: string | null; vendor_id: string | null; expires_on: string | null; notes: string | null } {
  const agreement_number = max(one(g("agreement_number")), 60, "Nomor kontrak");
  const description = max(one(g("description")), 500, "Deskripsi");
  const notes = max(norm(g("notes")), 2000, "Catatan");
  const vendor = (g("vendor_id") ?? "").trim(), exp = (g("expires_on") ?? "").trim();
  if (vendor && !UUID.test(vendor)) throw new AgreementError("Vendor tidak valid.");
  if (exp && !validDate(exp)) throw new AgreementError("Tanggal berakhir tidak valid.");
  if (!agreement_number && !description) throw new AgreementError("Isi nomor kontrak atau deskripsi.");
  return { agreement_number, description, vendor_id: vendor || null, expires_on: exp || null, notes };
}

export type Expiry = "none" | "ok" | "soon" | "expired";
/** Berakhir hari ini masih berlaku (sama seperti garansi). soon = dalam `warn` hari. */
export function expiryState(expires: string | null | undefined, today: string, warn = 30): Expiry {
  if (!expires || !validDate(expires)) return "none";
  if (expires < today) return "expired";
  const d = Math.round((Date.parse(expires + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
  return d <= warn ? "soon" : "ok";
}

export const serviceLabel = (a: { agreement_number: string | null; description: string | null }) =>
  [a.agreement_number, a.description].filter(Boolean).join(" - ") || "(tanpa nama)";

/** Pesan bila hapus ditolak karena masih dipakai aset (FK DB akan diam-diam mengosongkan kolom, jadi dicegah di app). */
export const inUseMessage = (what: "perjanjian" | "kontrak", n: number) =>
  n > 0 ? `Masih dipakai ${n} aset. Lepas dari asetnya dulu atau ganti isinya saja.`.replace("Lepas", what === "kontrak" ? "Lepas kontrak" : "Lepas perjanjian") : null;
