import { type NextRequest } from "next/server";
import { adminClient, adminConfigured } from "@/lib/supabase/admin";
import { authenticate } from "@/lib/apiKeys";
import { handleApi } from "@/lib/apiRoutes";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const H = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const err = (status: number, code: string, message: string, extra: Record<string, string> = {}) =>
  Response.json({ error: { code, message } }, { status, headers: { ...H, ...extra } });

async function run(req: NextRequest, ctx: { params: Promise<{ path?: string[] }> }) {
  if (!adminConfigured()) return err(503, "unavailable", "API belum diaktifkan di server (SUPABASE_SERVICE_ROLE_KEY kosong).");
  const db = adminClient();
  const auth = await authenticate(db, req.headers.get("authorization"));
  if (!auth.ok) return err(auth.status, auth.code, auth.message, auth.status === 401 ? { "WWW-Authenticate": 'Bearer realm="assetmanager"' } : {});
  const { path = [] } = await ctx.params;
  const r = await handleApi(db, auth, req.method, path, req.nextUrl.searchParams);
  return Response.json(r.body, { status: r.status, headers: { ...H, ...(r.headers ?? {}) } });
}
export const GET = run, POST = run, PUT = run, PATCH = run, DELETE = run;
