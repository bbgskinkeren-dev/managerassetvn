"use server";
import { getCtx } from "@/lib/ctx";
import { fail, done } from "@/lib/go";
import { str } from "@/lib/format";
import { loadCustom } from "@/lib/customLoad";
import { parseColumnsForm } from "@/lib/gridColumns";

/** Hanya path internal /assets (+ query). Selain itu -> /assets. */
const safeBack = (b: string | null) => (b && /^\/assets(\?[A-Za-z0-9_=&%.+~*-]*)?$/.test(b) ? b : "/assets");

export async function saveColumns(fd: FormData) {
  const { supabase, org, user } = await getCtx(); const back = safeBack(str(fd, "back"));
  const { fields } = await loadCustom(supabase, org.id);
  const columns = parseColumnsForm((k) => str(fd, k), fields);
  const { error } = await supabase.from("grid_views").upsert({ org_id: org.id, user_id: user.id, grid: "assets", columns }, { onConflict: "org_id,user_id,grid" });
  if (error) fail(back, error.message);
  done(back, "Kolom disimpan.");
}

export async function resetColumns(fd: FormData) {
  const { supabase, org, user } = await getCtx(); const back = safeBack(str(fd, "back"));
  const { error } = await supabase.from("grid_views").delete().eq("org_id", org.id).eq("user_id", user.id).eq("grid", "assets");
  if (error) fail(back, error.message);
  done(back, "Kolom dikembalikan ke standar.");
}
