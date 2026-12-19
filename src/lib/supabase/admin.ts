// Klien service_role: MELEWATI RLS. Hanya untuk kode server tepercaya (cron, uji kirim). Selalu filter org_id sendiri.
import { createClient } from "@supabase/supabase-js";

export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY belum diisi.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
export const adminConfigured = () => !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
