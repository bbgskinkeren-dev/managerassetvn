// Pengingat email (2C). Murni: tanpa DB, tanpa jaringan. Semua tanggal yyyy-mm-dd.

export type LoanItem = { assetNumber: string; name: string; dueDate: string; custodianId: string };
export type Person = { id: string; name: string; email: string | null };
export type ServiceItem = { assetNumber: string; name: string; dueOn: string; description: string | null };
export type WarrantyItem = { assetNumber: string; name: string; endsOn: string };

export type Prefs = { notifyBorrowers: boolean; notifyStaff: boolean; repeatDays: number; serviceAheadDays: number; warrantyAheadDays: number };
export type Mail = { to: string; kind: "borrower" | "staff"; subject: string; text: string; html: string; count: number };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isIso = (s: string) => ISO.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
export const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** b - a dalam hari (kedua yyyy-mm-dd). */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
/** Hari ini menurut zona waktu organisasi. Zona tak dikenal -> Asia/Jakarta. */
export function todayIn(tz: string | null | undefined, now: Date = new Date()): string {
  for (const z of [tz, "Asia/Jakarta"]) {
    if (!z) continue;
    try { return now.toLocaleDateString("en-CA", { timeZone: z }); } catch { /* zona salah, coba berikutnya */ }
  }
  return now.toISOString().slice(0, 10);
}
export const idDate = (iso: string) => (isIso(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);

const EMAIL = /^[^@\s<>,;"']+@[^@\s<>,;"']+\.[^@\s<>,;"']+$/;
export const validEmail = (s: string | null | undefined): s is string => !!s && s.length <= 254 && EMAIL.test(s.trim());

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/** Subjek satu baris: buang CR/LF dan karakter kontrol (cegah header injection). */
export const cleanSubject = (s: string) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 150);
const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();

/** Kirim lagi? last = sent_on terakhir (atau null). Sama hari = tidak. */
export function dueAgain(last: string | null, today: string, repeatDays: number): boolean {
  if (!last) return true;
  return daysBetween(last, today) >= Math.max(1, repeatDays);
}

export type BorrowerPlan = { groups: { person: Person; to: string; items: LoanItem[] }[]; noEmail: { person: string; count: number }[]; orphan: number };
/** Kelompokkan pinjaman terlambat per peminjam. Hanya yang due_date < today. Peminjam tanpa email sah -> noEmail. */
export function planBorrowers(loans: LoanItem[], people: Person[], today: string): BorrowerPlan {
  const byId = new Map(people.map((p) => [p.id, p]));
  const late = loans.filter((l) => isIso(l.dueDate) && l.dueDate < today);
  const g = new Map<string, LoanItem[]>(); let orphan = 0;
  for (const l of late) { if (!byId.has(l.custodianId)) { orphan++; continue; } (g.get(l.custodianId) ?? g.set(l.custodianId, []).get(l.custodianId)!).push(l); }
  const groups: BorrowerPlan["groups"] = []; const noEmail: BorrowerPlan["noEmail"] = [];
  for (const [id, items] of g) {
    const person = byId.get(id)!;
    items.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.assetNumber.localeCompare(b.assetNumber));
    if (validEmail(person.email)) groups.push({ person, to: person.email.trim().toLowerCase(), items });
    else noEmail.push({ person: person.name, count: items.length });
  }
  // Dua personel boleh punya email sama (data lama): satu email per penerima, gabungkan.
  const merged = new Map<string, BorrowerPlan["groups"][number]>();
  for (const x of groups) { const m = merged.get(x.to); if (m) m.items.push(...x.items); else merged.set(x.to, { ...x, items: [...x.items] }); }
  const out = [...merged.values()]; out.forEach((x) => x.items.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.assetNumber.localeCompare(b.assetNumber)));
  out.sort((a, b) => a.to.localeCompare(b.to)); noEmail.sort((a, b) => a.person.localeCompare(b.person));
  return { groups: out, noEmail, orphan };
}

const MAXROWS = 50;
const foot = (org: string) => `Pesan otomatis dari Asset Manager (${oneLine(org)}). Hubungi admin organisasi bila ada yang tidak sesuai.`;

