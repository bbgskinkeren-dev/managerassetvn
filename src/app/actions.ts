"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { THEME_COOKIE, normalizeTheme } from "@/lib/theme";

export async function signOut() {
  const s = await createClient();
  await s.auth.signOut();
  (await cookies()).delete("org_id");
  redirect("/login");
}

export async function switchOrg(fd: FormData) {
  const id = String(fd.get("org_id") ?? "");
  (await cookies()).set("org_id", id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/");
}

/** Simpan pilihan tema di cookie (per browser), lalu segarkan tata letak. Tanpa redirect: halaman tetap di tempat. */
export async function setTheme(fd: FormData) {
  const t = normalizeTheme(fd.get("theme"));
  (await cookies()).set(THEME_COOKIE, t, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}
