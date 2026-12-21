-- 0010: Fase 3C. API publik (kunci API, baca saja) + webhook (antrean pengiriman).
-- Kunci API: hanya hash SHA-256 disimpan; kunci asli tampil sekali saat dibuat. Dipakai server (service_role) untuk
--   mencari org; semua query API wajib filter org_id sendiri.
-- Webhook: trigger di tabel data mengisi antrean `webhook_deliveries` (satu baris per endpoint yang berlangganan).
--   Pengiriman dikerjakan worker server (service_role) lewat claim_webhook_deliveries. Admin hanya baca + kelola endpoint.
-- Secret webhook tidak bisa dibaca role authenticated (hak kolom), hanya service_role.

-- ---------------------------------------------------------------------
-- Kunci API
-- ---------------------------------------------------------------------
create table public.api_keys (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  name         text not null check (name = btrim(name) and length(name) between 1 and 60),
  key_prefix   text not null check (length(key_prefix) between 8 and 16),
  key_hash     text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  created_by   uuid default auth.uid() references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  expires_at   timestamptz,
  revoked_at   timestamptz
);
create index api_keys_org_idx on public.api_keys (org_id, created_at desc);

create function public.tg_api_keys_limit() returns trigger
language plpgsql as $$
begin
  if (select count(*) from public.api_keys where org_id = new.org_id and revoked_at is null) >= 20 then
    raise exception 'maksimal 20 kunci API aktif per organisasi' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger api_keys_limit before insert on public.api_keys
  for each row execute function public.tg_api_keys_limit();

alter table public.api_keys enable row level security;
create policy api_keys_select on public.api_keys for select to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]));
create policy api_keys_insert on public.api_keys for insert to authenticated
  with check (public.has_org_role(org_id, array['admin']::public.org_role[]));
create policy api_keys_update on public.api_keys for update to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]))
  with check (public.has_org_role(org_id, array['admin']::public.org_role[]));
create policy api_keys_delete on public.api_keys for delete to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]));

-- hash tidak perlu dibaca dari browser; ubah hanya nama dan pencabutan
revoke all on public.api_keys from authenticated, anon;
grant select (id, org_id, name, key_prefix, created_by, created_at, last_used_at, expires_at, revoked_at) on public.api_keys to authenticated;
grant insert on public.api_keys to authenticated;
grant update (name, revoked_at) on public.api_keys to authenticated;
grant delete on public.api_keys to authenticated;
grant all on public.api_keys to service_role;

-- ---------------------------------------------------------------------
-- Endpoint webhook
-- ---------------------------------------------------------------------
create table public.webhook_endpoints (
  id                   uuid primary key default gen_random_uuid(),
  org_id               uuid not null references public.organizations(id) on delete cascade,
  url                  text not null check (url = btrim(url) and length(url) between 12 and 500 and url ~* '^https://[^/[:space:]@]+(/[^[:space:]]*)?$'),
  description          text check (description is null or length(description) <= 100),
  secret               text not null check (length(secret) between 32 and 100),
  events               text[] not null check (
                         cardinality(events) between 1 and 20
                         and events <@ array[
                           'asset.created','asset.deleted','asset.checked_out','asset.checked_in','asset.audited',
                           'asset.location_changed','asset.status_changed','asset.disposed','asset.reinstated',
                           'service.created','service.completed']::text[]),
  enabled              boolean not null default true,
  consecutive_failures integer not null default 0 check (consecutive_failures >= 0),
  disabled_reason      text check (disabled_reason is null or length(disabled_reason) <= 300),
  created_by           uuid default auth.uid() references auth.users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (org_id, id)
);
create index webhook_endpoints_org_idx on public.webhook_endpoints (org_id) where enabled;
create trigger webhook_endpoints_updated_at before update on public.webhook_endpoints
  for each row execute function public.set_updated_at();

create function public.tg_webhook_endpoints_limit() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.webhook_endpoints where org_id = new.org_id) >= 10 then
    raise exception 'maksimal 10 endpoint webhook per organisasi' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger webhook_endpoints_limit before insert on public.webhook_endpoints
  for each row execute function public.tg_webhook_endpoints_limit();

