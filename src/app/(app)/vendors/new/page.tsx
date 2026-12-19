import { redirect } from "next/navigation";
import { getCtx } from "@/lib/ctx";
import { PageHead, Flash } from "@/components/ui";
import VendorForm from "../Form"; import { saveVendor } from "../actions";
export default async function NewVendor({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const sp = await searchParams; const { can } = await getCtx(); if (!can.write) redirect("/vendors");
  return (<><PageHead title="Vendor baru" /><Flash sp={sp} /><VendorForm action={saveVendor.bind(null, null)} /></>);
}
