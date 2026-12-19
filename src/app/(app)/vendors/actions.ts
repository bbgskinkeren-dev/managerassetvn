"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { fail, done } from "@/lib/go";
import { str } from "@/lib/format";
const F = ["name", "phone", "website", "contact_name", "email", "address1", "address2", "city", "state", "postal_code", "country", "notes"];
export async function saveVendor(id: string | null, fd: FormData) {
  const { supabase, org, can } = await getCtx();
  if (!can.write) fail("/vendors", "Peran Anda tidak boleh mengubah vendor.");
  const b: Record<string, unknown> = Object.fromEntries(F.map((k) => [k, str(fd, k)]));
  const no = str(fd, "vendor_number"); const back = id ? `/vendors/${id}` : "/vendors/new";
  const dup = (e: any) => (e.code === "23505" ? "Nomor vendor sudah dipakai." : e.message);
  if (!id) {
    const { data, error } = await supabase.from("vendors").insert({ ...b, org_id: org.id, vendor_number: no ?? "" }).select("id").single();
    if (error) fail(back, dup(error)); revalidatePath("/vendors"); done(`/vendors/${data!.id}`, "Vendor dibuat.");
  }
  if (no) b.vendor_number = no;
  const { error } = await supabase.from("vendors").update(b).eq("org_id", org.id).eq("id", id!);
  if (error) fail(back, dup(error)); revalidatePath("/vendors"); done(back, "Vendor disimpan.");
}
export async function deleteVendor(id: string) {
  const { supabase, org, can } = await getCtx();
  if (!can.write) fail(`/vendors/${id}`, "Peran Anda tidak boleh menghapus vendor.");
  const { error } = await supabase.from("vendors").update({ deleted_at: new Date().toISOString() }).eq("org_id", org.id).eq("id", id);
  if (error) fail(`/vendors/${id}`, error.message); revalidatePath("/vendors"); done("/vendors", "Vendor dihapus.");
}
