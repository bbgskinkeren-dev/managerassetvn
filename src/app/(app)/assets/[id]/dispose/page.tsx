import Dropdown from "@/components/Dropdown";
import DateField from "@/components/DateField";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCtx, lookup } from "@/lib/ctx";
import { hariIni, rupiah, tgl } from "@/lib/format";
import { bookValueOn, METHODS } from "@/lib/disposal";
import { PageHead, Flash, Field } from "@/components/ui";
import { disposeAsset } from "../../disposal";

const UUID = /^[0-9a-f-]{36}$/i;

export default async function DisposePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const { supabase: s, org, can } = await getCtx();
  const go = (m: string) => redirect(`/assets/${id}?err=${encodeURIComponent(m)}`);
  if (!can.write) go("Peran Anda tidak boleh melepas aset.");
  const { data: a } = await s.from("assets").select("*").eq("org_id", org.id).eq("id", id).is("deleted_at", null).maybeSingle();
  if (!a) notFound();
  if (a.disposed_on) go("Aset sudah dilepas.");
  if (a.is_checked_out) go("Aset masih dipakai. Lakukan pengembalian dulu.");
  const [pv, { data: set }] = await Promise.all([lookup(s, "picklist_values", [a.depreciation_method_id], "id,code"), s.from("org_settings").select("fiscal_year_end_month").eq("org_id", org.id).maybeSingle()]);
  const today = hariIni();
  const book = bookValueOn(a, pv.get(a.depreciation_method_id)?.code ?? null, today, set?.fiscal_year_end_month ?? 12);
  return (<>
    <PageHead title={`Lepas aset ${a.asset_number}`} sub={a.name} />
    <Flash sp={sp} />
    <form action={disposeAsset.bind(null, id)} className="card max-w-2xl space-y-3">
      <p className="text-sm">Aset yang dilepas tetap tersimpan untuk riwayat dan laporan, tapi tidak bisa dipakai, diaudit, disusutkan, atau diservis lagi. Pelepasan bisa dibatalkan.</p>
      <div className="rounded-2xl bg-brand-shell px-4 py-3 text-sm flex justify-between gap-4"><span className="text-brand-muted">Nilai buku per {tgl(today)}</span><span className="font-bold">{book == null ? "Tidak diketahui (harga beli kosong)" : rupiah(book)}</span></div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Tanggal pelepasan"><DateField name="date" required defaultValue={today} max={today} /></Field>
        <Field label="Metode"><Dropdown name="method" required defaultValue="" className="input"><option value="" disabled>Pilih metode</option>{METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Dropdown></Field>
      </div>
      <Field label="Alasan"><input name="reason" maxLength={500} className="input" placeholder="Mis. rusak berat, sudah tidak dipakai" /></Field>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Harga jual (Rp)" hint="Hanya Dijual / Tukar tambah. Titik = ribuan."><input name="sale" inputMode="decimal" className="input" placeholder="0" /></Field>
        <Field label="Biaya pelepasan (Rp)" hint="Ongkos angkut, bongkar, dll."><input name="cost" inputMode="decimal" className="input" placeholder="0" /></Field>
        <Field label="Pembeli / penerima"><input name="party" maxLength={200} className="input" /></Field>
      </div>
      <Field label="Catatan"><textarea name="notes" rows={3} maxLength={2000} className="input" /></Field>
      <div className="flex gap-2"><button className="btn-danger">Lepas aset</button><Link href={`/assets/${id}`} className="btn-ghost">Batal</Link></div>
    </form>
  </>);
}
