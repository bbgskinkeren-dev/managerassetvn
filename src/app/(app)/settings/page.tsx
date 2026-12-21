import Dropdown from "@/components/Dropdown";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { ROLE_LABEL, str, tgl } from "@/lib/format";
import { fail, done } from "@/lib/go";
import Link from "next/link";
import { PageHead, Flash, Field, Pill } from "@/components/ui";
import { uploadLogo, removeLogo } from "./logo";

const ROLES = ["admin", "manager", "operator", "viewer"];

async function invite(fd: FormData) {
  "use server";
  const { supabase, org, user, can } = await getCtx(); if (!can.admin) fail("/settings", "Hanya admin.");
  const email = str(fd, "email")?.toLowerCase(); if (!email) fail("/settings", "Isi email.");
  const { error } = await supabase.from("org_invites").insert({ org_id: org.id, email, role: str(fd, "role") ?? "viewer", invited_by: user.id });
  if (error) fail("/settings", error.message); revalidatePath("/settings"); done("/settings", "Undangan dibuat. Kirim kodenya ke penerima.");
}
async function setRole(userId: string, fd: FormData) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail("/settings", "Hanya admin.");
  const { error } = await supabase.from("org_members").update({ role: str(fd, "role") }).eq("org_id", org.id).eq("user_id", userId);
  if (error) fail("/settings", error.message); revalidatePath("/settings"); done("/settings", "Peran diubah.");
}
async function removeMember(userId: string) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail("/settings", "Hanya admin.");
  const { error } = await supabase.from("org_members").delete().eq("org_id", org.id).eq("user_id", userId);
  if (error) fail("/settings", error.message); revalidatePath("/settings"); done("/settings", "Anggota dikeluarkan.");
}
async function saveSettings(fd: FormData) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail("/settings", "Hanya admin.");
  const { error } = await supabase.from("org_settings").update({
    fiscal_year_end_month: Number(str(fd, "fy_month") ?? 12), fiscal_year_end_day: Number(str(fd, "fy_day") ?? 31),
    asset_number_prefix: str(fd, "asset_prefix") ?? "AST-", report_header: str(fd, "report_header"), report_footer: str(fd, "report_footer"),
  }).eq("org_id", org.id);
  if (error) fail("/settings", error.message); revalidatePath("/settings"); done("/settings", "Pengaturan disimpan.");
}

export default async function Settings({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, user, can } = await getCtx();
  if (org.role === "viewer") redirect("/");
  const [{ data: members }, { data: invites }, { data: set }] = await Promise.all([
    s.from("org_members").select("user_id,role,created_at").eq("org_id", org.id).order("created_at"),
    s.from("org_invites").select("id,email,role,token,expires_at").eq("org_id", org.id).is("accepted_at", null).order("created_at", { ascending: false }),
    s.from("org_settings").select("*").eq("org_id", org.id).maybeSingle(),
  ]);
  const { data: profs } = await s.from("profiles").select("id,full_name").in("id", (members ?? []).map((m: any) => m.user_id));
  const nm = new Map((profs ?? []).map((p: any) => [p.id, p.full_name]));
  return (<>
    <PageHead title="Pengaturan" sub={org.name} action={org.role !== "operator" ? <span className="flex gap-2"><Link href="/settings/reminders" className="btn-ghost">Pengingat email</Link>{can.admin && <Link href="/settings/log" className="btn-ghost">Log sistem</Link>}{can.admin && <Link href="/settings/api" className="btn-ghost">API dan webhook</Link>}</span> : undefined} /><Flash sp={sp} />
    <div className="grid lg:grid-cols-2 gap-5">
      <section className="card space-y-3"><h2 className="font-bold">Anggota</h2>
        <ul className="space-y-2">{(members ?? []).map((m: any) => (
          <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-2 bg-brand-shell rounded-2xl px-3 py-2">
            <span className="text-sm font-semibold">{nm.get(m.user_id) || m.user_id.slice(0, 8)}{m.user_id === user.id && <Pill tone="lime">Anda</Pill>}</span>
            {can.admin ? (<div className="flex items-center gap-2"><form action={setRole.bind(null, m.user_id)} className="flex gap-1"><Dropdown name="role" defaultValue={m.role} className="input !h-8 !w-auto text-xs">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Dropdown><button className="btn-ghost h-8">Ubah</button></form>
              {m.user_id !== user.id && <form action={removeMember.bind(null, m.user_id)}><button className="btn-danger h-8">Keluarkan</button></form>}</div>) : <Pill tone="sky">{ROLE_LABEL[m.role]}</Pill>}
          </li>))}</ul>
        {can.admin && (<form action={invite} className="border-t border-slate-100 pt-3 grid sm:grid-cols-[1fr_150px_auto] gap-2 items-end">
          <Field label="Undang email"><input name="email" type="email" required className="input" /></Field>
          <Field label="Peran"><Dropdown name="role" defaultValue="viewer" className="input">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Dropdown></Field><button className="btn-navy">Undang</button></form>)}
        {(invites ?? []).length > 0 && (<div><h3 className="label">Undangan menunggu</h3><ul className="space-y-1.5">{invites!.map((i: any) => (<li key={i.id} className="text-xs bg-brand-ice rounded-xl px-3 py-2"><b>{i.email}</b> ({ROLE_LABEL[i.role]}) s.d. {tgl(i.expires_at)}<div className="font-mono break-all mt-1 select-all">{i.token}</div></li>))}</ul></div>)}
      </section>
      {can.admin && set && (<form action={saveSettings} className="card space-y-3"><h2 className="font-bold">Organisasi</h2>
        <div className="grid grid-cols-2 gap-3"><Field label="Akhir tahun fiskal - bulan"><input name="fy_month" type="number" min={1} max={12} defaultValue={set.fiscal_year_end_month} className="input" /></Field><Field label="Tanggal"><input name="fy_day" type="number" min={1} max={31} defaultValue={set.fiscal_year_end_day} className="input" /></Field></div>
        <Field label="Prefix nomor aset"><input name="asset_prefix" defaultValue={set.asset_number_prefix} className="input" /></Field>
        <Field label="Header laporan"><input name="report_header" defaultValue={set.report_header ?? ""} className="input" /></Field>
        <Field label="Footer laporan"><input name="report_footer" defaultValue={set.report_footer ?? ""} className="input" /></Field>
        <button className="btn-navy">Simpan</button></form>)}
      {can.admin && set && (<section className="card space-y-3"><h2 className="font-bold">Logo perusahaan</h2>
        {set.logo_path ? <div className="logo-paper bg-white border border-slate-200 rounded-2xl p-3 inline-block"><img src="/org-logo" alt="Logo perusahaan" className="h-16 w-auto max-w-[240px] object-contain" /></div> : <p className="text-sm text-brand-muted">Belum ada logo.</p>}
        <form action={uploadLogo} className="space-y-2"><input type="file" name="file" required accept="image/png,image/jpeg,image/webp" className="input !h-auto py-2" /><button className="btn-navy">{set.logo_path ? "Ganti logo" : "Unggah logo"}</button></form>
        {set.logo_path && <form action={removeLogo}><button className="btn-danger">Hapus logo</button></form>}
        <p className="text-xs text-brand-muted">PNG, JPG, atau WebP, maks 1 MB (latar transparan paling rapi). Tampil di kop laporan cetak dan berita acara serah terima/pengembalian.</p></section>)}
    </div></>);
}
