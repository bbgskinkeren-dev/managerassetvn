-- Fase 2E: field kustom per tipe aset.
-- Definisi field menempel pada satu tipe aset dan berlaku juga untuk semua tipe turunannya.
-- Nilai disimpan di assets.custom (jsonb), kunci = id field (uuid), nilai = text/angka/tanggal ISO/boolean.

create table public.custom_fields (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  asset_type_id  uuid not null,
  label          text not null check (length(btrim(label)) between 1 and 60),
  kind           text not null check (kind in ('text','number','date','yesno','list')),
  options        text[] not null default '{}',
  required       boolean not null default false,
  sort_value     integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, asset_type_id) references public.asset_types (org_id, id) on delete cascade,
  -- daftar pilihan: wajib 1-50 nilai; jenis lain: tanpa pilihan
  check ((kind = 'list' and cardinality(options) between 1 and 50) or (kind <> 'list' and cardinality(options) = 0))
);
-- nama field unik per tipe (tak peka huruf besar)
create unique index custom_fields_label_uq on public.custom_fields (org_id, asset_type_id, lower(btrim(label)));
create index custom_fields_type_idx on public.custom_fields (org_id, asset_type_id, sort_value);
create trigger custom_fields_updated_at before update on public.custom_fields
  for each row execute function public.set_updated_at();

-- Batas jumlah field per tipe (cegah form membengkak) dan panjang tiap pilihan.
create function public.tg_custom_fields_limits() returns trigger
language plpgsql as $$
begin
  if (select count(*) from public.custom_fields
       where org_id = new.org_id and asset_type_id = new.asset_type_id and id <> new.id) >= 30 then
    raise exception 'maksimal 30 field kustom per tipe aset' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(new.options) o where length(btrim(o)) not between 1 and 60) then
    raise exception 'tiap pilihan harus 1-60 karakter' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger custom_fields_limits before insert or update on public.custom_fields
  for each row execute function public.tg_custom_fields_limits();

alter table public.custom_fields enable row level security;
create policy custom_fields_select on public.custom_fields for select to authenticated
  using (public.is_org_member(org_id));
create policy custom_fields_insert on public.custom_fields for insert to authenticated
  with check (public.has_org_role(org_id, array['admin','manager']::public.org_role[]));
create policy custom_fields_update on public.custom_fields for update to authenticated
  using (public.has_org_role(org_id, array['admin','manager']::public.org_role[]))
  with check (public.has_org_role(org_id, array['admin','manager']::public.org_role[]));
create policy custom_fields_delete on public.custom_fields for delete to authenticated
  using (public.has_org_role(org_id, array['admin','manager']::public.org_role[]));
grant select, insert, update, delete on public.custom_fields to authenticated;

-- Nilai di aset
alter table public.assets add column custom jsonb not null default '{}'::jsonb;
alter table public.assets add constraint assets_custom_chk
  check (jsonb_typeof(custom) = 'object' and octet_length(custom::text) <= 16000);
