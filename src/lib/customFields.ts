// Field kustom per tipe aset (2E). Murni: tanpa DB.
export type Kind = "text" | "number" | "date" | "yesno" | "list";
export const KINDS: { id: Kind; label: string }[] = [{ id: "text", label: "Teks" }, { id: "number", label: "Angka" }, { id: "date", label: "Tanggal" }, { id: "yesno", label: "Ya / Tidak" }, { id: "list", label: "Daftar pilihan" }];
export const isKind = (k: unknown): k is Kind => KINDS.some((x) => x.id === k);

export type CField = { id: string; asset_type_id: string; label: string; kind: Kind; options: string[]; required: boolean; sort_value: number };
export type TypeRef = { id: string; parent_id: string | null; name?: string };
export type Values = Record<string, string | number | boolean>;

export const LABEL_MAX = 60, TEXT_MAX = 500, OPTIONS_MAX = 50, PER_TYPE_MAX = 30;
export const fieldKey = (id: string) => `cf_${id}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class FieldError extends Error {}

/** Rantai tipe dari akar ke tipe itu (tahan siklus data rusak). */
export function chain(typeId: string | null | undefined, types: TypeRef[]): string[] {
  const by = new Map(types.map((t) => [t.id, t]));
  const out: string[] = []; const seen = new Set<string>();
  for (let c = typeId ? by.get(typeId) : undefined; c && !seen.has(c.id); c = c.parent_id ? by.get(c.parent_id) : undefined) { seen.add(c.id); out.unshift(c.id); }
  return out;
}

/** Field yang berlaku untuk satu tipe: milik tipe itu + semua leluhur. Urut akar -> daun, lalu sort_value, lalu nama. */
export function applicable(fields: CField[], typeId: string | null | undefined, types: TypeRef[]): CField[] {
  const ch = chain(typeId, types); const depth = new Map(ch.map((id, i) => [id, i]));
  return fields.filter((f) => depth.has(f.asset_type_id))
    .sort((a, b) => depth.get(a.asset_type_id)! - depth.get(b.asset_type_id)! || a.sort_value - b.sort_value || a.label.localeCompare(b.label, "id"));
}

/** Untuk tampilan klien: id tipe di mana field ini berlaku (tipe pemilik + semua turunan). */
export function appliesTo(f: CField, types: TypeRef[]): string[] {
  return types.filter((t) => chain(t.id, types).includes(f.asset_type_id)).map((t) => t.id);
}

function parseNum(s: string): number | null {
  const t = s.trim().replace(/\s/g, "");
  if (!t) return null;
  // 1.500,5 (id) atau 1500.5
  const n = /,/.test(t) ? Number(t.replace(/\./g, "").replace(",", ".")) : /^-?\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, "")) : Number(t);
  return Number.isFinite(n) && Math.abs(n) < 1e15 ? n : null;
}
const validDate = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;

/** Baca satu nilai dari teks form. Kosong = null (dihapus). Salah = FieldError. */
export function parseValue(f: CField, raw: string | null | undefined): string | number | boolean | null {
  const s = (raw ?? "").trim();
  if (!s) { if (f.required) throw new FieldError(`"${f.label}" wajib diisi.`); return null; }
  switch (f.kind) {
    case "text": if (s.length > TEXT_MAX) throw new FieldError(`"${f.label}" maksimal ${TEXT_MAX} karakter.`); return s;
    case "number": { const n = parseNum(s); if (n == null) throw new FieldError(`"${f.label}" harus angka.`); return n; }
    case "date": if (!validDate(s)) throw new FieldError(`"${f.label}" bukan tanggal yang sah.`); return s;
    case "yesno": if (s !== "ya" && s !== "tidak") throw new FieldError(`"${f.label}" harus Ya atau Tidak.`); return s === "ya";
    case "list": if (!f.options.includes(s)) throw new FieldError(`"${f.label}": pilihan tidak dikenal.`); return s;
  }
}

/** Baca semua field yang berlaku dari form. Field yang tak berlaku untuk tipe terpilih diabaikan. */
export function readValues(get: (k: string) => string | null | undefined, fields: CField[]): Values {
  const out: Values = {};
  for (const f of fields) { const v = parseValue(f, get(fieldKey(f.id))); if (v !== null) out[f.id] = v; }
  return out;
}

/** Gabung nilai baru ke nilai lama: hanya kunci field yang berlaku diganti; nilai tipe lain dipertahankan (ganti tipe lalu balik tak kehilangan data). */
export function mergeCustom(old: unknown, fields: CField[], fresh: Values): Values {
  const base: Values = {};
  if (old && typeof old === "object" && !Array.isArray(old)) for (const [k, v] of Object.entries(old as Record<string, unknown>)) if (UUID.test(k) && (typeof v === "string" || typeof v === "number" || typeof v === "boolean")) base[k] = v;
  for (const f of fields) delete base[f.id];
  return { ...base, ...fresh };
}

/** Teks tampilan satu nilai. */
export function display(f: CField, v: unknown): string {
  if (v === undefined || v === null || v === "") return "-";
  if (f.kind === "yesno") return v === true ? "Ya" : v === false ? "Tidak" : "-";
  if (f.kind === "number" && typeof v === "number") return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 6 }).format(v);
  if (f.kind === "date" && typeof v === "string" && validDate(v)) { const [y, m, d] = v.split("-"); return `${d}/${m}/${y}`; }
  return String(v);
}

/** Nilai awal untuk input form. */
export function formValue(f: CField, v: unknown): string {
  if (v === undefined || v === null) return "";
  if (f.kind === "yesno") return v === true ? "ya" : v === false ? "tidak" : "";
  return String(v);
}

/** Validasi definisi field dari form admin. */
export function cleanField(get: (k: string) => string | null | undefined, opts: { kindFixed?: Kind } = {}): { label: string; kind: Kind; options: string[]; required: boolean; sort_value: number } {
  const label = (get("label") ?? "").replace(/\s+/g, " ").trim();
  if (!label) throw new FieldError("Nama field wajib diisi.");
  if (label.length > LABEL_MAX) throw new FieldError(`Nama field maksimal ${LABEL_MAX} karakter.`);
  const kind = opts.kindFixed ?? (get("kind") as Kind);
  if (!isKind(kind)) throw new FieldError("Jenis field tidak sah.");
  let options: string[] = [];
  if (kind === "list") {
    const seen = new Set<string>();
    for (const l of (get("options") ?? "").split(/\r?\n/)) { const o = l.replace(/\s+/g, " ").trim(); if (!o || seen.has(o.toLowerCase())) continue; if (o.length > LABEL_MAX) throw new FieldError(`Tiap pilihan maksimal ${LABEL_MAX} karakter.`); seen.add(o.toLowerCase()); options.push(o); }
    if (!options.length) throw new FieldError("Daftar pilihan butuh minimal satu nilai (satu per baris).");
    if (options.length > OPTIONS_MAX) throw new FieldError(`Maksimal ${OPTIONS_MAX} pilihan.`);
  }
  const so = Number((get("sort_value") ?? "0").trim() || "0");
  if (!Number.isInteger(so) || Math.abs(so) > 9999) throw new FieldError("Urutan harus bilangan bulat.");
  return { label, kind, options, required: get("required") === "on", sort_value: so };
}
