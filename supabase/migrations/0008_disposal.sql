-- 0008: pelepasan aset / disposal (Fase 3A)
-- Aset dilepas TIDAK dihapus: tetap ada untuk riwayat dan laporan, tapi keluar dari pinjam, audit, penyusutan, pengingat.
-- Satu aset punya paling banyak satu catatan pelepasan aktif. "Batalkan pelepasan" menghapus catatan (jejaknya tetap di asset_history).
-- Tulis hanya lewat RPC (atomik, cek peran). Tabel hanya bisa dibaca anggota.

alter table public.assets add column disposed_on date;
create index assets_disposed_idx on public.assets (org_id, disposed_on) where disposed_on is not null and deleted_at is null;

alter table public.asset_history drop constraint asset_history_entry_type_check;
alter table public.asset_history add constraint asset_history_entry_type_check check (entry_type in
  ('check_out','check_in','audit','location_change','field_change','created','disposal','reinstated'));

create table public.asset_disposals (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  asset_id       uuid not null,
  disposed_on    date not null,
  method         text not null check (method in ('sold','donated','scrapped','lost','stolen','traded_in','other')),
  reason         text check (reason is null or length(reason) <= 500),
  sale_price     numeric(15,2) check (sale_price is null or sale_price >= 0),
  disposal_cost  numeric(15,2) check (disposal_cost is null or disposal_cost >= 0),
  counterparty   text check (counterparty is null or length(counterparty) <= 200),
  notes          text check (notes is null or length(notes) <= 2000),
  book_value     numeric(15,2),
  created_by     uuid,
  created_at     timestamptz not null default now(),
  unique (org_id, id),
  unique (org_id, asset_id),
  foreign key (org_id, asset_id) references public.assets (org_id, id) on delete cascade,
  -- harga jual hanya untuk dijual / tukar tambah
  check (sale_price is null or method in ('sold','traded_in'))
);
create index asset_disposals_date_idx on public.asset_disposals (org_id, disposed_on desc);

alter table public.asset_disposals enable row level security;
create policy asset_disposals_select on public.asset_disposals for select to authenticated
  using (public.is_org_member(org_id));
grant select on public.asset_disposals to authenticated;

