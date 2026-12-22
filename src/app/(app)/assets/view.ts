"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/** Simpan pilihan tampilan daftar aset (card/list) per browser lalu kembali ke halaman yang sama. */
export async function setView(view: "list" | "card", back: string) {
  (await cookies()).set("asset_view", view, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect(back.startsWith("/assets") ? back : "/assets");
}
