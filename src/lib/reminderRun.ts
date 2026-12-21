// Menjalankan pengingat (server, service_role). Data dimuat per org dengan filter org_id eksplisit.
import { adminClient } from "./supabase/admin.ts";
import { fetchAll } from "./refs.ts";
import { mailConfigured, sendMail } from "./mail.ts";
import { addDays, dueAgain, planBorrowers, planStaff, renderBorrower, renderStaff, staffCount, todayIn, validEmail, cleanSubject, esc, idDate, type LoanItem, type ServiceItem, type WarrantyItem, type Prefs } from "./reminders.ts";

export type Db = ReturnType<typeof adminClient>;
export type OrgResult = { org: string; sent: number; skipped: number; failed: number; noEmail: number; errors: string[] };
export type RunResult = { ok: boolean; orgs: OrgResult[]; truncated: boolean; error?: string };

const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const uniq = <T,>(a: T[]) => [...new Set(a)];
async function inBatches(ids: string[], make: (part: string[]) => PromiseLike<{ data: any[] | null; error: any }>) {
  const out: any[] = [];
  for (const part of chunks(ids, 150)) { const { data, error } = await make(part); if (error) throw new Error(error.message); out.push(...(data ?? [])); }
  return out;
}

export type OrgData = { loans: (LoanItem & { custodian: string })[]; people: { id: string; name: string; email: string | null }[]; service: ServiceItem[]; warranty: WarrantyItem[] };
export async function loadOrgData(db: Db, orgId: string, today: string, p: Pick<Prefs, "serviceAheadDays" | "warrantyAheadDays">, need: { loans: boolean; staff: boolean }): Promise<OrgData> {
  const out: OrgData = { loans: [], people: [], service: [], warranty: [] };
  if (need.loans) {
    const rows = await fetchAll((a, b) => db.from("assets").select("asset_number,name,due_date,custodian_id").eq("org_id", orgId).is("deleted_at", null).eq("is_checked_out", true).lt("due_date", today).order("due_date").range(a, b), 20000);
    const ids = uniq(rows.map((r: any) => r.custodian_id).filter(Boolean)) as string[];
    const ppl = await inBatches(ids, (part) => db.from("personnel").select("id,first_name,last_name,email").eq("org_id", orgId).in("id", part));
    out.people = ppl.map((r: any) => ({ id: r.id, name: [r.first_name, r.last_name].filter(Boolean).join(" "), email: r.email }));
    const nm = new Map(out.people.map((x) => [x.id, x.name]));
    out.loans = rows.filter((r: any) => r.custodian_id && r.due_date).map((r: any) => ({ assetNumber: r.asset_number, name: r.name, dueDate: r.due_date, custodianId: r.custodian_id, custodian: nm.get(r.custodian_id) ?? "-" }));
  }
  if (need.staff) {
    const ent = await fetchAll((a, b) => db.from("service_entries").select("asset_id,due_on,description").eq("org_id", orgId).is("completed_on", null).not("due_on", "is", null).lte("due_on", addDays(today, p.serviceAheadDays)).order("due_on").range(a, b), 20000);
    const ids = uniq(ent.map((e: any) => e.asset_id)) as string[];
    const as = await inBatches(ids, (part) => db.from("assets").select("id,asset_number,name").eq("org_id", orgId).is("deleted_at", null).is("disposed_on", null).in("id", part));
    const am = new Map(as.map((a: any) => [a.id, a]));
    out.service = ent.filter((e: any) => am.has(e.asset_id)).map((e: any) => ({ assetNumber: am.get(e.asset_id).asset_number, name: am.get(e.asset_id).name, dueOn: e.due_on, description: e.description }));
    const w = await fetchAll((a, b) => db.from("assets").select("asset_number,name,warranty_ends_on").eq("org_id", orgId).is("deleted_at", null).is("disposed_on", null).gte("warranty_ends_on", today).lte("warranty_ends_on", addDays(today, p.warrantyAheadDays)).order("warranty_ends_on").range(a, b), 20000);
    out.warranty = w.map((r: any) => ({ assetNumber: r.asset_number, name: r.name, endsOn: r.warranty_ends_on }));
  }
  return out;
}

const toPrefs = (s: any): Prefs => ({ notifyBorrowers: !!s.notify_borrowers, notifyStaff: !!s.notify_staff, repeatDays: Number(s.repeat_days) || 7, serviceAheadDays: Number(s.service_ahead_days) || 0, warrantyAheadDays: Number(s.warranty_ahead_days) || 0 });

/** Satu email dengan klaim anti-ganda: klaim (insert log) dulu, kirim, kalau gagal klaim dihapus supaya dicoba lagi. */
async function claimAndSend(db: Db, orgId: string, kind: "borrower" | "staff", to: string, today: string, count: number, mail: { subject: string; text: string; html: string }, replyTo: string | null, r: OrgResult) {
  const { data: claim, error } = await db.from("reminder_log").insert({ org_id: orgId, kind, recipient: to, sent_on: today, item_count: count }).select("id").single();
  if (error) { if ((error as any).code === "23505") r.skipped++; else { r.failed++; r.errors.push(`log: ${error.message}`.slice(0, 200)); } return; }
  const res = await sendMail({ to, ...mail, replyTo });
  if (res.ok) { r.sent++; return; }
  r.failed++; r.errors.push(`${to}: ${res.error}`.slice(0, 200));
  await db.from("reminder_log").delete().eq("id", (claim as any).id).eq("org_id", orgId);
}

