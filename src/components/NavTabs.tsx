"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Package, Users, Store, ArrowLeftRight, ClipboardCheck, FolderTree, Settings, Calculator, FileBarChart, Wrench } from "lucide-react";

const TABS = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/assets", label: "Aset", icon: Package },
  { href: "/personnel", label: "Karyawan", icon: Users },
  { href: "/vendors", label: "Vendor", icon: Store },
  { href: "/circulation", label: "Serah Terima", icon: ArrowLeftRight },
  { href: "/audit", label: "Audit", icon: ClipboardCheck },
  { href: "/depreciation", label: "Depresiasi", icon: Calculator },
  { href: "/service", label: "Servis", icon: Wrench },
  { href: "/reports", label: "Laporan", icon: FileBarChart },
  { href: "/master", label: "Master", icon: FolderTree },
  { href: "/settings", label: "Pengaturan", icon: Settings },
];

export default function NavTabs({ role }: { role: string }) {
  const path = usePathname();
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  return (
    <nav aria-label="Menu utama" className="shrink-0 max-w-full overflow-x-auto lg:overflow-visible flex items-center gap-1.5 bg-white p-1.5 rounded-full border border-slate-200/60 shadow-[0_0_18px_rgba(17,34,77,0.12)]">
      {TABS.filter((t) => !(t.href === "/settings" && role === "viewer")).map(({ href, label, icon: Icon }) => {
        const on = active(href);
        // Lebar slot aktif TETAP (bukan menurut panjang label): total lebar menu konstan, posisi menu tidak bergeser.
        return (
          <Link key={href} href={href} title={label} aria-label={label} aria-current={on ? "page" : undefined}
            className={`shrink-0 h-[42px] rounded-full overflow-hidden flex items-center justify-center gap-2 text-xs font-semibold whitespace-nowrap transition-[width,background-color,color,box-shadow] duration-300 ease-out motion-reduce:transition-none ${on ? "w-[128px] bg-brand-navy text-white shadow-[0_0_10px_rgba(17,34,77,0.38)]" : "w-[42px] bg-white text-brand-navy hover:bg-slate-100 hover:shadow-[0_0_12px_rgba(17,34,77,0.22)]"}`}>
            <Icon className={`w-4 h-4 shrink-0 ${on ? "text-brand-lime" : ""}`} />
            <span className={`truncate transition-opacity duration-300 motion-reduce:transition-none ${on ? "opacity-100 max-w-[78px]" : "opacity-0 w-0 max-w-0"}`}>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
