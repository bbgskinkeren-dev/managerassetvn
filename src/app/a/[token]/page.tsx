import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { tgl, tglJam, hariIni } from "@/lib/format";
import { Pill } from "@/components/ui";
import SignPad from "./SignPad";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Info aset", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Info = {
  org: string; number: string; name: string; type: string | null; location: string | null; brand: string | null; model: string | null;
  condition: string | null; status: string | null; disposed: boolean; in_use: boolean; holder?: { name: string; job: string | null; group: string | null; since: string | null; due: string | null } | null; next_service: string | null;
  services: { type: string | null; completed_on: string | null; due_on: string | null }[];
};

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex justify-between gap-4 py-2 border-b border-slate-100 text-sm"><span className="text-brand-muted">{k}</span><span className="font-semibold text-right">{v || "-"}</span></div>
);
const Shell = ({ children }: { children: React.ReactNode }) => <main className="min-h-screen p-4 flex justify-center items-start"><div className="w-full max-w-md space-y-4">{children}</div></main>;

export default async function PublicAsset({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = await createClient();
  const { data, error } = /^[0-9a-f]{32}$/.test(token) ? await s.rpc("public_asset", { p_token: token }) : { data: null, error: null };
  const a = data as Info | null;
  if (!a) return <Shell><div className="card text-center"><h1 className="font-extrabold">{error ? "Halaman sedang bermasalah" : "Aset tidak tersedia"}</h1><p className="text-sm text-brand-muted mt-1">{error ? "Coba muat ulang sebentar lagi." : "Link tidak berlaku atau halaman aset ini dinonaktifkan."}</p></div></Shell>;

  // anggota organisasi yang sudah login: RLS mengizinkan, tampilkan jalan pintas ke detail
  const { data: own } = await s.from("assets").select("id").eq("public_token", token).maybeSingle();
  const { data: log } = await s.rpc("public_history", { p_token: token });
  const history = (log ?? []) as { id: string; type: string; at: string; name: string; group: string | null; signed_at: string | null }[];
  const late = !a.disposed && !!a.next_service && a.next_service < hariIni();

  return (
    <Shell>
      <section className="card">
        <p className="text-xs font-bold text-brand-muted">{a.org}</p>
        <h1 className="text-2xl font-extrabold tracking-tight mt-1">{a.name}</h1>
        <div className="flex flex-wrap items-center gap-2 mt-2 mb-3">
          <span className="font-mono text-sm">{a.number}</span>
          {a.disposed ? <Pill tone="rose">Sudah dilepas</Pill> : a.in_use ? <Pill tone="amber">Sedang dipakai</Pill> : <Pill tone="emerald">Tersedia</Pill>}
          {late && <Pill tone="rose">Servis terlambat</Pill>}
        </div>
        <Row k="Tipe" v={a.type} /><Row k="Lokasi" v={a.location} /><Row k="Merek / model" v={[a.brand, a.model].filter(Boolean).join(" / ")} />
        <Row k="Status" v={a.status} /><Row k="Kondisi" v={a.condition} /><Row k="Servis berikutnya" v={tgl(a.next_service)} />
      </section>
      {a.holder && (
        <section className="card">
          <h2 className="font-bold mb-2">Pemakai</h2>
          <Row k="Nama" v={a.holder.name} /><Row k="Jabatan" v={a.holder.job} /><Row k="Bagian" v={a.holder.group} />
          <Row k="Dipakai sejak" v={tgl(a.holder.since)} />
          {a.holder.due && <Row k="Jatuh tempo" v={tgl(a.holder.due)} />}
        </section>)}
      <section className="card">
        <h2 className="font-bold mb-2">Riwayat serah terima</h2>
        {!history.length ? <p className="text-sm text-brand-muted">Belum ada riwayat.</p> : history.map((h) => (
          <div key={h.id} className="py-2 border-b border-slate-100 text-sm">
            <div className="flex justify-between gap-3"><span className="font-semibold">{h.type === "check_out" ? "Diserahkan ke" : "Dikembalikan oleh"} {h.name || "-"}</span><span className="text-brand-muted text-right">{tglJam(h.at)}</span></div>
            <p className="text-xs text-brand-muted">{h.group ? `${h.group} - ` : ""}{h.signed_at ? `Sudah TTD ${tglJam(h.signed_at)}` : "Belum TTD"}</p>
            {!h.signed_at && <SignPad token={token} history={h.id} />}
          </div>))}
      </section>
      <section className="card">
        <h2 className="font-bold mb-2">Servis</h2>
        {!a.services.length ? <p className="text-sm text-brand-muted">Belum ada catatan servis.</p> : a.services.map((x, i) => (
          <Row key={i} k={x.type ?? "Servis"} v={x.completed_on ? <>Selesai {tgl(x.completed_on)}</> : <>Dijadwalkan {tgl(x.due_on)}</>} />
        ))}
      </section>
      {own && <a href={`/assets/${own.id}`} className="btn-navy w-full">Buka di aplikasi</a>}
    </Shell>
  );
}
