// Servis: aturan murni. Cermin trigger DB `recalc_next_service` (supabase/migrations/0002_service.sql).
export type Entry = {
  completed_on: string | null; due_on: string | null; next_due_on: string | null;
  labor_cost?: number | string | null; parts_cost?: number | string | null; tax_cost?: number | string | null; created_at?: string;
};
export type State = "done" | "overdue" | "planned";

export const stateOf = (e: Entry, today: string): State => (e.completed_on ? "done" : e.due_on && e.due_on < today ? "overdue" : "planned");
export const STATE_LABEL: Record<State, string> = { done: "Selesai", overdue: "Terlambat", planned: "Terjadwal" };

const c = (n: unknown) => Math.round(Number(n ?? 0) * 100);
/** Total biaya (tenaga + suku cadang + pajak), dihitung dalam sen. */
export const totalCost = (e: Entry) => (c(e.labor_cost) + c(e.parts_cost) + c(e.tax_cost)) / 100;

/** Terdekat dari: due_on semua entri terbuka, dan next_due_on entri selesai paling baru. */
export function nextDue(entries: Entry[]): string | null {
  const cand: string[] = [];
  for (const e of entries) if (!e.completed_on && e.due_on) cand.push(e.due_on);
  const done = entries.filter((e) => e.completed_on).sort((a, b) => (b.completed_on! < a.completed_on! ? -1 : b.completed_on! > a.completed_on! ? 1 : (b.created_at ?? "") < (a.created_at ?? "") ? -1 : 1));
  if (done[0]?.next_due_on) cand.push(done[0].next_due_on);
  return cand.length ? cand.sort()[0] : null;
}

const iso = /^\d{4}-\d{2}-\d{2}$/;
export class ServiceError extends Error {}
export type Input = { description: string | null; due_on: string | null; completed_on: string | null; next_due_on: string | null; costs: (number | null)[] };

/** Validasi input form servis. */
export function checkInput(i: Input): void {
  for (const [k, v] of [["Jatuh tempo", i.due_on], ["Tanggal selesai", i.completed_on], ["Jatuh tempo berikutnya", i.next_due_on]] as const)
    if (v && (!iso.test(v) || Number.isNaN(Date.parse(v)))) throw new ServiceError(`${k} tidak valid.`);
  if (!i.completed_on && !i.due_on) throw new ServiceError("Isi jatuh tempo (terjadwal) atau tanggal selesai.");
  if (i.next_due_on && i.completed_on && i.next_due_on <= i.completed_on) throw new ServiceError("Jatuh tempo berikutnya harus setelah tanggal selesai.");
  if (i.costs.some((x) => x != null && (x < 0 || x > 9_999_999_999_999))) throw new ServiceError("Biaya harus 0 atau lebih.");
  if ((i.description ?? "").length > 500) throw new ServiceError("Deskripsi maksimal 500 karakter.");
}
