"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Package, Users, Store, ArrowLeftRight, ClipboardCheck, FolderTree, Settings, Calculator, FileBarChart, Wrench } from "lucide-react";

const TABS = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/assets", label: "Aset", icon: Package },
  { href: "/personnel", label: "Personel", icon: Users },
  { href: "/vendors", label: "Vendor", icon: Store },
  { href: "/circulation", label: "Check-out/in", icon: ArrowLeftRight },
  { href: "/audit", label: "Audit", icon: ClipboardCheck },
  { href: "/depreciation", label: "Depresiasi", icon: Calculator },
  { href: "/service", label: "Servis", icon: Wrench },
  { href: "/reports", label: "Laporan", icon: FileBarChart, Wrench },
  { href: "/master", label: "Master", icon: FolderTree },
  { href: "/settings", label: "Pengaturan", icon: Settings },
];

export default function NavTabs({ role }: { role: string }) {
  const path = usePathname();
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  return (
    <nav aria-label="Menu utama" className="flex items-center gap-1.5 bg-white/70 p-1.5 rounded-full border border-slate-200/60 shadow-sm backdrop-blur-md max-w-full overflow-x-auto">
      {TABS.filter((t) => !(t.href === "/settings" && role === "viewer")).map(({ href, label, icon: Icon }) => {
        const on = active(href);
        return (
          <Link key={href} href={href} title={label} aria-current={on ? "page" : undefined}
            className={`shrink-0 flex items-center justify-center h-[42px] rounded-full text-xs font-semibold transition-all duration-300 ${on ? "bg-brand-navy text-white shadow-md px-5 gap-2" : "w-[42px] bg-white text-brand-navy hover:bg-slate-100"}`}>
            <Icon className={`w-4 h-4 ${on ? "text-brand-lime" : ""}`} />
            {on && <span>{label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
