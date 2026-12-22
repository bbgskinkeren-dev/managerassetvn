// Laporan inti: pembangun murni (tanpa DB). Data mentah masuk, tabel siap tampil/CSV keluar.
import { asOf, type Method } from "./depreciation.ts";
import { rupiah, tgl, tglJam, tambahHari, ENTRY_LABEL } from "./format.ts";
import type { Cell } from "./csv.ts";
import { methodLabel, gainLoss } from "./disposal.ts";

export const KINDS = [
  { id: "assets", title: "Daftar aset", desc: "Semua aset, bisa disaring per tipe dan lokasi." },
  { id: "loaned", title: "Aset sedang dipakai", desc: "Siapa memegang apa, sampai kapan." },
  { id: "overdue", title: "Pemakaian terlambat", desc: "Aset lewat jatuh tempo, urut yang paling lama." },
  { id: "handover", title: "Serah terima aset", desc: "Aset yang diserahkan ke karyawan dalam rentang tanggal." },
  { id: "return", title: "Pengembalian aset", desc: "Aset yang dikembalikan karyawan dalam rentang tanggal." },
  { id: "warranty", title: "Garansi", desc: "Garansi yang akan atau sudah habis." },
  { id: "audit", title: "Checklist audit", desc: "Lembar hitung fisik per lokasi, siap cetak dan dicentang." },
  { id: "history", title: "Riwayat aset", desc: "Serah terima, pengembalian, audit, pindah lokasi dalam rentang tanggal." },
  { id: "finance", title: "Ringkasan keuangan", desc: "Harga beli, nilai pasar, penyusutan, dan nilai buku per tipe aset." },
  { id: "disposals", title: "Aset dilepas", desc: "Aset yang dijual, dihibahkan, dibuang, atau hilang dalam rentang tanggal, lengkap dengan untung/rugi." },
  { id: "service_done", title: "Servis selesai", desc: "Servis yang selesai dalam rentang tanggal, lengkap dengan biaya." },
  { id: "service_planned", title: "Servis terjadwal", desc: "Servis yang akan datang beserta perkiraan biaya." },
  { id: "service_overdue", title: "Servis terlambat", desc: "Servis yang lewat jatuh tempo dan belum selesai." },
] as const;
export type Kind = (typeof KINDS)[number]["id"];
export const isKind = (s: string): s is Kind => KINDS.some((k) => k.id === s);

export type Col = { label: string; kind?: "money" | "date" | "datetime" | "int" | "check"; align?: "right" | "center" };
export type Report = { title: string; subtitle: string[]; cols: Col[]; rows: Cell[][]; totals?: Cell[]; empty: string };

export type Names = {
  type: (id: string | null) => string | null; loc: (id: string | null) => string | null;
  status: (id: string | null) => string | null; cond: (id: string | null) => string | null;
  person: (id: string | null) => string | null; vendor: (id: string | null) => string | null;
  methodCode: (id: string | null) => string | null;
};
type Row = Record<string, any>;

export const MAX_ROWS = 20000;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const uuid = /^[0-9a-f-]{36}$/i;

export type Params = { type?: string; loc?: string; days: number; expired: boolean; from: string; to: string; entry?: string; late?: number };
/** Baca & saring parameter dari query string; nilai buruk dibuang/dikembalikan ke bawaan. */
export function parseParams(get: (k: string) => string | null | undefined, today: string): Params {
  const d = (k: string, def: string) => { const v = get(k) ?? ""; return isoDate.test(v) && !Number.isNaN(Date.parse(v)) ? v : def; };
  const id = (k: string) => { const v = get(k) ?? ""; return uuid.test(v) ? v : undefined; };
  const n = (k: string, def: number, lo: number, hi: number) => { const v = Math.floor(Number(get(k))); return Number.isFinite(v) && get(k) ? Math.min(hi, Math.max(lo, v)) : def; };
  const from = d("from", tambahHari(today, -30)), to = d("to", today);
  const entry = get("entry") ?? "";
  return {
    type: id("type"), loc: id("loc"), days: n("days", 90, 0, 3650), expired: get("expired") !== "0",
    from: from <= to ? from : to, to: from <= to ? to : from,
    entry: entry in ENTRY_LABEL ? entry : undefined, late: get("late") ? n("late", 90, 0, 3650) : undefined,
  };
}

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
const cmp = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").localeCompare(b ?? "", "id", { numeric: true });
const cents = (n: unknown) => Math.round(Number(n ?? 0) * 100);
const sumMoney = (rows: Row[], f: string) => rows.reduce((a, r) => a + cents(r[f]), 0) / 100;
const sub = (...l: (string | null | undefined | false)[]) => l.filter(Boolean) as string[];

