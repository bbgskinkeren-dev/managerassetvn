// API publik v1 (Fase 3C), BACA SAJA. Dipanggil dari src/app/api/v1/[[...path]]/route.ts setelah kunci API lolos.
// `db` = klien service_role (melewati RLS): SETIAP query wajib .eq("org_id", orgId). Tanpa embed relasi; gabung manual.
export type ApiResult = { status: number; body: unknown; headers?: Record<string, string> };

export class ApiError extends Error {
  status: number; code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = (m: string) => new ApiError(400, "bad_request", m);

export const parseLimit = (sp: URLSearchParams, def = 50, max = 200): number => {
  const v = sp.get("limit"); if (v == null || v === "") return def;
  if (!/^\d{1,4}$/.test(v) || Number(v) < 1 || Number(v) > max) throw bad(`limit harus 1-${max}.`);
  return Number(v);
};
export const parseCursor = (sp: URLSearchParams): string | null => {
  const v = sp.get("cursor"); if (v == null || v === "") return null;
  if (!UUID.test(v)) throw bad("cursor tidak sah."); return v.toLowerCase();
};
const uuidParam = (sp: URLSearchParams, k: string): string | null => {
  const v = sp.get(k); if (v == null || v === "") return null;
  if (!UUID.test(v)) throw bad(`${k} harus UUID.`); return v.toLowerCase();
};
const boolParam = (sp: URLSearchParams, k: string): boolean | null => {
  const v = sp.get(k); if (v == null || v === "") return null;
  if (v === "true" || v === "1") return true; if (v === "false" || v === "0") return false;
  throw bad(`${k} harus true atau false.`);
};
const tsParam = (sp: URLSearchParams, k: string): string | null => {
  const v = sp.get(k); if (v == null || v === "") return null;
  const t = Date.parse(v); if (!/^\d{4}-\d{2}-\d{2}/.test(v) || Number.isNaN(t)) throw bad(`${k} harus waktu ISO 8601, mis. 2026-12-01T00:00:00Z.`);
  return new Date(t).toISOString();
};
export const cleanQ = (sp: URLSearchParams): string | null => {
  const v = (sp.get("q") ?? "").replace(/[%,()*\\"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return v === "" ? null : v;
};

const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
async function pick(db: any, table: string, orgId: string, ids: (string | null | undefined)[], cols: string): Promise<Map<string, any>> {
  const out = new Map<string, any>(); const u = [...new Set(ids.filter((x): x is string => !!x))];
  for (const part of chunks(u, 100)) {
    const { data, error } = await db.from(table).select(cols).eq("org_id", orgId).in("id", part);
    if (error) throw new ApiError(500, "server_error", "Gagal membaca data.");
    (data ?? []).forEach((r: any) => out.set(r.id, r));
  }
  return out;
}

async function page(db: any, table: string, cols: string, orgId: string, sp: URLSearchParams, soft: boolean, extra: (q: any) => any = (q) => q) {
  const limit = parseLimit(sp), cursor = parseCursor(sp);
  let q = db.from(table).select(cols).eq("org_id", orgId); if (soft) q = q.is("deleted_at", null);
  q = extra(q); if (cursor) q = q.gt("id", cursor);
  const { data, error } = await q.order("id").limit(limit + 1);
  if (error) throw new ApiError(500, "server_error", "Gagal membaca data.");
  const rows: any[] = data ?? [], more = rows.length > limit, items = more ? rows.slice(0, limit) : rows;
  return { items, next: more ? items[items.length - 1].id : null };
}
const list = (items: unknown[], next: string | null): ApiResult => ({ status: 200, body: { data: items, next_cursor: next } });
const one = (data: unknown): ApiResult => ({ status: 200, body: { data } });

// ---------------------------------------------------------------------
// Serializer
// ---------------------------------------------------------------------
const ref = (m: Map<string, any>, id: string | null, f: (r: any) => any) => (id && m.has(id) ? { id, ...f(m.get(id)) } : id ? { id } : null);
const nm = (r: any) => ({ name: r.name });
const pn = (r: any) => ({ personnel_number: r.personnel_number, name: [r.first_name, r.last_name].filter(Boolean).join(" ") });

export const ASSET_COLS = "id,asset_number,name,asset_type_id,location_id,manufacturer,brand,model,serial_number,status_id,condition_id,notes,parent_asset_id,include_in_audit,audited_on,is_checked_out,custodian_id,checked_out_at,due_date,vendor_id,account_code,po_number,purchase_price,market_value,scrap_value,purchased_on,in_service_on,warranty_ends_on,recovery_period_years,depreciation_method_id,next_service_due_on,disposed_on,custom,created_at,updated_at";
type AssetMaps = { types: Map<string, any>; locs: Map<string, any>; picks: Map<string, any>; people: Map<string, any>; vendors: Map<string, any> };
export function serializeAsset(r: any, m: AssetMaps) {
  return {
    id: r.id, asset_number: r.asset_number, name: r.name,
    type: ref(m.types, r.asset_type_id, nm), location: ref(m.locs, r.location_id, nm),
    status: ref(m.picks, r.status_id, (x) => ({ name: x.display_text })), condition: ref(m.picks, r.condition_id, (x) => ({ name: x.display_text })),
    manufacturer: r.manufacturer, brand: r.brand, model: r.model, serial_number: r.serial_number, notes: r.notes,
    parent_asset_id: r.parent_asset_id, include_in_audit: r.include_in_audit, audited_on: r.audited_on,
    checked_out: r.is_checked_out ? { custodian: ref(m.people, r.custodian_id, pn), since: r.checked_out_at, due_date: r.due_date } : null,
    finance: {
      vendor: ref(m.vendors, r.vendor_id, (x) => ({ vendor_number: x.vendor_number, name: x.name })), account_code: r.account_code, po_number: r.po_number,
      purchase_price: r.purchase_price, market_value: r.market_value, scrap_value: r.scrap_value, purchased_on: r.purchased_on, in_service_on: r.in_service_on,
      warranty_ends_on: r.warranty_ends_on, recovery_period_years: r.recovery_period_years, depreciation_method: ref(m.picks, r.depreciation_method_id, (x) => ({ name: x.display_text })),
    },
    next_service_due_on: r.next_service_due_on, disposed_on: r.disposed_on, custom: r.custom ?? {}, created_at: r.created_at, updated_at: r.updated_at,
  };
}
async function assetMaps(db: any, orgId: string, rows: any[]): Promise<AssetMaps> {
  const [types, locs, picks, people, vendors] = await Promise.all([
    pick(db, "asset_types", orgId, rows.map((r) => r.asset_type_id), "id,name"),
    pick(db, "locations", orgId, rows.map((r) => r.location_id), "id,name"),
    pick(db, "picklist_values", orgId, rows.flatMap((r) => [r.status_id, r.condition_id, r.depreciation_method_id]), "id,display_text"),
    pick(db, "personnel", orgId, rows.map((r) => r.custodian_id), "id,personnel_number,first_name,last_name"),
    pick(db, "vendors", orgId, rows.map((r) => r.vendor_id), "id,vendor_number,name"),
  ]);
  return { types, locs, picks, people, vendors };
}

export const PERSON_COLS = "id,personnel_number,first_name,last_name,email,work_phone,home_phone,mobile_phone,job_title_id,group_id,status_id,created_at,updated_at";
export const VENDOR_COLS = "id,vendor_number,name,phone,website,contact_name,email,address1,address2,city,state,postal_code,country,notes,created_at,updated_at";

// ---------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------
export async function handleApi(db: any, key: { orgId: string; keyId: string; keyName: string; keyPrefix: string }, method: string, segs: string[], sp: URLSearchParams): Promise<ApiResult> {
  const org = key.orgId;
  try {
    if (method !== "GET" && method !== "HEAD") throw new ApiError(405, "method_not_allowed", "API ini hanya mendukung GET.");
    const [a, b, c] = segs;

    if (a === "me" && !b) {
      const { data } = await db.from("organizations").select("id,name").eq("id", org).maybeSingle();
      return one({ organization: { id: org, name: data?.name ?? null }, key: { id: key.keyId, name: key.keyName, prefix: key.keyPrefix }, access: "read" });
    }

    if (a === "assets" && !b) {
      const q = cleanQ(sp), type = uuidParam(sp, "type_id"), loc = uuidParam(sp, "location_id"), st = uuidParam(sp, "status_id");
      const out = boolParam(sp, "checked_out"), since = tsParam(sp, "updated_since"), disp = sp.get("disposed") ?? "false";
      if (!["true", "false", "any"].includes(disp)) throw bad("disposed harus true, false, atau any.");
      const { items, next } = await page(db, "assets", ASSET_COLS, org, sp, true, (qb) => {
        if (q) qb = qb.or(`name.ilike.%${q}%,asset_number.ilike.%${q}%,serial_number.ilike.%${q}%,brand.ilike.%${q}%,model.ilike.%${q}%`);
        if (type) qb = qb.eq("asset_type_id", type); if (loc) qb = qb.eq("location_id", loc); if (st) qb = qb.eq("status_id", st);
        if (out !== null) qb = qb.eq("is_checked_out", out);
        if (since) qb = qb.gte("updated_at", since);
        if (disp === "false") qb = qb.is("disposed_on", null); else if (disp === "true") qb = qb.not("disposed_on", "is", null);
        return qb;
      });
      const m = await assetMaps(db, org, items);
      return list(items.map((r) => serializeAsset(r, m)), next);
    }

    if (a === "assets" && b && (!c || c === "history")) {
      const sel = UUID.test(b) ? { col: "id", v: b.toLowerCase() } : { col: "asset_number", v: b.slice(0, 80) };
      const { data: rows, error } = await db.from("assets").select(ASSET_COLS).eq("org_id", org).is("deleted_at", null).eq(sel.col, sel.v).limit(1);
      if (error) throw new ApiError(500, "server_error", "Gagal membaca data.");
      const r = rows?.[0]; if (!r) throw new ApiError(404, "not_found", "Aset tidak ditemukan.");
      if (!c) { const m = await assetMaps(db, org, [r]); return one(serializeAsset(r, m)); }
      const limit = parseLimit(sp, 100, 200);
      const { data: h, error: he } = await db.from("asset_history").select("id,entry_type,description,field_name,old_value,new_value,comments,personnel_id,location_id,due_on,actor_name,created_at")
        .eq("org_id", org).eq("asset_id", r.id).order("created_at", { ascending: false }).limit(limit);
      if (he) throw new ApiError(500, "server_error", "Gagal membaca data.");
      const [people, locs] = await Promise.all([
        pick(db, "personnel", org, (h ?? []).map((x: any) => x.personnel_id), "id,personnel_number,first_name,last_name"),
        pick(db, "locations", org, (h ?? []).map((x: any) => x.location_id), "id,name"),
      ]);
      return list((h ?? []).map((x: any) => ({ id: x.id, type: x.entry_type, description: x.description, field: x.field_name, old_value: x.old_value, new_value: x.new_value, comments: x.comments,
        personnel: ref(people, x.personnel_id, pn), location: ref(locs, x.location_id, nm), due_on: x.due_on, actor: x.actor_name, created_at: x.created_at })), null);
    }

    if (a === "personnel" && !b) {
      const q = cleanQ(sp), email = (sp.get("email") ?? "").trim().toLowerCase().slice(0, 200);
      const { items, next } = await page(db, "personnel", PERSON_COLS, org, sp, true, (qb) => {
        if (q) qb = qb.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,personnel_number.ilike.%${q}%,email.ilike.%${q}%`);
        if (email) qb = qb.eq("email", email);
        return qb;
      });
      const [picks, groups] = await Promise.all([
        pick(db, "picklist_values", org, items.flatMap((r) => [r.job_title_id, r.status_id]), "id,display_text"),
        pick(db, "personnel_groups", org, items.map((r) => r.group_id), "id,name"),
      ]);
      return list(items.map((r) => ({ id: r.id, personnel_number: r.personnel_number, first_name: r.first_name, last_name: r.last_name, email: r.email, work_phone: r.work_phone, home_phone: r.home_phone, mobile_phone: r.mobile_phone,
        job_title: ref(picks, r.job_title_id, (x) => ({ name: x.display_text })), group: ref(groups, r.group_id, nm), status: ref(picks, r.status_id, (x) => ({ name: x.display_text })), created_at: r.created_at, updated_at: r.updated_at })), next);
    }

    if (a === "vendors" && !b) {
      const q = cleanQ(sp);
      const { items, next } = await page(db, "vendors", VENDOR_COLS, org, sp, true, (qb) => (q ? qb.or(`name.ilike.%${q}%,vendor_number.ilike.%${q}%,contact_name.ilike.%${q}%`) : qb));
      return list(items, next);
    }
    if (a === "asset_types" && !b) { const { items, next } = await page(db, "asset_types", "id,parent_id,name,default_account_code,default_barcode_prefix", org, sp, false); return list(items, next); }
    if (a === "locations" && !b) { const { items, next } = await page(db, "locations", "id,parent_id,name,barcode", org, sp, false); return list(items, next); }
    if (a === "custom_fields" && !b) {
      const { items, next } = await page(db, "custom_fields", "id,asset_type_id,label,kind,options,required,sort_value", org, sp, false);
      return list(items.map((r) => ({ id: r.id, asset_type_id: r.asset_type_id, name: r.label, kind: r.kind, options: r.options, required: r.required, sort: r.sort_value })), next);
    }
    throw new ApiError(404, "not_found", "Alamat API tidak dikenal.");
  } catch (e: any) {
    if (e instanceof ApiError) return { status: e.status, body: { error: { code: e.code, message: e.message } }, headers: e.status === 405 ? { Allow: "GET, HEAD" } : undefined };
    return { status: 500, body: { error: { code: "server_error", message: "Terjadi kesalahan di server." } } };
  }
}
