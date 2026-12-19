import { fmt, type Report } from "@/lib/reports";

/** Tabel laporan (server component). Dipakai pratinjau dan halaman cetak. */
export default function ReportTable({ r, limit, print }: { r: Report; limit?: number; print?: boolean }) {
  const rows = limit ? r.rows.slice(0, limit) : r.rows;
  const al = (a?: string) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left");
  const cell = print ? "px-2 py-1 border border-slate-400 align-top" : "td";
  const head = print ? "px-2 py-1 border border-slate-400 bg-slate-100 text-[10px] font-bold uppercase" : "th";
  if (r.rows.length === 0) return <div className="text-center text-sm text-brand-muted py-10">{r.empty}</div>;
  return (
    <div className={print ? "" : "overflow-x-auto"}>
      <table className={`w-full ${print ? "text-[10px] border-collapse" : "min-w-[640px]"}`}>
        <thead className={print ? "table-header-group" : ""}><tr>{r.cols.map((c, i) => <th key={i} className={`${head} ${al(c.align)}`}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className={print ? "break-inside-avoid" : "hover:bg-brand-shell/60"}>
              {row.map((v, j) => {
                const col = r.cols[j];
                return <td key={j} className={`${cell} ${al(col.align)} ${col.kind === "money" ? "tabular-nums" : ""}`}>
                  {col.kind === "check" ? <span aria-label="kotak centang" className="inline-block w-4 h-4 border-2 border-slate-700 rounded-sm align-middle" /> : fmt(col, v)}
                </td>;
              })}
            </tr>))}
          {r.totals && (
            <tr className="font-extrabold">{r.totals.map((v, j) => <td key={j} className={`${cell} ${al(r.cols[j].align)} ${print ? "bg-slate-100" : "bg-brand-shell"}`}>{fmt(r.cols[j], v)}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
