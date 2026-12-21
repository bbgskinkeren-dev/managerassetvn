import DateField from "@/components/DateField";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/ctx";
import { str, tgl, hariIni } from "@/lib/format";
import { fail, done } from "@/lib/go";
import { cleanLoan, cleanService, expiryState, serviceLabel, inUseMessage, AgreementError, LOAN_BODY_MAX } from "@/lib/agreements";
import { PageHead, Flash, Field, Select, Empty, Pill } from "@/components/ui";

const BACK = "/master/agreements";
const g = (fd: FormData) => (k: string) => str(fd, k);

function dbErr(e: any): string {
  if (e?.code === "23505") return e.message?.includes("loan_agreements") ? "Nama perjanjian sudah ada." : "Nomor kontrak sudah ada.";
  if (e?.code === "23503") return "Vendor tidak ditemukan.";
  return e?.message ?? "Gagal.";
}
async function guard() { const c = await getCtx(); if (!c.can.write) fail(BACK, "Peran Anda tidak boleh mengubah."); return c; }

async function addLoan(fd: FormData) {
  "use server"; const { supabase, org } = await guard();
  let v; try { v = cleanLoan(g(fd)); } catch (e) { fail(BACK, e instanceof AgreementError ? e.message : "Input tidak valid."); }
  const { error } = await supabase.from("loan_agreements").insert({ org_id: org.id, ...v! });
  if (error) fail(BACK, dbErr(error)); revalidatePath(BACK); done(BACK, "Perjanjian pemakaian ditambahkan.");
}
async function saveLoan(id: string, fd: FormData) {
  "use server"; const { supabase, org } = await guard();
  let v; try { v = cleanLoan(g(fd)); } catch (e) { fail(BACK, e instanceof AgreementError ? e.message : "Input tidak valid."); }
  const { data, error } = await supabase.from("loan_agreements").update(v!).eq("org_id", org.id).eq("id", id).select("id");
  if (error) fail(BACK, dbErr(error)); if (!data?.length) fail(BACK, "Tidak ditemukan.");
  revalidatePath(BACK); done(BACK, "Perjanjian disimpan.");
}
async function delLoan(id: string) {
  "use server"; const { supabase, org } = await guard();
  const { count } = await supabase.from("assets").select("id", { count: "exact", head: true }).eq("org_id", org.id).eq("loan_agreement_id", id);
  const m = inUseMessage("perjanjian", count ?? 0); if (m) fail(BACK, m);
  const { error } = await supabase.from("loan_agreements").delete().eq("org_id", org.id).eq("id", id);
  if (error) fail(BACK, dbErr(error)); revalidatePath(BACK); done(BACK, "Perjanjian dihapus.");
}
async function addSvc(fd: FormData) {
  "use server"; const { supabase, org } = await guard();
  let v; try { v = cleanService(g(fd)); } catch (e) { fail(BACK, e instanceof AgreementError ? e.message : "Input tidak valid."); }
  const { error } = await supabase.from("service_agreements").insert({ org_id: org.id, ...v! });
  if (error) fail(BACK, dbErr(error)); revalidatePath(BACK); done(BACK, "Kontrak servis ditambahkan.");
}
async function saveSvc(id: string, fd: FormData) {
  "use server"; const { supabase, org } = await guard();
  let v; try { v = cleanService(g(fd)); } catch (e) { fail(BACK, e instanceof AgreementError ? e.message : "Input tidak valid."); }
  const { data, error } = await supabase.from("service_agreements").update(v!).eq("org_id", org.id).eq("id", id).select("id");
  if (error) fail(BACK, dbErr(error)); if (!data?.length) fail(BACK, "Tidak ditemukan.");
  revalidatePath(BACK); done(BACK, "Kontrak disimpan.");
}
async function delSvc(id: string) {
  "use server"; const { supabase, org } = await guard();
  const { count } = await supabase.from("assets").select("id", { count: "exact", head: true }).eq("org_id", org.id).eq("service_agreement_id", id);
  const m = inUseMessage("kontrak", count ?? 0); if (m) fail(BACK, m);
  const { error } = await supabase.from("service_agreements").delete().eq("org_id", org.id).eq("id", id);
  if (error) fail(BACK, dbErr(error)); revalidatePath(BACK); done(BACK, "Kontrak dihapus.");
}

async function usage(s: any, orgId: string, col: "loan_agreement_id" | "service_agreement_id") {
  const rows: any[] = []; for (let from = 0; from < 100000; from += 1000) {
    const { data } = await s.from("assets").select(col).eq("org_id", orgId).is("deleted_at", null).not(col, "is", null).range(from, from + 999);
    rows.push(...(data ?? [])); if (!data || data.length < 1000) break;
  }
  const m = new Map<string, number>(); rows.forEach((r) => m.set(r[col], (m.get(r[col]) ?? 0) + 1)); return m;
}

