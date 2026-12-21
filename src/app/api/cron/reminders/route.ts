import { NextResponse, type NextRequest } from "next/server";
import { runReminders } from "@/lib/reminderRun";
import { cronAuthorized } from "@/lib/cronAuth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Vercel Cron memanggil GET dengan header Authorization: Bearer $CRON_SECRET.
export async function GET(req: NextRequest) {
  const a = cronAuthorized(req.headers.get("authorization"));
  if (a === null) return NextResponse.json({ ok: false, error: "CRON_SECRET belum diisi." }, { status: 503 });
  if (!a) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const r = await runReminders();
  return NextResponse.json(r, { status: r.error ? 500 : 200 });
}
