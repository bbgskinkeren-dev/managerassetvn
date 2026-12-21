import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Flash, Field } from "@/components/ui";
import { fail } from "@/lib/go";
import { cookies } from "next/headers";

async function createOrg(fd: FormData) {
  "use server";
  const s = await createClient();
  const { data, error } = await s.rpc("create_organization", { p_name: String(fd.get("name") ?? "").trim() });
  if (error) fail("/onboarding", error.message);
  (await cookies()).set("org_id", String(data), { path: "/", httpOnly: true, sameSite: "lax", maxAge: 31536000 });
  redirect("/");
}

async function join(fd: FormData) {
  "use server";
  const s = await createClient();
  const { data, error } = await s.rpc("accept_invite", { p_token: String(fd.get("token") ?? "").trim() });
  if (error) fail("/onboarding", error.message);
  (await cookies()).set("org_id", String(data), { path: "/", httpOnly: true, sameSite: "lax", maxAge: 31536000 });
  redirect("/");
}

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const sp = await searchParams;
  const s = await createClient();
  const { data: { user } } = await s.auth.getUser();
  if (!user) redirect("/login");
  const { count } = await s.from("org_members").select("org_id", { count: "exact", head: true }).eq("user_id", user.id);
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-[760px] bg-brand-shell rounded-shell p-6 shadow-shell border border-white/60">
        <h1 className="text-2xl font-extrabold">Mulai</h1>
        <p className="text-sm text-brand-muted mb-5">Buat organisasi baru, atau gabung lewat undangan.</p>
        {!!count && <a href="/pilih" className="btn-ghost mb-4">Kembali</a>}
        <Flash sp={sp} />
        <div className="grid md:grid-cols-2 gap-5">
          <form action={createOrg} className="card space-y-3">
            <h2 className="font-bold">Buat organisasi</h2>
            <Field label="Nama perusahaan"><input name="name" required minLength={2} maxLength={120} className="input" placeholder="PT Contoh Sejahtera" /></Field>
            <button className="btn-navy w-full">Buat</button>
          </form>
          <form action={join} className="card space-y-3">
            <h2 className="font-bold">Punya kode undangan?</h2>
            <Field label="Kode undangan"><input name="token" required className="input" /></Field>
            <button className="btn-lime w-full">Gabung</button>
          </form>
        </div>
      </div>
    </div>
  );
}