export default async function Agreements({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, can } = await getCtx(); const today = hariIni();
  const [{ data: loans }, { data: svcs }, { data: vendors }, lu, su] = await Promise.all([
    s.from("loan_agreements").select("id,name,body").eq("org_id", org.id).order("name"),
    s.from("service_agreements").select("id,agreement_number,description,vendor_id,expires_on,notes").eq("org_id", org.id).order("expires_on", { nullsFirst: false }),
    s.from("vendors").select("id,name").eq("org_id", org.id).is("deleted_at", null).order("name"),
    usage(s, org.id, "loan_agreement_id"), usage(s, org.id, "service_agreement_id"),
  ]);
  const vopts = (vendors ?? []).map((v: any) => ({ id: v.id, label: v.name })); const vname = new Map(vopts.map((v) => [v.id, v.label]));
  const tone = { none: "slate", ok: "emerald", soon: "amber", expired: "rose" } as const;
  const lbl = { none: "tanpa tanggal", ok: "berlaku", soon: "segera berakhir", expired: "berakhir" } as const;
  const SvcFields = ({ r }: { r?: any }) => (<>
    <div className="grid sm:grid-cols-2 gap-2">
      <Field label="Nomor kontrak"><input name="agreement_number" defaultValue={r?.agreement_number ?? ""} maxLength={60} className="input" /></Field>
      <Field label="Berakhir"><DateField name="expires_on" defaultValue={r?.expires_on ?? ""} /></Field>
    </div>
    <Field label="Deskripsi"><input name="description" defaultValue={r?.description ?? ""} maxLength={500} className="input" /></Field>
    <Field label="Vendor"><Select name="vendor_id" options={vopts} value={r?.vendor_id} /></Field>
    <Field label="Catatan"><textarea name="notes" rows={2} defaultValue={r?.notes ?? ""} maxLength={2000} className="input" /></Field>
  </>);
  return (<>
    <PageHead title="Perjanjian dan kontrak" sub="Template perjanjian pemakaian dan kontrak servis. Dipilih di form aset." action={<Link href="/master" className="btn-ghost">Master data</Link>} /><Flash sp={sp} />
    <div className="grid lg:grid-cols-2 gap-5">
      <section className="card space-y-3"><h2 className="font-bold">Perjanjian pemakaian</h2>
        <p className="text-xs text-brand-muted">Teks syarat pemakaian (maks {LOAN_BODY_MAX} karakter). Tampil di detail aset; akan dicetak di berita acara serah terima (Fase 2H).</p>
        {can.write && (<form action={addLoan} className="space-y-2 border-b border-slate-100 pb-3">
          <Field label="Nama"><input name="name" required maxLength={120} className="input" /></Field>
          <Field label="Teks perjanjian"><textarea name="body" rows={4} maxLength={LOAN_BODY_MAX} className="input" /></Field>
          <button className="btn-navy w-full">Tambah</button></form>)}
        {(loans ?? []).length === 0 ? <Empty>Belum ada.</Empty> : (<ul className="space-y-2">{loans!.map((r: any) => (
          <li key={r.id} className="bg-brand-shell rounded-2xl px-3 py-2"><details>
            <summary className="cursor-pointer flex flex-wrap items-center justify-between gap-2 text-sm font-semibold"><span>{r.name}</span><Pill tone="sky">{lu.get(r.id) ?? 0} aset</Pill></summary>
            {can.write ? (<div className="mt-2 space-y-2">
              <form action={saveLoan.bind(null, r.id)} className="space-y-2"><Field label="Nama"><input name="name" required defaultValue={r.name} maxLength={120} className="input" /></Field>
                <Field label="Teks perjanjian"><textarea name="body" rows={5} defaultValue={r.body} maxLength={LOAN_BODY_MAX} className="input" /></Field><button className="btn-navy">Simpan</button></form>
              <form action={delLoan.bind(null, r.id)}><button className="btn-danger"><Trash2 className="w-3.5 h-3.5" />Hapus</button></form></div>) : <p className="text-sm mt-2 whitespace-pre-wrap">{r.body || "-"}</p>}
          </details></li>))}</ul>)}
      </section>
      <section className="card space-y-3"><h2 className="font-bold">Kontrak servis</h2>
        <p className="text-xs text-brand-muted">Kontrak pemeliharaan dengan vendor. Pilih per aset; tanggal berakhir ditandai di detail aset.</p>
        {can.write && (<form action={addSvc} className="space-y-2 border-b border-slate-100 pb-3"><SvcFields /><button className="btn-navy w-full">Tambah</button></form>)}
        {(svcs ?? []).length === 0 ? <Empty>Belum ada.</Empty> : (<ul className="space-y-2">{svcs!.map((r: any) => { const st = expiryState(r.expires_on, today); return (
          <li key={r.id} className="bg-brand-shell rounded-2xl px-3 py-2"><details>
            <summary className="cursor-pointer flex flex-wrap items-center justify-between gap-2 text-sm font-semibold"><span>{serviceLabel(r)}</span>
              <span className="flex gap-1.5"><Pill tone={tone[st]}>{lbl[st]}{r.expires_on ? ` ${tgl(r.expires_on)}` : ""}</Pill><Pill tone="sky">{su.get(r.id) ?? 0} aset</Pill></span></summary>
            {can.write ? (<div className="mt-2 space-y-2">
              <form action={saveSvc.bind(null, r.id)} className="space-y-2"><SvcFields r={r} /><button className="btn-navy">Simpan</button></form>
              <form action={delSvc.bind(null, r.id)}><button className="btn-danger"><Trash2 className="w-3.5 h-3.5" />Hapus</button></form></div>)
              : <div className="text-sm mt-2 space-y-1"><p>Vendor: {vname.get(r.vendor_id) ?? "-"}</p>{r.notes && <p className="whitespace-pre-wrap">{r.notes}</p>}</div>}
          </details></li>); })}</ul>)}
      </section>
    </div></>);
}
