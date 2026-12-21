"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { fail, done } from "@/lib/go";
import { str } from "@/lib/format";
import { newApiKey } from "@/lib/apiKeys";
import { isEvent, newSecret, validateWebhookUrl } from "@/lib/webhook";
import { adminConfigured } from "@/lib/supabase/admin";
import { runWebhooks } from "@/lib/webhookRun";

const BACK = "/settings/api";
export type Made = { ok: boolean; error?: string; secret?: string; label?: string };

// Kunci/secret hanya dikembalikan SEKALI lewat state form (tidak lewat URL, tidak disimpan polos).
export async function createApiKey(_prev: Made | null, fd: FormData): Promise<Made> {
  const { supabase, org, can } = await getCtx(); if (!can.admin) return { ok: false, error: "Hanya admin." };
  const name = (str(fd, "name") ?? "").replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 60) return { ok: false, error: "Nama kunci 1-60 karakter." };
  const days = Number(str(fd, "days") ?? 0); if (![0, 30, 90, 365].includes(days)) return { ok: false, error: "Masa berlaku tidak sah." };
  const k = newApiKey();
  const { error } = await supabase.from("api_keys").insert({ org_id: org.id, name, key_prefix: k.prefix, key_hash: k.hash, expires_at: days ? new Date(Date.now() + days * 86400000).toISOString() : null });
  if (error) return { ok: false, error: error.message };
  revalidatePath(BACK); return { ok: true, secret: k.key, label: name };
}

export async function createEndpoint(_prev: Made | null, fd: FormData): Promise<Made> {
  const { supabase, org, can } = await getCtx(); if (!can.admin) return { ok: false, error: "Hanya admin." };
  const chk = validateWebhookUrl(String(fd.get("url") ?? "")); if (!chk.ok) return { ok: false, error: chk.error };
  const events = fd.getAll("events").map(String).filter(isEvent); if (events.length === 0) return { ok: false, error: "Pilih minimal satu peristiwa." };
  const description = (str(fd, "description") ?? "").slice(0, 100) || null;
  const secret = newSecret();
  const { error } = await supabase.from("webhook_endpoints").insert({ org_id: org.id, url: chk.url, description, events: [...new Set(events)], secret });
  if (error) return { ok: false, error: error.message };
  revalidatePath(BACK); return { ok: true, secret, label: chk.url };
}

export async function revokeApiKey(id: string) {
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail(BACK, "Hanya admin.");
  const { error } = await supabase.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("org_id", org.id).eq("id", id).is("revoked_at", null);
  if (error) fail(BACK, error.message); revalidatePath(BACK); done(BACK, "Kunci dicabut. Pemakai kunci itu langsung ditolak.");
}
export async function setEndpointEnabled(id: string, enabled: boolean) {
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail(BACK, "Hanya admin.");
  const { error } = await supabase.from("webhook_endpoints").update(enabled ? { enabled: true, consecutive_failures: 0, disabled_reason: null } : { enabled: false, disabled_reason: "Dimatikan oleh admin." }).eq("org_id", org.id).eq("id", id);
  if (error) fail(BACK, error.message); revalidatePath(BACK); done(BACK, enabled ? "Endpoint diaktifkan." : "Endpoint dimatikan.");
}
export async function deleteEndpoint(id: string) {
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail(BACK, "Hanya admin.");
  const { error } = await supabase.from("webhook_endpoints").delete().eq("org_id", org.id).eq("id", id);
  if (error) fail(BACK, error.message); revalidatePath(BACK); done(BACK, "Endpoint dihapus beserta antreannya.");
}
export async function testEndpoint(id: string) {
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail(BACK, "Hanya admin.");
  const { error } = await supabase.rpc("enqueue_webhook_test", { p_org: org.id, p_endpoint: id });
  if (error) fail(BACK, error.message);
  if (!adminConfigured()) { revalidatePath(BACK); done(BACK, "Uji masuk antrean; server belum bisa mengirim (SUPABASE_SERVICE_ROLE_KEY kosong)."); }
  const r = await runWebhooks({ orgId: org.id, budgetMs: 15000, maxBatches: 3 }); revalidatePath(BACK);
  if (!r.ok) fail(BACK, r.error ?? "Gagal menjalankan antrean.");
  done(BACK, `Antrean dijalankan: ${r.sent} terkirim, ${r.retry} akan dicoba lagi, ${r.dead} gagal permanen.`);
}
export async function runQueueNow() {
  const { org, can } = await getCtx(); if (!can.admin) fail(BACK, "Hanya admin.");
  if (!adminConfigured()) fail(BACK, "SUPABASE_SERVICE_ROLE_KEY belum diisi.");
  const r = await runWebhooks({ orgId: org.id, budgetMs: 25000 }); revalidatePath(BACK);
  if (!r.ok) fail(BACK, r.error ?? "Gagal menjalankan antrean.");
  done(BACK, `Antrean dijalankan: ${r.sent} terkirim, ${r.retry} akan dicoba lagi, ${r.dead} gagal permanen${r.truncated ? " (masih ada sisa)" : ""}.`);
}
export async function retryDelivery(id: string) {
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail(BACK, "Hanya admin.");
  const { error } = await supabase.rpc("retry_webhook_delivery", { p_org: org.id, p_delivery: id });
  if (error) fail(BACK, error.message); revalidatePath(BACK); done(BACK, "Pengiriman diantrekan ulang.");
}
