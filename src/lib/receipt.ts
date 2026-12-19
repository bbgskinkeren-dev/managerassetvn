// Struk check-out / check-in (2H). Murni: tanpa DB, aman diuji node.
export type Kind = "out" | "in";
export const ENTRY: Record<Kind, "check_out" | "check_in"> = { out: "check_out", in: "check_in" };

export const isKind = (k: unknown): k is Kind => k === "out" || k === "in";

// timestamptz dari PostgREST: 2026-12-19T10:00:00.123456+00:00 (mikrodetik dipertahankan sebagai teks)
const AT_RE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,6})?(Z|[+-]\d\d:?\d\d)$/;
/** Validasi `at` dari URL. "+" yang berubah jadi spasi dipulihkan. Tidak sah = null. */
export function parseAt(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim().replace(/ (\d\d:?\d\d)$/, "+$1");
  if (!AT_RE.test(s) || Number.isNaN(Date.parse(s))) return null;
  return s;
}

export const receiptHref = (kind: Kind, at: string) => `/receipt?k=${kind}&at=${encodeURIComponent(at)}`;

export type HistRow = { asset_id: string; personnel_id: string | null; location_id: string | null; comments: string | null; actor_name: string | null; created_at: string; due_on: string | null };
export type AssetRow = { id: string; asset_number: string; name: string; serial_number: string | null; loan_agreement_id: string | null };
export type PersonRow = { id: string; first_name: string; last_name: string | null; personnel_number: string };
export type AgreementRow = { id: string; name: string; body: string };

export type Receipt = {
  kind: Kind;
  personId: string | null;
  personName: string;
  personNumber: string | null;
  at: string;
  actor: string | null;
  comments: string[];
  items: { number: string; name: string; serial: string | null; due: string | null; location: string | null }[];
  agreements: { name: string; body: string }[];
};

const nameOf = (p: PersonRow | undefined) => (p ? `${p.first_name} ${p.last_name ?? ""}`.trim() : "(personel dihapus)");

/** Satu struk per personel. Check-out biasanya satu orang; check-in massal bisa banyak orang. */
export function buildReceipts(kind: Kind, hist: HistRow[], assets: Map<string, AssetRow>, people: Map<string, PersonRow>, locs: Map<string, string>, agreements: Map<string, AgreementRow>): Receipt[] {
  const by = new Map<string, HistRow[]>();
  for (const h of hist) { const k = h.personnel_id ?? ""; (by.get(k) ?? by.set(k, []).get(k)!).push(h); }
  const out: Receipt[] = [];
  for (const [pid, rows] of by) {
    const p = pid ? people.get(pid) : undefined;
    const items: Receipt["items"] = [];
    const agr = new Map<string, { name: string; body: string }>();
    for (const h of rows) {
      const a = assets.get(h.asset_id); if (!a) continue; // aset dihapus permanen
      items.push({ number: a.asset_number, name: a.name, serial: a.serial_number, due: kind === "out" ? h.due_on : null, location: h.location_id ? locs.get(h.location_id) ?? null : null });
      const g = kind === "out" && a.loan_agreement_id ? agreements.get(a.loan_agreement_id) : undefined;
      if (g && g.body.trim() && !agr.has(g.id)) agr.set(g.id, { name: g.name, body: g.body });
    }
    if (!items.length) continue;
    items.sort((x, y) => x.number.localeCompare(y.number, "id", { numeric: true }));
    const comments = [...new Set(rows.map((r) => (r.comments ?? "").trim()).filter(Boolean))];
    out.push({ kind, personId: pid || null, personName: nameOf(p), personNumber: p?.personnel_number ?? null, at: rows[0].created_at, actor: rows[0].actor_name, comments, items, agreements: [...agr.values()].sort((x, y) => x.name.localeCompare(y.name, "id")) });
  }
  return out.sort((x, y) => x.personName.localeCompare(y.personName, "id"));
}
