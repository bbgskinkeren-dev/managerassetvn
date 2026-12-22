import Link from "next/link";
import { getCtx } from "@/lib/ctx";
import { PageHead } from "@/components/ui";

const MENU = [
  { href: "/master/types", title: "Tipe aset", desc: "Kategori aset, bisa bertingkat." },
  { href: "/master/locations", title: "Lokasi", desc: "Tempat aset berada, lengkap dengan barcode lokasi." },
  { href: "/master/groups", title: "Grup karyawan", desc: "Kelompok karyawan, bisa bertingkat." },
  { href: "/master/fields", title: "Field kustom", desc: "Kolom tambahan per tipe aset." },
  { href: "/master/agreements", title: "Perjanjian dan kontrak", desc: "Template perjanjian pemakaian dan kontrak servis." },
  { href: "/master/picklists", title: "Daftar pilihan", desc: "Status, kondisi, metode, jabatan, jenis servis." },
];

export default async function Master() {
  await getCtx();
  return (<>
    <PageHead title="Master data" sub="Pilih data yang ingin diatur." />
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {MENU.map((m) => (
        <Link key={m.href} href={m.href} className="card hover:shadow-md transition-shadow">
          <div className="font-extrabold">{m.title}</div>
          <p className="text-xs text-brand-muted mt-1">{m.desc}</p>
        </Link>))}
    </div>
  </>);
}
