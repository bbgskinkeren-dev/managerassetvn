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

export function Pager({ base, page, per, total }: { base: string; page: number; per: number; total: number }) {
  const pages = Math.max(1, Math.ceil(total / per));
  const href = (p: number) => `${base}${base.includes("?") ? "&" : "?"}page=${p}`;
  return (
    <div className="flex items-center justify-between pt-3 text-xs text-brand-muted">
      <span>{total} data - hal {page}/{pages}</span>
      <div className="flex gap-2">
        {page > 1 && <a className="btn-ghost h-8" href={href(page - 1)}>Sebelumnya</a>}
        {page < pages && <a className="btn-ghost h-8" href={href(page + 1)}>Berikutnya</a>}
      </div>
    </div>
  );
}
