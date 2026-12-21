// Kunci API (Fase 3C). Format amk_<43 karakter base64url>. Hanya hash SHA-256 disimpan; kunci asli tampil sekali.
import { createHash, randomBytes } from "node:crypto";

export const KEY_RE = /^amk_[A-Za-z0-9_-]{43}$/;
export const hashKey = (k: string) => createHash("sha256").update(k).digest("hex");
export function newApiKey() {
  const key = "amk_" + randomBytes(32).toString("base64url");
  return { key, prefix: key.slice(0, 12), hash: hashKey(key) };
}
export function bearer(h: string | null | undefined): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec((h ?? "").trim()); return m ? m[1] : null;
}

export type Auth = { ok: true; orgId: string; keyId: string; keyName: string; keyPrefix: string }
  | { ok: false; status: 401 | 500; code: "unauthorized" | "server_error"; message: string };

const DENY: Auth = { ok: false, status: 401, code: "unauthorized", message: "Kunci API tidak valid, dicabut, atau kedaluwarsa. Kirim header Authorization: Bearer <kunci>." };
const TOUCH_MS = 60_000;

/** Cari kunci lewat hash. Pesan sama untuk semua alasan gagal (tidak membocorkan keberadaan kunci). */
export async function authenticate(db: any, header: string | null | undefined, now = new Date()): Promise<Auth> {
  const k = bearer(header); if (!k || !KEY_RE.test(k)) return DENY;
  const { data, error } = await db.from("api_keys").select("id,org_id,name,key_prefix,expires_at,revoked_at,last_used_at").eq("key_hash", hashKey(k)).maybeSingle();
  if (error) return { ok: false, status: 500, code: "server_error", message: "Gagal memeriksa kunci API." };
  if (!data || data.revoked_at) return DENY;
  if (data.expires_at && new Date(data.expires_at).getTime() <= now.getTime()) return DENY;
  if (!data.last_used_at || now.getTime() - new Date(data.last_used_at).getTime() > TOUCH_MS) {
    await db.from("api_keys").update({ last_used_at: now.toISOString() }).eq("id", data.id).eq("org_id", data.org_id);
  }
  return { ok: true, orgId: data.org_id, keyId: data.id, keyName: data.name, keyPrefix: data.key_prefix };
}
