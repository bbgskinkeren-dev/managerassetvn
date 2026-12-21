import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/ctx";
import { assetFromScan } from "@/lib/scan";
import { likeSafe } from "@/lib/format";
import { PageHead, Empty } from "@/components/ui";

const N = 10;

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const { supabase: s, org } = await getCtx();
  const q = likeSafe(assetFromScan(sp.q ?? ""));
  if (!q) return (<><PageHead title="Pencarian" sub="Cari aset, personel, dan vendor sekaligus." /><Empty>Ketik kata kunci di kolom cari di atas.</Empty></>);

  const [a, p, v] = await Promise.all([
    s.from("assets").select("id,asset_number,name,brand,model,serial_number", { count: "exact" }).eq("org_id", org.id).is("deleted_at", null)
      .or(`name.ilike.%${q}%,asset_number.ilike.%${q}%,serial_number.ilike.%${q}%,brand.ilike.%${q}%,model.ilike.%${q}%`).order("asset_number").limit(N),
    s.from("personnel").select("id,personnel_number,first_name,last_name,email", { count: "exact" }).eq("org_id", org.id).is("deleted_at", null)
      .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,personnel_number.ilike.%${q}%,email.ilike.%${q}%`).order("first_name").limit(N),
    s.from("vendors").select("id,vendor_number,name,contact_name", { count: "exact" }).eq("org_id", org.id).is("deleted_at", null)
      .or(`name.ilike.%${q}%,vendor_number.ilike.%${q}%,contact_name.ilike.%${q}%`).order("name").limit(N),
  ]);

  // pemindai barcode (keyboard wedge) mengetik nomor + Enter: kalau cocok persis satu, langsung buka
  const lc = q.toLowerCase();
  const hits = [
    ...(a.data ?? []).filter((x: any) => x.asset_number.toLowerCase() === lc).map((x: any) => `/assets/${x.id}`),
    ...(p.data ?? []).filter((x: any) => x.personnel_number.toLowerCase() === lc).map((x: any) => `/personnel/${x.id}`),
    ...(v.data ?? []).filter((x: any) => x.vendor_number.toLowerCase() === lc).map((x: any) => `/vendors/${x.id}`),
  ];
  if (hits.length === 1) redirect(hits[0]);

  const enc = encodeURIComponent(sp.q ?? "");
  const Group = ({ title, count, more, children }: { title: string; count: number | null; more: string; children: React.ReactNode }) => (
    <div className="card !p-4">
      <div className="flex items-center justify-between mb-2"><h2 className="font-extrabold">{title} <span className="text-xs text-brand-muted font-semibold">({count ?? 0})</span></h2>{(count ?? 0) > N && <Link href={more} className="text-xs font-bold hover:underline">Lihat semua</Link>}</div>
      {(count ?? 0) === 0 ? <p className="text-xs text-brand-muted">Tidak ada hasil.</p> : <ul className="divide-y divide-slate-100">{children}</ul>}
    </div>
  );
  return (
    <>
      <PageHead title="Pencarian" sub={`Hasil untuk "${sp.q}"`} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Group title="Aset" count={a.count} more={`/assets?q=${enc}`}>
          {(a.data ?? []).map((x: any) => <li key={x.id} className="py-2"><Link href={`/assets/${x.id}`} className="font-bold hover:underline">{x.name}</Link><div className="text-[11px] text-brand-muted"><span className="font-mono">{x.asset_number}</span> {[x.brand, x.model, x.serial_number].filter(Boolean).join(" · ")}</div></li>)}
        </Group>
        <Group title="Personel" count={p.count} more={`/personnel?q=${enc}`}>
          {(p.data ?? []).map((x: any) => <li key={x.id} className="py-2"><Link href={`/personnel/${x.id}`} className="font-bold hover:underline">{x.first_name} {x.last_name}</Link><div className="text-[11px] text-brand-muted"><span className="font-mono">{x.personnel_number}</span> {x.email}</div></li>)}
        </Group>
        <Group title="Vendor" count={v.count} more={`/vendors?q=${enc}`}>
          {(v.data ?? []).map((x: any) => <li key={x.id} className="py-2"><Link href={`/vendors/${x.id}`} className="font-bold hover:underline">{x.name}</Link><div className="text-[11px] text-brand-muted"><span className="font-mono">{x.vendor_number}</span> {x.contact_name}</div></li>)}
        </Group>
      </div>
    </>
  );
}
