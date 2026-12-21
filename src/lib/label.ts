import bwipjs from "bwip-js";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { A4, plan, presetById } from "./labelLayout.ts";

export class LabelError extends Error {}

export type LabelItem = { number: string; name: string; url?: string };
/** Keterangan di bawah QR: none = tanpa keterangan; number = nomor; name = nomor + nama aset; full = nomor + nama + organisasi. */
export type Caption = "none" | "number" | "name" | "full";
export const CAPTIONS: Caption[] = ["none", "number", "name", "full"];
export type LabelOpts = { preset: string; start: number; org?: string; caption: Caption; border: boolean; frame?: boolean; dx: number; dy: number };

const PT = 72 / 25.4; // mm -> pt
const MIN_CELL_MM = 0.25; // modul QR lebih kecil dari ini sulit terbaca kamera HP

/** Hanya karakter yang bisa ditulis font standar PDF (WinAnsi); sisanya jadi "?". */
export const safeText = (s: string) => s.replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");

function fit(font: PDFFont, text: string, size: number, maxW: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxW) return text;
  let t = text;
  while (t.length > 1 && font.widthOfTextAtSize(t + "...", size) > maxW) t = t.slice(0, -1);
  return t + "...";
}

/** Bingkai pemindai: empat sudut siku tebal, ujung lengan melengkung (bentuk ikon "scan"). Kotak W x H, y ke bawah; ukuran lengan mengikuti lebar. */
export function frameCornerPaths(W: number, H: number = W): string[] {
  const A = 0.25 * W, T = 0.05 * W, C = 0.0625 * W; // panjang lengan, tebal, lebar potongan lengkung
  const out: string[] = [];
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const ox = sx === 1 ? 0 : W, oy = sy === 1 ? 0 : H; // titik sudut
    const P = (x: number, y: number) => `${(ox + sx * x).toFixed(3)} ${(oy + sy * y).toFixed(3)}`;
    out.push(`M ${P(0, 0)} L ${P(A, 0)} Q ${P(A - C * 0.45, T * 0.85)} ${P(A - C, T)} L ${P(T, T)} L ${P(T, A - C)} Q ${P(T * 0.85, A - C * 0.45)} ${P(0, A)} Z`);
  }
  return out;
}
const FRAME_QR = 0.86; // sisi QR (+ zona sunyi) relatif ke lebar bingkai; sisa = jarak ke bingkai (0,07 tiap sisi)
const FRAME_BOTTOM = 0.06; // jarak keterangan terbawah ke tepi bingkai (relatif lebar)

