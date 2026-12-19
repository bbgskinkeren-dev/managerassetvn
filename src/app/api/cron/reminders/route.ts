import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runReminders } from "@/lib/reminderRun";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET; if (!secret) return null; // belum diatur
  const got = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

// Vercel Cron memanggil GET dengan header Authorization: Bearer $CRON_SECRET.
export async function GET(req: NextRequest) {
  const a = authorized(req);
  if (a === null) return NextResponse.json({ ok: false, error: "CRON_SECRET belum diisi." }, { status: 503 });
  if (!a) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const r = await runReminders();
  return NextResponse.json(r, { status: r.error ? 500 : 200 });
}
