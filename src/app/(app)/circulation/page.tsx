import Dropdown from "@/components/Dropdown";
import DateField from "@/components/DateField";
import { treeSelect } from "@/lib/treeLoad";
import Link from "next/link";
import { getCtx, picklist } from "@/lib/ctx";
import { PageHead, Flash, Field, Select } from "@/components/ui";
import { doCheckin, doCheckout } from "./actions";
import BaHistory from "@/components/BaHistory";
import ScanButton from "@/components/ScanButton";
import { isKind, parseAt, receiptHref } from "@/lib/receipt";

export default async function Circulation({ searchParams }: { searchParams: Promise<{ tab?: string; nomor?: string; rc?: string; at?: string; err?: string; ok?: string; q?: string; page?: string; k?: string; j?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, can } = await getCtx();
  const tab = sp.tab === "in" ? "in" : sp.tab === "log" ? "log" : "out";
  const [people, locs, status] = await Promise.all([
    s.from("personnel").select("id,first_name,last_name,personnel_number").eq("org_id", org.id).is("deleted_at", null).order("first_name"),
    treeSelect(s, "locations", org.id), picklist(s, org.id, "asset_status"),
  ]);
  const opt = { locations: (locs.data ?? []).map((x: any) => ({ id: x.id, label: x.name })), status: status.map((x: any) => ({ id: x.id, label: x.display_text })) };
  const tabCls = (on: boolean) => `btn ${on ? "bg-brand-navy text-white" : "bg-white text-brand-navy border border-slate-200"}`;
  return (<>
    <PageHead title="Serah Terima / Pengembalian" sub="Tempel atau scan nomor aset, satu per baris. Pembaca barcode keyboard langsung mengetik ke kolom ini." />
    <Flash sp={sp} />
    {!sp.err && isKind(sp.rc) && parseAt(sp.at) && <p className="mb-4"><Link href={receiptHref(sp.rc, parseAt(sp.at)!)} target="_blank" className="btn-navy">Cetak berita acara</Link></p>}
    <div className="flex gap-2 mb-4"><Link href="/circulation?tab=out" className={tabCls(tab === "out")}>Serah Terima</Link><Link href="/circulation?tab=in" className={tabCls(tab === "in")}>Pengembalian</Link><Link href="/circulation?tab=log" className={tabCls(tab === "log")}>Riwayat</Link></div>
    {tab === "log" ? <BaHistory sp={sp} /> : !can.circulate ? <div className="card text-sm">Peran Pembaca tidak boleh serah terima/pengembalian.</div> : (
      <form action={tab === "out" ? doCheckout : doCheckin} className="card max-w-3xl space-y-3">
        <Field label="Nomor aset (satu per baris)"><textarea id="nomor" name="nomor" rows={5} autoFocus required defaultValue={sp.nomor ?? ""} className="input font-mono" /></Field>
        <ScanButton mode="append" target="nomor" />
        {tab === "out" && (<div className="grid sm:grid-cols-2 gap-3">
          <Field label="Karyawan"><Dropdown name="personnel_id" required defaultValue="" className="input"><option value="" disabled>Pilih karyawan</option>{(people.data ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name ?? ""} ({p.personnel_number})</option>)}</Dropdown></Field>
          <Field label="Jatuh tempo"><DateField name="due_date" /></Field></div>)}
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Status baru" hint="Kosong = default pengaturan"><Select name="status_id" options={opt.status} /></Field>
          <Field label="Lokasi baru"><Select name="location_id" options={opt.locations} /></Field></div>
        <Field label="Komentar"><input name="comment" className="input" /></Field>
        <button className="btn-lime">{tab === "out" ? "Serah terima sekarang" : "Kembalikan sekarang"}</button>
      </form>)}
  </>);
}
