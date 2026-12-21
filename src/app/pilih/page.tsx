import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Building2, Plus, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { signOut, switchOrg } from "@/app/actions";
import { ROLE_LABEL } from "@/lib/format";

/** Kartu pilih perusahaan. Tidak memakai getCtx (getCtx yang mengarahkan ke sini). */
export default async function Pilih() {
  const s = await createClient();
  const { data: { user } } = await s.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await s.from("org_members").select("role, organizations(id,name)").eq("user_id", user.id);
  const orgs = (data ?? []).flatMap((r: any) => r.organizations ? [{ id: r.organizations.id as string, name: r.organizations.name as string, role: r.role }] : [])
    .sort((a, b) => a.name.localeCompare(b.name, "id"));
  if (!orgs.length) redirect("/onboarding");
  const current = (await cookies()).get("org_id")?.value;
  const admin = orgs.some((o) => o.role === "admin");

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-[760px] bg-brand-shell rounded-shell p-6 shadow-shell border border-white/60">
        <h1 className="text-2xl font-extrabold">Pilih perusahaan</h1>
        <p className="text-sm text-brand-muted mb-5 break-all">{user.email}</p>
        <div className="grid sm:grid-cols-2 gap-4">
          {orgs.map((o) => (
            <form key={o.id} action={switchOrg}>
              <input type="hidden" name="org_id" value={o.id} />
              <button className={`card w-full h-full text-left flex items-center gap-3 border-2 hover:border-brand-teal transition-colors ${o.id === current ? "border-brand-navy" : "border-transparent"}`}>
                <span className="grid place-items-center w-11 h-11 shrink-0 rounded-full bg-brand-navy text-brand-lime"><Building2 className="w-5 h-5" /></span>
                <span className="min-w-0"><span className="block font-extrabold truncate">{o.name}</span><span className="block text-xs text-brand-muted">{ROLE_LABEL[o.role] ?? o.role}</span></span>
              </button>
            </form>
          ))}
          {admin && (
            <Link href="/onboarding" className="card flex items-center gap-3 border-2 border-dashed border-slate-300 hover:border-brand-teal">
              <span className="grid place-items-center w-11 h-11 shrink-0 rounded-full bg-brand-lime text-brand-navy"><Plus className="w-5 h-5" /></span>
              <span className="font-bold">Tambah / gabung perusahaan</span>
            </Link>
          )}
        </div>
        <form action={signOut} className="mt-5"><button className="btn-ghost"><LogOut className="w-4 h-4" />Keluar</button></form>
      </div>
    </main>
  );
}
