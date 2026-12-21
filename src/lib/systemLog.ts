// Log sistem (PRD 4.16): label jenis, kelompok filter, dan ringkasan "mesin" (User-Agent). Murni, bisa diuji.

const SUBJECT: Record<string, string> = {
  asset: "Aset", personnel: "Personel", vendor: "Vendor", type: "Tipe aset", location: "Lokasi", group: "Grup personel",
  loan_agreement: "Perjanjian pemakaian", service_agreement: "Kontrak servis", member: "Anggota", invite: "Undangan",
  settings: "Pengaturan", log: "Log",
};
const ACTION: Record<string, string> = {
  create: "dibuat", update: "diubah", delete: "dihapus", restore: "dipulihkan", purge: "dihapus permanen",
  dispose: "dilepas", reinstate: "pelepasan dibatalkan", add: "ditambah", role: "peran diubah", remove: "dikeluarkan",
  accept: "diterima",
};

/** "asset.create" -> { subject: "Aset", action: "dibuat", text: "Aset dibuat" }. Jenis tak dikenal tampil apa adanya. */
export function logLabel(type: string) {
  const [s, a] = type.split(".");
  const subject = SUBJECT[s] ?? s; const action = ACTION[a ?? ""] ?? (a ?? "");
  return { subject, action, text: action ? `${subject} ${action}` : subject };
}

export const LOG_GROUPS = [
  { id: "asset", label: "Aset", prefixes: ["asset"] },
  { id: "personnel", label: "Personel", prefixes: ["personnel"] },
  { id: "vendor", label: "Vendor", prefixes: ["vendor"] },
  { id: "master", label: "Master data", prefixes: ["type", "location", "group", "loan_agreement", "service_agreement"] },
  { id: "member", label: "Anggota dan undangan", prefixes: ["member", "invite"] },
  { id: "settings", label: "Pengaturan dan log", prefixes: ["settings", "log"] },
] as const;

/** String untuk PostgREST `.or(...)`; null bila kelompok tak dikenal (= semua jenis). */
export function groupFilter(id: string | null | undefined): string | null {
  const g = LOG_GROUPS.find((x) => x.id === id);
  return g ? g.prefixes.map((p) => `log_type.like.${p}.%`).join(",") : null;
}

/** Batas waktu hari-kalender WIB (UTC+7) sebagai ISO; tanggal tak valid = null. */
export function dayBound(d: string | null | undefined, end: boolean): string | null {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) return null;
  return `${d}T${end ? "23:59:59.999" : "00:00:00"}+07:00`;
}

/** Ringkas User-Agent: "Chrome | Windows". Kosong = "-". Tak dikenal = potongan 40 karakter pertama. */
export function parseClient(ua: string | null | undefined): string {
  if (!ua) return "-";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox"
    : /Chrome\/|CriOS\//.test(ua) ? "Chrome" : /Safari\//.test(ua) && /Version\//.test(ua) ? "Safari"
    : /^curl\//i.test(ua) ? "curl" : /^node|undici/i.test(ua) ? "Node" : null;
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iOS"
    : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : null;
  if (!br && !os) return ua.length > 40 ? ua.slice(0, 40) + "..." : ua;
  return [br, os].filter(Boolean).join(" | ");
}
