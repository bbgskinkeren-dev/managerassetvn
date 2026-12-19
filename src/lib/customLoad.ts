import type { CField, TypeRef } from "./customFields.ts";

/** Muat pohon tipe + semua definisi field satu organisasi (tabel kecil, dimuat penuh). */
export async function loadCustom(s: any, orgId: string): Promise<{ types: TypeRef[]; fields: CField[] }> {
  const [t, f] = await Promise.all([
    s.from("asset_types").select("id,parent_id,name").eq("org_id", orgId).order("name").limit(5000),
    s.from("custom_fields").select("id,asset_type_id,label,kind,options,required,sort_value").eq("org_id", orgId).order("sort_value").limit(5000),
  ]);
  return { types: (t.data ?? []) as TypeRef[], fields: (f.data ?? []) as CField[] };
}
