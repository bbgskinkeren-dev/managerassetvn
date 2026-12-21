"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { fail, done } from "@/lib/go";
import { str, raw, hariIni } from "@/lib/format";
import { cleanMoney } from "@/lib/money";
import { checkInput, ServiceError } from "@/lib/service";

const UUID = /^[0-9a-f-]{36}$/i;

function cost(fd: FormData, k: string, label: string, back: string) { const r = cleanMoney(raw(fd, k), label); return r.ok ? r.value : fail(back, r.error); }

function fields(fd: FormData, back: string) {
  return {
    description: str(fd, "description"), service_type_id: str(fd, "service_type_id"), serviced_by_id: str(fd, "serviced_by_id"),
    due_on: str(fd, "due_on"), completed_on: str(fd, "completed_on"), next_due_on: str(fd, "next_due_on"),
    labor_cost: cost(fd, "labor_cost", "Biaya tenaga", back), parts_cost: cost(fd, "parts_cost", "Biaya suku cadang", back), tax_cost: cost(fd, "tax_cost", "Pajak", back), comments: str(fd, "comments"),
  };
}
function check(back: string, f: ReturnType<typeof fields>) {
  try { checkInput({ description: f.description, due_on: f.due_on, completed_on: f.completed_on, next_due_on: f.next_due_on, costs: [f.labor_cost, f.parts_cost, f.tax_cost] }); }
  catch (e) { fail(back, e instanceof ServiceError ? e.message : "Data servis tidak valid."); }
}
const uuidOrNull = (v: string | null) => (v && UUID.test(v) ? v : null);

export async function addService(assetId: string, fd: FormData) {
  const back = `/assets/${assetId}`;
  const { supabase: s, org, can } = await getCtx();
  if (!can.write) fail(back, "Peran Anda tidak boleh mengubah servis.");
  const f = fields(fd, back); check(back, f);
  const { data: a } = await s.from("assets").select("id,disposed_on").eq("org_id", org.id).eq("id", assetId).is("deleted_at", null).maybeSingle();
  if (!a) fail(back, "Aset tidak ditemukan.");
  if (a?.disposed_on) fail(back, "Aset sudah dilepas, servis tidak bisa ditambah.");
  const { error } = await s.from("service_entries").insert({ ...f, service_type_id: uuidOrNull(f.service_type_id), serviced_by_id: uuidOrNull(f.serviced_by_id), org_id: org.id, asset_id: assetId });
  if (error) fail(back, error.message);
  revalidatePath(back); revalidatePath("/service");
  done(back, f.completed_on ? "Servis dicatat." : "Servis dijadwalkan.");
}

export async function completeService(id: string, assetId: string, fd: FormData) {
  const back = `/assets/${assetId}`;
  const { supabase: s, org, can } = await getCtx();
  if (!can.write) fail(back, "Peran Anda tidak boleh mengubah servis.");
  const f = fields(fd, back); f.completed_on = f.completed_on ?? hariIni(); check(back, f);
  const upd: Record<string, unknown> = { completed_on: f.completed_on, next_due_on: f.next_due_on, labor_cost: f.labor_cost, parts_cost: f.parts_cost, tax_cost: f.tax_cost };
  if (f.comments) upd.comments = f.comments;
  if (f.serviced_by_id) upd.serviced_by_id = uuidOrNull(f.serviced_by_id);
  const { data, error } = await s.from("service_entries").update(upd).eq("org_id", org.id).eq("id", id).eq("asset_id", assetId).is("completed_on", null).select("id");
  if (error) fail(back, error.message);
  if (!data?.length) fail(back, "Servis tidak ditemukan atau sudah selesai.");
  revalidatePath(back); revalidatePath("/service");
  done(back, "Servis ditandai selesai.");
}

export async function deleteService(id: string, assetId: string) {
  const back = `/assets/${assetId}`;
  const { supabase: s, org, can } = await getCtx();
  if (!can.write) fail(back, "Peran Anda tidak boleh mengubah servis.");
  const { error } = await s.from("service_entries").delete().eq("org_id", org.id).eq("id", id).eq("asset_id", assetId);
  if (error) fail(back, error.message);
  revalidatePath(back); revalidatePath("/service");
  done(back, "Entri servis dihapus.");
}
