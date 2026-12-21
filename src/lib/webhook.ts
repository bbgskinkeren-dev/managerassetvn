// Webhook (Fase 3C): peristiwa, validasi URL (anti-SSRF), tanda tangan HMAC, pengiriman HTTPS.
// Hanya server. Pengiriman memakai node:https dengan `lookup` yang menolak alamat non-publik pada saat konek
// (tidak ada celah ganti DNS antara cek dan kirim) dan tidak mengikuti redirect.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import dns from "node:dns";
import { isIP } from "node:net";
import https from "node:https";

export { EVENTS, EVENT_LABEL, isEvent, type EventType } from "./webhookEvents.ts";

export const MAX_ATTEMPTS = 6;                       // percobaan total per pengiriman
export const BACKOFF_MIN = [1, 5, 30, 120, 720];     // jeda (menit) setelah percobaan ke-1..5 gagal
export const AUTO_DISABLE_AFTER = 10;                // pengiriman gagal permanen berturut-turut -> endpoint dimatikan
export const SEND_TIMEOUT_MS = 10000;

export const newSecret = () => "whsec_" + randomBytes(32).toString("base64url");

// ---------------------------------------------------------------------
// Alamat publik atau bukan
// ---------------------------------------------------------------------
function v4Octets(ip: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip); if (!m) return null;
  const o = m.slice(1).map(Number); return o.every((n) => n <= 255) ? o : null;
}
function v4Public(o: number[]): boolean {
  const [a, b, c] = o;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;       // CGNAT
  if (a === 169 && b === 254) return false;                  // link-local + metadata cloud
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 192 && b === 88 && c === 99) return false;
  if (a === 192 && b === 168) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  if (a >= 224) return false;                                // multicast + cadangan + broadcast
  return true;
}
/** Pecah IPv6 jadi 8 kelompok 16 bit; null bila tidak sah. */
function v6Groups(ip: string): number[] | null {
  let s = ip.split("%")[0].toLowerCase();
  const tail = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (tail) { const o = v4Octets(tail[1]); if (!o) return null; s = s.slice(0, -tail[1].length) + ((o[0] << 8) | o[1]).toString(16) + ":" + ((o[2] << 8) | o[3]).toString(16); }
  const halves = s.split("::"); if (halves.length > 2) return null;
  const parse = (x: string) => (x === "" ? [] : x.split(":"));
  const head = parse(halves[0]), rest = halves.length === 2 ? parse(halves[1]) : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) return null;
  const all = [...head, ...(halves.length === 2 ? Array(missing).fill("0") : []), ...rest];
  const g = all.map((h) => (/^[0-9a-f]{1,4}$/.test(h) ? parseInt(h, 16) : NaN));
  return g.length === 8 && g.every((n) => !Number.isNaN(n)) ? g : null;
}
/** true hanya untuk alamat unicast publik. Tak dikenal = false (default tolak). */
export function isPublicIp(ip: string): boolean {
  const kind = isIP(ip.split("%")[0]);
  if (kind === 4) { const o = v4Octets(ip); return !!o && v4Public(o); }
  if (kind !== 6) return false;
  const g = v6Groups(ip); if (!g) return false;
  const embedded = (hi: number, lo: number) => v4Public([hi >> 8, hi & 255, lo >> 8, lo & 255]);
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return embedded(g[6], g[7]);   // ::ffff:a.b.c.d
  if ((g[0] & 0xe000) !== 0x2000) return false;               // hanya 2000::/3 (global unicast)
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false;       // dokumentasi
  if (g[0] === 0x2001 && g[1] === 0) return false;            // Teredo
  if (g[0] === 0x2002) return embedded(g[1], g[2]);           // 6to4: cek IPv4 di dalamnya
  return true;
}

export type UrlCheck = { ok: true; url: string } | { ok: false; error: string };
const BAD_SUFFIX = [".localhost", ".local", ".internal", ".localdomain", ".lan", ".home.arpa", ".intranet", ".corp"];
export function validateWebhookUrl(raw: string): UrlCheck {
  const s = String(raw ?? "").trim();
  if (s.length < 12 || s.length > 500) return { ok: false, error: "URL harus 12-500 karakter." };
  let u: URL; try { u = new URL(s); } catch { return { ok: false, error: "URL tidak sah." }; }
  if (u.protocol !== "https:") return { ok: false, error: "URL harus diawali https://." };
  if (u.username || u.password) return { ok: false, error: "URL tidak boleh memuat user:password." };
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host) return { ok: false, error: "URL tanpa nama host." };
  if (isIP(host)) { if (!isPublicIp(host)) return { ok: false, error: "Alamat IP itu bukan alamat publik." }; }
  else {
    if (host === "localhost" || BAD_SUFFIX.some((x) => host.endsWith(x))) return { ok: false, error: "Host internal tidak diizinkan." };
    if (!host.includes(".")) return { ok: false, error: "Host harus berupa nama domain lengkap." };
  }
  u.hash = "";
  return { ok: true, url: u.href };
}

