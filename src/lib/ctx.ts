import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

export type Role = "admin" | "manager" | "operator" | "viewer";
export type OrgRef = { id: string; name: string; role: Role };

export async function getCtx() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: rows } = await supabase.from("org_members").select("role, organizations(id,name)").eq("user_id", user.id);
  const orgs: OrgRef[] = (rows ?? []).flatMap((r: any) => r.organizations ? [{ id: r.organizations.id, name: r.organizations.name, role: r.role }] : []);
  if (orgs.length === 0) redirect("/onboarding");
  const wanted = (await cookies()).get("org_id")?.value;
  // lebih dari satu perusahaan dan belum memilih (login baru / pilihan tidak berlaku): tampilkan kartu
  if (orgs.length > 1 && !orgs.some((o) => o.id === wanted)) redirect("/pilih");
  const org = orgs.find((o) => o.id === wanted) ?? orgs[0];
  const can = {
    write: org.role === "admin" || org.role === "manager",   // CRUD data
    circulate: org.role !== "viewer",                         // serah terima/pengembalian, audit
    admin: org.role === "admin",
  };
  return { supabase, user, org, orgs, can };
}

/** Ambil opsi picklist (status, kondisi, dst.) per kunci. */
export async function picklist(supabase: any, orgId: string, key: string, keep: (string | null | undefined)[] = []) {
  const { data: pl } = await supabase.from("picklists").select("id").eq("org_id", orgId).eq("key", key).maybeSingle();
  if (!pl) return [] as { id: string; code: string | null; display_text: string; visible: boolean }[];
  // nilai tersembunyi tetap muncul bila sedang dipakai data yang diedit (supaya simpan tidak mengosongkan kolom)
  const ids = [...new Set(keep.filter((x): x is string => !!x && /^[0-9a-f-]{36}$/i.test(x)))];
  let q = supabase.from("picklist_values").select("id,code,display_text,visible").eq("org_id", orgId).eq("picklist_id", pl.id);
  q = ids.length ? q.or(`visible.eq.true,id.in.(${ids.join(",")})`) : q.eq("visible", true);
  const { data } = await q.order("sort_value");
  return data ?? [];
}

/** Peta id -> baris untuk tabel kecil (gabung manual, tanpa embed komposit). */
export async function lookup(supabase: any, table: string, ids: (string | null)[], cols = "id,name") {
  const uniq = [...new Set(ids.filter(Boolean))] as string[];
  const map = new Map<string, any>();
  if (!uniq.length) return map;
  const { data } = await supabase.from(table).select(cols).in("id", uniq);
  (data ?? []).forEach((r: any) => map.set(r.id, r));
  return map;
}
