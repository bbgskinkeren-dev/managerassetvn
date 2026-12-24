import Dropdown from "@/components/Dropdown";
import type { ReactNode } from "react";

export function Flash({ sp }: { sp: { err?: string; ok?: string } }) {
  if (!sp.err && !sp.ok) return null;
  const bad = !!sp.err;
  return (
    <div role={bad ? "alert" : "status"} className={`rounded-2xl px-4 py-3 text-sm font-semibold mb-4 border ${bad ? "bg-rose-50 text-rose-800 border-rose-200" : "bg-emerald-50 text-emerald-800 border-emerald-200"}`}>
      {sp.err ?? sp.ok}
    </div>
  );
}

export function PageHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {sub && <p className="text-xs text-brand-muted mt-0.5">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-brand-muted mt-1">{hint}</span>}
    </label>
  );
}

export function Select({ name, options, value, empty = "-", required }: { name: string; options: { id: string; label: string }[]; value?: string | null; empty?: string; required?: boolean }) {
  return (
    <Dropdown name={name} defaultValue={value ?? ""} required={required} className="input">
      <option value="">{empty}</option>
      {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </Dropdown>
  );
}

export function Pill({ tone = "slate", children }: { tone?: "slate" | "lime" | "amber" | "rose" | "sky" | "emerald"; children: ReactNode }) {
  const t = { slate: "bg-slate-100 text-slate-700", lime: "bg-brand-lime text-brand-navy", amber: "bg-amber-100 text-amber-800", rose: "bg-rose-100 text-rose-800", sky: "bg-sky-100 text-sky-800", emerald: "bg-emerald-100 text-emerald-800" }[tone];
  return <span className={`pill ${t}`}>{children}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="text-center text-sm text-brand-muted py-10">{children}</div>;
}

export function Stat({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className="bg-brand-shell rounded-2xl p-4">
      <div className={`text-3xl font-extrabold ${tone ?? ""}`}>{value}</div>
      <div className="text-[11px] font-semibold text-brand-muted mt-0.5">{label}</div>
    </div>
  );
}

/** Nomor halaman yang ditampilkan: pertama, terakhir, sekitar halaman aktif; 0 = elipsis. */
function pageList(page: number, pages: number) {
  const keep = [...new Set([1, pages, page - 1, page, page + 1])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return keep.flatMap((n, i) => (i && n - keep[i - 1] > 1 ? (n - keep[i - 1] === 2 ? [n - 1, n] : [0, n]) : [n]));
}

export const PER_PAGE = 25;
export const pageOf = (v: string | undefined, total: number, per = PER_PAGE) =>
  Math.min(Math.max(1, Math.floor(Number(v)) || 1), Math.max(1, Math.ceil(total / per)));

export function Pager({ base, page, per, total }: { base: string; page: number; per: number; total: number }) {
  const pages = Math.max(1, Math.ceil(total / per));
  const href = (p: number) => `${base}${base.includes("?") ? "&" : "?"}page=${p}`;
  const btn = "btn-ghost h-8 min-w-8 justify-center px-2";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs text-brand-muted">
      <span>{total} data - hal {page}/{pages}</span>
      <nav aria-label="Halaman" className="flex flex-wrap items-center gap-1">
        {page > 1 && <a className={btn} href={href(page - 1)} aria-label="Sebelumnya">&lsaquo;</a>}
        {pageList(page, pages).map((n, i) => n === 0 ? <span key={`e${i}`} className="px-1">&hellip;</span>
          : n === page ? <span key={n} aria-current="page" className="grid place-items-center h-8 min-w-8 px-2 rounded-full bg-brand-navy text-white font-bold">{n}</span>
          : <a key={n} className={btn} href={href(n)}>{n}</a>)}
        {page < pages && <a className={btn} href={href(page + 1)} aria-label="Berikutnya">&rsaquo;</a>}
      </nav>
    </div>
  );
}
