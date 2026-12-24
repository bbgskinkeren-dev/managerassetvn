import Link from "next/link";
import { getCtx } from "@/lib/ctx";
import { Empty, Pill, Pager, PER_PAGE, pageOf } from "@/components/ui";
import { tglJam } from "@/lib/format";
import { isKind, parseAt, receiptHref, type Kind } from "@/lib/receipt";

type Sp = { q?: string; page?: string; k?: string; at?: string; j?: string };

/** Ambil semua baris (PostgREST membatasi 1000 per permintaan). */
async function all(q: (a: number, b: number) => any) {
  const rows: any[] = [];
  for (let i = 0; i < 20000; i += 1000) {
    const { data, error } = await q(i, i + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) break;
  }
  return rows;
}

export default async function BaHistory({ sp }: { sp: Sp }) {
  const { supabase: s, org } = await getCtx();
  const [hist, people] = await Promise.all([
    all((a, b) => s.from("asset_history").select("id,entry_type,created_at,personnel_id,assets(asset_number,name)").eq("org_id", org.id)
      .in("entry_type", ["check_out", "check_in"]).order("created_at", { ascending: false }).order("id").range(a, b)),
    all((a, b) => s.from("personnel").select("id,first_name,last_name").eq("org_id", org.id).order("id").range(a, b)),
  ]);
  const nameOf = new Map(people.map((p) => [p.id, `${p.first_name} ${p.last_name ?? ""}`.trim()]));
  const groups = new Map<string, { id: string; kind: Kind; at: string; name: string; assets: string[] }>();
  for (const h of hist) {
    const key = `${h.entry_type}|${h.created_at}|${h.personnel_id}`;
    const g = groups.get(key) ?? { id: h.id, kind: (h.entry_type === "check_out" ? "out" : "in") as Kind, at: h.created_at, name: nameOf.get(h.personnel_id) ?? "-", assets: [] as string[] };
    if (h.assets) g.assets.push(`${h.assets.asset_number} ${h.assets.name}`);
    groups.set(key, g);
  }
  const q = (sp.q ?? "").trim().toLowerCase();
  const jenis: Kind = sp.j === "in" ? "in" : "out";
  const found = [...groups.values()].filter((g) => !q || `${g.name} ${g.assets.join(" ")}`.toLowerCase().includes(q));
  const list = found.filter((g) => g.kind === jenis);
  const page = pageOf(sp.page, list.length);
  const rows = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  // gagal (mis. migrasi 0015 belum jalan atau peran Pembaca) = status TTD tidak ditampilkan
  const { data: signs } = await s.from("ba_signatures").select("history_id,signed_at").in("history_id", rows.map((g) => g.id));
  const signed = new Map((signs ?? []).map((b: any) => [b.history_id, !!b.signed_at]));
  const base = `/circulation?tab=log&j=${jenis}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const at = parseAt(sp.at);
  const preview = isKind(sp.k) && at ? receiptHref(sp.k, at) : null;

  return (<>
    {preview && (
      <section className="card mb-4">
        <div className="flex justify-between items-center gap-2 mb-2"><h2 className="font-bold">Preview Berita Acara</h2>
          <div className="flex gap-2"><a className="btn-navy" href={preview} target="_blank">Buka / simpan PDF</a><Link className="btn-ghost" href={`${base}&page=${page}`}>Tutup</Link></div></div>
        <iframe title="Berita Acara" src={preview} className="w-full h-[70vh] bg-white border border-slate-200 rounded-xl" />
      </section>)}
    <div className="flex gap-2 mb-3">{(["out", "in"] as const).map((k) => (
      <Link key={k} href={`/circulation?tab=log&j=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`} aria-current={k === jenis ? "page" : undefined}
        className={`btn ${k === jenis ? "bg-brand-navy text-white" : "bg-white text-brand-navy border border-slate-200"}`}>
        {k === "out" ? "Serah Terima" : "Pengembalian"} ({found.filter((g) => g.kind === k).length})</Link>))}</div>
    <section className="card">
      <form action="/circulation" className="flex gap-2 mb-3"><input type="hidden" name="tab" value="log" /><input type="hidden" name="j" value={jenis} /><input name="q" defaultValue={sp.q ?? ""} placeholder="Cari nama karyawan / nomor / nama aset" className="input max-w-sm" /><button className="btn-ghost">Cari</button></form>
      {!rows.length ? <Empty>Belum ada riwayat.</Empty> : rows.map((g) => (
        <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-slate-100 text-sm">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><Pill tone={g.kind === "out" ? "amber" : "emerald"}>{g.kind === "out" ? "Serah terima" : "Pengembalian"}</Pill><span className="font-semibold">{g.name}</span>
              {signed.has(g.id) && <Pill tone={signed.get(g.id) ? "emerald" : "rose"}>{signed.get(g.id) ? "Sudah TTD" : "Belum TTD"}</Pill>}</div>
            <p className="text-xs text-brand-muted">{tglJam(g.at)} - {g.assets.join(", ")}</p>
          </div>
          <div className="flex gap-2"><Link className="btn-ghost" href={`${base}&page=${page}&k=${g.kind}&at=${encodeURIComponent(g.at)}`}>Preview</Link><a className="btn-ghost" href={receiptHref(g.kind, g.at)} target="_blank">PDF</a></div>
        </div>))}
      <Pager base={base} page={page} per={PER_PAGE} total={list.length} />
    </section>
  </>);
}
