"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { fail, done } from "@/lib/go";
import { str, raw } from "@/lib/format";
import { cleanMoney, cleanYears } from "@/lib/money";
import { checkFile, storagePath, AttachError } from "@/lib/attach";
import { loadCustom } from "@/lib/customLoad";
import { applicable, mergeCustom, readValues, FieldError } from "@/lib/customFields";

/** Simpan foto dari form aset baru. Aset sudah tersimpan, jadi gagal = pesan saja (null = berhasil). */
async function savePhoto(s: any, orgId: string, userId: string, assetId: string, f: File): Promise<string | null> {
  let chk;
  try { chk = checkFile(f.name, f.size, new Uint8Array(await f.slice(0, 16).arrayBuffer())); }
  catch (e) { if (e instanceof AttachError) return e.message; throw e; }
  if (!chk.picture) return "File foto harus gambar.";
  const path = storagePath(orgId, "asset", assetId, crypto.randomUUID(), chk.name);
  const up = await s.storage.from("org-files").upload(path, f, { contentType: chk.mime, upsert: false });
  if (up.error) return up.error.message;
  const { error } = await s.from("attachments").insert({
    org_id: orgId, record_type: "asset", record_id: assetId, file_name: chk.name, storage_path: path,
    mime_type: chk.mime, size_bytes: f.size, is_picture: true, uploaded_by: userId,
  });
  if (error) { await s.storage.from("org-files").remove([path]); return error.message; }
  return null;
}

/** Nilai kustom siap simpan: baca field yang berlaku untuk tipe terpilih, gabung dengan nilai lama. Salah input = redirect dengan pesan. */
async function customFor(s: any, orgId: string, fd: FormData, existing: unknown, back: string) {
  const { types, fields } = await loadCustom(s, orgId);
  const app = applicable(fields, str(fd, "asset_type_id"), types);
  let merged;
  try { merged = mergeCustom(existing, app, readValues((k) => str(fd, k), app)); } catch (e) { if (e instanceof FieldError) fail(back, e.message); throw e; }
  return merged;
}

/** Angka form: salah input = redirect dengan pesan (dulu diam-diam jadi kosong, "100.000" jadi 100). */
function numbers(fd: FormData, back: string) {
  const get = (k: string, label: string, r: ReturnType<typeof cleanMoney>) => (r.ok ? r.value : fail(back, r.error));
  return {
    purchase_price: get("purchase_price", "Harga beli", cleanMoney(raw(fd, "purchase_price"), "Harga beli")),
    market_value: get("market_value", "Nilai pasar", cleanMoney(raw(fd, "market_value"), "Nilai pasar")),
    scrap_value: get("scrap_value", "Nilai sisa", cleanMoney(raw(fd, "scrap_value"), "Nilai sisa")),
    recovery_period_years: get("recovery_period_years", "Masa manfaat", cleanYears(raw(fd, "recovery_period_years"), "Masa manfaat")),
  };
}

function payload(fd: FormData, back: string) {
  return {
    name: str(fd, "name"), asset_type_id: str(fd, "asset_type_id"), location_id: str(fd, "location_id"),
    manufacturer: str(fd, "manufacturer"), brand: str(fd, "brand"), model: str(fd, "model"), serial_number: str(fd, "serial_number"),
    status_id: str(fd, "status_id"), condition_id: str(fd, "condition_id"), notes: str(fd, "notes"),
    include_in_audit: fd.get("include_in_audit") === "on",
    vendor_id: str(fd, "vendor_id"), po_number: str(fd, "po_number"),
    ...numbers(fd, back),
    purchased_on: str(fd, "purchased_on"), in_service_on: str(fd, "in_service_on"), warranty_ends_on: str(fd, "warranty_ends_on"),
    depreciation_method_id: str(fd, "depreciation_method_id"),
    loan_agreement_id: str(fd, "loan_agreement_id"),
  };
}

export async function createAsset(fd: FormData) {
  const { supabase, user, org, can } = await getCtx();
  if (!can.write) fail("/assets", "Peran Anda tidak boleh menambah aset.");
  const custom = await customFor(supabase, org.id, fd, null, "/assets/new");
  const { data, error } = await supabase.from("assets").insert({ ...payload(fd, "/assets/new"), custom, org_id: org.id, asset_number: str(fd, "asset_number") ?? "" }).select("id").single();
  if (error) fail("/assets/new", error.code === "23505" ? "Nomor aset sudah dipakai." : error.message);
  revalidatePath("/assets");
  const photo = fd.get("photo");
  if (photo instanceof File && photo.size > 0) {
    const err = await savePhoto(supabase, org.id, user.id, data!.id, photo);
    if (err) fail(`/assets/${data!.id}`, `Aset dibuat, tapi foto gagal disimpan: ${err}`);
  }
  done(`/assets/${data!.id}`, "Aset dibuat.");
}

export async function updateAsset(id: string, fd: FormData) {
  const { supabase, org, can } = await getCtx();
  if (!can.write) fail(`/assets/${id}`, "Peran Anda tidak boleh mengubah aset.");
  const { data: cur } = await supabase.from("assets").select("custom,disposed_on").eq("org_id", org.id).eq("id", id).maybeSingle();
  if (cur?.disposed_on) fail(`/assets/${id}`, "Aset sudah dilepas. Batalkan pelepasan dulu untuk mengubah data.");
  const upd: Record<string, unknown> = { ...payload(fd, `/assets/${id}/edit`), custom: await customFor(supabase, org.id, fd, cur?.custom, `/assets/${id}/edit`) };
  const nomor = str(fd, "asset_number");
  if (nomor) upd.asset_number = nomor;
  const { error } = await supabase.from("assets").update(upd).eq("org_id", org.id).eq("id", id);
  if (error) fail(`/assets/${id}/edit`, error.code === "23505" ? "Nomor aset sudah dipakai." : error.message);
  revalidatePath(`/assets/${id}`);
  done(`/assets/${id}`, "Aset disimpan.");
}

export async function deleteAsset(id: string) {
  const { supabase, org, can } = await getCtx();
  if (!can.write) fail(`/assets/${id}`, "Peran Anda tidak boleh menghapus aset.");
  const { data: a } = await supabase.from("assets").select("is_checked_out").eq("id", id).eq("org_id", org.id).maybeSingle();
  if (a?.is_checked_out) fail(`/assets/${id}`, "Aset masih dipakai. Lakukan pengembalian dulu.");
  const { error } = await supabase.from("assets").update({ deleted_at: new Date().toISOString() }).eq("org_id", org.id).eq("id", id);
  if (error) fail(`/assets/${id}`, error.message);
  revalidatePath("/assets");
  done("/assets", "Aset dihapus.");
}