export function renderBorrower(o: { org: string; person: string; items: LoanItem[]; today: string }): Pick<Mail, "subject" | "text" | "html"> {
  const n = o.items.length, shown = o.items.slice(0, MAXROWS), more = n - shown.length;
  const late = (d: string) => daysBetween(d, o.today);
  const subject = cleanSubject(`[${o.org}] ${n} aset yang Anda pinjam sudah melewati jatuh tempo`);
  const text = [
    `Halo ${oneLine(o.person)},`, "",
    `Aset berikut masih tercatat Anda pinjam dan sudah melewati tanggal jatuh tempo. Mohon dikembalikan atau hubungi pengelola aset.`, "",
    ...shown.map((i) => `- ${oneLine(i.assetNumber)} | ${oneLine(i.name)} | jatuh tempo ${idDate(i.dueDate)} (terlambat ${late(i.dueDate)} hari)`),
    ...(more > 0 ? [`... dan ${more} aset lain.`] : []), "", foot(o.org),
  ].join("\n");
  const rows = shown.map((i) => `<tr><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;font-family:monospace">${esc(i.assetNumber)}</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0">${esc(i.name)}</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;white-space:nowrap">${idDate(i.dueDate)}</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:right">${late(i.dueDate)} hari</td></tr>`).join("");
  const html = shell(o.org, `Halo ${esc(oneLine(o.person))},`, `<p>Aset berikut masih tercatat Anda pinjam dan sudah melewati tanggal jatuh tempo. Mohon dikembalikan atau hubungi pengelola aset.</p>` + table(["Nomor", "Aset", "Jatuh tempo", "Terlambat"], rows) + (more > 0 ? `<p>... dan ${more} aset lain.</p>` : ""));
  return { subject, text, html };
}

export type StaffData = { overdue: (LoanItem & { custodian: string })[]; service: (ServiceItem & { late: boolean })[]; warranty: WarrantyItem[] };
/** Susun data ringkasan staf. Null kalau tak ada yang perlu dilaporkan. */
export function planStaff(d: { loans: (LoanItem & { custodian: string })[]; service: ServiceItem[]; warranty: WarrantyItem[] }, today: string, p: Pick<Prefs, "serviceAheadDays" | "warrantyAheadDays">): StaffData | null {
  const sAhead = addDays(today, p.serviceAheadDays), wAhead = addDays(today, p.warrantyAheadDays);
  const overdue = d.loans.filter((l) => isIso(l.dueDate) && l.dueDate < today).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.assetNumber.localeCompare(b.assetNumber));
  const service = d.service.filter((s) => isIso(s.dueOn) && s.dueOn <= sAhead).map((s) => ({ ...s, late: s.dueOn < today })).sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.assetNumber.localeCompare(b.assetNumber));
  const warranty = d.warranty.filter((w) => isIso(w.endsOn) && w.endsOn >= today && w.endsOn <= wAhead).sort((a, b) => a.endsOn.localeCompare(b.endsOn) || a.assetNumber.localeCompare(b.assetNumber));
  return overdue.length + service.length + warranty.length === 0 ? null : { overdue, service, warranty };
}
export const staffCount = (s: StaffData) => s.overdue.length + s.service.length + s.warranty.length;

