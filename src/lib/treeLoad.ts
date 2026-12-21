// Muat tabel berpohon sebagai daftar siap dropdown: bentuk {data:[{id,name}]} (name sudah menjorok), urut pohon.
import { flatten, indentLabel, type TNode } from "./tree.ts";
export type TreeTable = "asset_types" | "locations" | "personnel_groups";
export async function treeSelect(s: any, table: TreeTable, orgId: string): Promise<{ data: { id: string; name: string }[] }> {
  const { data } = await s.from(table).select("id,name,parent_id").eq("org_id", orgId).order("name").limit(5000);
  return { data: flatten((data ?? []) as TNode[]).map((r) => ({ id: r.id, name: indentLabel(r.depth, r.name) })) };
}
