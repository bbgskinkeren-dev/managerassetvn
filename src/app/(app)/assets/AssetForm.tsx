import { Field, Select } from "@/components/ui";
import CustomInputs, { type CIn } from "@/components/CustomInputs";
import ScanButton from "@/components/ScanButton";

type Opt = { id: string; label: string };
export type AssetOpts = { types: Opt[]; locations: Opt[]; status: Opt[]; condition: Opt[]; vendors: Opt[]; methods: Opt[]; loanAgreements: Opt[]; serviceAgreements: Opt[] };

export default function AssetForm({ action, opts, a, submit, custom = [] }: { action: (fd: FormData) => void; opts: AssetOpts; a?: any; submit: string; custom?: CIn[] }) {
  const v = (k: string) => a?.[k] ?? "";
  return (
    <form action={action} className="grid lg:grid-cols-12 gap-5">
      <section className="card lg:col-span-7 space-y-3">
        <h2 className="font-bold">Data aset</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Nomor aset" hint="Kosong = otomatis"><input id="asset_number" name="asset_number" defaultValue={v("asset_number")} className="input" /></Field>
          <div className="-mt-1"><ScanButton mode="fill" target="asset_number" label="Scan nomor dari stiker" /></div>
          <Field label="Nama / deskripsi"><input name="name" required defaultValue={v("name")} className="input" /></Field>
          <Field label="Tipe aset"><Select name="asset_type_id" options={opts.types} value={a?.asset_type_id} /></Field>
          <Field label="Lokasi"><Select name="location_id" options={opts.locations} value={a?.location_id} /></Field>
          <Field label="Pabrikan"><input name="manufacturer" defaultValue={v("manufacturer")} className="input" /></Field>
          <Field label="Merek"><input name="brand" defaultValue={v("brand")} className="input" /></Field>
          <Field label="Model"><input name="model" defaultValue={v("model")} className="input" /></Field>
          <Field label="No. seri"><input name="serial_number" defaultValue={v("serial_number")} className="input" /></Field>
          <Field label="Status"><Select name="status_id" options={opts.status} value={a?.status_id} /></Field>
          <Field label="Kondisi"><Select name="condition_id" options={opts.condition} value={a?.condition_id} /></Field>
        </div>
        <Field label="Catatan"><textarea name="notes" rows={3} defaultValue={v("notes")} className="input" /></Field>
        <CustomInputs fields={custom} initialType={a?.asset_type_id ?? null} />
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="include_in_audit" defaultChecked={a ? a.include_in_audit : true} /> Sertakan di audit</label>
      </section>

      <section className="card lg:col-span-5 space-y-3">
        <h2 className="font-bold">Keuangan</h2>
        <Field label="Vendor"><Select name="vendor_id" options={opts.vendors} value={a?.vendor_id} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kode akun"><input name="account_code" defaultValue={v("account_code")} className="input" /></Field>
          <Field label="No. PO"><input name="po_number" defaultValue={v("po_number")} className="input" /></Field>
          <Field label="Harga beli (Rp)"><input name="purchase_price" inputMode="decimal" defaultValue={v("purchase_price")} className="input" /></Field>
          <Field label="Nilai pasar (Rp)"><input name="market_value" inputMode="decimal" defaultValue={v("market_value")} className="input" /></Field>
          <Field label="Nilai sisa (Rp)"><input name="scrap_value" inputMode="decimal" defaultValue={v("scrap_value")} className="input" /></Field>
          <Field label="Masa manfaat (tahun)"><input name="recovery_period_years" inputMode="decimal" defaultValue={v("recovery_period_years")} className="input" /></Field>
          <Field label="Tgl beli"><input type="date" name="purchased_on" defaultValue={v("purchased_on")} className="input" /></Field>
          <Field label="Tgl mulai pakai"><input type="date" name="in_service_on" defaultValue={v("in_service_on")} className="input" /></Field>
          <Field label="Akhir garansi"><input type="date" name="warranty_ends_on" defaultValue={v("warranty_ends_on")} className="input" /></Field>
        </div>
        <Field label="Metode depresiasi"><Select name="depreciation_method_id" options={opts.methods} value={a?.depreciation_method_id} /></Field>
        <div className="grid sm:grid-cols-2 gap-3 border-t border-slate-100 pt-3">
          <Field label="Perjanjian pinjam"><Select name="loan_agreement_id" options={opts.loanAgreements} value={a?.loan_agreement_id} /></Field>
          <Field label="Kontrak servis"><Select name="service_agreement_id" options={opts.serviceAgreements} value={a?.service_agreement_id} /></Field>
        </div>
        <button className="btn-navy w-full mt-2">{submit}</button>
      </section>
    </form>
  );
}
