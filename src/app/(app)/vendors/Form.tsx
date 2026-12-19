import { Field } from "@/components/ui";
const T: [string, string][] = [["vendor_number", "Nomor vendor"], ["name", "Nama"], ["contact_name", "Kontak"], ["email", "Email"], ["phone", "Telp"], ["website", "Website"], ["address1", "Alamat 1"], ["address2", "Alamat 2"], ["city", "Kota"], ["state", "Provinsi"], ["postal_code", "Kode pos"], ["country", "Negara"]];
export default function VendorForm({ action, v }: { action: (fd: FormData) => void; v?: any }) {
  return (<form action={action} className="card space-y-3 max-w-3xl"><div className="grid sm:grid-cols-2 gap-3">
    {T.map(([k, l]) => (<Field key={k} label={l} hint={k === "vendor_number" ? "Kosong = otomatis" : undefined}><input name={k} required={k === "name"} defaultValue={v?.[k] ?? ""} className="input" /></Field>))}
  </div><Field label="Catatan"><textarea name="notes" rows={2} defaultValue={v?.notes ?? ""} className="input" /></Field><button className="btn-navy">Simpan</button></form>);
}
