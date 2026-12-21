import { notFound, redirect } from "next/navigation";
import { getCtx } from "@/lib/ctx";
import { PageHead, Flash } from "@/components/ui";
import AssetForm from "../../AssetForm";
import { assetOpts, customInputs } from "../../opts";
import { updateAsset } from "../../actions";

export default async function EditAsset({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase, org, can } = await getCtx();
  if (!can.write) redirect(`/assets/${id}`);
  const { data: a } = await supabase.from("assets").select("*").eq("org_id", org.id).eq("id", id).is("deleted_at", null).maybeSingle();
  if (!a) notFound();
  if (a.disposed_on) redirect(`/assets/${id}?err=${encodeURIComponent("Aset sudah dilepas. Batalkan pelepasan dulu untuk mengubah data.")}`);
  return (<><PageHead title={`Ubah ${a.asset_number}`} /><Flash sp={sp} /><AssetForm action={updateAsset.bind(null, id)} opts={await assetOpts(supabase, org.id, { status: a.status_id, condition: a.condition_id, method: a.depreciation_method_id })} a={a} custom={await customInputs(supabase, org.id, a.custom)} submit="Simpan perubahan" /></>);
}
