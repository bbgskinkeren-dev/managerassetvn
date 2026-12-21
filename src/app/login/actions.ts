"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fail, done } from "@/lib/go";

export async function signIn(fd: FormData) {
  const s = await createClient();
  const { error } = await s.auth.signInWithPassword({ email: String(fd.get("email")).trim(), password: String(fd.get("password")) });
  if (error) fail("/login", "Email atau kata sandi salah.");
  (await cookies()).delete("org_id"); // login baru: pilih perusahaan lagi
  redirect("/");
}

export async function signUp(fd: FormData) {
  const s = await createClient();
  const origin = (await headers()).get("origin") ?? "";
  const password = String(fd.get("password"));
  if (password.length < 8) fail("/login", "Kata sandi minimal 8 karakter.");
  const { data, error } = await s.auth.signUp({
    email: String(fd.get("email")).trim(),
    password,
    options: { data: { full_name: String(fd.get("full_name") ?? "").trim() }, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) fail("/login", error.message);
  if (data.session) redirect("/");
  done("/login", "Akun dibuat. Cek email untuk konfirmasi, lalu masuk.");
}
