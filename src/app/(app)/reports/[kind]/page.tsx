import DateField from "@/components/DateField";
import { treeSelect } from "@/lib/treeLoad";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, Download } from "lucide-react";
import { getCtx } from "@/lib/ctx";
import { hariIni, ENTRY_LABEL } from "@/lib/format";
import { isKind, parseParams, KINDS } from "@/lib/reports";
import { loadReport } from "@/lib/reportData";
import { PageHead, Field, Select, Pager, PER_PAGE, pageOf } from "@/components/ui";
import ReportTable from "@/components/ReportTable";

export default async function ReportPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ kind }, sp] = await Promise.all([params, searchParams]);
  if (!isKind(kind)) notFound();
  const { supabase: s, org } = await getCtx();
  const p = parseParams((k) => sp[k], hariIni());
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v != null && v !== "") as [string, string][]).toString();
  const [r, { data: types }, { data: locs }] = await Promise.all([
    loadReport(s, org, kind, p),
    treeSelect(s, "asset_types", org.id), treeSelect(s, "locations", org.id),
  ]);
  const opt = (d: any[] | null) => (d ?? []).map((x) => ({ id: x.id, label: x.name }));
  const page = pageOf(sp.page, r.rows.length);
  const keep = new URLSearchParams(qs); keep.delete("page");
  const meta = KINDS.find((k) => k.id === kind)!;
  return (<>
    <PageHead title={meta.title} sub={meta.desc} action={
      <div className="flex gap-2">
        <a className="btn-navy" target="_blank" rel="noopener" href={`/print/${kind}${qs ? `?${qs}` : ""}`}><Printer className="w-3.5 h-3.5" />Cetak / PDF</a>
        <a className="btn-ghost" href={`/reports/${kind}/csv${qs ? `?${qs}` : ""}`}><Download className="w-3.5 h-3.5" />CSV</a>
      </div>} />
    <form className="card mb-4 flex flex-wrap items-end gap-3">
      <div className="w-44"><Field label="Tipe"><Select name="type" options={opt(types)} value={p.type} empty="Semua tipe" /></Field></div>
      <div className="w-44"><Field label="Lokasi"><Select name="loc" options={opt(locs)} value={p.loc} empty="Semua lokasi" /></Field></div>
      {kind === "warranty" && <>
        <div className="w-28"><Field label="Habis dalam (hari)"><input name="days" type="number" min={0} max={3650} defaultValue={p.days} className="input" /></Field></div>
        <div className="w-44"><Field label="Yang sudah habis"><Select name="expired" options={[{ id: "1", label: "Tampilkan" }, { id: "0", label: "Sembunyikan" }]} value={p.expired ? "1" : "0"} empty="-" /></Field></div></>}
      {kind === "audit" && <div className="w-48"><Field label="Belum diaudit > (hari)" hint="Kosong = semua"><input name="late" type="number" min={0} max={3650} defaultValue={p.late ?? ""} className="input" /></Field></div>}
      {(kind === "history" || kind === "handover" || kind === "return" || kind === "service_done" || kind === "disposals") && <>
        <div className="w-40"><Field label="Dari"><DateField name="from" defaultValue={p.from} /></Field></div>
        <div className="w-40"><Field label="Sampai"><DateField name="to" defaultValue={p.to} /></Field></div>
        {kind === "history" && <div className="w-44"><Field label="Jenis"><Select name="entry" options={Object.entries(ENTRY_LABEL).map(([id, label]) => ({ id, label }))} value={p.entry} empty="Semua jenis" /></Field></div>}</>}
      <button className="btn-lime">Terapkan</button>
      <Link href={`/reports/${kind}`} className="btn-ghost">Reset</Link>
    </form>
    <section className="card !p-2">
      {r.subtitle.length > 0 && <p className="px-3 pt-2 text-xs text-brand-muted">{r.subtitle.join(" - ")}</p>}
      <ReportTable r={{ ...r, rows: r.rows.slice((page - 1) * PER_PAGE, page * PER_PAGE) }} />
      <div className="px-3 pb-2"><Pager base={`/reports/${kind}${keep.toString() ? `?${keep}` : ""}`} page={page} per={PER_PAGE} total={r.rows.length} /></div>
    </section>
  </>);
}
