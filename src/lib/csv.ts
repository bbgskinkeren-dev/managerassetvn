/** CSV: baca (kutip, koma/titik-koma/tab, BOM) dan tulis (BOM + CRLF, aman dari formula Excel). */

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const delim = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"' && cell === "") q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function detectDelimiter(text: string): string {
  let q = false; const n: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  for (const c of text) {
    if (c === '"') q = !q;
    else if (!q && (c === "\n" || c === "\r")) break;
    else if (!q && c in n) n[c]++;
  }
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0][1] > 0 ? Object.entries(n).sort((a, b) => b[1] - a[1])[0][0] : ",";
}

export type Cell = string | number | boolean | null | undefined;

/** Teks yang diawali = + @ - (bukan angka) diberi ' di depan supaya Excel tidak menjalankannya sebagai rumus. */
function guard(s: string): string {
  return /^[=+@\t\r-]/.test(s) ? `'${s}` : s;
}
/** Kebalikan guard(), dipakai saat impor. */
export function unguard(s: string): string {
  return /^'[=+@\t\r-]/.test(s) ? s.slice(1) : s;
}

export function toCsv(rows: Cell[][]): string {
  const esc = (v: Cell) => {
    if (v == null) return "";
    const s = typeof v === "string" ? guard(v) : typeof v === "boolean" ? (v ? "Ya" : "Tidak") : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
}

/** Angka: "1500000.50", "1500000,50", "1.500.000,50", "1,500,000.50". Kosong -> null, tidak valid -> undefined. */
export function parseNumber(s: string): number | null | undefined {
  const t = s.trim().replace(/^Rp\.?\s*/i, "").replace(/\s/g, "");
  if (t === "") return null;
  if (!/^-?[\d.,]+$/.test(t)) return undefined;
  const lastDot = t.lastIndexOf("."), lastCom = t.lastIndexOf(",");
  let u: string;
  if (lastDot >= 0 && lastCom >= 0) {
    const dec = lastDot > lastCom ? "." : ",";
    u = t.split(dec === "." ? "," : ".").join("").replace(dec, ".");
  } else if (lastCom >= 0) {
    u = (t.match(/,/g)!.length > 1) ? t.replace(/,/g, "") : t.replace(",", ".");
  } else if ((t.match(/\./g) ?? []).length > 1) u = t.replace(/\./g, "");
  else u = t;
  const n = Number(u);
  return Number.isFinite(n) ? n : undefined;
}

/** Tanggal: yyyy-mm-dd atau dd/mm/yyyy atau dd-mm-yyyy. Kosong -> null, tidak valid -> undefined. */
export function parseDate(s: string): string | null | undefined {
  const t = s.trim();
  if (t === "") return null;
  let y: number, m: number, d: number, g: RegExpMatchArray | null;
  if ((g = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) { y = +g[1]; m = +g[2]; d = +g[3]; }
  else if ((g = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/))) { d = +g[1]; m = +g[2]; y = +g[3]; }
  else return undefined;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return undefined;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Ya/Tidak. Kosong -> null, tidak valid -> undefined. */
export function parseBool(s: string): boolean | null | undefined {
  const t = s.trim().toLowerCase();
  if (t === "") return null;
  if (["ya", "y", "yes", "true", "1", "x"].includes(t)) return true;
  if (["tidak", "t", "no", "n", "false", "0"].includes(t)) return false;
  return undefined;
}
