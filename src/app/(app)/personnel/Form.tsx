import { Field, Select } from "@/components/ui";
type Opt = { id: string; label: string };
export default function PersonnelForm({ action, p, jobs, groups, status }: { action: (fd: FormData) => void; p?: any; jobs: Opt[]; groups: Opt[]; status: Opt[] }) {
  const v = (k: string) => p?.[k] ?? "";
  return (
    <form action={action} className="card space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Nomor karyawan" hint="Kosong = otomatis"><input name="personnel_number" defaultValue={v("personnel_number")} className="input" /></Field>
        <Field label="Email"><input name="email" type="email" defaultValue={v("email")} className="input" /></Field>
        <Field label="Nama depan"><input name="first_name" required defaultValue={v("first_name")} className="input" /></Field>
        <Field label="Nama belakang"><input name="last_name" defaultValue={v("last_name")} className="input" /></Field>
        <Field label="Telp kerja"><input name="work_phone" defaultValue={v("work_phone")} className="input" /></Field>
        <Field label="HP"><input name="mobile_phone" defaultValue={v("mobile_phone")} className="input" /></Field>
        <Field label="Jabatan"><Select name="job_title_id" options={jobs} value={p?.job_title_id} /></Field>
        <Field label="Grup"><Select name="group_id" options={groups} value={p?.group_id} /></Field>
        <Field label="Status"><Select name="status_id" options={status} value={p?.status_id} /></Field>
      </div>
      <Field label="Catatan"><textarea name="notes" rows={2} defaultValue={v("notes")} className="input" /></Field>
      <button className="btn-navy">Simpan</button>
    </form>
  );
}