export function renderStaff(o: { org: string; data: StaffData; today: string; p: Pick<Prefs, "serviceAheadDays" | "warrantyAheadDays"> }): Pick<Mail, "subject" | "text" | "html"> {
  const { data: d } = o, cap = <T,>(a: T[]) => a.slice(0, MAXROWS);
  const subject = cleanSubject(`[${o.org}] Ringkasan harian aset: ${d.overdue.length} terlambat, ${d.service.length} servis, ${d.warranty.length} garansi`);
  const t: string[] = [`Ringkasan harian ${idDate(o.today)} untuk ${oneLine(o.org)}.`, ""];
  let html = "";
  const more = (n: number) => (n > MAXROWS ? `... dan ${n - MAXROWS} lainnya.` : "");
  if (d.overdue.length) {
    t.push(`PINJAMAN TERLAMBAT (${d.overdue.length})`, ...cap(d.overdue).map((i) => `- ${oneLine(i.assetNumber)} | ${oneLine(i.name)} | ${oneLine(i.custodian)} | jatuh tempo ${idDate(i.dueDate)} (${daysBetween(i.dueDate, o.today)} hari)`)); if (more(d.overdue.length)) t.push(more(d.overdue.length)); t.push("");
    html += `<h3 style="margin:18px 0 6px">Pinjaman terlambat (${d.overdue.length})</h3>` + table(["Nomor", "Aset", "Peminjam", "Jatuh tempo", "Terlambat"], cap(d.overdue).map((i) => row([esc(i.assetNumber), esc(i.name), esc(i.custodian), idDate(i.dueDate), `${daysBetween(i.dueDate, o.today)} hari`], [0])).join("")) + (more(d.overdue.length) ? `<p>${more(d.overdue.length)}</p>` : "");
  }
  if (d.service.length) {
    const lbl = (s: ServiceItem & { late: boolean }) => (s.late ? `terlambat ${daysBetween(s.dueOn, o.today)} hari` : s.dueOn === o.today ? "hari ini" : `${daysBetween(o.today, s.dueOn)} hari lagi`);
    t.push(`SERVIS (terlambat dan ${o.p.serviceAheadDays} hari ke depan) (${d.service.length})`, ...cap(d.service).map((i) => `- ${oneLine(i.assetNumber)} | ${oneLine(i.name)} | ${idDate(i.dueOn)} (${lbl(i)})${i.description ? " | " + oneLine(i.description) : ""}`)); if (more(d.service.length)) t.push(more(d.service.length)); t.push("");
    html += `<h3 style="margin:18px 0 6px">Servis (terlambat dan ${o.p.serviceAheadDays} hari ke depan) (${d.service.length})</h3>` + table(["Nomor", "Aset", "Jatuh tempo", "Status", "Keterangan"], cap(d.service).map((i) => row([esc(i.assetNumber), esc(i.name), idDate(i.dueOn), lbl(i), esc(oneLine(i.description ?? ""))], [0])).join("")) + (more(d.service.length) ? `<p>${more(d.service.length)}</p>` : "");
  }
  if (d.warranty.length) {
    t.push(`GARANSI BERAKHIR dalam ${o.p.warrantyAheadDays} hari (${d.warranty.length})`, ...cap(d.warranty).map((i) => `- ${oneLine(i.assetNumber)} | ${oneLine(i.name)} | berakhir ${idDate(i.endsOn)} (${daysBetween(o.today, i.endsOn)} hari lagi)`)); if (more(d.warranty.length)) t.push(more(d.warranty.length)); t.push("");
    html += `<h3 style="margin:18px 0 6px">Garansi berakhir dalam ${o.p.warrantyAheadDays} hari (${d.warranty.length})</h3>` + table(["Nomor", "Aset", "Berakhir", "Sisa"], cap(d.warranty).map((i) => row([esc(i.assetNumber), esc(i.name), idDate(i.endsOn), `${daysBetween(o.today, i.endsOn)} hari`], [0])).join("")) + (more(d.warranty.length) ? `<p>${more(d.warranty.length)}</p>` : "");
  }
  t.push(foot(o.org));
  return { subject, text: t.join("\n"), html: shell(o.org, `Ringkasan harian ${idDate(o.today)}`, html) };
}

function row(cells: string[], mono: number[] = []) { return `<tr>${cells.map((c, i) => `<td style="padding:6px 10px;border-bottom:1px solid #e2e8f0${mono.includes(i) ? ";font-family:monospace" : ""}">${c}</td>`).join("")}</tr>`; }
function table(head: string[], rows: string) { return `<table style="border-collapse:collapse;width:100%;font-size:14px"><thead><tr>${head.map((h) => `<th style="text-align:left;padding:6px 10px;background:#f1f5f9;font-size:12px">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>`; }
function shell(org: string, title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a"><div style="max-width:640px;margin:0 auto;padding:20px"><div style="background:#11224D;color:#fff;padding:14px 18px;border-radius:12px 12px 0 0;font-weight:bold">${esc(oneLine(org))}</div><div style="background:#fff;padding:18px;border-radius:0 0 12px 12px"><p style="font-size:16px;margin:0 0 10px"><b>${title}</b></p>${body}<p style="color:#64748b;font-size:12px;margin-top:20px">${esc(foot(org))}</p></div></div></body></html>`;
}

/** Validasi + rapikan input form pengaturan. Lempar Error berpesan Indonesia. */
export function parsePrefsForm(g: (k: string) => string | null): { enabled: boolean; notify_borrowers: boolean; notify_staff: boolean; repeat_days: number; service_ahead_days: number; warranty_ahead_days: number; reply_to: string | null } {
  const int = (k: string, lo: number, hi: number, label: string) => { const v = Number(g(k)); if (!Number.isInteger(v) || v < lo || v > hi) throw new Error(`${label} harus bilangan bulat ${lo}-${hi}.`); return v; };
  const rt = (g("reply_to") ?? "").trim();
  if (rt && !validEmail(rt)) throw new Error("Email balasan tidak valid.");
  return { enabled: g("enabled") === "on", notify_borrowers: g("notify_borrowers") === "on", notify_staff: g("notify_staff") === "on", repeat_days: int("repeat_days", 1, 90, "Ulangi tiap"), service_ahead_days: int("service_ahead_days", 0, 90, "Servis (hari ke depan)"), warranty_ahead_days: int("warranty_ahead_days", 0, 365, "Garansi (hari ke depan)"), reply_to: rt ? rt.toLowerCase() : null };
}
