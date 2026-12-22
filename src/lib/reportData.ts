import { fetchAll } from "./refs";
import { hariIni, tambahHari } from "./format";
import { buildAssets, buildLoans, buildWarranty, buildAuditChecklist, buildHistory, buildMoves, buildFinance, buildService, buildDisposals, subtree, MAX_ROWS, KINDS, type Kind, type Params, type Report, type Names } from "./reports";

const name = (m: Map<string, any>, f = "name") => (id: string | null) => (id ? (m.get(id)?.[f] ?? null) : null);

/** Ambil data sesuai jenis laporan (RLS membatasi ke org aktif) lalu bangun tabel. */
export async function loadReport(s: any, org: { id: string; name: string }, kind: Kind, p: Params): Promise<Report> {
  const today = hariIni();
  const table = async (t: string, cols: string, soft = false) => new Map((await fetchAll((a, b) => { let q = s.from(t).select(cols).eq("org_id", org.id); if (soft) q = q.is("deleted_at", null); return q.range(a, b); })).map((r: any) => [r.id, r]));
  const [types, locs, vendors, people, picks, setRes] = await Promise.all([
    table("asset_types", "id,name,parent_id"), table("locations", "id,name,parent_id"), table("vendors", "id,name"),
    table("personnel", "id,first_name,last_name"), table("picklist_values", "id,display_text,code"),
    s.from("org_settings").select("fiscal_year_end_month").eq("org_id", org.id).maybeSingle(),
  ]);
  const n: Names = {
    type: name(types), loc: name(locs), vendor: name(vendors), status: name(picks, "display_text"), cond: name(picks, "display_text"),
    methodCode: name(picks, "code"),
    person: (id) => { const x = id ? people.get(id) : null; return x ? `${x.first_name} ${x.last_name ?? ""}`.trim() : null; },
  };
  const filters: string[] = [];
  let typeIds: string[] | null = null, locIds: string[] | null = null;
  if (p.type && types.has(p.type)) { typeIds = subtree([...types.values()], p.type); filters.push(`Tipe: ${n.type(p.type)}`); }
  if (p.loc && locs.has(p.loc)) { locIds = subtree([...locs.values()], p.loc); filters.push(`Lokasi: ${n.loc(p.loc)}`); }
  const c = { n, today, orgName: org.name, filter: filters.join(", ") || undefined };

  const assets = (extra?: (q: any) => any) => fetchAll((a, b) => {
    let q = s.from("assets").select("*").eq("org_id", org.id).is("deleted_at", null).is("disposed_on", null);
    if (typeIds) q = q.in("asset_type_id", typeIds); if (locIds) q = q.in("location_id", locIds);
    if (extra) q = extra(q);
    return q.order("asset_number").range(a, b);
  }, MAX_ROWS);

  const assetsByIds = async (ids: string[]) => {
    const m = new Map<string, any>();
    for (let i = 0; i < ids.length; i += 100) {
      const { data } = await s.from("assets").select("id,asset_number,name,asset_type_id,location_id,disposed_on,deleted_at").eq("org_id", org.id).in("id", ids.slice(i, i + 100));
      (data ?? []).forEach((a: any) => m.set(a.id, a));
    }
    return m;
  };
  const inScope = (a: any) => (!typeIds || typeIds.includes(a.asset_type_id)) && (!locIds || locIds.includes(a.location_id));

  switch (kind) {
    case "service_done": case "service_planned": case "service_overdue": {
      const rows = await fetchAll((a, b) => {
        let q = s.from("service_entries").select("*").eq("org_id", org.id);
        if (kind === "service_done") q = q.gte("completed_on", p.from).lte("completed_on", p.to).order("completed_on", { ascending: false });
        else { q = q.is("completed_on", null).not("due_on", "is", null); q = kind === "service_overdue" ? q.lt("due_on", today) : q.gte("due_on", today); q = q.order("due_on"); }
        return q.range(a, b);
      }, MAX_ROWS);
      const amap = await assetsByIds([...new Set(rows.map((r: any) => r.asset_id))] as string[]);
      for (const [id, a] of amap) if (!inScope(a) || a.disposed_on) amap.delete(id);
      return buildService(rows, amap, c, kind === "service_done" ? "done" : kind === "service_planned" ? "planned" : "overdue", p.from, p.to);
    }
    case "disposals": {
      const rows = await fetchAll((a, b) => s.from("asset_disposals").select("*").eq("org_id", org.id).gte("disposed_on", p.from).lte("disposed_on", p.to).order("disposed_on", { ascending: false }).range(a, b), MAX_ROWS);
      const amap = await assetsByIds([...new Set(rows.map((r: any) => r.asset_id))] as string[]);
      for (const [id, a] of amap) if (!inScope(a) || a.deleted_at) amap.delete(id);
      return buildDisposals(rows, amap, c, p.from, p.to);
    }
    case "assets": return buildAssets(await assets(), c);
    case "loaned": return buildLoans(await assets((q) => q.eq("is_checked_out", true)), c, false);
    case "overdue": return buildLoans(await assets((q) => q.eq("is_checked_out", true).lt("due_date", today)), c, true);
    case "warranty": return buildWarranty(await assets((q) => q.not("warranty_ends_on", "is", null).lte("warranty_ends_on", tambahHari(today, p.days))), c, p.days, p.expired);
    case "audit": return buildAuditChecklist(await assets((q) => q.eq("include_in_audit", true)), c, p.late);
    case "finance": return buildFinance(await assets(), c, setRes.data?.fiscal_year_end_month ?? 12);
    case "history": case "handover": case "return": {
      // batas waktu WIB (+07:00): dari awal hari `from` sampai akhir hari `to`
      const hist = await fetchAll((a, b) => {
        let q = s.from("asset_history").select("*").eq("org_id", org.id).gte("created_at", `${p.from}T00:00:00+07:00`).lt("created_at", `${tambahHari(p.to, 1)}T00:00:00+07:00`);
        const entry = kind === "handover" ? "check_out" : kind === "return" ? "check_in" : p.entry;
        if (entry) q = q.eq("entry_type", entry);
        return q.order("created_at", { ascending: false }).range(a, b);
      }, MAX_ROWS);
      const amap = await assetsByIds([...new Set(hist.map((h: any) => h.asset_id))] as string[]);
      const keep = hist.filter((h: any) => { const a = amap.get(h.asset_id); return !a || inScope(a); });
      return kind === "history" ? buildHistory(keep, amap, c, p.from, p.to) : buildMoves(keep, amap, c, p.from, p.to, kind === "handover");
    }
  }
}
export const titleOf = (k: Kind) => KINDS.find((x) => x.id === k)!.title;
