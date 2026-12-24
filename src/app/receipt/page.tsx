import { notFound } from "next/navigation";
import { getCtx } from "@/lib/ctx";
import { tgl, tglJam } from "@/lib/format";
import { ENTRY, buildReceipts, isKind, parseAt, type AgreementRow, type AssetRow, type HistRow, type PersonRow } from "@/lib/receipt";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Berita Acara", robots: { index: false } };

const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
async function byIds(s: any, table: string, cols: string, ids: (string | null)[]) {
  const uniq = [...new Set(ids.filter((x): x is string => !!x))];
  const rows: any[] = [];
  for (const part of chunk(uniq, 100)) { const { data, error } = await s.from(table).select(cols).in("id", part); if (error) throw new Error(error.message); rows.push(...(data ?? [])); }
  return rows;
}

/** Struk berdiri sendiri (A4 potret, tanpa menu). Satu struk per karyawan, tiap struk = satu halaman. */
export default async function Receipt({ searchParams }: { searchParams: Promise<{ k?: string; at?: string }> }) {
  const sp = await searchParams;
  const at = parseAt(sp.at);
  if (!isKind(sp.k) || !at) notFound();
  const kind = sp.k;
  const { supabase: s, org } = await getCtx();

  const { data: hist, error } = await s.from("asset_history").select("id,asset_id,personnel_id,location_id,comments,actor_name,created_at,due_on")
    .eq("org_id", org.id).eq("entry_type", ENTRY[kind]).eq("created_at", at).limit(2000);
  if (error) throw new Error(error.message);
  const rows = (hist ?? []) as HistRow[];
  if (!rows.length) notFound();

  const [assetRows, peopleRows, locRows, setRes] = await Promise.all([
    byIds(s, "assets", "id,asset_number,name,serial_number,loan_agreement_id", rows.map((h) => h.asset_id)),
    byIds(s, "personnel", "id,first_name,last_name,personnel_number", rows.map((h) => h.personnel_id)),
    byIds(s, "locations", "id,name", rows.map((h) => h.location_id)),
    s.from("org_settings").select("report_header,report_footer,logo_path").eq("org_id", org.id).maybeSingle(),
  ]);
  const agrRows = await byIds(s, "loan_agreements", "id,name,body", (assetRows as AssetRow[]).map((a) => a.loan_agreement_id));
  const receipts = buildReceipts(kind, rows,
    new Map((assetRows as AssetRow[]).map((a) => [a.id, a])), new Map((peopleRows as PersonRow[]).map((p) => [p.id, p])),
    new Map(locRows.map((l: any) => [l.id, l.name as string])), new Map((agrRows as AgreementRow[]).map((g) => [g.id, g])));
  if (!receipts.length) notFound();
  const set = setRes.data;
  const { data: signs } = await s.from("ba_signatures").select("history_id,pin,signature,signed_at").in("history_id", (hist ?? []).slice(0, 200).map((h: any) => h.id));
  const numberOf = new Map((assetRows as AssetRow[]).map((a: any) => [a.id, a.asset_number]));
  const signOf = new Map((signs ?? []).map((b: any) => [numberOf.get((hist as any[]).find((h) => h.id === b.history_id)?.asset_id), b]));
  const title = kind === "out" ? "Berita Acara Serah Terima" : "Berita Acara Pengembalian";

  return (
    <div className="bg-white text-slate-900 min-h-screen p-6 print:p-0">
      <style>{`@page { size: A4 portrait; margin: 14mm } @media print { body { background: #fff !important } .no-print { display: none !important } .page { break-after: page } .page:last-child { break-after: auto } }`}</style>
      <div className="no-print flex items-center justify-between mb-4 max-w-[800px] mx-auto">
        <p className="text-xs text-slate-600">Di jendela cetak pilih printer atau <b>Simpan sebagai PDF</b>, kertas A4, skala 100%. {receipts.length > 1 && `${receipts.length} struk (satu per karyawan).`}</p>
        <PrintButton />
      </div>
      {receipts.map((r, ri) => (
        <section key={ri} className="page max-w-[800px] mx-auto print:max-w-none mb-10 print:mb-0">
          <header className="border-b-2 border-slate-800 pb-2 mb-3">
            <div className="flex items-center gap-3">
              {set?.logo_path && /* eslint-disable-next-line @next/next/no-img-element */ <img src="/org-logo" alt="" className="h-14 w-auto max-w-[180px] object-contain shrink-0" />}
              <div>
                <div className="text-xs font-bold uppercase tracking-wider">{org.name}</div>
                {set?.report_header && <div className="text-[11px] whitespace-pre-line">{set.report_header}</div>}
              </div>
            </div>
            <h1 className="text-xl font-extrabold mt-1">{title}</h1>
          </header>
          <dl className="grid grid-cols-[110px_1fr] gap-y-0.5 text-sm mb-3">
            <dt className="text-slate-600">{kind === "out" ? "Pemakai" : "Dikembalikan oleh"}</dt><dd className="font-semibold">{r.personName}{r.personNumber ? ` (${r.personNumber})` : ""}</dd>
            <dt className="text-slate-600">Tanggal</dt><dd>{tglJam(r.at)}</dd>
            <dt className="text-slate-600">Petugas</dt><dd>{r.actor ?? "-"}</dd>
            {r.comments.length > 0 && (<><dt className="text-slate-600">Komentar</dt><dd className="whitespace-pre-line">{r.comments.join("; ")}</dd></>)}
          </dl>
          <table className="w-full text-[12px] border-collapse">
            <thead><tr className="bg-slate-100 text-left">
              <th className="border border-slate-400 px-2 py-1 w-8">No</th><th className="border border-slate-400 px-2 py-1">Nomor aset</th><th className="border border-slate-400 px-2 py-1">Nama</th><th className="border border-slate-400 px-2 py-1">No. seri</th>
              {kind === "out" && <th className="border border-slate-400 px-2 py-1">Jatuh tempo</th>}<th className="border border-slate-400 px-2 py-1">Lokasi</th>
            </tr></thead>
            <tbody>{r.items.map((it, i) => (
              <tr key={i} className="break-inside-avoid">
                <td className="border border-slate-300 px-2 py-1">{i + 1}</td><td className="border border-slate-300 px-2 py-1 font-mono">{it.number}</td><td className="border border-slate-300 px-2 py-1">{it.name}</td><td className="border border-slate-300 px-2 py-1">{it.serial ?? "-"}</td>
                {kind === "out" && <td className="border border-slate-300 px-2 py-1">{tgl(it.due)}</td>}<td className="border border-slate-300 px-2 py-1">{it.location ?? "-"}</td>
              </tr>))}</tbody>
          </table>
          <p className="text-[11px] text-slate-600 mt-1">Jumlah: {r.items.length} aset</p>

          {r.agreements.length > 0 && (
            <div className="mt-4 break-inside-avoid">
              <h2 className="text-sm font-bold mb-1">Perjanjian pemakaian</h2>
              {r.agreements.map((g, i) => (
                <div key={i} className="mb-2">
                  {r.agreements.length > 1 && <div className="text-[11px] font-semibold">{g.name}</div>}
                  <p className="text-[11px] whitespace-pre-line text-justify">{g.body}</p>
                </div>))}
            </div>)}

          <p className="text-[12px] mt-4">{kind === "out" ? "Dengan menandatangani berita acara ini, pemakai menyatakan telah menerima aset di atas dan setuju pada syarat yang berlaku." : "Dengan menandatangani berita acara ini, pemakai menyatakan telah mengembalikan aset di atas."}</p>
          <div className="grid grid-cols-2 gap-10 mt-6 break-inside-avoid text-sm">
            {[kind === "out" ? "Pemakai" : "Yang mengembalikan"].map((who, i) => (
              <div key={i}><div className="text-slate-600">{who}</div><div className="h-20 border-b border-slate-800">{i === 0 && signOf.get(r.items[0].number)?.signature && /* eslint-disable-next-line @next/next/no-img-element */ <img src={signOf.get(r.items[0].number).signature} alt="TTD" className="h-full mx-auto" />}</div>
                <div className="mt-1 text-[12px]">{r.personName}</div><div className="text-[11px] text-slate-600">Tanggal: {i === 0 && signOf.get(r.items[0].number)?.signed_at ? tglJam(signOf.get(r.items[0].number).signed_at) : "____ / ____ / ________"}</div></div>))}
          </div>
          {signOf.get(r.items[0].number) && !signOf.get(r.items[0].number).signed_at && <p className="no-print mt-3 text-sm">PIN TTD untuk {r.personName}: <b className="font-mono text-lg">{signOf.get(r.items[0].number).pin}</b> (scan QR aset, lalu Tanda tangan)</p>}
          <footer className="mt-6 pt-2 border-t border-slate-400 text-[10px] text-slate-600 flex justify-between gap-4">
            <span className="whitespace-pre-line">{set?.report_footer ?? ""}</span><span>Dicetak {tglJam(new Date().toISOString())}</span>
          </footer>
        </section>))}
    </div>
  );
}
