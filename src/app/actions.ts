"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const s = await createClient();
  await s.auth.signOut();
  redirect("/login");
}

export async function switchOrg(fd: FormData) {
  const id = String(fd.get("org_id") ?? "");
  (await cookies()).set("org_id", id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/");
}
