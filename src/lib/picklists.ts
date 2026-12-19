// Kelola picklist: definisi murni (tanpa DB).
export const LISTS = [
  { key: "asset_status", title: "Status aset", uses: [["assets", "status_id"], ["org_settings", "default_checkout_status_id"], ["org_settings", "default_checkin_status_id"]] },
  { key: "asset_condition", title: "Kondisi aset", uses: [["assets", "condition_id"]] },
  { key: "depreciation_method", title: "Metode depresiasi", uses: [["assets", "depreciation_method_id"]] },
  { key: "job_title", title: "Jabatan personel", uses: [["personnel", "job_title_id"]] },
  { key: "personnel_status", title: "Status personel", uses: [["personnel", "status_id"]] },
  { key: "service_type", title: "Jenis servis", uses: [["service_entries", "service_type_id"]] },
] as const;
export type ListKey = (typeof LISTS)[number]["key"];
export const isListKey = (s: string): s is ListKey => LISTS.some((l) => l.key === s);

export const MAX_TEXT = 60;
export class PickError extends Error {}

/** Rapikan & validasi teks tampilan. */
export function cleanText(raw: string, taken: string[], selfId?: string | null, takenIds: string[] = []): string {
  const t = raw.replace(/\s+/g, " ").trim();
  if (!t) throw new PickError("Teks tidak boleh kosong.");
  if (t.length > MAX_TEXT) throw new PickError(`Maksimal ${MAX_TEXT} karakter.`);
  const low = t.toLowerCase();
  if (taken.some((x, i) => x.trim().toLowerCase() === low && takenIds[i] !== selfId)) throw new PickError("Nilai itu sudah ada di daftar ini.");
  return t;
}

export const nextSort = (sorts: number[]) => (sorts.length ? Math.max(...sorts) + 1 : 1);

/** Nilai sistem: boleh diganti nama & urutan, tidak boleh disembunyikan/dihapus. */
export const canHide = (v: { is_system: boolean }) => !v.is_system;
export const canDelete = (v: { is_system: boolean }, usedBy: number) => !v.is_system && usedBy === 0;
