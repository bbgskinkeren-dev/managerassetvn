import { Zap, LogOut, Search } from "lucide-react";
import { signOut, switchOrg } from "@/app/actions";
import { ROLE_LABEL } from "@/lib/format";
import type { OrgRef } from "@/lib/ctx";
import NavTabs from "./NavTabs";
import ScanButton from "./ScanButton";

export default function Shell({ org, orgs, email, children }: { org: OrgRef; orgs: OrgRef[]; email: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen p-2 sm:p-4 lg:p-6">
      <div className="mx-auto w-full max-w-[1360px] bg-brand-shell rounded-shell p-4 sm:p-6 shadow-shell border border-white/60 min-h-[calc(100vh-3rem)]">
        <header className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <a href="/" aria-label="Beranda" className="w-[46px] h-[46px] rounded-full bg-brand-navy flex items-center justify-center shadow-md hover:scale-105 active:scale-95 transition-transform">
              <Zap className="w-5 h-5 text-brand-lime fill-brand-lime" />
            </a>
            <div className="hidden xl:block">
              <div className="text-xs font-bold uppercase tracking-wider text-brand-muted">Manajemen Aset</div>
              <div className="text-sm font-extrabold leading-none">{org.name}</div>
            </div>
          </div>

          <NavTabs role={org.role} />

          <div className="flex items-center gap-2">
            <form action="/search" role="search" className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400 pointer-events-none" />
              <input name="q" type="search" aria-label="Cari aset, personel, vendor" placeholder="Cari / scan..." className="h-[42px] w-32 sm:w-44 focus:w-56 transition-all rounded-full bg-white border border-slate-200/70 pl-9 pr-3 text-xs font-semibold" />
            </form>
            <ScanButton mode="search" iconOnly label="Scan barcode" />
            {orgs.length > 1 && (
              <form action={switchOrg}>
                <select name="org_id" defaultValue={org.id} aria-label="Organisasi" className="h-[42px] rounded-full bg-white border border-slate-200/70 px-4 text-xs font-bold">
                  {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
                <button className="btn-ghost ml-1">Ganti</button>
              </form>
            )}
            <div className="flex items-center gap-3 bg-brand-navy text-white py-1 px-1.5 pr-4 rounded-full shadow-md">
              <div className="w-8 h-8 rounded-full bg-brand-lime text-brand-navy font-extrabold text-sm flex items-center justify-center border-2 border-brand-lime">{email[0]?.toUpperCase()}</div>
              <div className="hidden md:block text-left">
                <div className="text-xs font-bold leading-tight max-w-[140px] truncate">{email}</div>
                <div className="text-[10px] text-slate-300">{ROLE_LABEL[org.role]}</div>
              </div>
            </div>
            <form action={signOut}>
              <button aria-label="Keluar" title="Keluar" className="w-[42px] h-[42px] rounded-full bg-white border border-slate-200/70 flex items-center justify-center hover:bg-slate-100"><LogOut className="w-4 h-4" /></button>
            </form>
          </div>
        </header>
        <main className="animate-slideUp">{children}</main>
      </div>
    </div>
  );
}