export async function renderLabels(items: LabelItem[], o: LabelOpts): Promise<Uint8Array> {
  const p = presetById(o.preset);
  if (!p) throw new LabelError("Ukuran kertas label tidak dikenal.");
  if (items.length === 0) throw new LabelError("Tidak ada label untuk dicetak.");
  if (!CAPTIONS.includes(o.caption)) throw new LabelError("Pilihan keterangan tidak dikenal.");

  const pad = Math.min(1.8, p.w * 0.04);
  const inner = p.w - 2 * pad;
  const scale = Math.min(1.8, Math.max(1, p.h / 30)); // label besar = huruf sedikit lebih besar

  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const slots = plan(items.length, o.start, p, o.dx, o.dy);
  const pages = new Map<number, ReturnType<typeof doc.addPage>>();
  const page = (n: number) => { let pg = pages.get(n); if (!pg) { pg = doc.addPage([A4.w * PT, A4.h * PT]); pages.set(n, pg); } return pg; };
  for (let n = 0; n <= slots[slots.length - 1].page; n++) page(n); // lembar tengah tetap ada

  const showBorder = o.border || !!p.cutLines;
  // garis potong/kalibrasi untuk SEMUA kotak di lembar yang dipakai (bukan hanya yang terisi)
  if (showBorder) {
    const full = plan((slots[slots.length - 1].page + 1) * p.cols * p.rows, 1, p, o.dx, o.dy);
    for (const s of full) page(s.page).drawRectangle({ x: s.x * PT, y: (A4.h - s.y - p.h) * PT, width: p.w * PT, height: p.h * PT, borderColor: rgb(0.75, 0.75, 0.75), borderWidth: 0.4 });
  }

  items.forEach((it, i) => {
    const s = slots[i], pg = page(s.page);
    const X = (s.x + pad) * PT, W = inner * PT;
    const top = (A4.h - s.y - pad) * PT; // y pdf dari tepi atas isi label
    const H = (p.h - 2 * pad) * PT;
    const m = (bwipjs as any).raw("qrcode", it.url ?? it.number, {})[0] as { pixs: number[]; pixx: number; pixy: number };

    // Baris keterangan (atas ke bawah). Kalau QR jadi terlalu kecil, baris dibuang dari bawah: organisasi, nama, lalu nomor.
    const all = [
      { t: it.number, f: reg, s: 6.5 * scale },
      ...(o.caption === "name" || o.caption === "full" ? [{ t: it.name, f: bold, s: 5.5 * scale }] : []),
      ...(o.caption === "full" && o.org ? [{ t: o.org, f: reg, s: 4.8 * scale }] : []),
    ];
    let lines = o.caption === "none" ? [] : all;
    const LH = (l: { s: number }) => l.s * 1.25;
    const fr = !!o.frame, qrK = fr ? FRAME_QR : 1, inset0 = (1 - qrK) / 2; // inset0 = jarak QR ke bingkai (relatif lebar)
    const capOf = (ls: typeof all) => ls.reduce((a, l) => a + LH(l), 0);
    // fr: tinggi bingkai = lebar x (inset + QR + bawah) + keterangan; keterangan ada DI DALAM bingkai
    const sizeFor = (ls: typeof all) => fr ? Math.min(W, (H - capOf(ls)) / (inset0 + qrK + FRAME_BOTTOM)) : Math.min(W, H - capOf(ls) - (ls.length ? 0.8 * PT : 0));
    const cellOf = (size: number) => (size * qrK) / (m.pixx + 4); // 2 modul zona sunyi tiap sisi
    while (lines.length && cellOf(sizeFor(lines)) / PT < MIN_CELL_MM) lines = lines.slice(0, -1);
    const size = sizeFor(lines), cell = cellOf(size);
    if (cell / PT < MIN_CELL_MM) throw new LabelError(`Nomor terlalu panjang untuk QR di label ini: ${it.number}. Pakai label lebih besar.`);

    const capH = capOf(lines);
    const inset = inset0 * size;
    const frameH = fr ? size * (inset0 + qrK + (lines.length ? FRAME_BOTTOM : inset0)) + capH : size + capH + (lines.length ? 0.8 * PT : 0);
    const boxTop = top - (H - frameH) / 2; // seluruh blok (bingkai/QR + keterangan) di tengah label
    const bx = X + (W - size) / 2;
    const qx = bx + inset + 2 * cell, qy = boxTop - inset - 2 * cell;
    if (fr) for (const d of frameCornerPaths(size, frameH)) pg.drawSvgPath(d, { x: bx, y: boxTop, color: rgb(0, 0, 0), borderWidth: 0 });
    m.pixs.forEach((on, k) => { if (on) pg.drawRectangle({ x: qx + (k % m.pixx) * cell, y: qy - (Math.floor(k / m.pixx) + 1) * cell, width: cell, height: cell, color: rgb(0, 0, 0) }); });

    let ty = fr ? boxTop - inset - size * qrK : boxTop - size - (lines.length ? 0.8 * PT : 0);
    const tw = fr ? size - 2 * inset : W;
    for (const l of lines) {
      const t = fit(l.f, safeText(l.t), l.s, tw);
      pg.drawText(t, { x: X + (W - l.f.widthOfTextAtSize(t, l.s)) / 2, y: ty - l.s * 0.95, size: l.s, font: l.f, color: rgb(0, 0, 0) });
      ty -= LH(l);
    }
  });
  return doc.save();
}
