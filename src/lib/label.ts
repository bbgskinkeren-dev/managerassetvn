import bwipjs from "bwip-js";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { A4, plan, presetById } from "./labelLayout.ts";

export class LabelError extends Error {}

export type LabelItem = { number: string; name: string; url?: string };
export type LabelOpts = { preset: string; start: number; org?: string; showName: boolean; showOrg: boolean; border: boolean; dx: number; dy: number; code?: "bar" | "qr" };

const PT = 72 / 25.4; // mm -> pt
const MIN_MODULE_MM = 0.17; // di bawah ini pemindai sulit membaca
const QUIET = 10; // zona sunyi (modul) kiri/kanan

/** Hanya karakter yang bisa ditulis font standar PDF (WinAnsi); sisanya jadi "?". */
export const safeText = (s: string) => s.replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");

function fit(font: PDFFont, text: string, size: number, maxW: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxW) return text;
  let t = text;
  while (t.length > 1 && font.widthOfTextAtSize(t + "...", size) > maxW) t = t.slice(0, -1);
  return t + "...";
}

/** Lebar Code 128 dalam modul (tanpa zona sunyi). Dipakai juga untuk cek muat/tidak. */
export function code128Modules(text: string): number {
  const bars = (bwipjs as any).raw("code128", text, {})[0].sbs as number[];
  return bars.reduce((a, b) => a + b, 0);
}

export async function renderLabels(items: LabelItem[], o: LabelOpts): Promise<Uint8Array> {
  const p = presetById(o.preset);
  if (!p) throw new LabelError("Ukuran kertas label tidak dikenal.");
  if (items.length === 0) throw new LabelError("Tidak ada label untuk dicetak.");

  const pad = Math.min(1.8, p.w * 0.04);
  const inner = p.w - 2 * pad;
  const qr = o.code === "qr";
  const tooWide = qr ? [] : items.filter((i) => inner / (code128Modules(i.number) + 2 * QUIET) < MIN_MODULE_MM).map((i) => i.number);
  if (tooWide.length) throw new LabelError(`Nomor terlalu panjang untuk label ${p.w} mm (barcode jadi terlalu rapat): ${[...new Set(tooWide)].slice(0, 5).join(", ")}. Pakai label lebih lebar atau nomor lebih pendek.`);

  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const slots = plan(items.length, o.start, p, o.dx, o.dy);
  const pages = new Map<number, ReturnType<typeof doc.addPage>>();
  const page = (n: number) => { let pg = pages.get(n); if (!pg) { pg = doc.addPage([A4.w * PT, A4.h * PT]); pages.set(n, pg); } return pg; };
  for (let n = 0; n <= slots[slots.length - 1].page; n++) page(n); // lembar tengah tetap ada

  const showBorder = o.border || !!p.cutLines;
  // garis potong/kalibrasi untuk SEMUA kotak di lembar yang dipakai (bukan hanya yang terisi)
  if (showBorder) {
    const full = plan(slots[slots.length - 1].page * 0 + (slots[slots.length - 1].page + 1) * p.cols * p.rows, 1, p, o.dx, o.dy);
    for (const s of full) page(s.page).drawRectangle({ x: s.x * PT, y: (A4.h - s.y - p.h) * PT, width: p.w * PT, height: p.h * PT, borderColor: rgb(0.75, 0.75, 0.75), borderWidth: 0.4 });
  }

  items.forEach((it, i) => {
    const s = slots[i], pg = page(s.page);
    const X = (s.x + pad) * PT, W = inner * PT;
    const top = (A4.h - s.y - pad) * PT; // y pdf dari tepi atas isi label
    const bottom = (A4.h - s.y - p.h + pad) * PT;
    let y = top;
    const NUM_H = 4.4 * PT, LINE_H = 3.4 * PT;
    const barMin = 6 * PT;
    let wantOrg = o.showOrg && !!o.org, wantName = o.showName;
    const barH = () => y - bottom - NUM_H - (wantOrg ? LINE_H : 0) - (wantName ? LINE_H : 0);
    if (barH() < barMin) wantOrg = false;
    if (barH() < barMin) wantName = false;
    y = top;

    if (qr) {
      // QR di kiri, teks di kanan. Isi QR = nomor aset saja (sama dengan barcode batang).
      const H = top - bottom;
      const size = Math.min(H, W * 0.48);
      const m = (bwipjs as any).raw("qrcode", it.url ?? it.number, {})[0] as { pixs: number[]; pixx: number; pixy: number };
      const cell = size / (m.pixx + 4); // 2 modul zona sunyi tiap sisi, ditambah padding label
      if (cell / PT < 0.25) throw new LabelError(`Nomor terlalu panjang untuk QR di label ini: ${it.number}. Pakai label lebih besar.`);
      const qx = X + 2 * cell, qy = bottom + (H - size) / 2 + size - 2 * cell;
      m.pixs.forEach((on, k) => { if (on) pg.drawRectangle({ x: qx + (k % m.pixx) * cell, y: qy - (Math.floor(k / m.pixx) + 1) * cell, width: cell, height: cell, color: rgb(0, 0, 0) }); });
      const tx = X + size + 1 * PT, tw = W - size - 1 * PT;
      const lines = [
        ...(o.showOrg && o.org ? [{ t: o.org, f: reg, s: 5.5 }] : []),
        ...(o.showName ? [{ t: it.name, f: bold, s: 7 }] : []),
        { t: it.number, f: reg, s: 8 },
      ];
      let ty = bottom + (H + lines.length * 3.6 * PT) / 2;
      for (const l of lines) { pg.drawText(fit(l.f, safeText(l.t), l.s, tw), { x: tx, y: ty - 2.7 * PT, size: l.s, font: l.f, color: rgb(0, 0, 0) }); ty -= 3.6 * PT; }
      return;
    }

    if (wantOrg) { const t = fit(reg, safeText(o.org!), 5.5, W); pg.drawText(t, { x: X + (W - reg.widthOfTextAtSize(t, 5.5)) / 2, y: y - 5.5 * 0.9, size: 5.5, font: reg, color: rgb(0.35, 0.35, 0.4) }); y -= LINE_H; }
    if (wantName) { const t = fit(bold, safeText(it.name), 7, W); pg.drawText(t, { x: X + (W - bold.widthOfTextAtSize(t, 7)) / 2, y: y - 7 * 0.9, size: 7, font: bold, color: rgb(0, 0, 0) }); y -= LINE_H; }

    // barcode vektor: sbs = lebar bar, spasi, bar, spasi... mulai dari bar
    const bars = (bwipjs as any).raw("code128", it.number, {})[0].sbs as number[];
    const total = bars.reduce((a: number, b: number) => a + b, 0) + 2 * QUIET;
    const mod = W / total;
    const bh = y - bottom - NUM_H;
    let cx = X + QUIET * mod;
    bars.forEach((w, k) => { if (k % 2 === 0) pg.drawRectangle({ x: cx, y: bottom + NUM_H, width: w * mod, height: bh, color: rgb(0, 0, 0) }); cx += w * mod; });

    const txt = fit(reg, safeText(it.number), 8, W);
    pg.drawText(txt, { x: X + (W - reg.widthOfTextAtSize(txt, 8)) / 2, y: bottom + 1.0 * PT, size: 8, font: reg, color: rgb(0, 0, 0) });
  });
  return doc.save();
}
