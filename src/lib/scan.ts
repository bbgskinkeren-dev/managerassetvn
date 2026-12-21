// Murni (aman di klien dan di uji node): logika scan kamera tanpa DOM.

export const SCAN_COOLDOWN_MS = 1500;
export const MAX_CODE_LEN = 120;

const PUBLIC_URL = /^https?:\/\/[^\s?#]+\/a\/[0-9a-f]{32}\?n=([^\s&#]+)$/i;

/** QR label berisi link halaman publik; di dalam aplikasi yang dipakai nomor asetnya. Teks lain dikembalikan apa adanya. */
export function assetFromScan(text: string): string {
  const x = PUBLIC_URL.exec(text.trim());
  if (!x) return text;
  try { return decodeURIComponent(x[1]); } catch { return text; }
}

/** Bersihkan hasil dekode. null = abaikan (kosong, terlalu panjang, bukan teks cetak). */
export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = assetFromScan(raw.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, "").trim());
  if (!t || t.length > MAX_CODE_LEN) return null;
  return t;
}

export type ScanState = { code: string | null; at: number };
export const initialScan: ScanState = { code: null, at: 0 };

/** Kamera membaca kode yang sama puluhan kali per detik: terima kode sama hanya setelah jeda. */
export function acceptScan(state: ScanState, code: string, now: number, cooldown = SCAN_COOLDOWN_MS): { accept: boolean; state: ScanState } {
  const same = state.code !== null && state.code.toLowerCase() === code.toLowerCase();
  if (same && now - state.at < cooldown) return { accept: false, state: { code: state.code, at: state.at } };
  return { accept: true, state: { code, at: now } };
}

/** Tambah kode ke textarea (satu per baris). Kode sudah ada (tak peka huruf besar) = tidak ditambah. */
export function appendCode(text: string, code: string): { text: string; added: boolean } {
  const rows = text.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  if (rows.some((r) => r.toLowerCase() === code.toLowerCase())) return { text, added: false };
  rows.push(code);
  return { text: rows.join("\n") + "\n", added: true };
}

export function searchHref(code: string): string { return `/search?q=${encodeURIComponent(code)}`; }

/** Pesan bila browser tak bisa membuka kamera; null = bisa dicoba. */
export function cameraSupport(env: { isSecureContext: boolean; hasGetUserMedia: boolean }): string | null {
  if (!env.isSecureContext) return "Kamera hanya bisa dipakai lewat HTTPS (atau localhost).";
  if (!env.hasGetUserMedia) return "Browser ini tidak mendukung akses kamera.";
  return null;
}

export function cameraError(name: unknown): string {
  switch (name) {
    case "NotAllowedError": case "SecurityError": return "Izin kamera ditolak. Aktifkan izin kamera untuk situs ini di pengaturan browser, lalu coba lagi.";
    case "NotFoundError": case "OverconstrainedError": case "DevicesNotFoundError": return "Kamera tidak ditemukan di perangkat ini.";
    case "NotReadableError": case "AbortError": case "TrackStartError": return "Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu coba lagi.";
    default: return "Kamera tidak bisa dibuka. Pakai pembaca barcode atau ketik nomor manual.";
  }
}
