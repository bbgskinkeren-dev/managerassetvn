const rp = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 2 });
export const rupiah = (n: number | string | null | undefined) => (n == null || n === "" ? "-" : rp.format(Number(n)));
export const tgl = (d: string | null | undefined) => {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Jakarta" });
};
export const tglJam = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jakarta" }) : "-";
export const hariIni = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }); // yyyy-mm-dd
export const tambahHari = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export const str = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? "").trim(); return v === "" ? null : v; };
export const num = (fd: FormData, k: string) => { const v = str(fd, k); if (v == null) return null; const n = Number(v.replace(",", ".")); return Number.isFinite(n) ? n : null; };
export const lines = (s: string | null) => (s ?? "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
export const likeSafe = (q: string) => q.replace(/[%,()*\\]/g, " ").trim();

export const ROLE_LABEL: Record<string, string> = { admin: "Admin", manager: "Pengelola Aset", operator: "Operator", viewer: "Pembaca" };
export const ENTRY_LABEL: Record<string, string> = { check_out: "Check-out", check_in: "Check-in", audit: "Audit", location_change: "Pindah lokasi", field_change: "Ubah data", created: "Dibuat" };
