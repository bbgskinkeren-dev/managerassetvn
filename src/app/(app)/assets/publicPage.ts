"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { fail, done } from "@/lib/go";

async function update(id: string, patch: { public_page?: boolean; public_token?: string }, msg: string) {
  const { supabase: s, org, can } = await getCtx();
  const back = `/assets/${id}`;
  if (!can.write) fail(back, "Peran Anda tidak boleh mengubah halaman publik.");
  const { error } = await s.from("assets").update(patch).eq("org_id", org.id).eq("id", id);
  if (error) fail(back, error.message);
  revalidatePath(back);
  done(back, msg);
}

export async function setPublicPage(id: string, on: boolean) {
  await update(id, { public_page: on }, on ? "Halaman publik diaktifkan." : "Halaman publik dinonaktifkan.");
}

export async function newPublicLink(id: string) {
  await update(id, { public_token: randomUUID().replace(/-/g, "") }, "Link diganti. Cetak ulang label QR aset ini.");
}
