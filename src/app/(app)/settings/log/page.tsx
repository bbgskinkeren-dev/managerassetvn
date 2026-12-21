import Dropdown from "@/components/Dropdown";
import DateField from "@/components/DateField";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/ctx";
import { tglJam, likeSafe, str } from "@/lib/format";
import { fail, done } from "@/lib/go";
import { LOG_GROUPS, dayBound, groupFilter, logLabel, parseClient } from "@/lib/systemLog";
import { PageHead, Flash, Field, Pill, Empty, Pager } from "@/components/ui";

export const dynamic = "force-dynamic";
const PER = 50;
const BACK = "/settings/log";

async function purge(fd: FormData) {
  "use server";
  const { supabase, org, can } = await getCtx(); if (!can.admin) fail(BACK, "Hanya admin.");
  const days = Number(str(fd, "days"));
  if (!Number.isInteger(days) || days < 30) fail(BACK, "Isi jumlah hari, minimal 30.");
  const { data, error } = await supabase.rpc("purge_system_log", { p_org: org.id, p_days: days });
  if (error) fail(BACK, error.message);
  revalidatePath(BACK); done(BACK, `${data ?? 0} baris log lebih tua dari ${days} hari dihapus.`);
}

const TONE = (t: string) => (/\.(delete|purge|remove)$/.test(t) ? "rose" : /\.(create|add|accept)$/.test(t) ? "emerald" : /\.(dispose|reinstate|role)$/.test(t) ? "amber" : "slate") as "rose" | "emerald" | "amber" | "slate";

export default async function SystemLog({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase: s, org, can } = await getCtx();
  if (!can.admin) redirect("/settings");
  const page = Math.max(1, Number(sp.page) || 1);
  const q = likeSafe(sp.q ?? "");
  const from = dayBound(sp.from, false), to = dayBound(sp.to, true), grp = groupFilter(sp.group);

  let qb = s.from("system_log").select("id,log_type,log_value,actor_name,client,created_at", { count: "exact" }).eq("org_id", org.id);
  if (grp) qb = qb.or(grp);
  if (q) qb = qb.or(`log_value.ilike.%${q}%,actor_name.ilike.%${q}%`);
  if (from) qb = qb.gte("created_at", from);
  if (to) qb = qb.lte("created_at", to);
  const { data, count, error } = await qb.order("created_at", { ascending: false }).range((page - 1) * PER, page * PER - 1);
  const rows = data ?? [];

  const keep = new URLSearchParams(); for (const k of ["group", "q", "from", "to"]) if (sp[k]) keep.set(k, sp[k]!);
  return (<>
    <PageHead title="Log sistem" sub="Siapa mengubah apa, dari mana, kapan. Dicatat otomatis oleh basis data; hanya admin yang bisa melihat." />
    <Flash sp={sp} />
    {error && <Flash sp={{ err: error.message }} />}
    <form className="card grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end mb-4" action={BACK}>
      <Field label="Jenis"><Dropdown name="group" defaultValue={sp.group ?? ""} className="input"><option value="">Semua jenis</option>{LOG_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</Dropdown></Field>
      <Field label="Cari nilai / pengguna"><input name="q" defaultValue={sp.q ?? ""} className="input" placeholder="mis. AST-00001" /></Field>
      <Field label="Dari tanggal"><DateField name="from" defaultValue={sp.from ?? ""} /></Field>
      <Field label="Sampai tanggal"><DateField name="to" defaultValue={sp.to ?? ""} /></Field>
      <div className="flex gap-2"><button className="btn-navy">Terapkan</button><a href={BACK} className="btn-ghost">Reset</a></div>
    </form>
    <div className="card overflow-x-auto">
      {rows.length === 0 ? <Empty>Tidak ada log untuk filter ini.</Empty> : (
        <table className="w-full min-w-[760px]"><thead><tr><th className="th">Waktu</th><th className="th">Jenis</th><th className="th">Nilai</th><th className="th">Pengguna</th><th className="th">Mesin</th></tr></thead>
          <tbody>{rows.map((r: any) => (
            <tr key={r.id}>
              <td className="td whitespace-nowrap">{tglJam(r.created_at)}</td>
              <td className="td"><Pill tone={TONE(r.log_type)}>{logLabel(r.log_type).text}</Pill></td>
              <td className="td break-words max-w-[420px]">{r.log_value ?? "-"}</td>
              <td className="td">{r.actor_name ?? <span className="text-brand-muted">Sistem</span>}</td>
              <td className="td text-xs text-brand-muted whitespace-nowrap" title={r.client ?? undefined}>{parseClient(r.client)}</td>
            </tr>))}</tbody></table>)}
      <Pager base={`${BACK}${keep.toString() ? "?" + keep.toString() : ""}`} page={page} per={PER} total={count ?? 0} />
    </div>
    <form action={purge} className="card mt-4 flex flex-wrap items-end gap-3">
      <Field label="Hapus log lebih tua dari (hari)" hint="Minimal 30. Penghapusan ini sendiri tercatat."><input name="days" type="number" min={30} defaultValue={90} className="input w-40" /></Field>
      <button className="btn-danger">Hapus log lama</button>
    </form>
  </>);
}
