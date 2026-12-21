// Worker webhook (server, service_role): klaim antrean, kirim, catat hasil, matikan endpoint yang terus gagal.
import { adminClient } from "./supabase/admin.ts";
import { AUTO_DISABLE_AFTER, deliverOne, httpsPost, nextState, type Delivery, type PostFn } from "./webhook.ts";

export type Db = ReturnType<typeof adminClient>;
export type RunStats = { ok: boolean; claimed: number; sent: number; retry: number; dead: number; disabled: string[]; purged: number; truncated: boolean; error?: string };

type Ep = { id: string; org_id: string; url: string; secret: string; enabled: boolean; consecutive_failures: number };

export async function runWebhooks(o: { db?: Db; post?: PostFn; now?: () => Date; orgId?: string; budgetMs?: number; batch?: number; concurrency?: number; maxBatches?: number } = {}): Promise<RunStats> {
  const db = o.db ?? adminClient(), post = o.post ?? httpsPost, clock = o.now ?? (() => new Date());
  const t0 = Date.now(), budget = o.budgetMs ?? 40000, batch = o.batch ?? 20, conc = Math.max(1, o.concurrency ?? 5), maxBatches = o.maxBatches ?? 25;
  const st: RunStats = { ok: true, claimed: 0, sent: 0, retry: 0, dead: 0, disabled: [], purged: 0, truncated: false };

  if (!o.orgId) { const p = await db.rpc("purge_webhook_deliveries"); if (!p.error) st.purged = Number(p.data) || 0; }
  const eps = new Map<string, Ep>();

  for (let b = 0; b < maxBatches; b++) {
    if (Date.now() - t0 > budget) { st.truncated = true; break; }
    const { data, error } = await db.rpc("claim_webhook_deliveries", { p_limit: batch, p_org: o.orgId ?? null });
    if (error) return { ...st, ok: false, error: error.message };
    const rows = (data ?? []) as (Delivery & { status: string })[]; if (rows.length === 0) break;
    st.claimed += rows.length;

    const need = [...new Set(rows.map((r) => r.endpoint_id))].filter((id) => !eps.has(id));
    if (need.length) {
      const { data: e, error: ee } = await db.from("webhook_endpoints").select("id,org_id,url,secret,enabled,consecutive_failures").in("id", need);
      if (ee) return { ...st, ok: false, error: ee.message };
      (e ?? []).forEach((x: any) => eps.set(x.id, x as Ep));
    }

    let i = 0;
    const work = async () => {
      while (i < rows.length) {
        const d = rows[i++], ep = eps.get(d.endpoint_id);
        let res: { ok: boolean; status: number | null; error: string | null };
        const missing = !ep || ep.org_id !== d.org_id;
        if (missing) res = { ok: false, status: null, error: "endpoint tidak ada" };
        else if (!ep!.enabled) res = { ok: false, status: null, error: "endpoint nonaktif" };
        else res = await deliverOne(d, ep!, post, Math.floor(clock().getTime() / 1000));
        // endpoint hilang / nonaktif: tak perlu dicoba ulang (admin bisa kirim ulang manual)
        const final = missing || !ep!.enabled ? { status: "dead" as const } : nextState(d.attempts, res.ok, clock());
        const patch: Record<string, unknown> = { status: final.status, claimed_at: null, last_status: res.status, last_error: res.error };
        if (final.status === "sent") patch.delivered_at = clock().toISOString();
        if ("next_attempt_at" in final && final.next_attempt_at) patch.next_attempt_at = final.next_attempt_at;
        await db.from("webhook_deliveries").update(patch).eq("id", d.id).eq("org_id", d.org_id).eq("status", "sending");
        if (final.status === "sent") st.sent++; else if (final.status === "pending") st.retry++; else st.dead++;

        if (!missing && ep!.enabled) {
          if (final.status === "sent" && ep.consecutive_failures > 0) {
            ep.consecutive_failures = 0;
            await db.from("webhook_endpoints").update({ consecutive_failures: 0 }).eq("id", ep.id).eq("org_id", ep.org_id);
          } else if (final.status === "dead") {
            ep.consecutive_failures++;
            const off = ep.consecutive_failures >= AUTO_DISABLE_AFTER;
            const upd: Record<string, unknown> = { consecutive_failures: ep.consecutive_failures };
            if (off) { upd.enabled = false; upd.disabled_reason = `Dimatikan otomatis setelah ${AUTO_DISABLE_AFTER} pengiriman gagal berturut-turut. Terakhir: ${res.error ?? "-"}`.slice(0, 300); ep.enabled = false; st.disabled.push(ep.id); }
            await db.from("webhook_endpoints").update(upd).eq("id", ep.id).eq("org_id", ep.org_id);
          }
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(conc, rows.length) }, work));
    if (rows.length < batch) break;
  }
  if (!st.truncated && Date.now() - t0 > budget) st.truncated = true;
  return st;
}
