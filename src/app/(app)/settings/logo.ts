"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { fail, done } from "@/lib/go";
import { AttachError } from "@/lib/attach";
import { checkLogo, logoPath } from "@/lib/logo";

const BACK = "/settings";

export async function uploadLogo(fd: FormData) {
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail(BACK, "Hanya admin.");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) fail(BACK, "Pilih file logo dulu.");
  const f = file as File;
  let chk; try { chk = checkLogo(f.name, f.size, new Uint8Array(await f.slice(0, 16).arrayBuffer())); } catch (e) { fail(BACK, e instanceof AttachError ? e.message : "Logo ditolak."); return; }
  const { data: cur } = await supabase.from("org_settings").select("logo_path").eq("org_id", org.id).maybeSingle();
  const path = logoPath(org.id, crypto.randomUUID(), chk.name);
  const up = await supabase.storage.from("org-files").upload(path, f, { contentType: chk.mime, upsert: false });
  if (up.error) fail(BACK, `Gagal unggah: ${up.error.message}`);
  const { error } = await supabase.from("org_settings").update({ logo_path: path }).eq("org_id", org.id);
  if (error) { await supabase.storage.from("org-files").remove([path]); fail(BACK, error.message); }
  if (cur?.logo_path) await supabase.storage.from("org-files").remove([cur.logo_path]); // gagal hapus lama = yatim, tidak fatal
  revalidatePath(BACK); done(BACK, "Logo disimpan. Tampil di laporan cetak dan berita acara.");
}

export async function removeLogo() {
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail(BACK, "Hanya admin.");
  const { data: cur } = await supabase.from("org_settings").select("logo_path").eq("org_id", org.id).maybeSingle();
  const { error } = await supabase.from("org_settings").update({ logo_path: null }).eq("org_id", org.id);
  if (error) fail(BACK, error.message);
  if (cur?.logo_path) await supabase.storage.from("org-files").remove([cur.logo_path]);
  revalidatePath(BACK); done(BACK, "Logo dihapus.");
}
