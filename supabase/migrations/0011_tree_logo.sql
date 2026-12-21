-- 0011: pohon tipe/lokasi/grup (anti-siklus) + logo organisasi.
-- 1) Induk tidak boleh diri sendiri atau turunannya (CHECK lama hanya menolak diri sendiri). Maks 50 tingkat.
-- 2) org_settings.logo_path (kolom sudah ada sejak 0001) wajib menunjuk path milik org sendiri: {org_id}/logo/...

create function public.tg_tree_no_cycle() returns trigger
language plpgsql as $$
declare v_cur uuid := new.parent_id; v_n integer := 0;
begin
  if new.parent_id is null then return new; end if;
  loop
    if v_cur = new.id then
      raise exception 'induk tidak boleh berupa dirinya sendiri atau turunannya' using errcode = '23514';
    end if;
    execute format('select parent_id from %s where org_id = $1 and id = $2', tg_relid::regclass) into v_cur using new.org_id, v_cur;
    exit when v_cur is null;
    v_n := v_n + 1;
    if v_n > 50 then raise exception 'hierarki terlalu dalam (maksimal 50 tingkat)' using errcode = '23514'; end if;
  end loop;
  return new;
end $$;

create trigger asset_types_no_cycle before insert or update of parent_id on public.asset_types
  for each row execute function public.tg_tree_no_cycle();
create trigger locations_no_cycle before insert or update of parent_id on public.locations
  for each row execute function public.tg_tree_no_cycle();
create trigger personnel_groups_no_cycle before insert or update of parent_id on public.personnel_groups
  for each row execute function public.tg_tree_no_cycle();

alter table public.org_settings add constraint org_settings_logo_path_check
  check (logo_path is null or (length(logo_path) <= 300 and coalesce(public.path_org(logo_path) = org_id, false)));
