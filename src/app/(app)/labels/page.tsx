import { treeSelect } from "@/lib/treeLoad";
import { getCtx } from "@/lib/ctx";
import { PageHead } from "@/components/ui";
import LabelForm from "./LabelForm";

export default async function Labels({ searchParams }: { searchParams: Promise<{ nomor?: string; type?: string; loc?: string }> }) {
  const sp = await searchParams;
  const { supabase: s, org } = await getCtx();
  const [t, l] = await Promise.all([
    treeSelect(s, "asset_types", org.id),
    treeSelect(s, "locations", org.id),
  ]);
  const m = (r: any) => (r.data ?? []).map((x: any) => ({ id: x.id, label: x.name }));
  const source = sp.type ? "type" : sp.loc ? "loc" : "nums";
  return (
    <>
      <PageHead title="Label QR" sub="Cetak label QR aset di kertas A4 (stiker atau HVS biasa). Scan QR membuka halaman data aset." />
      <LabelForm types={m(t)} locations={m(l)} init={{ source, nums: sp.nomor ?? "", type: sp.type ?? "", loc: sp.loc ?? "" }} />
    </>
  );
}
