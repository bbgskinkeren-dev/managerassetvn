import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { getCtx, lookup } from "@/lib/ctx";
import { rupiah, tgl, tglJam, hariIni, ENTRY_LABEL } from "@/lib/format";
import { expiryState, serviceLabel } from "@/lib/agreements";
import { receiptHref } from "@/lib/receipt";
import { loadCustom } from "@/lib/customLoad";
import { applicable, display } from "@/lib/customFields";
import { PageHead, Flash, Pill, Empty } from "@/components/ui";
import Attachments from "@/components/Attachments";
import ServicePanel from "@/components/ServicePanel";
import { methodLabel, partyLabel, gainLoss } from "@/lib/disposal";
import { deleteAsset } from "../actions";
import { newPublicLink, setPublicPage } from "../publicPage";
import { reinstateAsset } from "../disposal";

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (<div className="flex justify-between gap-4 py-1.5 border-b border-slate-100 text-sm"><span className="text-brand-muted">{k}</span><span className="font-semibold text-right">{v ?? "-"}</span></div>);

export default async function AssetDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; ok?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase: s, org, can } = await getCtx();
  const { data: a } = await s.from("assets").select("*").eq("org_id", org.id).eq("id", id).is("deleted_at", null).maybeSingle();
  if (!a) notFound();
  const cu = await loadCustom(s, org.id); const custom = applicable(cu.fields, a.asset_type_id, cu.types);
  const { data: hist } = await s.from("asset_history").select("*").eq("org_id", org.id).eq("asset_id", id).order("created_at", { ascending: false }).limit(50);
  const [ty, lo, pv, ve, pe] = await Promise.all([
    lookup(s, "asset_types", [a.asset_type_id]), lookup(s, "locations", [a.location_id]),
    lookup(s, "picklist_values", [a.status_id, a.condition_id, a.depreciation_method_id], "id,display_text"),
    lookup(s, "vendors", [a.vendor_id]), lookup(s, "personnel", [a.custodian_id, ...(hist ?? []).map((h: any) => h.personnel_id)], "id,first_name,last_name"),
  ]);
  const [{ data: la }, { data: sa }] = await Promise.all([
    a.loan_agreement_id ? s.from("loan_agreements").select("name,body").eq("org_id", org.id).eq("id", a.loan_agreement_id).maybeSingle() : Promise.resolve({ data: null as any }),
    a.service_agreement_id ? s.from("service_agreements").select("agreement_number,description,vendor_id,expires_on").eq("org_id", org.id).eq("id", a.service_agreement_id).maybeSingle() : Promise.resolve({ data: null as any }),
  ]);
  const { data: dp } = a.disposed_on ? await s.from("asset_disposals").select("*").eq("org_id", org.id).eq("asset_id", id).maybeSingle() : { data: null as any };
  const gl = dp ? gainLoss(dp.sale_price, dp.disposal_cost, dp.book_value) : null;
  const sv = sa?.vendor_id ? await lookup(s, "vendors", [sa.vendor_id]) : new Map<string, any>();
  const ex = expiryState(sa?.expires_on, hariIni());
  const who = (pid: string | null) => { const p = pid ? pe.get(pid) : null; return p ? `${p.first_name} ${p.last_name ?? ""}` : null; };

  return (
    <>
      <PageHead title={a.name} sub={a.asset_number} action={
        <div className="flex gap-2">
          <Link className="btn-ghost" href={`/labels?nomor=${encodeURIComponent(a.asset_number)}`}>Cetak label</Link>
          {can.circulate && !a.disposed_on && (a.is_checked_out
            ? <Link className="btn-lime" href={`/circulation?tab=in&nomor=${encodeURIComponent(a.asset_number)}`}>Check-in</Link>
            : <Link className="btn-lime" href={`/circulation?tab=out&nomor=${encodeURIComponent(a.asset_number)}`}>Check-out</Link>)}
          {can.write && !a.disposed_on && <Link className="btn-ghost" href={`/assets/${id}/edit`}><Pencil className="w-3.5 h-3.5" />Ubah</Link>}
          {can.write && !a.disposed_on && !a.is_checked_out && <Link className="btn-ghost" href={`/assets/${id}/dispose`}>Lepas aset</Link>}
          {can.write && <form action={deleteAsset.bind(null, id)}><button className="btn-danger"><Trash2 className="w-3.5 h-3.5" />Hapus</button></form>}
        </div>} />
      <Flash sp={sp} />
      {a.disposed_on && (
        <section className="card mb-5 border-rose-200 bg-rose-50/60">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><div className="flex items-center gap-2"><Pill tone="rose">Dilepas</Pill><span className="font-bold">{dp ? methodLabel(dp.method) : "Dilepas"} pada {tgl(a.disposed_on)}</span></div>
              {dp?.reason && <p className="text-sm mt-1">{dp.reason}</p>}
              {dp?.notes && <p className="text-sm text-brand-muted mt-1 whitespace-pre-wrap">{dp.notes}</p>}</div>
            {can.write && <form action={reinstateAsset.bind(null, id)} className="flex items-center gap-2"><input name="comment" maxLength={500} placeholder="Alasan membatalkan (opsional)" className="input !w-56" /><button className="btn-ghost">Batalkan pelepasan</button></form>}
          </div>
          {dp && <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-x-6 mt-3">
            <Row k={partyLabel(dp.method)} v={dp.counterparty} /><Row k="Nilai buku saat lepas" v={dp.book_value == null ? null : rupiah(dp.book_value)} />
            <Row k="Harga jual" v={dp.sale_price == null ? null : rupiah(dp.sale_price)} /><Row k="Biaya" v={dp.disposal_cost == null ? null : rupiah(dp.disposal_cost)} />
            <Row k="Untung / rugi" v={gl == null ? null : <span className={gl < 0 ? "text-rose-700" : "text-emerald-700"}>{rupiah(gl)}</span>} /></div>}
        </section>)}
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="card lg:col-span-4"><h2 className="font-bold mb-2">Data</h2>
          <Row k="Tipe" v={ty.get(a.asset_type_id)?.name} /><Row k="Lokasi" v={lo.get(a.location_id)?.name} /><Row k="Pabrikan" v={a.manufacturer} /><Row k="Merek / model" v={[a.brand, a.model].filter(Boolean).join(" / ") || null} />
          <Row k="No. seri" v={a.serial_number} /><Row k="Status" v={pv.get(a.status_id)?.display_text} /><Row k="Kondisi" v={pv.get(a.condition_id)?.display_text} />
          <Row k="Audit terakhir" v={tgl(a.audited_on)} /><Row k="Ikut audit" v={a.include_in_audit ? "Ya" : "Tidak"} /><Row k="Servis berikutnya" v={tgl(a.next_service_due_on)} />
          <Row k="Dipinjam" v={a.is_checked_out ? <><Pill tone="amber">{who(a.custodian_id)}</Pill> s.d. {tgl(a.due_date)}</> : <Pill tone="emerald">Tersedia</Pill>} />
          {la && <div className="py-1.5 border-b border-slate-100 text-sm"><div className="flex justify-between gap-4"><span className="text-brand-muted">Perjanjian pinjam</span><span className="font-semibold text-right">{la.name}</span></div>{la.body && <details className="mt-1"><summary className="cursor-pointer text-xs text-brand-muted">Lihat teks</summary><p className="text-xs mt-1 whitespace-pre-wrap">{la.body}</p></details>}</div>}
          {sa && <Row k="Kontrak servis" v={<>{serviceLabel(sa)}{sa.vendor_id && sv.get(sa.vendor_id) ? ` (${sv.get(sa.vendor_id).name})` : ""} {sa.expires_on && <Pill tone={ex === "expired" ? "rose" : ex === "soon" ? "amber" : "emerald"}>{ex === "expired" ? "berakhir" : "s.d."} {tgl(sa.expires_on)}</Pill>}</>} />}
          {a.notes && <p className="text-sm mt-3 whitespace-pre-wrap">{a.notes}</p>}
        </section>
        <section className="card lg:col-span-3"><h2 className="font-bold mb-2">Keuangan</h2>
          <Row k="Vendor" v={ve.get(a.vendor_id)?.name} /><Row k="Kode akun" v={a.account_code} /><Row k="No. PO" v={a.po_number} />
          <Row k="Harga beli" v={rupiah(a.purchase_price)} /><Row k="Nilai pasar" v={rupiah(a.market_value)} /><Row k="Nilai sisa" v={rupiah(a.scrap_value)} />
          <Row k="Tgl beli" v={tgl(a.purchased_on)} /><Row k="Mulai pakai" v={tgl(a.in_service_on)} /><Row k="Garansi s.d." v={tgl(a.warranty_ends_on)} />
          <Row k="Masa manfaat" v={a.recovery_period_years ? `${a.recovery_period_years} th` : null} /><Row k="Metode" v={pv.get(a.depreciation_method_id)?.display_text} />
        </section>
        <section className="card lg:col-span-5"><h2 className="font-bold mb-2">Riwayat</h2>
          {(hist ?? []).length === 0 ? <Empty>Belum ada riwayat.</Empty> : (
            <ul className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {hist!.map((h: any) => (
                <li key={h.id} className="p-3 bg-brand-shell rounded-2xl border border-slate-200/50">
                  <div className="flex justify-between"><Pill tone="sky">{ENTRY_LABEL[h.entry_type] ?? h.entry_type}</Pill><span className="text-[10px] text-brand-muted">{tglJam(h.created_at)}{(h.entry_type === "check_out" || h.entry_type === "check_in") && <> - <a href={receiptHref(h.entry_type === "check_out" ? "out" : "in", h.created_at)} target="_blank" className="underline">Struk</a></>}</span></div>
                  <div className="text-sm mt-1">{h.description ?? [h.field_name, h.old_value && `${h.old_value} ->`, h.new_value].filter(Boolean).join(" ")}</div>
                  <div className="text-[11px] text-brand-muted">{[who(h.personnel_id), h.actor_name, h.comments].filter(Boolean).join(" - ")}</div>
                </li>
              ))}
            </ul>)}
        </section>
      </div>
      {a.public_token && (<section className="card mt-5"><div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-bold">Halaman publik (scan QR)</h2>
          <p className="text-xs text-brand-muted mt-0.5">{a.public_page ? "Aktif: siapa pun yang scan QR atau punya link bisa melihat data ringkas dan jadwal servis." : "Nonaktif: link QR aset ini tidak menampilkan apa pun."}</p></div>
        <div className="flex flex-wrap gap-2">
          {a.public_page && <a className="btn-ghost" href={`/a/${a.public_token}`} target="_blank">Buka halaman</a>}
          {can.write && <form action={setPublicPage.bind(null, id, !a.public_page)}><button className="btn-ghost">{a.public_page ? "Nonaktifkan" : "Aktifkan"}</button></form>}
          {can.write && <form action={newPublicLink.bind(null, id)}><button className="btn-danger" title="Label QR lama tidak bisa membuka halaman lagi">Ganti link (label lama mati)</button></form>}
        </div></div></section>)}
      {custom.length > 0 && (<section className="card mt-5"><h2 className="font-bold mb-2">Data kustom</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6">{custom.map((f) => <Row key={f.id} k={f.label} v={display(f, a.custom?.[f.id])} />)}</div></section>)}
      <div className="mt-5"><ServicePanel supabase={s} orgId={org.id} assetId={id} canWrite={can.write && !a.disposed_on} nextDue={a.next_service_due_on} /></div>
      <div className="mt-5"><Attachments supabase={s} orgId={org.id} type="asset" recordId={id} back={`/assets/${id}`} canWrite={can.write} /></div>
    </>
  );
}
