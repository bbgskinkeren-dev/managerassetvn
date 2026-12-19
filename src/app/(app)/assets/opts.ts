import { picklist } from "@/lib/ctx";
import { serviceLabel } from "@/lib/agreements";
import type { AssetOpts } from "./AssetForm";
import type { CIn } from "@/components/CustomInputs";
import { loadCustom } from "@/lib/customLoad";
import { appliesTo, formValue } from "@/lib/customFields";

export async function assetOpts(s: any, orgId: string, keep: { status?: string | null; condition?: string | null; method?: string | null } = {}): Promise<AssetOpts> {
  const [types, locs, vendors, status, cond, methods, loanAg, svcAg] = await Promise.all([
    s.from("asset_types").select("id,name").eq("org_id", orgId).order("name"),
    s.from("locations").select("id,name").eq("org_id", orgId).order("name"),
    s.from("vendors").select("id,name").eq("org_id", orgId).is("deleted_at", null).order("name"),
    picklist(s, orgId, "asset_status", [keep.status]), picklist(s, orgId, "asset_condition", [keep.condition]), picklist(s, orgId, "depreciation_method", [keep.method]),
    s.from("loan_agreements").select("id,name").eq("org_id", orgId).order("name"),
    s.from("service_agreements").select("id,agreement_number,description").eq("org_id", orgId).order("agreement_number"),
  ]);
  const m = (r: any) => (r.data ?? []).map((x: any) => ({ id: x.id, label: x.name }));
  const p = (r: any[]) => r.map((x) => ({ id: x.id, label: x.visible === false ? `${x.display_text} (disembunyikan)` : x.display_text }));
  return { types: m(types), locations: m(locs), vendors: m(vendors), status: p(status), condition: p(cond), methods: p(methods), loanAgreements: m(loanAg), serviceAgreements: (svcAg.data ?? []).map((x: any) => ({ id: x.id, label: serviceLabel(x) })) };
}

/** Field kustom untuk form aset: semua field organisasi, dengan daftar tipe tempat tiap field berlaku (klien menampilkan sesuai tipe terpilih). */
export async function customInputs(s: any, orgId: string, values?: Record<string, unknown> | null): Promise<CIn[]> {
  const { types, fields } = await loadCustom(s, orgId);
  return fields.map((f) => ({ id: f.id, label: f.label, kind: f.kind, options: f.options, required: f.required, applies: appliesTo(f, types), value: formValue(f, values?.[f.id]) }));
}
