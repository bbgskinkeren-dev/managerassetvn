"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { fail, done } from "@/lib/go";
import { checkFile, storagePath, isRecordType, TABLE_OF, MAX_PER_RECORD, AttachError } from "@/lib/attach";

/** back = path halaman asal; hanya path internal yang diterima. */
const safeBack = (b: string) => (b.startsWith("/") && !b.startsWith("//") && !b.includes("\\") && !b.includes("?") ? b : "/");

export async function uploadAttachment(fd: FormData) {
  const back = safeBack(String(fd.get("back") ?? "/"));
  const { supabase, user, org, can } = await getCtx();
  if (!can.write) fail(back, "Peran Anda tidak boleh mengunggah lampiran.");
  const type = String(fd.get("record_type") ?? ""), rid = String(fd.get("record_id") ?? "");
  if (!isRecordType(type) || !/^[0-9a-f-]{36}$/i.test(rid)) fail(back, "Data tidak valid.");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) fail(back, "Pilih file dulu.");
  const f = file as File;

  let chk;
  try { chk = checkFile(f.name, f.size, new Uint8Array(await f.slice(0, 16).arrayBuffer())); }
  catch (e) { fail(back, e instanceof AttachError ? e.message : "File ditolak."); return; }

  // record harus ada di org ini (RLS tetap penjaga utama)
  const { data: rec } = await supabase.from(TABLE_OF[type as keyof typeof TABLE_OF]).select("id").eq("org_id", org.id).eq("id", rid).maybeSingle();
  if (!rec) fail(back, "Data induk tidak ditemukan.");
  const { count } = await supabase.from("attachments").select("id", { count: "exact", head: true }).eq("org_id", org.id).eq("record_type", type).eq("record_id", rid);
  if ((count ?? 0) >= MAX_PER_RECORD) fail(back, `Maksimal ${MAX_PER_RECORD} lampiran per data.`);

  const path = storagePath(org.id, type as any, rid, crypto.randomUUID(), chk.name);
  const up = await supabase.storage.from("org-files").upload(path, f, { contentType: chk.mime, upsert: false });
  if (up.error) fail(back, `Gagal unggah: ${up.error.message}`);
  const { error } = await supabase.from("attachments").insert({
    org_id: org.id, record_type: type, record_id: rid, file_name: chk.name, storage_path: path,
    mime_type: chk.mime, size_bytes: f.size, is_picture: chk.picture, uploaded_by: user.id,
  });
  if (error) { await supabase.storage.from("org-files").remove([path]); fail(back, error.message); }
  revalidatePath(back);
  done(back, chk.picture ? "Foto diunggah." : "Lampiran diunggah.");
}

export async function deleteAttachment(id: string, back: string) {
  back = safeBack(back);
  const { supabase, org, can } = await getCtx();
  if (!can.write) fail(back, "Peran Anda tidak boleh menghapus lampiran.");
  const { data: a } = await supabase.from("attachments").select("id,storage_path").eq("org_id", org.id).eq("id", id).maybeSingle();
  if (!a) fail(back, "Lampiran tidak ditemukan.");
  const del = await supabase.from("attachments").delete().eq("org_id", org.id).eq("id", id);
  if (del.error) fail(back, del.error.message);
  await supabase.storage.from("org-files").remove([a!.storage_path]); // gagal hapus objek = yatim, tidak fatal
  revalidatePath(back);
  done(back, "Lampiran dihapus.");
}