alter table public.webhook_endpoints enable row level security;
create policy webhook_endpoints_select on public.webhook_endpoints for select to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]));
create policy webhook_endpoints_insert on public.webhook_endpoints for insert to authenticated
  with check (public.has_org_role(org_id, array['admin']::public.org_role[]));
create policy webhook_endpoints_update on public.webhook_endpoints for update to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]))
  with check (public.has_org_role(org_id, array['admin']::public.org_role[]));
create policy webhook_endpoints_delete on public.webhook_endpoints for delete to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]));

-- secret: boleh diisi saat buat, tidak boleh dibaca atau diubah dari browser
revoke all on public.webhook_endpoints from authenticated, anon;
grant select (id, org_id, url, description, events, enabled, consecutive_failures, disabled_reason, created_by, created_at, updated_at)
  on public.webhook_endpoints to authenticated;
grant insert on public.webhook_endpoints to authenticated;
grant update (url, description, events, enabled, consecutive_failures, disabled_reason) on public.webhook_endpoints to authenticated;
grant delete on public.webhook_endpoints to authenticated;
grant all on public.webhook_endpoints to service_role;

-- ---------------------------------------------------------------------
-- Antrean pengiriman
-- ---------------------------------------------------------------------
create table public.webhook_deliveries (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  endpoint_id     uuid not null,
  event_id        uuid not null,
  event_type      text not null check (length(event_type) between 1 and 60),
  payload         jsonb not null check (octet_length(payload::text) <= 65536),
  status          text not null default 'pending' check (status in ('pending','sending','sent','dead')),
  attempts        smallint not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  claimed_at      timestamptz,
  delivered_at    timestamptz,
  last_status     integer,
  last_error      text check (last_error is null or length(last_error) <= 300),
  created_at      timestamptz not null default now(),
  foreign key (org_id, endpoint_id) references public.webhook_endpoints (org_id, id) on delete cascade
);
create index webhook_deliveries_due_idx on public.webhook_deliveries (next_attempt_at) where status in ('pending','sending');
create index webhook_deliveries_org_idx on public.webhook_deliveries (org_id, created_at desc);
create index webhook_deliveries_ep_idx  on public.webhook_deliveries (org_id, endpoint_id, created_at desc);

alter table public.webhook_deliveries enable row level security;
create policy webhook_deliveries_select on public.webhook_deliveries for select to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]));
revoke all on public.webhook_deliveries from authenticated, anon;
grant select on public.webhook_deliveries to authenticated;
grant all on public.webhook_deliveries to service_role;

