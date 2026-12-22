"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { fail, done } from "@/lib/go";
import { rpcMsg } from "@/lib/rpcMsg";
import { str, lines, hariIni } from "@/lib/format";
import { assetFromScan } from "@/lib/scan";
import { ENTRY, type Kind } from "@/lib/receipt";

async function resolve(s: any, orgId: string, raw: string | null, back: string) {
  const nums = [...new Set(lines(raw).map((x) => assetFromScan(x.trim())))];
  if (!nums.length) fail(back, "Isi minimal satu nomor aset.");
  const { data } = await s.from("assets").select("id,asset_number").eq("org_id", orgId).is("deleted_at", null).in("asset_number", nums);
  const found = new Map<string, string>((data ?? []).map((a: any) => [a.asset_number, a.id]));
  const missing = nums.filter((n) => !found.has(n));
  if (missing.length) fail(back, `Nomor aset tidak ditemukan: ${missing.join(", ")}`);
  return [...found.values()];
}

/** Waktu riwayat transaksi barusan (semua baris satu RPC berbagi created_at). Dipakai tautan struk. */
async function lastAt(s: any, orgId: string, assetId: string, kind: Kind): Promise<string | null> {
  const { data } = await s.from("asset_history").select("created_at").eq("org_id", orgId).eq("asset_id", assetId).eq("entry_type", ENTRY[kind]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data?.created_at ?? null;
}
const rc = (back: string, kind: Kind, at: string | null) => (at ? `${back}&rc=${kind}&at=${encodeURIComponent(at)}` : back);

export async function doCheckout(fd: FormData) {
  const { supabase, org, can } = await getCtx(); const back = "/circulation?tab=out";
  if (!can.circulate) fail(back, "Peran Anda tidak boleh melakukan serah terima.");
  const ids = await resolve(supabase, org.id, str(fd, "nomor"), back);
  const who = str(fd, "personnel_id"); if (!who) fail(back, "Pilih karyawan.");
  const { data, error } = await supabase.rpc("checkout_assets", { p_org: org.id, p_asset_ids: ids, p_personnel_id: who, p_due_date: str(fd, "due_date"), p_status_id: str(fd, "status_id"), p_location_id: str(fd, "location_id"), p_comment: str(fd, "comment") });
  if (error) fail(back, rpcMsg(error.message));
  // peringatan (tidak menghalangi): servis sudah lewat jatuh tempo
  const { data: late } = await supabase.from("assets").select("asset_number").eq("org_id", org.id).in("id", ids).lt("next_service_due_on", hariIni()).order("asset_number");
  const warn = (late ?? []).length ? ` PERINGATAN servis terlambat: ${late!.map((x: any) => x.asset_number).join(", ")}.` : "";
  revalidatePath("/assets"); done(rc(back, "out", await lastAt(supabase, org.id, ids[0], "out")), `${data} aset diserahterimakan.${warn}`);
}

export async function doCheckin(fd: FormData) {
  const { supabase, org, can } = await getCtx(); const back = "/circulation?tab=in";
  if (!can.circulate) fail(back, "Peran Anda tidak boleh melakukan pengembalian.");
  const ids = await resolve(supabase, org.id, str(fd, "nomor"), back);
  const { data, error } = await supabase.rpc("checkin_assets", { p_org: org.id, p_asset_ids: ids, p_status_id: str(fd, "status_id"), p_location_id: str(fd, "location_id"), p_comment: str(fd, "comment") });
  if (error) fail(back, rpcMsg(error.message));
  revalidatePath("/assets"); done(rc(back, "in", await lastAt(supabase, org.id, ids[0], "in")), `${data} aset dikembalikan.`);
}
