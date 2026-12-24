import { assetFromScan } from "@/lib/scan";
import DateField from "@/components/DateField";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/ctx";
import { hariIni, lines, str, tgl, tambahHari } from "@/lib/format";
import { fail, done } from "@/lib/go";
import ScanButton from "@/components/ScanButton";
import { PageHead, Flash, Field, Empty, Pager, PER_PAGE, pageOf } from "@/components/ui";

async function runAudit(fd: FormData) {
  "use server";
  const { supabase, org, can } = await getCtx();
  if (!can.circulate) fail("/audit", "Peran Anda tidak boleh audit.");
  const nums = lines(str(fd, "nomor")); if (!nums.length) fail("/audit", "Isi minimal satu nomor aset.");
  const { data, error } = await supabase.rpc("add_audit", { p_org: org.id, p_asset_numbers: nums.map(assetFromScan), p_audited_on: str(fd, "tanggal") ?? hariIni(), p_notes: str(fd, "notes") });
  if (error) fail("/audit", error.message);
  const r: any = data; const nf: string[] = r?.not_found ?? [];
  done("/audit", `Diaudit: ${r?.updated ?? 0}.${nf.length ? ` Tidak ditemukan: ${nf.join(", ")}` : ""}`);
}

export default async function Audit({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string; days?: string; page?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, can } = await getCtx();
  const days = Math.min(3650, Math.max(1, Number(sp.days) || 90));
  const late = () => s.from("assets").select("id,asset_number,name,audited_on", { count: "exact" }).eq("org_id", org.id).eq("include_in_audit", true).is("deleted_at", null).is("disposed_on", null)
    .or(`audited_on.is.null,audited_on.lt.${tambahHari(hariIni(), -days)}`).order("audited_on", { ascending: true, nullsFirst: true }).order("asset_number");
  const want = Math.max(1, Math.floor(Number(sp.page)) || 1);
  let res = await late().range((want - 1) * PER_PAGE, want * PER_PAGE - 1);
  let page = want;
  if (want > 1 && !res.data?.length) { page = 1; res = await late().range(0, PER_PAGE - 1); }
  const { data, count } = res;
  return (<>
    <PageHead title="Audit / stocktake" sub="Tempel nomor aset hasil hitung fisik. Tiap aset dicatat di riwayat dan tanggal audit terisi." /><Flash sp={sp} />
    <div className="grid lg:grid-cols-12 gap-5">
      <form action={runAudit} className="card lg:col-span-5 space-y-3">
        <Field label="Nomor aset (satu per baris)"><textarea id="nomor" name="nomor" rows={8} required className="input font-mono" disabled={!can.circulate} /></Field>
        {can.circulate && <ScanButton mode="append" target="nomor" />}
        <div className="grid grid-cols-2 gap-3"><Field label="Tanggal audit"><DateField name="tanggal" defaultValue={hariIni()} /></Field><Field label="Catatan"><input name="notes" className="input" /></Field></div>
        <button className="btn-lime" disabled={!can.circulate}>Catat audit</button>
      </form>
      <section className="card lg:col-span-7"><div className="flex items-center justify-between mb-2"><h2 className="font-bold">Audit terlambat</h2>
        <form className="flex items-center gap-2 text-xs"><span>&gt;</span><input name="days" defaultValue={days} className="input !w-20 !h-8" /><span>hari</span><button className="btn-ghost h-8">Terapkan</button></form></div>
        {(data ?? []).length === 0 ? <Empty>Semua aset sudah diaudit.</Empty> : (<div className="overflow-x-auto"><table className="w-full min-w-[420px]"><thead><tr><th className="th">Nomor</th><th className="th">Nama</th><th className="th">Audit terakhir</th></tr></thead><tbody>
          {data!.map((a: any) => (<tr key={a.id}><td className="td font-mono text-xs">{a.asset_number}</td><td className="td">{a.name}</td><td className="td">{a.audited_on ? tgl(a.audited_on) : "Belum pernah"}</td></tr>))}</tbody></table></div>)}
        <Pager base={`/audit?days=${days}`} page={page} per={PER_PAGE} total={count ?? 0} />
      </section>
    </div></>);
}
