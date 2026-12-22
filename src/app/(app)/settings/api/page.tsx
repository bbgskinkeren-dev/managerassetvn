import { redirect } from "next/navigation";
import { getCtx } from "@/lib/ctx";
import { tglJam } from "@/lib/format";
import { adminConfigured } from "@/lib/supabase/admin";
import { EVENT_LABEL, isEvent } from "@/lib/webhook";
import { PageHead, Flash, Pill, Empty } from "@/components/ui";
import { CreateKeyForm, CreateEndpointForm } from "@/components/ApiForms";
import { revokeApiKey, setEndpointEnabled, deleteEndpoint, testEndpoint, runQueueNow, retryDelivery } from "./actions";

const TONE: Record<string, "slate" | "amber" | "emerald" | "rose"> = { pending: "amber", sending: "amber", sent: "emerald", dead: "rose" };
const ST: Record<string, string> = { pending: "menunggu", sending: "dikirim", sent: "terkirim", dead: "gagal" };

export default async function ApiSettings({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams; const { supabase: s, org, can } = await getCtx();
  if (!can.admin) redirect("/settings");
  const count = (st: string) => s.from("webhook_deliveries").select("id", { count: "exact", head: true }).eq("org_id", org.id).eq("status", st);
  const [{ data: keys }, { data: eps }, { data: dels }, cp, cs, cd] = await Promise.all([
    s.from("api_keys").select("id,name,key_prefix,created_at,last_used_at,expires_at,revoked_at").eq("org_id", org.id).order("created_at", { ascending: false }),
    s.from("webhook_endpoints").select("id,url,description,events,enabled,consecutive_failures,disabled_reason,created_at").eq("org_id", org.id).order("created_at"),
    s.from("webhook_deliveries").select("id,endpoint_id,event_type,status,attempts,last_status,last_error,created_at").eq("org_id", org.id).order("created_at", { ascending: false }).limit(20),
    count("pending"), count("sent"), count("dead"),
  ]);
  const epName = new Map((eps ?? []).map((e: any) => [e.id, e.description || e.url.replace(/^https:\/\//, "")]));
  const now = Date.now();
  const ready = { service: adminConfigured(), cron: !!process.env.CRON_SECRET };
  return (<>
    <PageHead title="API dan webhook" sub={org.name} /><Flash sp={sp} />
    <div className="grid lg:grid-cols-2 gap-5">
      <section className="card space-y-3"><h2 className="font-bold">Kunci API (baca saja)</h2>
        <p className="text-xs text-brand-muted">Satu kunci membaca SEMUA data organisasi ini (aset, karyawan, vendor, harga). Berikan hanya ke sistem tepercaya, simpan di server mereka, cabut bila bocor. Dokumentasi: docs/API.md.</p>
        {(keys ?? []).length === 0 ? <Empty>Belum ada kunci.</Empty> : (
          <ul className="space-y-2">{keys!.map((k: any) => { const exp = k.expires_at && new Date(k.expires_at).getTime() <= now; const off = !!k.revoked_at || exp; return (
            <li key={k.id} className="bg-brand-shell rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm"><b>{k.name}</b> <span className="font-mono text-xs">{k.key_prefix}...</span>{" "}
                {k.revoked_at ? <Pill tone="rose">dicabut</Pill> : exp ? <Pill tone="amber">kedaluwarsa</Pill> : <Pill tone="emerald">aktif</Pill>}
                <div className="text-xs text-brand-muted">Dibuat {tglJam(k.created_at)} | terakhir dipakai {tglJam(k.last_used_at)}{k.expires_at && !off ? ` | berakhir ${tglJam(k.expires_at)}` : ""}</div></div>
              {!off && <form action={revokeApiKey.bind(null, k.id)}><button className="btn-danger h-8">Cabut</button></form>}
            </li>); })}</ul>)}
        <CreateKeyForm />
        <div className="text-xs text-brand-muted border-t border-slate-100 pt-2">Pakai: <span className="font-mono">curl -H &quot;Authorization: Bearer amk_...&quot; https://&lt;domain&gt;/api/v1/assets</span></div>
      </section>

      <section className="card space-y-3"><h2 className="font-bold">Endpoint webhook</h2>
        <p className="text-xs text-brand-muted">Server kami mengirim POST JSON bertanda tangan HMAC ke URL Anda saat peristiwa terjadi. Minimal satu kali kirim (bisa ganda; pakai <span className="font-mono">id</span> peristiwa untuk dedup). Maks 10 endpoint.</p>
        {(eps ?? []).length === 0 ? <Empty>Belum ada endpoint.</Empty> : (
          <ul className="space-y-2">{eps!.map((e: any) => (
            <li key={e.id} className="bg-brand-shell rounded-2xl px-3 py-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm min-w-0"><b className="break-all">{e.description || e.url}</b> {e.enabled ? <Pill tone="emerald">aktif</Pill> : <Pill tone="rose">mati</Pill>}
                  {e.description && <div className="text-xs font-mono break-all text-brand-muted">{e.url}</div>}</div>
                <div className="flex flex-wrap gap-1.5">
                  <form action={testEndpoint.bind(null, e.id)}><button className="btn-ghost h-8">Kirim uji</button></form>
                  <form action={setEndpointEnabled.bind(null, e.id, !e.enabled)}><button className="btn-ghost h-8">{e.enabled ? "Matikan" : "Aktifkan"}</button></form>
                  <form action={deleteEndpoint.bind(null, e.id)}><button className="btn-danger h-8">Hapus</button></form>
                </div></div>
              <div className="flex flex-wrap gap-1">{(e.events as string[]).map((x) => <Pill key={x} tone="sky">{isEvent(x) ? EVENT_LABEL[x] : x}</Pill>)}</div>
              {e.disabled_reason && <p className="text-xs text-rose-600">{e.disabled_reason}</p>}
              {e.enabled && e.consecutive_failures > 0 && <p className="text-xs text-amber-700">{e.consecutive_failures} pengiriman gagal berturut-turut.</p>}
            </li>))}</ul>)}
        <CreateEndpointForm />
      </section>
    </div>

    <section className="card space-y-3 mt-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Antrean pengiriman</h2>
      <div className="flex items-center gap-2 text-xs"><Pill tone="amber">menunggu {cp.count ?? 0}</Pill><Pill tone="emerald">terkirim {cs.count ?? 0}</Pill><Pill tone="rose">gagal {cd.count ?? 0}</Pill>
        <form action={runQueueNow}><button className="btn-ghost h-8" disabled={!ready.service}>Jalankan antrean sekarang</button></form></div></div>
      <ul className="text-sm flex flex-wrap gap-x-5 gap-y-1"><li>Kunci server (SUPABASE_SERVICE_ROLE_KEY): <Pill tone={ready.service ? "emerald" : "rose"}>{ready.service ? "siap" : "belum"}</Pill></li><li>Cron (CRON_SECRET): <Pill tone={ready.cron ? "emerald" : "rose"}>{ready.cron ? "siap" : "belum"}</Pill></li></ul>
      <p className="text-xs text-brand-muted">Cron otomatis (vercel.json) jalan sekali sehari di paket Hobby. Untuk pengiriman cepat: paket Pro dengan jadwal tiap menit, atau pemanggil luar ke /api/cron/webhooks, atau tombol di atas. Percobaan ulang: 1, 5, 30 menit, 2 dan 12 jam, lalu gagal permanen. Endpoint dimatikan otomatis setelah 10 kegagalan permanen berturut-turut.</p>
      {(dels ?? []).length === 0 ? <Empty>Belum ada pengiriman.</Empty> : (
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-brand-muted"><th className="py-1 pr-3">Waktu</th><th className="pr-3">Peristiwa</th><th className="pr-3">Endpoint</th><th className="pr-3">Status</th><th className="pr-3">Detail</th><th /></tr></thead>
          <tbody>{dels!.map((d: any) => (
            <tr key={d.id} className="border-t border-slate-100 align-top"><td className="py-1.5 pr-3 whitespace-nowrap">{tglJam(d.created_at)}</td><td className="pr-3 font-mono text-xs">{d.event_type}</td><td className="pr-3 break-all max-w-[220px]">{epName.get(d.endpoint_id) ?? "-"}</td>
              <td className="pr-3"><Pill tone={TONE[d.status] ?? "slate"}>{ST[d.status] ?? d.status}</Pill> <span className="text-xs text-brand-muted">x{d.attempts}</span></td>
              <td className="pr-3 text-xs">{d.last_status ? `HTTP ${d.last_status} ` : ""}{d.last_error ?? ""}</td>
              <td>{d.status === "dead" && <form action={retryDelivery.bind(null, d.id)}><button className="btn-ghost h-7 text-xs">Kirim ulang</button></form>}</td></tr>))}</tbody></table></div>)}
    </section></>);
}
