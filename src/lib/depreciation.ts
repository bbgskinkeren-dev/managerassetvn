/**
 * Mesin depresiasi (Fase 2A). Fungsi murni, tanpa akses DB.
 * Metode (kode = picklist_values.code): straight_line, declining_200, declining_150, reducing_20, sum_of_years.
 *
 * Asumsi (VERIFIKASI terhadap aplikasi asli bila ada selisih):
 *  1. Bulan mulai pakai dihitung penuh (tanpa prorata hari).
 *  2. "Tahun aset" ke-k = 12 bulan sejak bulan mulai pakai; dipecah per bulan sama rata, lalu dijumlah per tahun fiskal.
 *  3. Metode selain garis lurus membulatkan masa manfaat ke atas ke tahun bulat.
 *  4. Saldo menurun 200%/150%: tidak pernah di bawah nilai sisa, tanpa pindah ke garis lurus.
 *  5. Saldo menurun 20%: 20% x (nilai buku - nilai sisa) per tahun; tahun terakhir = sisa sampai nilai sisa.
 * Semua hitungan dalam sen (integer) agar jumlah akhir tepat.
 */
export type Method = "straight_line" | "declining_200" | "declining_150" | "reducing_20" | "sum_of_years";

export type DepInput = {
  cost: number; salvage: number; lifeYears: number; method: Method;
  inServiceOn: string;            // yyyy-mm-dd
  fiscalEndMonth?: number;        // 1-12, default 12
};
export type MonthRow = { year: number; month: number; amount: number; accumulated: number; bookValue: number };
export type YearRow = { fiscalYear: number; from: string; to: string; amount: number; accumulated: number; bookValue: number };

const c = (n: number) => Math.round(n * 100);

/** Penyusutan per "tahun aset" dalam sen. */
export function assetYearCents(i: DepInput): number[] {
  const cost = c(i.cost), salvage = Math.min(c(i.salvage), cost), base = cost - salvage;
  if (i.lifeYears <= 0 || base <= 0) return [];
  if (i.method === "straight_line") {
    const months = Math.max(1, Math.round(i.lifeYears * 12));
    const out: number[] = []; let prev = 0;
    for (let k = 1; k <= Math.ceil(months / 12); k++) {
      const cum = Math.round((base * Math.min(12 * k, months)) / months);   // kumulatif dibulatkan -> total tepat
      out.push(cum - prev); prev = cum;
    }
    return out;
  }
  const n = Math.max(1, Math.ceil(i.lifeYears - 1e-9));
  const out: number[] = []; let bv = cost;
  for (let k = 1; k <= n; k++) {
    let d = 0;
    if (i.method === "declining_200" || i.method === "declining_150") {
      const f = i.method === "declining_200" ? 2 : 1.5;
      d = Math.min(Math.round((bv * f) / n), bv - salvage);
    } else if (i.method === "reducing_20") {
      d = k === n ? bv - salvage : Math.round((bv - salvage) * 0.2);
    } else { // sum_of_years
      const S = (n * (n + 1)) / 2;
      d = Math.round((base * (n - k + 1)) / S);
      if (k === n) d = bv - salvage;   // buang selisih pembulatan di tahun terakhir
    }
    d = Math.max(0, Math.min(d, bv - salvage));
    out.push(d); bv -= d;
  }
  return out;
}

export function monthlySchedule(i: DepInput): MonthRow[] {
  const years = assetYearCents(i); if (!years.length) return [];
  const [y0, m0] = i.inServiceOn.split("-").map(Number);
  const rows: MonthRow[] = []; let acc = 0; const cost = c(i.cost);
  years.forEach((yc, k) => {
    for (let m = 0; m < 12; m++) {
      const amt = Math.round((yc * (m + 1)) / 12) - Math.round((yc * m) / 12);
      const idx = (m0 - 1) + k * 12 + m;
      acc += amt;
      rows.push({ year: y0 + Math.floor(idx / 12), month: (idx % 12) + 1, amount: amt / 100, accumulated: acc / 100, bookValue: (cost - acc) / 100 });
    }
  });
  return rows;
}

export function yearlySchedule(i: DepInput): YearRow[] {
  const e = i.fiscalEndMonth ?? 12, cost = c(i.cost);
  const by = new Map<number, number>(); const span = new Map<number, [number, number]>();
  for (const r of monthlySchedule(i)) {
    const fy = r.month <= e ? r.year : r.year + 1;
    by.set(fy, (by.get(fy) ?? 0) + c(r.amount));
    const key = r.year * 12 + r.month, s = span.get(fy);
    span.set(fy, s ? [Math.min(s[0], key), Math.max(s[1], key)] : [key, key]);
  }
  let acc = 0; const out: YearRow[] = [];
  for (const fy of [...by.keys()].sort((a, b) => a - b)) {
    const amt = by.get(fy)!; acc += amt; const [a, b] = span.get(fy)!;
    const f = (k: number) => `${Math.floor((k - 1) / 12)}-${String(((k - 1) % 12) + 1).padStart(2, "0")}`;
    out.push({ fiscalYear: fy, from: f(a), to: f(b), amount: amt / 100, accumulated: acc / 100, bookValue: (cost - acc) / 100 });
  }
  return out;
}

/** Akumulasi + nilai buku sampai (dan termasuk) bulan `asOf` (yyyy-mm-dd). */
export function asOf(i: DepInput, date: string) {
  const [y, m] = date.split("-").map(Number), lim = y * 12 + m;
  let acc = 0;
  for (const r of monthlySchedule(i)) if (r.year * 12 + r.month <= lim) acc = c(r.accumulated);
  return { accumulated: acc / 100, bookValue: (c(i.cost) - acc) / 100 };
}
