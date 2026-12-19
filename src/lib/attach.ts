// Validasi lampiran: murni (tanpa DB/jaringan), aman dipakai server dan diuji node.

export const MAX_BYTES = 4 * 1024 * 1024; // batas body fungsi Vercel ~4,5 MB
export const MAX_PER_RECORD = 20;
export const RECORD_TYPES = ["asset", "personnel", "vendor", "service"] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

export const TABLE_OF: Record<RecordType, string> = {
  asset: "assets", personnel: "personnel", vendor: "vendors", service: "service_entries",
};

const IMAGE_EXT: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
const DOC_EXT: Record<string, string> = {
  pdf: "application/pdf", txt: "text/plain", csv: "text/csv",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
// SVG/HTML sengaja tidak diizinkan (risiko XSS saat dibuka).

export class AttachError extends Error {}

export const isRecordType = (s: string): s is RecordType => (RECORD_TYPES as readonly string[]).includes(s);

export const extOf = (name: string) => { const i = name.lastIndexOf("."); return i < 0 ? "" : name.slice(i + 1).toLowerCase(); };

/** Bersihkan nama file: tanpa path, tanpa karakter kendali, ASCII aman untuk key storage. */
export function safeName(raw: string): string {
  let n = raw.replace(/\\/g, "/").split("/").pop() ?? "";
  n = n.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._ -]/g, "_").replace(/\s+/g, " ").trim().replace(/^\.+/, "");
  const e = extOf(n);
  let base = e ? n.slice(0, n.length - e.length - 1) : n;
  base = base.slice(0, 80).trim() || "file";
  return e ? `${base}.${e}` : base;
}

export const isPictureExt = (name: string) => extOf(name) in IMAGE_EXT;

export function mimeFor(name: string): string | null {
  const e = extOf(name);
  return IMAGE_EXT[e] ?? DOC_EXT[e] ?? null;
}

/** Cek tanda tangan byte supaya ekstensi tidak berbohong (gambar + pdf + zip-office). */
export function sniffOk(name: string, head: Uint8Array): boolean {
  const e = extOf(name);
  const eq = (...b: number[]) => b.every((v, i) => head[i] === v);
  if (e === "jpg" || e === "jpeg") return eq(0xff, 0xd8, 0xff);
  if (e === "png") return eq(0x89, 0x50, 0x4e, 0x47);
  if (e === "gif") return eq(0x47, 0x49, 0x46, 0x38);
  if (e === "webp") return eq(0x52, 0x49, 0x46, 0x46) && head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50;
  if (e === "pdf") return eq(0x25, 0x50, 0x44, 0x46);
  if (e === "docx" || e === "xlsx" || e === "pptx") return eq(0x50, 0x4b);
  if (e === "doc" || e === "xls" || e === "ppt") return eq(0xd0, 0xcf, 0x11, 0xe0);
  return true; // txt, csv
}

export type Checked = { name: string; mime: string; picture: boolean };

export function checkFile(name: string, size: number, head: Uint8Array): Checked {
  const nm = safeName(name);
  const mime = mimeFor(nm);
  if (!mime) throw new AttachError("Jenis file tidak diizinkan. Boleh: jpg, png, webp, gif, pdf, doc(x), xls(x), ppt(x), txt, csv.");
  if (size <= 0) throw new AttachError("File kosong.");
  if (size > MAX_BYTES) throw new AttachError(`File terlalu besar (maks ${MAX_BYTES / 1024 / 1024} MB).`);
  if (!sniffOk(nm, head)) throw new AttachError("Isi file tidak cocok dengan ekstensinya.");
  return { name: nm, mime, picture: isPictureExt(nm) };
}

export const storagePath = (orgId: string, type: RecordType, recordId: string, uuid: string, name: string) =>
  `${orgId}/${type}/${recordId}/${uuid}-${name}`;

export const sizeLabel = (n: number | null | undefined) =>
  n == null ? "-" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`;
