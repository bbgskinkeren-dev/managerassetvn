/** Tata letak label di kertas A4 (210 x 297 mm). Murni, tanpa dependensi, aman dipakai di klien. */
export const A4 = { w: 210, h: 297 };

export type Preset = { id: string; name: string; cols: number; rows: number; w: number; h: number; gapX: number; gapY: number; cutLines?: boolean };

// Grid dipusatkan di halaman. Ukuran mirip kertas stiker A4 umum (Avery L7160/L7159/L7651/L7163/L7165).
// Kalau stiker Anda beda tipis, geser dengan kalibrasi X/Y (mm) atau cetak dulu di kertas biasa lalu tumpuk ke lembar stiker ke arah terang.
export const PRESETS: Preset[] = [
  { id: "a4-65", name: "65 label/lembar (5 x 13) 38,1 x 21,2 mm", cols: 5, rows: 13, w: 38.1, h: 21.2, gapX: 2.5, gapY: 0 },
  { id: "a4-24", name: "24 label/lembar (3 x 8) 63,5 x 33,9 mm", cols: 3, rows: 8, w: 63.5, h: 33.9, gapX: 2.5, gapY: 0 },
  { id: "a4-21", name: "21 label/lembar (3 x 7) 63,5 x 38,1 mm", cols: 3, rows: 7, w: 63.5, h: 38.1, gapX: 2.5, gapY: 0 },
  { id: "a4-14", name: "14 label/lembar (2 x 7) 99,1 x 38,1 mm", cols: 2, rows: 7, w: 99.1, h: 38.1, gapX: 2.5, gapY: 0 },
  { id: "a4-8", name: "8 label/lembar (2 x 4) 99,1 x 67,7 mm", cols: 2, rows: 4, w: 99.1, h: 67.7, gapX: 2.5, gapY: 0 },
  { id: "a4-plain", name: "Kertas HVS biasa, potong sendiri: 12/lembar (2 x 6) 90 x 40 mm", cols: 2, rows: 6, w: 90, h: 40, gapX: 5, gapY: 5, cutLines: true },
];

export const presetById = (id: string) => PRESETS.find((p) => p.id === id);
export const perPage = (p: Preset) => p.cols * p.rows;

export type Slot = { page: number; x: number; y: number }; // mm, pojok kiri atas

/** Posisi tiap label. start = posisi awal di lembar pertama (1 = kiri atas, urut baris). */
export function plan(count: number, start: number, p: Preset, dx = 0, dy = 0): Slot[] {
  const per = perPage(p);
  const s0 = Math.min(Math.max(1, Math.floor(start) || 1), per) - 1;
  const ox = (A4.w - (p.cols * p.w + (p.cols - 1) * p.gapX)) / 2 + dx;
  const oy = (A4.h - (p.rows * p.h + (p.rows - 1) * p.gapY)) / 2 + dy;
  return Array.from({ length: count }, (_, i) => {
    const slot = s0 + i, cell = slot % per;
    return { page: Math.floor(slot / per), x: ox + (cell % p.cols) * (p.w + p.gapX), y: oy + Math.floor(cell / p.cols) * (p.h + p.gapY) };
  });
}