/** id + semua keturunannya di pohon tipe/lokasi. */
export function subtree(rows: { id: string; parent_id: string | null }[], root: string): string[] {
  const kids = new Map<string, string[]>();
  rows.forEach((r) => { if (r.parent_id) kids.set(r.parent_id, [...(kids.get(r.parent_id) ?? []), r.id]); });
  const out = [root]; for (let i = 0; i < out.length; i++) out.push(...(kids.get(out[i]) ?? []));
  return out;
}

export type Ctx = { n: Names; today: string; orgName: string; filter?: string };

export function buildAssets(rows: Row[], c: Ctx): Report {
  const s = [...rows].sort((a, b) => cmp(a.asset_number, b.asset_number));
  return {
    title: "Daftar aset", subtitle: sub(`Per ${tgl(c.today)}`, c.filter),
    cols: [{ label: "Nomor" }, { label: "Nama" }, { label: "Tipe" }, { label: "Lokasi" }, { label: "Status" }, { label: "Kondisi" }, { label: "No. seri" }, { label: "Tgl beli", kind: "date" }, { label: "Harga beli", kind: "money", align: "right" }],
    rows: s.map((r) => [r.asset_number, r.name, c.n.type(r.asset_type_id), c.n.loc(r.location_id), c.n.status(r.status_id), c.n.cond(r.condition_id), r.serial_number, r.purchased_on, r.purchase_price]),
    totals: [`${s.length} aset`, "", "", "", "", "", "", "", sumMoney(s, "purchase_price")],
    empty: "Tidak ada aset.",
  };
}

export function buildLoans(rows: Row[], c: Ctx, onlyOverdue: boolean): Report {
  const s = rows.filter((r) => r.is_checked_out && (!onlyOverdue || (r.due_date && r.due_date < c.today)))
    .sort((a, b) => (a.due_date ? 0 : 1) - (b.due_date ? 0 : 1) || cmp(a.due_date, b.due_date) || cmp(a.asset_number, b.asset_number));
  return {
    title: onlyOverdue ? "Pemakaian terlambat" : "Aset sedang dipakai", subtitle: sub(`Per ${tgl(c.today)}`, c.filter),
    cols: [{ label: "Nomor" }, { label: "Nama" }, { label: "Dipegang oleh" }, { label: "Lokasi" }, { label: "Jatuh tempo", kind: "date" }, { label: "Terlambat (hari)", kind: "int", align: "right" }],
    rows: s.map((r) => [r.asset_number, r.name, c.n.person(r.custodian_id), c.n.loc(r.location_id), r.due_date, r.due_date && r.due_date < c.today ? daysBetween(r.due_date, c.today) : null]),
    totals: [`${s.length} aset`, "", "", "", "", ""],
    empty: onlyOverdue ? "Tidak ada pemakaian terlambat." : "Tidak ada aset yang sedang dipakai.",
  };
}

