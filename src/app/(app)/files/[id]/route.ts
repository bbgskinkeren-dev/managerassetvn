import { NextResponse, type NextRequest } from "next/server";
import { getCtx } from "@/lib/ctx";

/** Buka lampiran: cek lewat RLS, lalu redirect ke signed URL singkat (60 dtk). ?dl=1 = unduh. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Tidak ditemukan", { status: 404 });
  const { supabase, org } = await getCtx();
  const { data: a } = await supabase.from("attachments").select("storage_path,file_name,is_picture,mime_type").eq("org_id", org.id).eq("id", id).maybeSingle();
  if (!a) return new NextResponse("Tidak ditemukan", { status: 404 });
  const dl = req.nextUrl.searchParams.get("dl") === "1";
  const { data, error } = await supabase.storage.from("org-files").createSignedUrl(a.storage_path, 60, dl ? { download: a.file_name } : undefined);
  if (error || !data) return new NextResponse("File tidak tersedia", { status: 404 });
  const res = NextResponse.redirect(data.signedUrl, 302);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
