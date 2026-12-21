import Dropdown from "@/components/Dropdown";
import { Zap, Search } from "lucide-react";
import { signOut, switchOrg, setTheme } from "@/app/actions";
import { ROLE_LABEL } from "@/lib/format";
import type { OrgRef } from "@/lib/ctx";
import type { Theme } from "@/lib/theme";
import NavTabs from "./NavTabs";
import ScanButton from "./ScanButton";
import ProfileMenu from "./ProfileMenu";
import ThemeSync from "./ThemeSync";

// Mode "system": skrip kecil menyalakan tema gelap SEBELUM cat pertama (tanpa kedip); ThemeSync menjaga sesudahnya.
const FIRST_PAINT = `(function(){var e=document.currentScript&&document.currentScript.parentElement;if(e&&window.matchMedia("(prefers-color-scheme: dark)").matches)e.classList.add("theme-dark")})()`;

export default function Shell({ org, orgs, email, theme, children }: { org: OrgRef; orgs: OrgRef[]; email: string; theme: Theme; children: React.ReactNode }) {
  return (
    <div id="theme-root" data-theme={theme} suppressHydrationWarning className={`min-h-screen p-2 sm:p-4 lg:p-6${theme === "dark" ? " theme-dark" : ""}`}>
      {theme === "system" && <script dangerouslySetInnerHTML={{ __html: FIRST_PAINT }} />}
      <ThemeSync mode={theme} />
      <div className="mx-auto w-full max-w-[1360px] bg-brand-shell rounded-shell p-4 sm:p-6 shadow-shell border border-white/60 min-h-[calc(100vh-3rem)]">
        <header className="flex flex-wrap lg:flex-nowrap items-center gap-3 mb-5">
          <div className="flex items-center gap-3">
            <a href="/" aria-label="Beranda" className="w-[46px] h-[46px] rounded-full bg-brand-navy flex items-center justify-center shadow-md hover:scale-105 active:scale-95 transition-transform">
              <Zap className="w-5 h-5 text-brand-lime fill-brand-lime" />
            </a>
            <div className="hidden xl:block w-[150px]">
              <div className="text-xs font-bold uppercase tracking-wider text-brand-muted">Manajemen Aset</div>
              <div className="text-sm font-extrabold leading-none truncate">{org.name}</div>
            </div>
          </div>

          <NavTabs role={org.role} />

          <div className="flex items-center gap-2 ml-auto">
            <form action="/search" role="search" className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400 pointer-events-none" />
              <input name="q" type="search" aria-label="Cari aset, personel, vendor" placeholder="Cari / scan..." className="h-[42px] w-32 sm:w-44 rounded-full bg-white border border-slate-200/70 pl-9 pr-3 text-xs font-semibold" />
            </form>
            <ScanButton mode="search" iconOnly label="Scan barcode" />
            {orgs.length > 1 && (
              <form action={switchOrg}>
                <Dropdown name="org_id" defaultValue={org.id} aria-label="Organisasi" className="h-[42px] rounded-full bg-white border border-slate-200/70 px-4 text-xs font-bold">
                  {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </Dropdown>
                <button className="btn-ghost ml-1">Ganti</button>
              </form>
            )}
            <ProfileMenu canPick={orgs.length > 1 || org.role === "admin"} email={email} role={ROLE_LABEL[org.role]} orgName={org.name} signOutAction={signOut} theme={theme} setThemeAction={setTheme} />
          </div>
        </header>
        <main className="animate-slideUp">{children}</main>
      </div>
    </div>
  );
}