-- ---------------------------------------------------------------------
-- Pengisi antrean (dipanggil trigger; tidak untuk klien)
-- ---------------------------------------------------------------------
create function public.enqueue_webhook(p_org uuid, p_type text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_event uuid := gen_random_uuid();
begin
  insert into public.webhook_deliveries (org_id, endpoint_id, event_id, event_type, payload)
  select e.org_id, e.id, v_event, p_type,
         jsonb_build_object('id', v_event, 'type', p_type,
                            'created_at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                            'org_id', p_org, 'data', jsonb_strip_nulls(p_data))
    from public.webhook_endpoints e
   where e.org_id = p_org and e.enabled and p_type = any (e.events);
end $$;
revoke all on function public.enqueue_webhook(uuid, text, jsonb) from public, anon, authenticated;

create function public.has_webhook_for(p_org uuid, p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.webhook_endpoints e where e.org_id = p_org and e.enabled and p_type = any (e.events));
$$;
revoke all on function public.has_webhook_for(uuid, text) from public, anon, authenticated;

create function public.webhook_asset_json(p_org uuid, p_asset uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('id', a.id, 'asset_number', a.asset_number, 'name', a.name) from public.assets a
                    where a.org_id = p_org and a.id = p_asset), jsonb_build_object('id', p_asset));
$$;
revoke all on function public.webhook_asset_json(uuid, uuid) from public, anon, authenticated;

-- riwayat aset -> peristiwa
create function public.tg_webhook_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_type text; v_data jsonb; v_p record; v_l record; v_d record;
begin
  v_type := case new.entry_type
    when 'check_out' then 'asset.checked_out'
    when 'check_in' then 'asset.checked_in'
    when 'audit' then 'asset.audited'
    when 'location_change' then 'asset.location_changed'
    when 'field_change' then case when new.field_name = 'status_id' then 'asset.status_changed' end
    when 'disposal' then 'asset.disposed'
    when 'reinstated' then 'asset.reinstated'
  end;
  if v_type is null or not public.has_webhook_for(new.org_id, v_type) then return new; end if;

  v_data := jsonb_build_object('asset', public.webhook_asset_json(new.org_id, new.asset_id),
                               'history_id', new.id, 'description', new.description, 'comments', new.comments,
                               'actor', new.actor_name, 'occurred_at', new.created_at);
  if new.personnel_id is not null then
    select personnel_number, btrim(first_name || ' ' || coalesce(last_name, '')) as nm into v_p
      from public.personnel where org_id = new.org_id and id = new.personnel_id;
    v_data := v_data || jsonb_build_object('personnel', jsonb_build_object('id', new.personnel_id, 'personnel_number', v_p.personnel_number, 'name', v_p.nm));
  end if;
  if new.location_id is not null then
    select name into v_l from public.locations where org_id = new.org_id and id = new.location_id;
    v_data := v_data || jsonb_build_object('location', jsonb_build_object('id', new.location_id, 'name', v_l.name));
  end if;
  if new.due_on is not null then v_data := v_data || jsonb_build_object('due_on', new.due_on); end if;
  if v_type = 'asset.location_changed' then
    select name into v_l from public.locations where org_id = new.org_id and id::text = new.old_value;
    v_data := v_data || jsonb_build_object('from_location', jsonb_build_object('id', new.old_value, 'name', v_l.name));
  elsif v_type = 'asset.status_changed' then
    v_data := v_data || jsonb_build_object(
      'from_status', (select jsonb_build_object('id', v.id, 'name', v.display_text) from public.picklist_values v where v.org_id = new.org_id and v.id::text = new.old_value),
      'to_status',   (select jsonb_build_object('id', v.id, 'name', v.display_text) from public.picklist_values v where v.org_id = new.org_id and v.id::text = new.new_value));
  elsif v_type = 'asset.disposed' then
    select method, disposed_on, sale_price into v_d from public.asset_disposals where org_id = new.org_id and asset_id = new.asset_id;
    v_data := v_data || jsonb_build_object('disposal', jsonb_build_object('method', v_d.method, 'disposed_on', v_d.disposed_on, 'sale_price', v_d.sale_price));
  end if;
  perform public.enqueue_webhook(new.org_id, v_type, v_data);
  return new;
end $$;
create trigger asset_history_webhook after insert on public.asset_history
  for each row execute function public.tg_webhook_history();

-- aset dibuat / dihapus (soft delete)
create function public.tg_webhook_assets() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_type text; v_data jsonb;
begin
  if tg_op = 'INSERT' then v_type := 'asset.created';
  elsif old.deleted_at is null and new.deleted_at is not null then v_type := 'asset.deleted';
  else return new; end if;
  if not public.has_webhook_for(new.org_id, v_type) then return new; end if;
  v_data := jsonb_build_object('asset', jsonb_build_object('id', new.id, 'asset_number', new.asset_number, 'name', new.name),
    'type', (select jsonb_build_object('id', t.id, 'name', t.name) from public.asset_types t where t.org_id = new.org_id and t.id = new.asset_type_id),
    'location', (select jsonb_build_object('id', l.id, 'name', l.name) from public.locations l where l.org_id = new.org_id and l.id = new.location_id),
    'actor', public.actor_label());
  perform public.enqueue_webhook(new.org_id, v_type, v_data);
  return new;
end $$;
create trigger assets_webhook_ins after insert on public.assets
  for each row execute function public.tg_webhook_assets();
create trigger assets_webhook_upd after update on public.assets
  for each row when (old.deleted_at is null and new.deleted_at is not null) execute function public.tg_webhook_assets();

-- servis dibuat / selesai
create function public.tg_webhook_service() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_data jsonb;
begin
  if not (public.has_webhook_for(new.org_id, 'service.created') or public.has_webhook_for(new.org_id, 'service.completed')) then return new; end if;
  v_data := jsonb_build_object('asset', public.webhook_asset_json(new.org_id, new.asset_id),
    'service', jsonb_build_object('id', new.id, 'description', new.description, 'due_on', new.due_on, 'completed_on', new.completed_on,
      'next_due_on', new.next_due_on,
      'total_cost', case when new.labor_cost is null and new.parts_cost is null and new.tax_cost is null then null
                         else coalesce(new.labor_cost, 0) + coalesce(new.parts_cost, 0) + coalesce(new.tax_cost, 0) end),
    'actor', public.actor_label());
  if tg_op = 'INSERT' then
    perform public.enqueue_webhook(new.org_id, 'service.created', v_data);
  end if;
  if new.completed_on is not null and (tg_op = 'INSERT' or old.completed_on is null) then
    perform public.enqueue_webhook(new.org_id, 'service.completed', v_data);
  end if;
  return new;
end $$;
create trigger service_entries_webhook_ins after insert on public.service_entries
  for each row execute function public.tg_webhook_service();
create trigger service_entries_webhook_upd after update on public.service_entries
  for each row when (old.completed_on is null and new.completed_on is not null) execute function public.tg_webhook_service();

-- ---------------------------------------------------------------------
-- RPC admin: kirim uji, kirim ulang yang gagal
-- ---------------------------------------------------------------------
create function public.enqueue_webhook_test(p_org uuid, p_endpoint uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_event uuid := gen_random_uuid(); v_id uuid;
begin
  if not public.has_org_role(p_org, array['admin']::public.org_role[]) then
    raise exception 'hanya admin' using errcode = '42501';
  end if;
  perform 1 from public.webhook_endpoints where org_id = p_org and id = p_endpoint;
  if not found then raise exception 'endpoint tidak ditemukan' using errcode = '23503'; end if;
  insert into public.webhook_deliveries (org_id, endpoint_id, event_id, event_type, payload)
  values (p_org, p_endpoint, v_event, 'webhook.test',
          jsonb_build_object('id', v_event, 'type', 'webhook.test',
                             'created_at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                             'org_id', p_org, 'data', jsonb_build_object('message', 'Pengiriman uji dari Asset Manager')))
  returning id into v_id;
  return v_id;
end $$;

create function public.retry_webhook_delivery(p_org uuid, p_delivery uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_org_role(p_org, array['admin']::public.org_role[]) then
    raise exception 'hanya admin' using errcode = '42501';
  end if;
  update public.webhook_deliveries
     set status = 'pending', attempts = 0, next_attempt_at = now(), claimed_at = null, last_error = null
   where org_id = p_org and id = p_delivery and status = 'dead';
  if not found then raise exception 'pengiriman tidak ditemukan atau belum gagal permanen' using errcode = '23514'; end if;
end $$;
revoke all on function public.enqueue_webhook_test(uuid, uuid) from public, anon;
revoke all on function public.retry_webhook_delivery(uuid, uuid) from public, anon;
grant execute on function public.enqueue_webhook_test(uuid, uuid) to authenticated;
grant execute on function public.retry_webhook_delivery(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Worker (service_role): klaim atomik tanpa tabrakan antar jalan, bersihkan yang lama
-- ---------------------------------------------------------------------
create function public.claim_webhook_deliveries(p_limit integer default 50, p_org uuid default null) returns setof public.webhook_deliveries
language sql security definer set search_path = public as $$
  update public.webhook_deliveries d
     set status = 'sending', claimed_at = now(), attempts = d.attempts + 1
   where d.id in (
     select x.id from public.webhook_deliveries x
      where ((x.status = 'pending' and x.next_attempt_at <= now())
         or (x.status = 'sending' and x.claimed_at < now() - interval '5 minutes'))
        and (p_org is null or x.org_id = p_org)
      order by x.next_attempt_at, x.created_at
      limit greatest(1, least(coalesce(p_limit, 50), 200))
      for update skip locked)
  returning d.*;
$$;

create function public.purge_webhook_deliveries() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.webhook_deliveries
   where (status = 'sent' and created_at < now() - interval '14 days')
      or (status = 'dead' and created_at < now() - interval '30 days');
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.claim_webhook_deliveries(integer, uuid) from public, anon, authenticated;
revoke all on function public.purge_webhook_deliveries() from public, anon, authenticated;
grant execute on function public.claim_webhook_deliveries(integer, uuid) to service_role;
grant execute on function public.purge_webhook_deliveries() to service_role;
