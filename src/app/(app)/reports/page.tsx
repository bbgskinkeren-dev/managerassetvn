import Link from "next/link";
import { getCtx } from "@/lib/ctx";
import { KINDS } from "@/lib/reports";
import { PageHead } from "@/components/ui";

export default async function Reports() {
  await getCtx();
  return (<>
    <PageHead title="Laporan" sub="Pilih laporan, atur saringan, lalu cetak, simpan sebagai PDF, atau ekspor CSV." />
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {KINDS.map((k) => (
        <Link key={k.id} href={`/reports/${k.id}`} className="card hover:shadow-md transition-shadow">
          <div className="font-extrabold">{k.title}</div>
          <p className="text-xs text-brand-muted mt-1">{k.desc}</p>
        </Link>))}
    </div>
  </>);
}
