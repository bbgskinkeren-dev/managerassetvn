// Murni: aturan pelepasan aset (Fase 3A). Tanpa DB.
import { asOf, type Method } from "./depreciation.ts";
import { parseDate } from "./csv.ts";
import { parseMoney, MAX_MONEY } from "./money.ts";
export { parseMoney };

export const METHODS = [
  { id: "sold", label: "Dijual", sale: true },
  { id: "traded_in", label: "Tukar tambah", sale: true },
  { id: "donated", label: "Dihibahkan", sale: false },
  { id: "scrapped", label: "Dibuang / dihancurkan", sale: false },
  { id: "lost", label: "Hilang", sale: false },
  { id: "stolen", label: "Dicuri", sale: false },
  { id: "other", label: "Lainnya", sale: false },
] as const;
export type MethodId = (typeof METHODS)[number]["id"];
export const methodLabel = (id: string | null | undefined) => METHODS.find((m) => m.id === id)?.label ?? id ?? "-";
export const isMethod = (s: unknown): s is MethodId => METHODS.some((m) => m.id === s);
/** Pihak lawan: pembeli / penerima, tergantung metode. */
export const partyLabel = (m: string) => (m === "sold" || m === "traded_in" ? "Pembeli" : m === "donated" ? "Penerima" : "Pihak terkait");

export type DisposalInput = { date: string; method: string; reason: string; sale: string; cost: string; party: string; notes: string };
export type DisposalValue = { disposed_on: string; method: MethodId; reason: string | null; sale_price: number | null; cost: number | null; counterparty: string | null; notes: string | null };

const cents = (n: number) => Math.round(n * 100);

/** Validasi form pelepasan. `today` = yyyy-mm-dd zona organisasi. */
export function cleanDisposal(i: DisposalInput, today: string): { ok: true; value: DisposalValue } | { ok: false; error: string } {
  const date = parseDate(i.date ?? "");
  if (date === null || date === undefined) return { ok: false, error: "Tanggal pelepasan wajib diisi dengan benar." };
  if (date > today) return { ok: false, error: "Tanggal pelepasan tidak boleh di masa depan." };
  if (!isMethod(i.method)) return { ok: false, error: "Pilih metode pelepasan." };
  const money = (raw: string, label: string): number | null | "bad" => {
    const n = parseMoney(raw ?? ""); if (n === undefined) return "bad"; if (n === null) return null;
    return n < 0 || n > MAX_MONEY ? "bad" : (cents(n) / 100);
  };
  const sale = money(i.sale, "harga jual"); if (sale === "bad") return { ok: false, error: "Harga jual harus angka 0 atau lebih." };
  const cost = money(i.cost, "biaya"); if (cost === "bad") return { ok: false, error: "Biaya harus angka 0 atau lebih." };
  const m = METHODS.find((x) => x.id === i.method)!;
  if (sale !== null && !m.sale) return { ok: false, error: "Harga jual hanya untuk metode Dijual atau Tukar tambah." };
  const t = (s: string, max: number, label: string): string | null | "bad" => { const v = (s ?? "").replace(/\r\n/g, "\n").trim(); if (!v) return null; return v.length > max ? "bad" : v; };
  const reason = t(i.reason, 500, "alasan"); if (reason === "bad") return { ok: false, error: "Alasan maksimal 500 karakter." };
  const party = t(i.party, 200, "pihak"); if (party === "bad") return { ok: false, error: "Nama pihak terkait maksimal 200 karakter." };
  const notes = t(i.notes, 2000, "catatan"); if (notes === "bad") return { ok: false, error: "Catatan maksimal 2000 karakter." };
  return { ok: true, value: { disposed_on: date, method: i.method, reason, sale_price: sale, cost, counterparty: party, notes } };
}

const DEP: string[] = ["straight_line", "declining_200", "declining_150", "reducing_20", "sum_of_years"];
export type AssetFin = { purchase_price: unknown; scrap_value: unknown; recovery_period_years: unknown; in_service_on: string | null; purchased_on: string | null };

/** Nilai buku pada tanggal tertentu = harga beli - akumulasi susut. null bila harga beli tak ada.
 *  Data penyusutan tak lengkap = belum menyusut (sama dengan laporan keuangan). */
export function bookValueOn(a: AssetFin, methodCode: string | null, date: string, fiscalEndMonth = 12): number | null {
  if (a.purchase_price == null || a.purchase_price === "") return null;
  const cost = Number(a.purchase_price); if (!Number.isFinite(cost)) return null;
  const start = a.in_service_on ?? a.purchased_on;
  if (!methodCode || !DEP.includes(methodCode) || !start || !a.recovery_period_years) return cost;
  return asOf({ cost, salvage: Number(a.scrap_value ?? 0), lifeYears: Number(a.recovery_period_years), method: methodCode as Method, inServiceOn: start, fiscalEndMonth }, date).bookValue;
}

/** Untung/rugi = harga jual - biaya - nilai buku. null bila nilai buku tak diketahui. */
export function gainLoss(sale: unknown, cost: unknown, book: unknown): number | null {
  if (book == null || book === "") return null;
  return (cents(Number(sale ?? 0)) - cents(Number(cost ?? 0)) - cents(Number(book))) / 100;
}
