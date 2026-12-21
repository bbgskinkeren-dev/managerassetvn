"use server";
import { revalidatePath } from "next/cache";
import { getCtx, lookup } from "@/lib/ctx";
import { hariIni } from "@/lib/format";
import { fail, done } from "@/lib/go";
import { rpcMsg } from "@/lib/rpcMsg";
import { bookValueOn, cleanDisposal } from "@/lib/disposal";

const UUID = /^[0-9a-f-]{36}$/i;
const f = (fd: FormData, k: string) => String(fd.get(k) ?? "");

export async function disposeAsset(id: string, fd: FormData) {
  const { supabase: s, org, can } = await getCtx();
  const back = `/assets/${id}/dispose`;
  if (!UUID.test(id)) fail("/assets", "Aset tidak ditemukan.");
  if (!can.write) fail(`/assets/${id}`, "Peran Anda tidak boleh melepas aset.");
  const v = cleanDisposal({ date: f(fd, "date"), method: f(fd, "method"), reason: f(fd, "reason"), sale: f(fd, "sale"), cost: f(fd, "cost"), party: f(fd, "party"), notes: f(fd, "notes") }, hariIni());
  const d = v.ok ? v.value : fail(back, v.error);
  const { data: a } = await s.from("assets").select("*").eq("org_id", org.id).eq("id", id).is("deleted_at", null).maybeSingle();
  if (!a) fail("/assets", "Aset tidak ditemukan.");
  if (a.disposed_on) fail(`/assets/${id}`, "Aset sudah dilepas.");
  if (a.is_checked_out) fail(`/assets/${id}`, "Aset masih dipakai. Lakukan pengembalian dulu.");
  const [pv, { data: set }] = await Promise.all([
    lookup(s, "picklist_values", [a.depreciation_method_id], "id,code"),
    s.from("org_settings").select("fiscal_year_end_month").eq("org_id", org.id).maybeSingle(),
  ]);
  const book = bookValueOn(a, pv.get(a.depreciation_method_id)?.code ?? null, d.disposed_on, set?.fiscal_year_end_month ?? 12);
  const { error } = await s.rpc("dispose_asset", {
    p_org: org.id, p_asset: id, p_disposed_on: d.disposed_on, p_method: d.method, p_reason: d.reason,
    p_sale_price: d.sale_price, p_cost: d.cost, p_counterparty: d.counterparty, p_notes: d.notes, p_book_value: book,
  });
  if (error) fail(back, rpcMsg(error.message));
  revalidatePath(`/assets/${id}`); revalidatePath("/assets"); revalidatePath("/");
  done(`/assets/${id}`, "Aset dilepas.");
}

export async function reinstateAsset(id: string, fd: FormData) {
  const { supabase: s, org, can } = await getCtx();
  if (!UUID.test(id)) fail("/assets", "Aset tidak ditemukan.");
  if (!can.write) fail(`/assets/${id}`, "Peran Anda tidak boleh membatalkan pelepasan.");
  const comment = f(fd, "comment").trim().slice(0, 500) || null;
  const { error } = await s.rpc("reinstate_asset", { p_org: org.id, p_asset: id, p_comment: comment });
  if (error) fail(`/assets/${id}`, rpcMsg(error.message));
  revalidatePath(`/assets/${id}`); revalidatePath("/assets"); revalidatePath("/");
  done(`/assets/${id}`, "Pelepasan dibatalkan. Aset aktif lagi.");
}
