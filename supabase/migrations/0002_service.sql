-- Fase 2B: servis aset. Entri terbuka (completed_on kosong) = terjadwal, wajib punya due_on.
-- assets.next_service_due_on dihitung otomatis dari entri servis.

alter table public.service_entries add column due_on date;
alter table public.service_entries
  add constraint service_entries_state_chk check (completed_on is not null or due_on is not null),
  add constraint service_entries_cost_chk  check (coalesce(labor_cost,0) >= 0 and coalesce(parts_cost,0) >= 0 and coalesce(tax_cost,0) >= 0);
create index service_entries_open_idx on public.service_entries (org_id, due_on) where completed_on is null;
create index service_entries_done_idx on public.service_entries (org_id, completed_on) where completed_on is not null;

-- Jatuh tempo berikutnya = yang paling awal dari: due_on semua entri terbuka,
-- dan next_due_on dari entri selesai paling baru.
create function public.recalc_next_service(p_org uuid, p_asset uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v date;
begin
  select min(d) into v from (
    select due_on as d from public.service_entries
      where org_id = p_org and asset_id = p_asset and completed_on is null
    union all
    (select next_due_on from public.service_entries
      where org_id = p_org and asset_id = p_asset and completed_on is not null
      order by completed_on desc, created_at desc limit 1)
  ) x where d is not null;
  update public.assets set next_service_due_on = v
    where org_id = p_org and id = p_asset and next_service_due_on is distinct from v;
end $$;
revoke all on function public.recalc_next_service(uuid, uuid) from public, anon, authenticated;

create function public.tg_service_next_due() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.asset_id is distinct from new.asset_id) then
    perform public.recalc_next_service(old.org_id, old.asset_id);
  end if;
  if tg_op in ('INSERT','UPDATE') then perform public.recalc_next_service(new.org_id, new.asset_id); end if;
  return null;
end $$;
create trigger service_entries_next_due after insert or update or delete on public.service_entries
  for each row execute function public.tg_service_next_due();