export async function runReminders(o: { now?: Date; orgId?: string; budgetMs?: number; maxMails?: number; db?: Db } = {}): Promise<RunResult> {
  if (!mailConfigured()) return { ok: false, orgs: [], truncated: false, error: "RESEND_API_KEY / MAIL_FROM belum diisi." };
  const db = o.db ?? adminClient(), t0 = Date.now(), budget = o.budgetMs ?? 45000, cap = o.maxMails ?? 300;
  let q = db.from("reminder_settings").select("*").eq("enabled", true).order("org_id"); if (o.orgId) q = q.eq("org_id", o.orgId);
  const { data: sets, error } = await q; if (error) return { ok: false, orgs: [], truncated: false, error: error.message };
  const orgs: OrgResult[] = []; let truncated = false, mails = 0;
  for (const s of sets ?? []) {
    if (Date.now() - t0 > budget || mails >= cap) { truncated = true; break; }
    const r: OrgResult = { org: s.org_id, sent: 0, skipped: 0, failed: 0, noEmail: 0, errors: [] }; orgs.push(r);
    try {
      const [{ data: org }, { data: os }] = await Promise.all([db.from("organizations").select("name").eq("id", s.org_id).maybeSingle(), db.from("org_settings").select("timezone").eq("org_id", s.org_id).maybeSingle()]);
      const orgName = org?.name ?? "Organisasi", today = todayIn(os?.timezone, o.now), p = toPrefs(s), replyTo: string | null = validEmail(s.reply_to) ? s.reply_to : null;
      const data = await loadOrgData(db, s.org_id, today, p, { loans: p.notifyBorrowers || p.notifyStaff, staff: p.notifyStaff });
      if (p.notifyBorrowers) {
        const plan = planBorrowers(data.loans, data.people, today); r.noEmail = plan.noEmail.length;
        const { data: recent } = await db.from("reminder_log").select("recipient").eq("org_id", s.org_id).eq("kind", "borrower").gt("sent_on", addDays(today, -p.repeatDays));
        const skip = new Set((recent ?? []).map((x: any) => x.recipient));
        for (const g of plan.groups) {
          if (skip.has(g.to)) { r.skipped++; continue; }
          if (Date.now() - t0 > budget || mails >= cap) { truncated = true; break; }
          mails++; await claimAndSend(db, s.org_id, "borrower", g.to, today, g.items.length, renderBorrower({ org: orgName, person: g.person.name, items: g.items, today }), replyTo, r);
        }
      }
      if (p.notifyStaff) {
        const plan = planStaff({ loans: data.loans, service: data.service, warranty: data.warranty }, today, p);
        if (plan) {
          const { data: staff, error: e2 } = await db.rpc("reminder_staff_emails", { p_org: s.org_id }); if (e2) throw new Error(e2.message);
          const mail = renderStaff({ org: orgName, data: plan, today, p });
          for (const m of uniq<string>((staff ?? []).map((x: any) => x.email))) {
            if (Date.now() - t0 > budget || mails >= cap) { truncated = true; break; }
            mails++; await claimAndSend(db, s.org_id, "staff", m, today, staffCount(plan), mail, replyTo, r);
          }
        }
      }
    } catch (e: any) { r.failed++; r.errors.push(String(e?.message ?? e).slice(0, 200)); }
  }
  return { ok: orgs.every((x) => x.failed === 0), orgs, truncated };
}

/** Uji kirim: ringkasan staf nyata (atau pesan "tidak ada") ke satu email. Tidak dicatat di log. */
export async function sendTestMail(orgId: string, to: string, prefs: Prefs, replyTo: string | null): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  if (!mailConfigured()) return { ok: false, error: "RESEND_API_KEY / MAIL_FROM belum diisi." };
  if (!validEmail(to)) return { ok: false, error: "Email tujuan tidak valid." };
  const db = adminClient();
  const [{ data: org }, { data: os }] = await Promise.all([db.from("organizations").select("name").eq("id", orgId).maybeSingle(), db.from("org_settings").select("timezone").eq("org_id", orgId).maybeSingle()]);
  const orgName = org?.name ?? "Organisasi", today = todayIn(os?.timezone);
  const data = await loadOrgData(db, orgId, today, prefs, { loans: true, staff: true });
  const plan = planStaff({ loans: data.loans, service: data.service, warranty: data.warranty }, today, prefs);
  const mail = plan ? renderStaff({ org: orgName, data: plan, today, p: prefs })
    : { subject: cleanSubject(`[${orgName}] Uji pengingat: tidak ada yang perlu dilaporkan`), text: `Uji pengingat ${idDate(today)}. Saat ini tidak ada pemakaian terlambat, servis, atau garansi yang perlu dilaporkan.`, html: `<p>Uji pengingat ${esc(idDate(today))}. Saat ini tidak ada pemakaian terlambat, servis, atau garansi yang perlu dilaporkan.</p>` };
  const subject = cleanSubject("[UJI] " + mail.subject);
  const res = await sendMail({ to, ...mail, subject, replyTo });
  return res.ok ? { ok: true, count: plan ? staffCount(plan) : 0 } : res;
}
