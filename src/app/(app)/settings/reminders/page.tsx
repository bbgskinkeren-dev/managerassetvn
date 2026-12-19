import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { tgl } from "@/lib/format";
import { fail, done } from "@/lib/go";
import { parsePrefsForm } from "@/lib/reminders";
import { mailConfigured } from "@/lib/mail";
import { adminConfigured } from "@/lib/supabase/admin";
import { sendTestMail } from "@/lib/reminderRun";
import { PageHead, Flash, Field, Pill, Empty } from "@/components/ui";

const BACK = "/settings/reminders";

async function save(fd: FormData) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail(BACK, "Hanya admin.");
  let v; try { v = parsePrefsForm((k) => (fd.has(k) ? String(fd.get(k)) : null)); } catch (e: any) { fail(BACK, e.message); }
  const { error } = await supabase.from("reminder_settings").upsert({ org_id: org.id, ...v! }, { onConflict: "org_id" });
  if (error) fail(BACK, error.message); revalidatePath(BACK); done(BACK, "Pengaturan pengingat disimpan.");
}

async function sendTest() {
  "use server";
  const { supabase, org, user, can } = await getCtx(); if (!can.admin) fail(BACK, "Hanya admin.");
  if (!adminConfigured() || !mailConfigured()) fail(BACK, "Env server belum lengkap (lihat status di atas).");
  if (!user.email) fail(BACK, "Akun Anda tidak punya email.");
  const { data: s } = await supabase.from("reminder_settings").select("*").eq("org_id", org.id).maybeSingle();
  const prefs = { notifyBorrowers: true, notifyStaff: true, repeatDays: s?.repeat_days ?? 7, serviceAheadDays: s?.service_ahead_days ?? 7, warrantyAheadDays: s?.warranty_ahead_days ?? 30 };
  let r; try { r = await sendTestMail(org.id, user.email!, prefs, s?.reply_to ?? null); } catch (e: any) { fail(BACK, String(e?.message ?? e).slice(0, 200)); }
  if (!r!.ok) fail(BACK, (r as any).error);
  done(BACK, `Email uji dikirim ke ${user.email} (${(r as any).count} butir).`);
}

export default async function Reminders({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, can } = await getCtx();
  if (org.role === "viewer" || org.role === "operator") redirect("/");
  const [{ data: set }, { data: log }] = await Promise.all([
    s.from("reminder_settings").select("*").eq("org_id", org.id).maybeSingle(),
    can.admin ? s.from("reminder_log").select("id,kind,recipient,sent_on,item_count").eq("org_id", org.id).order("created_at", { ascending: false }).limit(15) : Promise.resolve({ data: [] as any[] }),
  ]);
  const v = set ?? { enabled: false, notify_borrowers: true, notify_staff: true, repeat_days: 7, service_ahead_days: 7, warranty_ahead_days: 30, reply_to: "" };
  const ready = { mail: mailConfigured(), service: adminConfigured(), cron: !!process.env.CRON_SECRET };
  const dis = !can.admin;
  return (<>
    <PageHead title="Pengingat email" sub={org.name} /><Flash sp={sp} />
    <div className="grid lg:grid-cols-2 gap-5">
      <form action={save} className="card space-y-3"><h2 className="font-bold">Pengaturan</h2>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="enabled" defaultChecked={v.enabled} disabled={dis} /> Aktifkan pengingat harian</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notify_borrowers" defaultChecked={v.notify_borrowers} disabled={dis} /> Kirim ke peminjam (pinjaman terlambat, pakai email di data personel)</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notify_staff" defaultChecked={v.notify_staff} disabled={dis} /> Ringkasan harian ke admin dan pengelola aset (terlambat, servis, garansi)</label>
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Ulangi ke peminjam tiap (hari)"><input name="repeat_days" type="number" min={1} max={90} defaultValue={v.repeat_days} className="input" disabled={dis} /></Field>
          <Field label="Servis: ke depan (hari)"><input name="service_ahead_days" type="number" min={0} max={90} defaultValue={v.service_ahead_days} className="input" disabled={dis} /></Field>
          <Field label="Garansi: ke depan (hari)"><input name="warranty_ahead_days" type="number" min={0} max={365} defaultValue={v.warranty_ahead_days} className="input" disabled={dis} /></Field>
        </div>
        <Field label="Email balasan (opsional)" hint="Peminjam yang membalas email akan masuk ke alamat ini."><input name="reply_to" type="email" defaultValue={v.reply_to ?? ""} className="input" disabled={dis} /></Field>
        {can.admin ? <button className="btn-navy">Simpan</button> : <p className="text-xs text-brand-muted">Hanya admin yang bisa mengubah.</p>}
      </form>
      <div className="space-y-5">
        <section className="card space-y-2"><h2 className="font-bold">Status server</h2>
          <ul className="text-sm space-y-1.5">
            <li className="flex justify-between gap-2"><span>Email (RESEND_API_KEY, MAIL_FROM)</span><Pill tone={ready.mail ? "emerald" : "rose"}>{ready.mail ? "siap" : "belum"}</Pill></li>
            <li className="flex justify-between gap-2"><span>Kunci server (SUPABASE_SERVICE_ROLE_KEY)</span><Pill tone={ready.service ? "emerald" : "rose"}>{ready.service ? "siap" : "belum"}</Pill></li>
            <li className="flex justify-between gap-2"><span>Cron (CRON_SECRET)</span><Pill tone={ready.cron ? "emerald" : "rose"}>{ready.cron ? "siap" : "belum"}</Pill></li>
          </ul>
          <p className="text-xs text-brand-muted">Jadwal: tiap hari 08:00 WIB (Vercel Cron). Peminjam tanpa email valid dilewati. Ringkasan staf hanya dikirim bila ada isinya, maksimal 1 per hari per penerima.</p>
          {can.admin && <form action={sendTest}><button className="btn-ghost" disabled={!ready.mail || !ready.service}>Kirim email uji ke saya</button></form>}
        </section>
        <section className="card space-y-2"><h2 className="font-bold">Terkirim terakhir</h2>
          {(log ?? []).length === 0 ? <Empty>Belum ada email terkirim.</Empty> : (
            <ul className="text-xs space-y-1">{log!.map((l: any) => <li key={l.id} className="flex flex-wrap justify-between gap-2 bg-brand-shell rounded-xl px-3 py-1.5"><span className="break-all">{l.recipient}</span><span>{l.kind === "borrower" ? "peminjam" : "staf"} - {l.item_count} butir - {tgl(l.sent_on)}</span></li>)}</ul>)}
        </section>
      </div>
    </div></>);
}
