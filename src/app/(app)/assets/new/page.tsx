import { getCtx } from "@/lib/ctx";
import { redirect } from "next/navigation";
import { PageHead, Flash } from "@/components/ui";
import AssetForm from "../AssetForm";
import { assetOpts, customInputs } from "../opts";
import { createAsset } from "../actions";

export default async function NewAsset({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const sp = await searchParams;
  const { supabase, org, can } = await getCtx();
  if (!can.write) redirect("/assets");
  return (<><PageHead title="Aset baru" /><Flash sp={sp} /><AssetForm action={createAsset} opts={await assetOpts(supabase, org.id)} custom={await customInputs(supabase, org.id)} submit="Simpan aset" /></>);
}