export function buildWarranty(rows: Row[], c: Ctx, days: number, expired: boolean): Report {
  const limit = tambahHari(c.today, days);
  const s = rows.filter((r) => r.warranty_ends_on && r.warranty_ends_on <= limit && (expired || r.warranty_ends_on >= c.today))
    .sort((a, b) => cmp(a.warranty_ends_on, b.warranty_ends_on) || cmp(a.asset_number, b.asset_number));
  return {
    title: "Garansi", subtitle: sub(`Per ${tgl(c.today)}`, `Habis dalam ${days} hari ke depan${expired ? ", termasuk yang sudah habis" : ""}`, c.filter),
    cols: [{ label: "Nomor" }, { label: "Nama" }, { label: "Tipe" }, { label: "Vendor" }, { label: "Garansi s.d.", kind: "date" }, { label: "Sisa hari", kind: "int", align: "right" }, { label: "Status" }],
    rows: s.map((r) => [r.asset_number, r.name, c.n.type(r.asset_type_id), c.n.vendor(r.vendor_id), r.warranty_ends_on, daysBetween(c.today, r.warranty_ends_on), r.warranty_ends_on < c.today ? "Habis" : "Aktif"]),
    totals: [`${s.length} aset`, "", "", "", "", "", ""],
    empty: "Tidak ada garansi yang cocok.",
  };
}

export function buildAuditChecklist(rows: Row[], c: Ctx, lateDays?: number): Report {
  const cutoff = lateDays == null ? null : tambahHari(c.today, -lateDays);
  const s = rows.filter((r) => r.include_in_audit && (cutoff == null || !r.audited_on || r.audited_on < cutoff))
    .sort((a, b) => { const la = c.n.loc(a.location_id), lb = c.n.loc(b.location_id); return (la ? 0 : 1) - (lb ? 0 : 1) || cmp(la, lb) || cmp(a.asset_number, b.asset_number); }); // tanpa lokasi di akhir
  return {
    title: "Checklist audit", subtitle: sub(`Dicetak ${tgl(c.today)}`, c.filter, cutoff && `Hanya yang belum diaudit sejak ${tgl(cutoff)}`),
    cols: [{ label: "Ada", kind: "check", align: "center" }, { label: "Nomor" }, { label: "Nama" }, { label: "Lokasi" }, { label: "Audit terakhir", kind: "date" }, { label: "Catatan" }],
    rows: s.map((r) => ["", r.asset_number, r.name, c.n.loc(r.location_id), r.audited_on, ""]),
    totals: [`${s.length}`, "aset", "", "", "", ""],
    empty: "Tidak ada aset untuk diaudit.",
  };
}

export function buildHistory(rows: Row[], assets: Map<string, Row>, c: Ctx, from: string, to: string): Report {
  const s = [...rows].sort((a, b) => cmp(b.created_at, a.created_at));
  const desc = (h: Row) => h.description ?? [h.field_name, h.old_value && `${h.old_value} ->`, h.new_value].filter(Boolean).join(" ");
  return {
    title: "Riwayat aset", subtitle: sub(`${tgl(from)} s.d. ${tgl(to)}`, c.filter),
    cols: [{ label: "Waktu", kind: "datetime" }, { label: "Nomor" }, { label: "Nama aset" }, { label: "Jenis" }, { label: "Keterangan" }, { label: "Oleh" }],
    rows: s.map((h) => {
      const a = assets.get(h.asset_id);
      return [h.created_at, a?.asset_number ?? "", a?.name ?? "(aset dihapus)", ENTRY_LABEL[h.entry_type] ?? h.entry_type,
        [desc(h), c.n.person(h.personnel_id), h.comments].filter(Boolean).join(" - "), h.actor_name ?? ""];
    }),
    totals: [`${s.length} entri`, "", "", "", "", ""],
    empty: "Tidak ada riwayat pada rentang ini.",
  };
}

/** Serah terima (check_out) atau pengembalian (check_in). */
export function buildMoves(rows: Row[], assets: Map<string, Row>, c: Ctx, from: string, to: string, out: boolean): Report {
  const s = [...rows].sort((a, b) => cmp(b.created_at, a.created_at));
  return {
    title: out ? "Serah terima aset" : "Pengembalian aset", subtitle: sub(`${tgl(from)} s.d. ${tgl(to)}`, c.filter),
    cols: [{ label: "Waktu", kind: "datetime" }, { label: "Nomor" }, { label: "Nama aset" }, { label: "Karyawan" },
      ...(out ? [{ label: "Jatuh tempo", kind: "date" } as Col] : []), { label: "Komentar" }, { label: "Oleh" }],
    rows: s.map((h) => {
      const a = assets.get(h.asset_id);
      return [h.created_at, a?.asset_number ?? "", a?.name ?? "(aset dihapus)", c.n.person(h.personnel_id),
        ...(out ? [h.due_on] : []), h.comments, h.actor_name ?? ""];
    }),
    totals: [`${s.length} aset`, ...Array(out ? 6 : 5).fill("")],
    empty: out ? "Tidak ada serah terima pada rentang ini." : "Tidak ada pengembalian pada rentang ini.",
  };
}

