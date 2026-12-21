import { NextResponse, type NextRequest } from "next/server";
import { cronAuthorized } from "@/lib/cronAuth";
import { runWebhooks } from "@/lib/webhookRun";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Vercel Cron / pemanggil luar: GET dengan Authorization: Bearer $CRON_SECRET. Mengirim antrean webhook.
export async function GET(req: NextRequest) {
  const a = cronAuthorized(req.headers.get("authorization"));
  if (a === null) return NextResponse.json({ ok: false, error: "CRON_SECRET belum diisi." }, { status: 503 });
  if (!a) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const r = await runWebhooks();
  return NextResponse.json(r, { status: r.error ? 500 : 200 });
}