/** `lookup` untuk node:https: tolak bila ada satu saja alamat non-publik. */
export function guardedLookup(impl: typeof dns.lookup = dns.lookup) {
  return (hostname: string, options: any, cb: (err: Error | null, address?: any, family?: number) => void) => {
    const opts = typeof options === "object" && options ? options : {};
    impl(hostname, { all: true, family: opts.family }, (err: any, addrs: any) => {
      if (err) return cb(err);
      const list = (addrs ?? []) as { address: string; family: number }[];
      if (list.length === 0 || list.some((a) => !isPublicIp(a.address))) return cb(new Error("alamat tujuan bukan alamat publik"));
      if (opts.all) cb(null, list); else cb(null, list[0].address, list[0].family);
    });
  };
}

// ---------------------------------------------------------------------
// Tanda tangan
// ---------------------------------------------------------------------
export function sign(secret: string, body: string, t: number): string {
  return createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
}
export const signatureHeader = (secret: string, body: string, t: number) => `t=${t},v1=${sign(secret, body, t)}`;
/** Untuk penerima (dan uji): cocokkan header X-AssetManager-Signature. */
export function verifySignature(secret: string, header: string, body: string, nowSec: number, toleranceSec = 300): boolean {
  const m = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(header ?? ""); if (!m) return false;
  const t = Number(m[1]); if (Math.abs(nowSec - t) > toleranceSec) return false;
  const want = Buffer.from(sign(secret, body, t), "hex"), got = Buffer.from(m[2], "hex");
  return want.length === got.length && timingSafeEqual(want, got);
}

// ---------------------------------------------------------------------
// Pengiriman
// ---------------------------------------------------------------------
export type PostFn = (url: string, headers: Record<string, string>, body: string) => Promise<{ status: number; snippet: string }>;

export const httpsPost: PostFn = (url, headers, body) => new Promise((resolve, reject) => {
  const u = new URL(url); let done = false, size = 0, buf = "";
  const finish = (status: number) => { if (!done) { done = true; resolve({ status, snippet: buf.slice(0, 200) }); } };
  const req = https.request({
    method: "POST", hostname: u.hostname.replace(/^\[|\]$/g, ""), port: u.port || 443, path: u.pathname + u.search,
    headers: { ...headers, "Content-Length": String(Buffer.byteLength(body)) },
    lookup: guardedLookup() as any, timeout: SEND_TIMEOUT_MS, signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  }, (res) => {
    res.setEncoding("utf8");
    res.on("data", (c: string) => { size += c.length; if (buf.length < 200) buf += c; if (size > 8192) { finish(res.statusCode ?? 0); res.destroy(); } });
    res.on("end", () => finish(res.statusCode ?? 0));
    res.on("error", (e) => { if (!done) { done = true; reject(e); } });
  });
  req.on("timeout", () => req.destroy(new Error("timeout")));
  req.on("error", (e) => { if (!done) { done = true; reject(e); } });
  req.end(body);
});

export type Delivery = { id: string; org_id: string; endpoint_id: string; event_type: string; payload: unknown; attempts: number };
export type Endpoint = { id: string; url: string; secret: string };
export type Outcome = { ok: boolean; status: number | null; error: string | null };

export async function deliverOne(d: Delivery, ep: Endpoint, post: PostFn = httpsPost, nowSec = Math.floor(Date.now() / 1000)): Promise<Outcome> {
  const chk = validateWebhookUrl(ep.url); if (!chk.ok) return { ok: false, status: null, error: chk.error };
  const body = JSON.stringify(d.payload);
  const headers = {
    "Content-Type": "application/json", "User-Agent": "AssetManager-Webhook/1",
    "X-AssetManager-Event": d.event_type, "X-AssetManager-Delivery": d.id,
    "X-AssetManager-Signature": signatureHeader(ep.secret, body, nowSec),
  };
  try {
    const r = await post(chk.url, headers, body);
    if (r.status >= 200 && r.status < 300) return { ok: true, status: r.status, error: null };
    const why = r.status >= 300 && r.status < 400 ? "redirect tidak diikuti" : "ditolak penerima";
    return { ok: false, status: r.status, error: `HTTP ${r.status} (${why})${r.snippet ? ": " + r.snippet.replace(/\s+/g, " ").trim().slice(0, 120) : ""}`.slice(0, 300) };
  } catch (e: any) {
    const msg = e?.name === "TimeoutError" || e?.name === "AbortError" || /timeout/i.test(String(e?.message)) ? "timeout" : String(e?.code ?? e?.message ?? e);
    return { ok: false, status: null, error: msg.slice(0, 300) };
  }
}

/** Status berikutnya. `attempts` = percobaan yang baru selesai (sudah termasuk yang ini). */
export function nextState(attempts: number, ok: boolean, now: Date): { status: "sent" | "pending" | "dead"; next_attempt_at?: string } {
  if (ok) return { status: "sent" };
  if (attempts >= MAX_ATTEMPTS) return { status: "dead" };
  const min = BACKOFF_MIN[Math.min(Math.max(attempts, 1), BACKOFF_MIN.length) - 1];
  return { status: "pending", next_attempt_at: new Date(now.getTime() + min * 60000).toISOString() };
}
