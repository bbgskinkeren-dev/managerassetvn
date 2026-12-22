"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { fail, done } from "@/lib/go";
import { str } from "@/lib/format";
import { rpcMsg } from "@/lib/rpcMsg";

const body = (fd: FormData) => ({
  first_name: str(fd, "first_name"), last_name: str(fd, "last_name"), email: str(fd, "email")?.toLowerCase() ?? null,
  work_phone: str(fd, "work_phone"), mobile_phone: str(fd, "mobile_phone"), job_title_id: str(fd, "job_title_id"),
  group_id: str(fd, "group_id"), status_id: str(fd, "status_id"), notes: str(fd, "notes"),
});
const dupMsg = (e: any) => (e.code === "23505" ? "Nomor atau email karyawan sudah dipakai." : e.message);

export async function savePersonnel(id: string | null, fd: FormData) {
  const { supabase, org, can } = await getCtx();
  if (!can.write) fail("/personnel", "Peran Anda tidak boleh mengubah karyawan.");
  if (!id) {
    const { data, error } = await supabase.from("personnel").insert({ ...body(fd), org_id: org.id, personnel_number: str(fd, "personnel_number") ?? "" }).select("id").single();
    if (error) fail("/personnel/new", dupMsg(error));
    revalidatePath("/personnel"); done(`/personnel/${data!.id}`, "Karyawan dibuat.");
  }
  const upd: Record<string, unknown> = body(fd); const no = str(fd, "personnel_number"); if (no) upd.personnel_number = no;
  const { error } = await supabase.from("personnel").update(upd).eq("org_id", org.id).eq("id", id!);
  if (error) fail(`/personnel/${id}`, dupMsg(error));
  revalidatePath("/personnel"); done(`/personnel/${id}`, "Karyawan disimpan.");
}

export async function deletePersonnel(id: string) {
  const { supabase, org, can } = await getCtx();
  if (!can.write) fail(`/personnel/${id}`, "Peran Anda tidak boleh menghapus karyawan.");
  const { error } = await supabase.from("personnel").update({ deleted_at: new Date().toISOString() }).eq("org_id", org.id).eq("id", id);
  if (error) fail(`/personnel/${id}`, rpcMsg(error.message));   // trigger menolak bila masih pegang aset
  revalidatePath("/personnel"); done("/personnel", "Karyawan dihapus.");
}
