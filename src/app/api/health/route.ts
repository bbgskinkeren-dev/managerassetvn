import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Cek cepat env terpasang dan Supabase terjangkau. Tidak butuh login (lihat middleware).
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.json({ ok: false, error: "env Supabase belum diisi" }, { status: 500 });
  try {
    const r = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key }, cache: "no-store" });
    return NextResponse.json({ ok: r.ok, supabase: r.status }, { status: r.ok ? 200 : 502 });
  } catch {
    return NextResponse.json({ ok: false, error: "Supabase tidak terjangkau" }, { status: 502 });
  }
}
