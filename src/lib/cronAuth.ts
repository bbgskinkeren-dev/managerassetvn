import { timingSafeEqual } from "node:crypto";
/** null = CRON_SECRET belum diisi; true/false = cocok atau tidak (perbandingan waktu-tetap). */
export function cronAuthorized(header: string | null): boolean | null {
  const secret = process.env.CRON_SECRET; if (!secret) return null;
  const got = Buffer.from(header ?? ""), want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}
