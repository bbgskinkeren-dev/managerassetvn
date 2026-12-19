import { Trash2, Wrench } from "lucide-react";
import { picklist, lookup } from "@/lib/ctx";
import { fetchAll } from "@/lib/refs";
import { rupiah, tgl, hariIni } from "@/lib/format";
import { stateOf, totalCost, STATE_LABEL } from "@/lib/service";
import { Pill, Empty, Field, Select } from "@/components/ui";
import { addService, completeService, deleteService } from "@/app/(app)/service/actions";

const TONE = { done: "emerald", overdue: "rose", planned: "sky" } as const;
const Costs = () => (
  <div className="grid grid-cols-3 gap-2">
    <Field label="Tenaga (Rp)"><input name="labor_cost" inputMode="decimal" className="input" /></Field>
    <Field label="Suku cadang (Rp)"><input name="parts_cost" inputMode="decimal" className="input" /></Field>
    <Field label="Pajak (Rp)"><input name="tax_cost" inputMode="decimal" className="input" /></Field>
  </div>);

/** Panel servis di detail aset. Tulis hanya admin/manager (RLS). */
export default async function ServicePanel({ supabase: s, orgId, assetId, canWrite, nextDue }: { supabase: any; orgId: string; assetId: string; canWrite: boolean; nextDue: string | null }) {
  const today = hariIni();
  const { data } = await s.from("service_entries").select("*").eq("org_id", orgId).eq("asset_id", assetId).limit(200);
  const rows = ((data ?? []) as any[]).sort((a, b) => (a.completed_on ? 1 : 0) - (b.completed_on ? 1 : 0) || (a.completed_on ? (b.completed_on > a.completed_on ? 1 : -1) : (a.due_on > b.due_on ? 1 : -1)));
  const [types, pe, svcTypes, people] = await Promise.all([
    lookup(s, "picklist_values", rows.map((r) => r.service_type_id), "id,display_text"), lookup(s, "personnel", rows.map((r) => r.serviced_by_id), "id,first_name,last_name"),
    canWrite ? picklist(s, orgId, "service_type") : Promise.resolve([]),
    canWrite ? fetchAll((a, b) => s.from("personnel").select("id,first_name,last_name").eq("org_id", orgId).is("deleted_at", null).order("first_name").range(a, b), 500) : Promise.resolve([]),
  ]);
  const who = (id: string | null) => { const p = id ? pe.get(id) : null; return p ? `${p.first_name} ${p.last_name ?? ""}`.trim() : null; };
  const spent = rows.filter((r) => r.completed_on).reduce((t, r) => t + Math.round(totalCost(r) * 100), 0) / 100;
  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h2 className="font-bold flex items-center gap-2"><Wrench className="w-4 h-4" />Servis</h2>
        <div className="text-xs text-brand-muted">Jatuh tempo berikutnya: <b className={nextDue && nextDue < today ? "text-rose-700" : ""}>{tgl(nextDue)}</b> - Biaya selesai: <b>{rupiah(spent)}</b></div>
      </div>
      {rows.length === 0 ? <Empty>Belum ada servis.</Empty> : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const st = stateOf(r, today);
            return (
              <li key={r.id} className="p-3 bg-brand-shell rounded-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={TONE[st]}>{STATE_LABEL[st]}</Pill>
                  <span className="text-sm font-semibold flex-1 min-w-[160px]">{types.get(r.service_type_id)?.display_text ?? "Servis"}{r.description ? ` - ${r.description}` : ""}</span>
                  <span className="text-[11px] text-brand-muted">{r.completed_on ? `Selesai ${tgl(r.completed_on)}` : `Jatuh tempo ${tgl(r.due_on)}`}</span>
                  {canWrite && <form action={deleteService.bind(null, r.id, assetId)}><button aria-label="Hapus entri servis" className="btn-danger h-7 px-2"><Trash2 className="w-3 h-3" /></button></form>}
                </div>
                <div className="text-[11px] text-brand-muted mt-1">
                  {[who(r.serviced_by_id) && `Oleh ${who(r.serviced_by_id)}`, totalCost(r) > 0 && `Biaya ${rupiah(totalCost(r))}`, r.next_due_on && `Berikutnya ${tgl(r.next_due_on)}`, r.comments].filter(Boolean).join(" - ")}
                </div>
                {canWrite && !r.completed_on && (
                  <details className="mt-2">
                    <summary className="text-xs font-bold cursor-pointer">Tandai selesai</summary>
                    <form action={completeService.bind(null, r.id, assetId)} className="space-y-2 mt-2">
                      <div className="grid grid-cols-2 gap-2">
                        <Field label="Tanggal selesai"><input name="completed_on" type="date" defaultValue={today} className="input" /></Field>
                        <Field label="Jatuh tempo berikutnya"><input name="next_due_on" type="date" className="input" /></Field>
                      </div>
                      <Costs />
                      <Field label="Komentar"><input name="comments" className="input" /></Field>
                      <button className="btn-lime">Simpan selesai</button>
                    </form>
                  </details>)}
              </li>);
          })}
        </ul>)}
      {canWrite && (
        <details className="mt-3">
          <summary className="btn-navy w-fit cursor-pointer">Tambah servis</summary>
          <form action={addService.bind(null, assetId)} className="space-y-2 mt-3">
            <div className="grid sm:grid-cols-2 gap-2">
              <Field label="Jenis"><Select name="service_type_id" options={svcTypes.map((x: any) => ({ id: x.id, label: x.display_text }))} empty="-" /></Field>
              <Field label="Dikerjakan oleh"><Select name="serviced_by_id" options={people.map((x: any) => ({ id: x.id, label: `${x.first_name} ${x.last_name ?? ""}`.trim() }))} empty="-" /></Field>
            </div>
            <Field label="Deskripsi"><input name="description" maxLength={500} className="input" /></Field>
            <div className="grid sm:grid-cols-3 gap-2">
              <Field label="Jatuh tempo (terjadwal)"><input name="due_on" type="date" className="input" /></Field>
              <Field label="Sudah selesai pada" hint="Isi bila langsung dicatat selesai"><input name="completed_on" type="date" className="input" /></Field>
              <Field label="Jatuh tempo berikutnya"><input name="next_due_on" type="date" className="input" /></Field>
            </div>
            <Costs />
            <Field label="Komentar"><input name="comments" className="input" /></Field>
            <button className="btn-lime">Simpan</button>
          </form>
        </details>)}
    </section>
  );
}
