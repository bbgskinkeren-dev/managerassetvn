import { NextResponse } from "next/server";
import { getCtx } from "@/lib/ctx";

/** Logo organisasi aktif: cek lewat RLS, redirect ke signed URL singkat. Dipakai <img src="/org-logo"> di cetak/struk. */
export async function GET() {
  const { supabase, org } = await getCtx();
  const { data: set } = await supabase.from("org_settings").select("logo_path").eq("org_id", org.id).maybeSingle();
  if (!set?.logo_path) return new NextResponse("Tidak ada logo", { status: 404 });
  const { data, error } = await supabase.storage.from("org-files").createSignedUrl(set.logo_path, 300);
  if (error || !data) return new NextResponse("Logo tidak tersedia", { status: 404 });
  const res = NextResponse.redirect(data.signedUrl, 302);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
