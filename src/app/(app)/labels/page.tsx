import { getCtx } from "@/lib/ctx";
import { PageHead } from "@/components/ui";
import LabelForm from "./LabelForm";

export default async function Labels({ searchParams }: { searchParams: Promise<{ nomor?: string; type?: string; loc?: string }> }) {
  const sp = await searchParams;
  const { supabase: s, org } = await getCtx();
  const [t, l] = await Promise.all([
    s.from("asset_types").select("id,name").eq("org_id", org.id).order("name"),
    s.from("locations").select("id,name").eq("org_id", org.id).order("name"),
  ]);
  const m = (r: any) => (r.data ?? []).map((x: any) => ({ id: x.id, label: x.name }));
  const source = sp.type ? "type" : sp.loc ? "loc" : "nums";
  return (
    <>
      <PageHead title="Label barcode" sub="Cetak label Code 128 dari nomor aset di kertas A4 (stiker atau HVS biasa)." />
      <LabelForm types={m(t)} locations={m(l)} init={{ source, nums: sp.nomor ?? "", type: sp.type ?? "", loc: sp.loc ?? "" }} />
    </>
  );
}
