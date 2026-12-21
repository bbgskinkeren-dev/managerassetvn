// Pohon (tipe aset, lokasi, grup personel): murni, tahan siklus dan induk hilang. Aman di klien dan server.
export type TNode = { id: string; parent_id: string | null; name: string };
export type Flat<T extends TNode> = T & { depth: number; path: string };

const cmp = (a: TNode, b: TNode) => a.name.localeCompare(b.name, "id", { numeric: true, sensitivity: "base" }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Urut pohon (induk lalu anak-anaknya, tiap tingkat urut nama) + kedalaman + path "A > B". Simpul siklus dijadikan akar. */
export function flatten<T extends TNode>(rows: T[]): Flat<T>[] {
  const byId = new Map(rows.map((r) => [r.id, r])); const kids = new Map<string, T[]>(); const roots: T[] = [];
  for (const r of rows) { if (r.parent_id && r.parent_id !== r.id && byId.has(r.parent_id)) { const a = kids.get(r.parent_id) ?? []; a.push(r); kids.set(r.parent_id, a); } else roots.push(r); }
  const out: Flat<T>[] = []; const seen = new Set<string>();
  const walk = (n: T, depth: number, path: string) => {
    if (seen.has(n.id)) return; seen.add(n.id);
    const p = path ? `${path} > ${n.name}` : n.name; out.push({ ...n, depth, path: p });
    for (const c of (kids.get(n.id) ?? []).sort(cmp)) walk(c, depth + 1, p);
  };
  for (const r of roots.sort(cmp)) walk(r, 0, "");
  for (const r of [...rows].sort(cmp)) if (!seen.has(r.id)) walk(r, 0, ""); // sisa = siklus
  return out;
}

/** Semua turunan (tanpa dirinya). */
export function descendantIds(rows: TNode[], id: string): Set<string> {
  const kids = new Map<string, string[]>();
  for (const r of rows) if (r.parent_id) { const a = kids.get(r.parent_id) ?? []; a.push(r.id); kids.set(r.parent_id, a); }
  const out = new Set<string>(); const st = [...(kids.get(id) ?? [])];
  while (st.length) { const x = st.pop()!; if (x === id || out.has(x)) continue; out.add(x); st.push(...(kids.get(x) ?? [])); }
  return out;
}

/** Boleh jadikan `parent` induk dari `id`? (null = akar). */
export function canSetParent(rows: TNode[], id: string, parent: string | null): boolean {
  if (parent === null) return true;
  if (parent === id) return false;
  if (!rows.some((r) => r.id === parent)) return false;
  return !descendantIds(rows, id).has(parent);
}

export const indentLabel = (depth: number, name: string) => (depth <= 0 ? name : "\u00a0\u00a0".repeat(depth) + "\u2013 " + name);

/** Opsi dropdown berurutan pohon dan menjorok. `exclude` = id yang disembunyikan (mis. diri sendiri + turunannya). */
export function treeOptions(rows: TNode[], exclude?: Set<string>): { id: string; label: string }[] {
  return flatten(rows).filter((r) => !exclude?.has(r.id)).map((r) => ({ id: r.id, label: indentLabel(r.depth, r.name) }));
}