create function public.dispose_asset(
  p_org uuid, p_asset uuid, p_disposed_on date, p_method text,
  p_reason text default null, p_sale_price numeric default null, p_cost numeric default null,
  p_counterparty text default null, p_notes text default null, p_book_value numeric default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_asset public.assets%rowtype;
  v_id    uuid;
  v_actor text := public.actor_label();
  v_label text;
begin
  if not public.has_org_role(p_org, array['admin','manager']::public.org_role[]) then
    raise exception 'tidak punya hak melepas aset' using errcode = '42501';
  end if;
  select * into v_asset from public.assets
   where org_id = p_org and id = p_asset and deleted_at is null for update;
  if not found then raise exception 'aset tidak ditemukan' using errcode = '23503'; end if;
  if v_asset.is_checked_out then raise exception 'aset masih dipinjam, check-in dulu' using errcode = '23514'; end if;
  if v_asset.disposed_on is not null then raise exception 'aset sudah dilepas' using errcode = '23514'; end if;
  if p_disposed_on is null or p_disposed_on > (now() at time zone 'UTC')::date + 1 then
    raise exception 'tanggal pelepasan tidak boleh di masa depan' using errcode = '23514';
  end if;

  insert into public.asset_disposals
    (org_id, asset_id, disposed_on, method, reason, sale_price, disposal_cost, counterparty, notes, book_value, created_by)
  values (p_org, p_asset, p_disposed_on, p_method, nullif(btrim(p_reason), ''), p_sale_price, p_cost,
          nullif(btrim(p_counterparty), ''), nullif(btrim(p_notes), ''), p_book_value, auth.uid())
  returning id into v_id;

  perform set_config('app.skip_history', '1', true);
  update public.assets set disposed_on = p_disposed_on, next_service_due_on = null
   where org_id = p_org and id = p_asset;

  v_label := case p_method when 'sold' then 'Dijual' when 'donated' then 'Dihibahkan' when 'scrapped' then 'Dibuang / dihancurkan'
                           when 'lost' then 'Hilang' when 'stolen' then 'Dicuri' when 'traded_in' then 'Tukar tambah' else 'Lainnya' end;
  insert into public.asset_history (org_id, asset_id, entry_type, description, comments, actor_id, actor_name)
  values (p_org, p_asset, 'disposal', 'Aset dilepas: ' || v_label, nullif(btrim(p_reason), ''), auth.uid(), v_actor);
  return v_id;
end $$;

create function public.reinstate_asset(p_org uuid, p_asset uuid, p_comment text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_actor text := public.actor_label();
begin
  if not public.has_org_role(p_org, array['admin','manager']::public.org_role[]) then
    raise exception 'tidak punya hak membatalkan pelepasan' using errcode = '42501';
  end if;
  perform 1 from public.assets where org_id = p_org and id = p_asset and deleted_at is null and disposed_on is not null for update;
  if not found then raise exception 'aset tidak dalam status dilepas' using errcode = '23514'; end if;

  delete from public.asset_disposals where org_id = p_org and asset_id = p_asset;
  perform set_config('app.skip_history', '1', true);
  update public.assets set disposed_on = null where org_id = p_org and id = p_asset;
  insert into public.asset_history (org_id, asset_id, entry_type, description, comments, actor_id, actor_name)
  values (p_org, p_asset, 'reinstated', 'Pelepasan dibatalkan', nullif(btrim(p_comment), ''), auth.uid(), v_actor);
end $$;

revoke all on function public.dispose_asset(uuid,uuid,date,text,text,numeric,numeric,text,text,numeric) from public, anon;
revoke all on function public.reinstate_asset(uuid,uuid,text) from public, anon;
grant execute on function public.dispose_asset(uuid,uuid,date,text,text,numeric,numeric,text,text,numeric) to authenticated;
grant execute on function public.reinstate_asset(uuid,uuid,text) to authenticated;

-- check-out: tolak aset yang sudah dilepas (salinan 0005 + satu cek)
create or replace function public.checkout_assets(
  p_org uuid, p_asset_ids uuid[], p_personnel_id uuid, p_due_date date default null,
  p_status_id uuid default null, p_location_id uuid default null, p_comment text default null
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_expected integer; v_found integer; v_status uuid; v_actor text := public.actor_label();
begin
  if not public.has_org_role(p_org, array['admin','manager','operator']::public.org_role[]) then
    raise exception 'tidak punya hak check-out' using errcode = '42501';
  end if;
  if not exists (select 1 from public.personnel where org_id = p_org and id = p_personnel_id and deleted_at is null) then
    raise exception 'personel tidak ditemukan' using errcode = '23503';
  end if;
  select count(distinct x) into v_expected from unnest(p_asset_ids) x;
  select count(*) into v_found from (
    select id from public.assets where org_id = p_org and id = any (p_asset_ids) and deleted_at is null for update
  ) s;
  if v_found <> v_expected then raise exception 'sebagian aset tidak ditemukan' using errcode = '23503'; end if;
  if exists (select 1 from public.assets where org_id = p_org and id = any (p_asset_ids) and is_checked_out) then
    raise exception 'sebagian aset sudah dipinjam' using errcode = '23514';
  end if;
  if exists (select 1 from public.assets where org_id = p_org and id = any (p_asset_ids) and disposed_on is not null) then
    raise exception 'sebagian aset sudah dilepas' using errcode = '23514';
  end if;

  select default_checkout_status_id into v_status from public.org_settings where org_id = p_org;
  v_status := coalesce(p_status_id, v_status);
  perform set_config('app.skip_history', '1', true);
  update public.assets a
     set is_checked_out = true, custodian_id = p_personnel_id, checked_out_at = now(), due_date = p_due_date,
         status_id = coalesce(v_status, a.status_id), location_id = coalesce(p_location_id, a.location_id)
   where a.org_id = p_org and a.id = any (p_asset_ids);
  insert into public.asset_history
    (org_id, asset_id, entry_type, description, comments, personnel_id, location_id, due_on, actor_id, actor_name)
  select p_org, a.id, 'check_out', 'Check-out', p_comment, p_personnel_id, a.location_id, p_due_date, auth.uid(), v_actor
    from public.assets a where a.org_id = p_org and a.id = any (p_asset_ids);
  return v_found;
end $$;

-- audit: aset dilepas tidak ikut diaudit (nomornya masuk daftar "tidak ditemukan")
create or replace function public.add_audit(
  p_org uuid, p_asset_numbers text[], p_audited_on date default current_date, p_notes text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_actor text := public.actor_label(); v_ids uuid[]; v_not_found text[];
begin
  if not public.has_org_role(p_org, array['admin','manager','operator']::public.org_role[]) then
    raise exception 'tidak punya hak audit' using errcode = '42501';
  end if;
  select coalesce(array_agg(id), '{}') into v_ids from public.assets
   where org_id = p_org and deleted_at is null and disposed_on is null
     and asset_number = any (select btrim(x) from unnest(p_asset_numbers) x);
  select coalesce(array_agg(n), '{}') into v_not_found
    from (select distinct btrim(x) n from unnest(p_asset_numbers) x where btrim(x) <> '') q
   where n not in (select asset_number from public.assets where id = any (v_ids));
  perform set_config('app.skip_history', '1', true);
  update public.assets set audited_on = p_audited_on where org_id = p_org and id = any (v_ids);
  insert into public.asset_history (org_id, asset_id, entry_type, description, comments, actor_id, actor_name)
  select p_org, id, 'audit', 'Audit', p_notes, auth.uid(), v_actor from unnest(v_ids) id;
  return jsonb_build_object('updated', coalesce(array_length(v_ids, 1), 0), 'not_found', to_jsonb(v_not_found));
end $$;