export function buildFinance(rows: Row[], c: Ctx, fiscalEndMonth: number): Report {
  type G = { name: string; rows: Row[] };
  const groups = new Map<string, G>();
  for (const r of rows) {
    const key = r.asset_type_id ?? "_"; const g = groups.get(key) ?? { name: c.n.type(r.asset_type_id) ?? "Tanpa tipe", rows: [] };
    g.rows.push(r); groups.set(key, g);
  }
  const METHODS = ["straight_line", "declining_200", "declining_150", "reducing_20", "sum_of_years"];
  const acc = (r: Row): number => {
    const m = c.n.methodCode(r.depreciation_method_id), start = r.in_service_on ?? r.purchased_on;
    if (!m || !METHODS.includes(m) || !start || r.purchase_price == null || !r.recovery_period_years) return 0;
    return asOf({ cost: Number(r.purchase_price), salvage: Number(r.scrap_value ?? 0), lifeYears: Number(r.recovery_period_years), method: m as Method, inServiceOn: start, fiscalEndMonth }, c.today).accumulated;
  };
  const out = [...groups.values()].sort((a, b) => cmp(a.name, b.name)).map((g) => {
    const cost = sumMoney(g.rows, "purchase_price"), dep = g.rows.reduce((t, r) => t + cents(acc(r)), 0) / 100;
    return { g, cost, mkt: sumMoney(g.rows, "market_value"), scrap: sumMoney(g.rows, "scrap_value"), dep, book: (cents(cost) - cents(dep)) / 100 };
  });
  const T = (f: "cost" | "mkt" | "scrap" | "dep" | "book") => out.reduce((t, x) => t + cents(x[f]), 0) / 100;
  return {
    title: "Ringkasan keuangan", subtitle: sub(`Per ${tgl(c.today)}`, "Nilai buku = harga beli - akumulasi penyusutan. Aset tanpa data penyusutan lengkap dihitung belum menyusut.", c.filter),
    cols: [{ label: "Tipe aset" }, { label: "Jumlah", kind: "int", align: "right" }, { label: "Harga beli", kind: "money", align: "right" }, { label: "Nilai pasar", kind: "money", align: "right" }, { label: "Nilai sisa", kind: "money", align: "right" }, { label: "Akumulasi susut", kind: "money", align: "right" }, { label: "Nilai buku", kind: "money", align: "right" }],
    rows: out.map((x) => [x.g.name, x.g.rows.length, x.cost, x.mkt, x.scrap, x.dep, x.book]),
    totals: ["Total", rows.length, T("cost"), T("mkt"), T("scrap"), T("dep"), T("book")],
    empty: "Belum ada aset.",
  };
}

