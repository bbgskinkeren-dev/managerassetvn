// Murni: parser uang rupiah + tahun untuk form dan impor. Tanpa DB.
import { parseNumber } from "./csv.ts";

export const MAX_MONEY = 9_999_999_999_999; // numeric(15,2)
const cents = (n: number) => Math.round(n * 100);

/** Rupiah. "100.000" / "1.500.000" = ribuan (parseNumber umum baca titik tunggal sebagai desimal, salah 1000x).
 *  "Rp1.500.000,-" boleh. Kosong -> null. Tidak jelas -> undefined (tolak, jangan tebak):
 *  titik banyak tak beraturan ("1.000.00"), koma tunggal + 3 digit atau lebih ("1,500"). */
export function parseMoney(raw: string): number | null | undefined {
  const t = (raw ?? "").trim().replace(/^Rp\.?\s*/i, "").replace(/\s/g, "").replace(/,-$/, "");
  if (t === "") return null;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) return parseNumber(t.replace(/\./g, ""));
  if (/^-?[\d.]+$/.test(t) && (t.match(/\./g) ?? []).length > 1) return undefined;
  if (/^-?\d+,\d{3,}$/.test(t)) return undefined;
  return parseNumber(t);
}

export type NumResult = { ok: true; value: number | null } | { ok: false; error: string };

/** Uang form: 0..MAX_MONEY, dibulatkan 2 desimal. Kosong = null. Salah = error (TIDAK diam-diam jadi kosong). */
export function cleanMoney(raw: string, label: string): NumResult {
  const n = parseMoney(raw);
  if (n === undefined) return { ok: false, error: `${label} bukan angka yang jelas: "${(raw ?? "").trim().slice(0, 40)}". Tulis 1500000 atau 1.500.000 atau 1.500.000,50.` };
  if (n === null) return { ok: true, value: null };
  if (n < 0 || n > MAX_MONEY) return { ok: false, error: `${label} harus antara 0 dan 9.999.999.999.999.` };
  return { ok: true, value: cents(n) / 100 };
}

/** Masa manfaat tahun: angka > 0, maks 9999,99 (numeric(6,2)); koma atau titik = desimal. */
export function cleanYears(raw: string, label: string): NumResult {
  const t = (raw ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (t === "") return { ok: true, value: null };
  if (!/^\d+(\.\d+)?$/.test(t)) return { ok: false, error: `${label} harus angka, contoh 5 atau 2,5.` };
  const n = Number(t);
  if (!(n > 0) || n > 9999.99) return { ok: false, error: `${label} harus lebih dari 0 dan maksimal 9999,99.` };
  return { ok: true, value: cents(n) / 100 };
}
