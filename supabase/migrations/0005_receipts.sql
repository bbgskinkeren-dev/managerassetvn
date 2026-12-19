-- 0005: struk check-out/in (Fase 2H)
-- Riwayat check-out menyimpan jatuh tempo, supaya struk bisa dicetak ulang
-- persis seperti saat transaksi (asets.due_date sudah dikosongkan setelah check-in).
-- Baris riwayat lama: due_on = null (struk lama tampil "-").

alter table public.asset_history add column due_on date;

-- Cetak ulang struk mencari baris riwayat per (org, jenis, waktu).
create index asset_history_receipt_idx on public.asset_history (org_id, entry_type, created_at);

create or replace function public.checkout_assets(
  p_org uuid,
  p_asset_ids uuid[],
  p_personnel_id uuid,
  p_due_date date default null,
  p_status_id uuid default null,
  p_location_id uuid default null,
  p_comment text default null
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_expected integer;
  v_found    integer;
  v_status   uuid;
  v_actor    text := public.actor_label();
begin
  if not public.has_org_role(p_org, array['admin','manager','operator']::public.org_role[]) then
    raise exception 'tidak punya hak check-out' using errcode = '42501';
  end if;
  if not exists (select 1 from public.personnel
                  where org_id = p_org and id = p_personnel_id and deleted_at is null) then
    raise exception 'personel tidak ditemukan' using errcode = '23503';
  end if;

  select count(distinct x) into v_expected from unnest(p_asset_ids) x;
  select count(*) into v_found from (
    select id from public.assets
     where org_id = p_org and id = any (p_asset_ids) and deleted_at is null
     for update
  ) s;
  if v_found <> v_expected then
    raise exception 'sebagian aset tidak ditemukan' using errcode = '23503';
  end if;
  if exists (select 1 from public.assets
              where org_id = p_org and id = any (p_asset_ids) and is_checked_out) then
    raise exception 'sebagian aset sudah dipinjam' using errcode = '23514';
  end if;

  select default_checkout_status_id into v_status from public.org_settings where org_id = p_org;
  v_status := coalesce(p_status_id, v_status);

  perform set_config('app.skip_history', '1', true);

  update public.assets a
     set is_checked_out = true,
         custodian_id   = p_personnel_id,
         checked_out_at = now(),
         due_date       = p_due_date,
         status_id      = coalesce(v_status, a.status_id),
         location_id    = coalesce(p_location_id, a.location_id)
   where a.org_id = p_org and a.id = any (p_asset_ids);

  insert into public.asset_history
    (org_id, asset_id, entry_type, description, comments, personnel_id, location_id, due_on, actor_id, actor_name)
  select p_org, a.id, 'check_out', 'Check-out', p_comment, p_personnel_id, a.location_id, p_due_date, auth.uid(), v_actor
    from public.assets a
   where a.org_id = p_org and a.id = any (p_asset_ids);

  return v_found;
end $$;