export function buildService(rows: Row[], assets: Map<string, Row>, c: Ctx, mode: "done" | "planned" | "overdue", from: string, to: string): Report {
  const done = mode === "done";
  const s = rows.filter((r) => assets.has(r.asset_id)).sort((a, b) => done ? cmp(b.completed_on, a.completed_on) || cmp(a.id, b.id) : cmp(a.due_on, b.due_on) || cmp(a.id, b.id));
  const total = (r: Row) => (cents(r.labor_cost) + cents(r.parts_cost) + cents(r.tax_cost)) / 100;
  const cols: Col[] = [{ label: "Nomor" }, { label: "Aset" }, { label: "Jenis" }, { label: "Deskripsi" }, { label: done ? "Selesai" : "Jatuh tempo", kind: "date" },
    ...(mode === "overdue" ? [{ label: "Terlambat (hari)", kind: "int", align: "right" } as Col] : []),
    { label: "Dikerjakan oleh" }, { label: "Tenaga", kind: "money", align: "right" }, { label: "Suku cadang", kind: "money", align: "right" }, { label: "Pajak", kind: "money", align: "right" }, { label: "Total", kind: "money", align: "right" }];
  const line = (r: Row): Cell[] => {
    const a = assets.get(r.asset_id)!;
    return [a.asset_number, a.name, c.n.status(r.service_type_id), r.description, done ? r.completed_on : r.due_on,
      ...(mode === "overdue" ? [daysBetween(r.due_on, c.today)] : []), c.n.person(r.serviced_by_id), r.labor_cost, r.parts_cost, r.tax_cost, total(r)];
  };
  const lead = cols.length - 4;
  return {
    title: done ? "Servis selesai" : mode === "planned" ? "Servis terjadwal" : "Servis terlambat",
    subtitle: sub(done ? `${tgl(from)} s.d. ${tgl(to)}` : `Per ${tgl(c.today)}`, c.filter),
    cols, rows: s.map(line),
    totals: [`${s.length} servis`, ...Array(lead - 1).fill(""), sumMoney(s, "labor_cost"), sumMoney(s, "parts_cost"), sumMoney(s, "tax_cost"), s.reduce((t, r) => t + cents(total(r)), 0) / 100],
    empty: done ? "Tidak ada servis selesai pada rentang ini." : mode === "planned" ? "Tidak ada servis terjadwal." : "Tidak ada servis terlambat.",
  };
}

export function buildDisposals(rows: Row[], assets: Map<string, Row>, c: Ctx, from: string, to: string): Report {
  const s = rows.filter((r) => assets.has(r.asset_id)).sort((a, b) => cmp(b.disposed_on, a.disposed_on) || cmp(assets.get(a.asset_id)!.asset_number, assets.get(b.asset_id)!.asset_number));
  const gl = (r: Row) => gainLoss(r.sale_price, r.disposal_cost, r.book_value);
  const known = s.filter((r) => gl(r) !== null);
  return {
    title: "Aset dilepas", subtitle: sub(`${tgl(from)} s.d. ${tgl(to)}`, "Untung/rugi = harga jual - biaya - nilai buku saat dilepas. Kosong bila nilai buku tidak diketahui (harga beli tidak diisi).", c.filter),
    cols: [{ label: "Nomor" }, { label: "Aset" }, { label: "Tipe" }, { label: "Tgl lepas", kind: "date" }, { label: "Metode" }, { label: "Alasan" }, { label: "Pembeli / penerima" },
      { label: "Nilai buku", kind: "money", align: "right" }, { label: "Harga jual", kind: "money", align: "right" }, { label: "Biaya", kind: "money", align: "right" }, { label: "Untung / rugi", kind: "money", align: "right" }],
    rows: s.map((r): Cell[] => { const a = assets.get(r.asset_id)!; return [a.asset_number, a.name, c.n.type(a.asset_type_id), r.disposed_on, methodLabel(r.method), r.reason, r.counterparty, r.book_value, r.sale_price, r.disposal_cost, gl(r)]; }),
    totals: [`${s.length} aset`, "", "", "", "", "", "", sumMoney(s.filter((r) => r.book_value != null), "book_value"), sumMoney(s, "sale_price"), sumMoney(s, "disposal_cost"), known.reduce((t, r) => t + cents(gl(r)!), 0) / 100],
    empty: "Tidak ada aset dilepas pada rentang ini.",
  };
}

/** Teks sel untuk layar/cetak. */
export function fmt(col: Col, v: Cell): string {
  if (v == null || v === "") return "";
  switch (col.kind) {
    case "money": return rupiah(v as number);
    case "date": return tgl(String(v));
    case "datetime": return tglJam(String(v));
    case "int": return String(v);
    default: return String(v);
  }
}

/** Baris CSV: nilai mentah (angka & tanggal ISO) supaya bisa diolah di Excel. */
export function reportRows(r: Report): Cell[][] {
  const raw = (row: Cell[]) => row.map((v, i) => (r.cols[i].kind === "check" ? "" : v));
  return [r.cols.map((c) => c.label), ...r.rows.map(raw), ...(r.totals ? [raw(r.totals)] : [])];
}
