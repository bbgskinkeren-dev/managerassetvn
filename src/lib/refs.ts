import { mkRef, type Refs, type RefName } from "./import.ts";

/** Ambil semua baris (lewati batas 1000 baris PostgREST). make(from,to) harus membuat query baru tiap panggilan. */
export async function fetchAll<T = any>(make: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>, cap = 100000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < cap; from += 1000) {
    const { data, error } = await make(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const PICK: Partial<Record<RefName, string>> = { status: "asset_status", condition: "asset_condition", method: "depreciation_method", job: "job_title", pstatus: "personnel_status" };
const TABLE: Partial<Record<RefName, { table: string; soft?: boolean }>> = { asset_types: { table: "asset_types" }, locations: { table: "locations" }, vendors: { table: "vendors", soft: true }, pgroups: { table: "personnel_groups" } };

export async function loadRefs(s: any, orgId: string, names: RefName[]): Promise<Refs> {
  const refs: Refs = {};
  await Promise.all(names.map(async (n) => {
    const t = TABLE[n];
    if (t) {
      const rows = await fetchAll((a, b) => { let q = s.from(t.table).select("id,name").eq("org_id", orgId); if (t.soft) q = q.is("deleted_at", null); return q.order("name").range(a, b); });
      refs[n] = mkRef(rows.map((r: any) => ({ id: r.id, names: [r.name] })));
      return;
    }
    const { data: pl } = await s.from("picklists").select("id").eq("org_id", orgId).eq("key", PICK[n]!).maybeSingle();
    if (!pl) { refs[n] = mkRef([]); return; }
    const rows = await fetchAll((a, b) => s.from("picklist_values").select("id,code,display_text").eq("org_id", orgId).eq("picklist_id", pl.id).order("sort_value").range(a, b));
    refs[n] = mkRef(rows.map((r: any) => ({ id: r.id, names: [r.display_text, r.code ?? ""] })));
  }));
  return refs;
}

export const refNames = (cols: { ref?: RefName }[]): RefName[] => [...new Set(cols.flatMap((c) => (c.ref ? [c.ref] : [])))];
