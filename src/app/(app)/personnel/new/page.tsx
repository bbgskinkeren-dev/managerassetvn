import { redirect } from "next/navigation";
import { getCtx } from "@/lib/ctx";
import { PageHead, Flash } from "@/components/ui";
import PersonnelForm from "../Form"; import { personnelOpts } from "../opts"; import { savePersonnel } from "../actions";
export default async function NewPersonnel({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const sp = await searchParams; const { supabase, org, can } = await getCtx(); if (!can.write) redirect("/personnel");
  return (<><PageHead title="Personel baru" /><Flash sp={sp} /><PersonnelForm action={savePersonnel.bind(null, null)} {...await personnelOpts(supabase, org.id)} /></>);
}
