import { treeSelect } from "@/lib/treeLoad";
import { picklist } from "@/lib/ctx";
export async function personnelOpts(s: any, orgId: string, keep: { job?: string | null; status?: string | null } = {}) {
  const [jobs, status, g] = await Promise.all([picklist(s, orgId, "job_title", [keep.job]), picklist(s, orgId, "personnel_status", [keep.status]), treeSelect(s, "personnel_groups", orgId)]);
  const p = (r: any[]) => r.map((x) => ({ id: x.id, label: x.visible === false ? `${x.display_text} (disembunyikan)` : x.display_text }));
  return { jobs: p(jobs), status: p(status), groups: (g.data ?? []).map((x: any) => ({ id: x.id, label: x.name })) };
}
