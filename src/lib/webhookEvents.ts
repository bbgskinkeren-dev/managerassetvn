// Daftar peristiwa webhook (murni, aman dipakai di klien). Harus sama dengan CHECK di migrasi 0010 (diuji).
export const EVENTS = [
  "asset.created", "asset.deleted", "asset.checked_out", "asset.checked_in", "asset.audited",
  "asset.location_changed", "asset.status_changed", "asset.disposed", "asset.reinstated",
  "service.created", "service.completed",
] as const;
export type EventType = (typeof EVENTS)[number];
export const EVENT_LABEL: Record<EventType, string> = {
  "asset.created": "Aset dibuat", "asset.deleted": "Aset dihapus", "asset.checked_out": "Serah terima", "asset.checked_in": "Pengembalian",
  "asset.audited": "Aset diaudit", "asset.location_changed": "Pindah lokasi", "asset.status_changed": "Status berubah",
  "asset.disposed": "Aset dilepas", "asset.reinstated": "Pelepasan dibatalkan", "service.created": "Servis dibuat", "service.completed": "Servis selesai",
};
export const isEvent = (s: string): s is EventType => (EVENTS as readonly string[]).includes(s);

