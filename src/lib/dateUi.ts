/** Fungsi murni untuk DateField. Nilai form = ISO (yyyy-mm-dd), tampilan = dd/mm/yyyy. */
export const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
export const toIso = (y: number, m: number, d: number) => `${pad(y, 4)}-${pad(m + 1)}-${pad(d)}`;

export function fmtDMY(iso: string): string {
  const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return x ? `${x[3]}/${x[2]}/${x[1]}` : "";
}

/** "5/3/2026", "05-03-2026", "05032026" -> ISO; tanggal tak valid -> null. */
export function parseDMY(text: string): string | null {
  const t = text.trim();
  const x = /^(\d{1,2})[/\-. ](\d{1,2})[/\-. ](\d{4})$/.exec(t) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(t);
  if (!x) return null;
  const d = +x[1], m = +x[2] - 1, y = +x[3];
  const dt = new Date(Date.UTC(y, m, d));
  if (y < 1900 || y > 2200 || dt.getUTCMonth() !== m || dt.getUTCDate() !== d) return null;
  return toIso(y, m, d);
}

/** 42 sel (6 minggu), minggu mulai Senin. */
export function monthGrid(y: number, m: number): { iso: string; day: number; inMonth: boolean }[] {
  const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(Date.UTC(y, m, 1 - lead + i));
    return { iso: toIso(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), day: d.getUTCDate(), inMonth: d.getUTCMonth() === m };
  });
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d + n));
  return toIso(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate());
}
