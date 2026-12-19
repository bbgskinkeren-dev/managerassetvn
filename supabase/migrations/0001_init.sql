-- =====================================================================
-- Asset Manager Web - 0001_init.sql
-- Multi-perusahaan (tenant = organizations), RLS per org_id.
-- Target: Supabase (PostgreSQL 15+). Draft 1, 2026-12-19.
-- =====================================================================

create extension if not exists pg_trgm with schema extensions;

create type public.org_role as enum ('admin', 'manager', 'operator', 'viewer');

-- ---------------------------------------------------------------------
-- Util
-- ---------------------------------------------------------------------
create function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Profil, organisasi, anggota, undangan
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) between 2 and 120),
  slug        text not null unique,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.org_members (
  org_id      uuid not null references public.organizations(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        public.org_role not null default 'viewer',
  created_at  timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index org_members_user_idx on public.org_members (user_id);

create table public.org_invites (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  email       text not null check (email = lower(email)),
  role        public.org_role not null default 'viewer',
  token       text not null unique
              default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  invited_by  uuid references auth.users(id) on delete set null,
  expires_at  timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);
create index org_invites_org_idx on public.org_invites (org_id);

-- ---------------------------------------------------------------------
-- Helper RLS (security definer supaya tidak rekursif)
-- ---------------------------------------------------------------------
create function public.is_org_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.org_members
    where org_id = p_org and user_id = auth.uid()
  );
$$;

create function public.has_org_role(p_org uuid, p_roles public.org_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.org_members
    where org_id = p_org and user_id = auth.uid() and role = any (p_roles)
  );
$$;

create function public.shares_org_with(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.org_members a
    join public.org_members b on a.org_id = b.org_id
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

create function public.path_org(p_path text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(p_path, '/', 1)::uuid;
exception when others then
  return null;
end $$;

create function public.actor_label() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select full_name from public.profiles where id = auth.uid()),
    (select email from auth.users where id = auth.uid())
  );
$$;

-- Organisasi tidak boleh kehilangan admin terakhir.
create function public.tg_keep_one_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin'
     and (tg_op = 'DELETE' or new.role <> 'admin')
     and exists (select 1 from public.organizations where id = old.org_id)
     and not exists (
       select 1 from public.org_members
       where org_id = old.org_id and role = 'admin' and user_id <> old.user_id
     )
  then
    raise exception 'organisasi harus punya minimal satu admin' using errcode = '23514';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger org_members_keep_admin
  before update or delete on public.org_members
  for each row execute function public.tg_keep_one_admin();

-- ---------------------------------------------------------------------
-- Pengaturan organisasi + penomoran otomatis
-- ---------------------------------------------------------------------
create table public.org_settings (
  org_id                      uuid primary key references public.organizations(id) on delete cascade,
  report_header               text,
  report_footer               text,
  logo_path                   text,
  fiscal_year_end_month       smallint not null default 12 check (fiscal_year_end_month between 1 and 12),
  fiscal_year_end_day         smallint not null default 31 check (fiscal_year_end_day between 1 and 31),
  default_checkout_status_id  uuid,
  default_checkin_status_id   uuid,
  asset_number_prefix         text not null default 'AST-',
  asset_number_padding        smallint not null default 5 check (asset_number_padding between 1 and 12),
  personnel_number_prefix     text not null default 'P-',
  vendor_number_prefix        text not null default 'V-',
  locale                      text not null default 'id',
  currency                    text not null default 'IDR',
  timezone                    text not null default 'Asia/Jakarta',
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

create table public.org_counters (
  org_id      uuid not null references public.organizations(id) on delete cascade,
  kind        text not null,
  last_value  bigint not null default 0,
  primary key (org_id, kind)
);

create function public.next_number(p_org uuid, p_kind text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  insert into public.org_counters (org_id, kind, last_value)
  values (p_org, p_kind, 1)
  on conflict (org_id, kind) do update set last_value = public.org_counters.last_value + 1
  returning last_value into v;
  return v;
end $$;

create function public.format_number(p_org uuid, p_kind text) returns text
language plpgsql security definer set search_path = public as $$
declare
  s public.org_settings;
  v bigint;
begin
  select * into s from public.org_settings where org_id = p_org;
  v := public.next_number(p_org, p_kind);
  if p_kind = 'asset' then
    return coalesce(s.asset_number_prefix, 'AST-') || lpad(v::text, coalesce(s.asset_number_padding, 5), '0');
  elsif p_kind = 'personnel' then
    return coalesce(s.personnel_number_prefix, 'P-') || lpad(v::text, 5, '0');
  else
    return coalesce(s.vendor_number_prefix, 'V-') || lpad(v::text, 5, '0');
  end if;
end $$;

revoke all on function public.next_number(uuid, text)   from public, anon, authenticated;
revoke all on function public.format_number(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Nilai pilihan (Selection Fields)
-- ---------------------------------------------------------------------
create table public.picklists (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  key         text not null check (key in
              ('asset_status','asset_condition','job_title','service_type','personnel_status','depreciation_method')),
  name        text not null,
  created_at  timestamptz not null default now(),
  unique (org_id, key),
  unique (org_id, id)
);

create table public.picklist_values (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null,
  picklist_id  uuid not null,
  code         text,                       -- kode stabil untuk logika (mis. 'straight_line', 'active')
  display_text text not null,
  sort_value   integer not null default 0,
  visible      boolean not null default true,
  is_system    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, picklist_id) references public.picklists (org_id, id) on delete cascade
);
create index picklist_values_list_idx on public.picklist_values (org_id, picklist_id, sort_value);

create function public.tg_protect_system_value() returns trigger
language plpgsql as $$
begin
  if old.is_system and exists (select 1 from public.picklists where id = old.picklist_id) then
    raise exception 'nilai sistem tidak boleh dihapus' using errcode = '23514';
  end if;
  return old;
end $$;

create trigger picklist_values_protect
  before delete on public.picklist_values
  for each row execute function public.tg_protect_system_value();

alter table public.org_settings
  add foreign key (org_id, default_checkout_status_id)
    references public.picklist_values (org_id, id) on delete set null (default_checkout_status_id),
  add foreign key (org_id, default_checkin_status_id)
    references public.picklist_values (org_id, id) on delete set null (default_checkin_status_id);

-- ---------------------------------------------------------------------
-- Master: tipe aset, lokasi, vendor, grup personel, personel
-- ---------------------------------------------------------------------
create table public.asset_types (
  id                        uuid primary key default gen_random_uuid(),
  org_id                    uuid not null references public.organizations(id) on delete cascade,
  parent_id                 uuid,
  name                      text not null,
  default_account_code      text,
  default_barcode_prefix    text,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, parent_id) references public.asset_types (org_id, id) on delete set null (parent_id),
  check (parent_id is distinct from id)
);
create index asset_types_parent_idx on public.asset_types (org_id, parent_id);

create table public.locations (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  parent_id   uuid,
  name        text not null,
  barcode     text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, parent_id) references public.locations (org_id, id) on delete set null (parent_id),
  check (parent_id is distinct from id)
);
create index locations_parent_idx on public.locations (org_id, parent_id);
create unique index locations_barcode_uq on public.locations (org_id, barcode) where barcode is not null;

create table public.vendors (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  vendor_number   text not null,
  name            text not null,
  phone           text,
  website         text,
  contact_name    text,
  email           text,
  address1        text,
  address2        text,
  city            text,
  state           text,
  postal_code     text,
  country         text,
  notes           text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (org_id, id)
);
create unique index vendors_number_uq on public.vendors (org_id, vendor_number) where deleted_at is null;

create function public.tg_vendor_number() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.vendor_number is null or btrim(new.vendor_number) = '' then
    new.vendor_number := public.format_number(new.org_id, 'vendor');
  end if;
  return new;
end $$;
create trigger vendors_number before insert on public.vendors
  for each row execute function public.tg_vendor_number();
-- vendor_number NOT NULL: trigger BEFORE mengisi lebih dulu; kirim '' dari klien untuk otomatis.

create table public.personnel_groups (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  parent_id   uuid,
  name        text not null,
  cost_center text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, parent_id) references public.personnel_groups (org_id, id) on delete set null (parent_id),
  check (parent_id is distinct from id)
);

create table public.personnel (
  id                uuid primary key default gen_random_uuid(),
  org_id            uuid not null references public.organizations(id) on delete cascade,
  personnel_number  text not null,
  first_name        text not null,
  last_name         text,
  email             text,
  work_phone        text,
  home_phone        text,
  mobile_phone      text,
  job_title_id      uuid,
  group_id          uuid,
  status_id         uuid,
  user_id           uuid references auth.users(id) on delete set null,  -- opsional: tautkan ke akun login
  photo_path        text,
  notes             text,
  deleted_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, job_title_id) references public.picklist_values (org_id, id) on delete set null (job_title_id),
  foreign key (org_id, status_id)    references public.picklist_values (org_id, id) on delete set null (status_id),
  foreign key (org_id, group_id)     references public.personnel_groups (org_id, id) on delete set null (group_id)
);
create unique index personnel_number_uq on public.personnel (org_id, personnel_number) where deleted_at is null;
create unique index personnel_email_uq  on public.personnel (org_id, lower(email)) where email is not null and deleted_at is null;
create index personnel_name_trgm on public.personnel
  using gin ((coalesce(first_name,'') || ' ' || coalesce(last_name,'')) extensions.gin_trgm_ops);

create function public.tg_personnel_number() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.personnel_number is null or btrim(new.personnel_number) = '' then
    new.personnel_number := public.format_number(new.org_id, 'personnel');
  end if;
  return new;
end $$;
create trigger personnel_number before insert on public.personnel
  for each row execute function public.tg_personnel_number();

-- ---------------------------------------------------------------------
-- Perjanjian pinjam, kontrak servis
-- ---------------------------------------------------------------------
create table public.loan_agreements (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  name        text not null,
  body        text not null default '' check (length(body) <= 4096),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (org_id, id)
);

create table public.service_agreements (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.organizations(id) on delete cascade,
  agreement_number text,
  description      text,
  vendor_id        uuid,
  expires_on       date,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, vendor_id) references public.vendors (org_id, id) on delete set null (vendor_id)
);

-- ---------------------------------------------------------------------
-- Aset
-- ---------------------------------------------------------------------
create table public.assets (
  id                      uuid primary key default gen_random_uuid(),
  org_id                  uuid not null references public.organizations(id) on delete cascade,
  asset_number            text not null,
  name                    text not null,
  asset_type_id           uuid,
  location_id             uuid,
  manufacturer            text,
  brand                   text,
  model                   text,
  serial_number           text,
  status_id               uuid,
  condition_id            uuid,
  notes                   text,
  photo_path              text,
  parent_asset_id         uuid,
  owner_personnel_id      uuid,
  owner_group_id          uuid,
  loan_agreement_id       uuid,
  service_agreement_id    uuid,
  include_in_audit        boolean not null default true,
  audited_on              date,
  -- peminjaman
  is_checked_out          boolean not null default false,
  custodian_id            uuid,
  checked_out_at          timestamptz,
  due_date                date,
  -- keuangan
  vendor_id               uuid,
  account_code            text,
  po_number               text,
  purchase_price          numeric(15,2),
  market_value            numeric(15,2),
  scrap_value             numeric(15,2),
  purchased_on            date,
  in_service_on           date,
  warranty_ends_on        date,
  recovery_period_years   numeric(6,2) check (recovery_period_years is null or recovery_period_years > 0),
  depreciation_method_id  uuid,
  next_service_due_on     date,
  deleted_at              timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (org_id, id),
  check (is_checked_out = (custodian_id is not null)),
  foreign key (org_id, asset_type_id)          references public.asset_types (org_id, id)        on delete set null (asset_type_id),
  foreign key (org_id, location_id)            references public.locations (org_id, id)          on delete set null (location_id),
  foreign key (org_id, status_id)              references public.picklist_values (org_id, id)    on delete set null (status_id),
  foreign key (org_id, condition_id)           references public.picklist_values (org_id, id)    on delete set null (condition_id),
  foreign key (org_id, parent_asset_id)        references public.assets (org_id, id)             on delete set null (parent_asset_id),
  foreign key (org_id, owner_personnel_id)     references public.personnel (org_id, id)          on delete set null (owner_personnel_id),
  foreign key (org_id, owner_group_id)         references public.personnel_groups (org_id, id)   on delete set null (owner_group_id),
  foreign key (org_id, loan_agreement_id)      references public.loan_agreements (org_id, id)    on delete set null (loan_agreement_id),
  foreign key (org_id, service_agreement_id)   references public.service_agreements (org_id, id) on delete set null (service_agreement_id),
  foreign key (org_id, custodian_id)           references public.personnel (org_id, id)          on delete restrict,
  foreign key (org_id, vendor_id)              references public.vendors (org_id, id)            on delete set null (vendor_id),
  foreign key (org_id, depreciation_method_id) references public.picklist_values (org_id, id)    on delete set null (depreciation_method_id),
  check (parent_asset_id is distinct from id)
);
create unique index assets_number_uq on public.assets (org_id, asset_number) where deleted_at is null;
create index assets_type_idx      on public.assets (org_id, asset_type_id)  where deleted_at is null;
create index assets_location_idx  on public.assets (org_id, location_id)   where deleted_at is null;
create index assets_custodian_idx on public.assets (org_id, custodian_id)   where deleted_at is null;
create index assets_due_idx       on public.assets (org_id, due_date)       where is_checked_out and deleted_at is null;
create index assets_audit_idx     on public.assets (org_id, audited_on)     where include_in_audit and deleted_at is null;
create index assets_search_trgm   on public.assets
  using gin ((coalesce(name,'') || ' ' || coalesce(asset_number,'') || ' ' || coalesce(serial_number,'')) extensions.gin_trgm_ops);

create function public.tg_asset_number() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.asset_number is null or btrim(new.asset_number) = '' then
    new.asset_number := public.format_number(new.org_id, 'asset');
  end if;
  return new;
end $$;
create trigger assets_number before insert on public.assets
  for each row execute function public.tg_asset_number();

-- Personel tidak boleh dihapus (soft) selama masih memegang aset.
create function public.tg_personnel_guard_delete() returns trigger
language plpgsql as $$
begin
  if new.deleted_at is not null and old.deleted_at is null
     and exists (
       select 1 from public.assets
       where org_id = new.org_id and custodian_id = new.id and deleted_at is null
     )
  then
    raise exception 'personel masih memegang aset, lakukan check-in dulu' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger personnel_guard_delete before update on public.personnel
  for each row execute function public.tg_personnel_guard_delete();

-- ---------------------------------------------------------------------
-- Riwayat aset, servis, lampiran, log
-- ---------------------------------------------------------------------
create table public.asset_history (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null,
  asset_id      uuid not null,
  entry_type    text not null check (entry_type in
                ('check_out','check_in','audit','location_change','field_change','created')),
  description   text,
  field_name    text,
  old_value     text,
  new_value     text,
  comments      text,
  personnel_id  uuid,
  location_id   uuid,
  actor_id      uuid,
  actor_name    text,
  created_at    timestamptz not null default now(),
  foreign key (org_id, asset_id) references public.assets (org_id, id) on delete cascade
);
create index asset_history_asset_idx on public.asset_history (org_id, asset_id, created_at desc);
create index asset_history_person_idx on public.asset_history (org_id, personnel_id, created_at desc);

create table public.service_entries (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null,
  asset_id         uuid not null,
  description      text,
  service_type_id  uuid,
  labor_cost       numeric(15,2),
  parts_cost       numeric(15,2),
  tax_cost         numeric(15,2),
  completed_on     date,
  next_due_on      date,
  serviced_by_id   uuid,
  comments         text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, asset_id)        references public.assets (org_id, id) on delete cascade,
  foreign key (org_id, service_type_id) references public.picklist_values (org_id, id) on delete set null (service_type_id),
  foreign key (org_id, serviced_by_id)  references public.personnel (org_id, id) on delete set null (serviced_by_id)
);
create index service_entries_asset_idx on public.service_entries (org_id, asset_id);

create table public.attachments (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  record_type   text not null check (record_type in ('asset','personnel','vendor','service')),
  record_id     uuid not null,
  file_name     text not null,
  storage_path  text not null,           -- {org_id}/{record_type}/{record_id}/{uuid}-{file_name}
  mime_type     text,
  size_bytes    bigint,
  is_picture    boolean not null default false,
  uploaded_by   uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  check (public.path_org(storage_path) = org_id)
);
create index attachments_record_idx on public.attachments (org_id, record_type, record_id);

create table public.system_log (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  log_type    text not null,
  log_value   text,
  actor_id    uuid,
  actor_name  text,
  created_at  timestamptz not null default now()
);
create index system_log_org_idx on public.system_log (org_id, created_at desc);

-- Template label barcode: org_id null = bawaan global (read-only), terisi = kustom milik org.
create table public.label_templates (
  id                uuid primary key default gen_random_uuid(),
  org_id            uuid references public.organizations(id) on delete cascade,
  manufacturer      text,
  product_number    text,
  label_size        text,
  columns_across    integer not null default 1,
  width             numeric(8,3) not null,
  height            numeric(8,3) not null,
  horizontal_gap    numeric(8,3) not null default 0,
  vertical_gap      numeric(8,3) not null default 0,
  margin_left       numeric(8,3) not null default 0,
  margin_right      numeric(8,3) not null default 0,
  margin_top        numeric(8,3) not null default 0,
  is_portrait       boolean not null default true,
  is_metric         boolean not null default false,
  created_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Trigger updated_at
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','organizations','org_settings','picklist_values','asset_types','locations',
    'vendors','personnel_groups','personnel','loan_agreements','service_agreements',
    'assets','service_entries'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_updated_at', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Riwayat otomatis untuk perubahan langsung lokasi / status
-- (RPC check-in/out menonaktifkannya lewat app.skip_history)
-- ---------------------------------------------------------------------
create function public.tg_assets_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.skip_history', true), '') = '1' then
    return new;
  end if;
  if new.location_id is distinct from old.location_id then
    insert into public.asset_history
      (org_id, asset_id, entry_type, field_name, old_value, new_value, location_id, actor_id, actor_name)
    values
      (new.org_id, new.id, 'location_change', 'location_id', old.location_id::text, new.location_id::text,
       new.location_id, auth.uid(), public.actor_label());
  end if;
  if new.status_id is distinct from old.status_id then
    insert into public.asset_history
      (org_id, asset_id, entry_type, field_name, old_value, new_value, actor_id, actor_name)
    values
      (new.org_id, new.id, 'field_change', 'status_id', old.status_id::text, new.status_id::text,
       auth.uid(), public.actor_label());
  end if;
  return new;
end $$;
create trigger assets_history after update on public.assets
  for each row execute function public.tg_assets_history();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.organizations     enable row level security;
alter table public.org_members       enable row level security;
alter table public.org_invites       enable row level security;
alter table public.org_settings      enable row level security;
alter table public.org_counters      enable row level security;
alter table public.asset_history     enable row level security;
alter table public.system_log        enable row level security;
alter table public.label_templates   enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_org_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy organizations_select on public.organizations for select to authenticated
  using (public.is_org_member(id));
create policy organizations_update on public.organizations for update to authenticated
  using (public.has_org_role(id, array['admin']::public.org_role[]))
  with check (public.has_org_role(id, array['admin']::public.org_role[]));
create policy organizations_delete on public.organizations for delete to authenticated
  using (public.has_org_role(id, array['admin']::public.org_role[]));

create policy org_members_select on public.org_members for select to authenticated
  using (public.is_org_member(org_id));
create policy org_members_update on public.org_members for update to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]))
  with check (public.has_org_role(org_id, array['admin']::public.org_role[]));
create policy org_members_delete on public.org_members for delete to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]) or user_id = auth.uid());

create policy org_invites_select on public.org_invites for select to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]));
create policy org_invites_insert on public.org_invites for insert to authenticated
  with check (public.has_org_role(org_id, array['admin']::public.org_role[]) and invited_by = auth.uid());
create policy org_invites_delete on public.org_invites for delete to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]));

create policy org_settings_select on public.org_settings for select to authenticated
  using (public.is_org_member(org_id));
create policy org_settings_update on public.org_settings for update to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]))
  with check (public.has_org_role(org_id, array['admin']::public.org_role[]));

create policy asset_history_select on public.asset_history for select to authenticated
  using (public.is_org_member(org_id));
create policy system_log_select on public.system_log for select to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]));

create policy label_templates_select on public.label_templates for select to authenticated
  using (org_id is null or public.is_org_member(org_id));
create policy label_templates_write on public.label_templates for all to authenticated
  using (org_id is not null and public.has_org_role(org_id, array['admin','manager']::public.org_role[]))
  with check (org_id is not null and public.has_org_role(org_id, array['admin','manager']::public.org_role[]));

-- Tabel bisnis: baca = anggota, tulis = admin/manager. Operator hanya lewat RPC.
do $$
declare t text;
begin
  foreach t in array array[
    'picklists','picklist_values','asset_types','locations','vendors','personnel_groups',
    'personnel','loan_agreements','service_agreements','assets','service_entries','attachments'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_org_member(org_id))',
      t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.has_org_role(org_id, array[''admin'',''manager'']::public.org_role[]))',
      t || '_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.has_org_role(org_id, array[''admin'',''manager'']::public.org_role[])) with check (public.has_org_role(org_id, array[''admin'',''manager'']::public.org_role[]))',
      t || '_update', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.has_org_role(org_id, array[''admin'',''manager'']::public.org_role[]))',
      t || '_delete', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Seed bawaan per organisasi (bahasa Indonesia)
-- ---------------------------------------------------------------------
create function public.seed_org_defaults(p_org uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  l_status uuid; l_cond uuid; l_job uuid; l_svc uuid; l_pstat uuid; l_dep uuid;
  v_out uuid; v_in uuid;
begin
  insert into public.picklists (org_id, key, name) values (p_org, 'asset_status', 'Status Aset') returning id into l_status;
  insert into public.picklists (org_id, key, name) values (p_org, 'asset_condition', 'Kondisi') returning id into l_cond;
  insert into public.picklists (org_id, key, name) values (p_org, 'job_title', 'Jabatan') returning id into l_job;
  insert into public.picklists (org_id, key, name) values (p_org, 'service_type', 'Tipe Servis') returning id into l_svc;
  insert into public.picklists (org_id, key, name) values (p_org, 'personnel_status', 'Status Personel') returning id into l_pstat;
  insert into public.picklists (org_id, key, name) values (p_org, 'depreciation_method', 'Metode Depresiasi') returning id into l_dep;

  insert into public.picklist_values (org_id, picklist_id, code, display_text, sort_value, is_system) values
    (p_org, l_status, 'in_use',        'Digunakan',       1, false),
    (p_org, l_status, 'in_storage',    'Disimpan',        2, false),
    (p_org, l_status, 'loaned_out',    'Dipinjamkan',     3, false),
    (p_org, l_status, 'out_for_repair','Dalam Perbaikan', 4, false),
    (p_org, l_cond, 'new',  'Baru',  1, false),
    (p_org, l_cond, 'good', 'Baik',  2, false),
    (p_org, l_cond, 'fair', 'Cukup', 3, false),
    (p_org, l_cond, 'poor', 'Buruk', 4, false),
    (p_org, l_svc, 'inspection',   'Inspeksi',  1, false),
    (p_org, l_svc, 'maintenance',  'Perawatan', 2, false),
    (p_org, l_svc, 'repair',       'Perbaikan', 3, false),
    (p_org, l_pstat, 'active',   'Aktif',    0, true),
    (p_org, l_pstat, 'inactive', 'Nonaktif', 1, true),
    (p_org, l_dep, 'straight_line',   'Garis Lurus',          1, true),
    (p_org, l_dep, 'declining_200',   'Saldo Menurun 200%',   2, true),
    (p_org, l_dep, 'declining_150',   'Saldo Menurun 150%',   3, true),
    (p_org, l_dep, 'reducing_20',     'Saldo Menurun 20%',    4, true),
    (p_org, l_dep, 'sum_of_years',    'Jumlah Angka Tahun',   5, true);

  insert into public.asset_types (org_id, name) values
    (p_org, 'Hardware'), (p_org, 'Software'), (p_org, 'Elektronik'), (p_org, 'Peralatan'),
    (p_org, 'Perkakas'), (p_org, 'Mesin'), (p_org, 'Furnitur'), (p_org, 'Lain-lain');

  select id into v_out from public.picklist_values where org_id = p_org and picklist_id = l_status and code = 'loaned_out';
  select id into v_in  from public.picklist_values where org_id = p_org and picklist_id = l_status and code = 'in_storage';
  update public.org_settings
     set default_checkout_status_id = v_out, default_checkin_status_id = v_in
   where org_id = p_org;
end $$;
revoke all on function public.seed_org_defaults(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- RPC: organisasi
-- ---------------------------------------------------------------------
create function public.create_organization(p_name text, p_slug text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_org  uuid;
  v_slug text;
begin
  if auth.uid() is null then
    raise exception 'harus login' using errcode = '42501';
  end if;
  v_slug := coalesce(nullif(btrim(p_slug), ''),
                     regexp_replace(lower(btrim(p_name)), '[^a-z0-9]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  insert into public.organizations (name, slug, created_by)
  values (btrim(p_name), v_slug, auth.uid())
  returning id into v_org;

  insert into public.org_members (org_id, user_id, role) values (v_org, auth.uid(), 'admin');
  insert into public.org_settings (org_id) values (v_org);
  perform public.seed_org_defaults(v_org);
  return v_org;
end $$;

create function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  inv   public.org_invites;
  v_mail text;
begin
  select lower(email) into v_mail from auth.users where id = auth.uid();
  select * into inv from public.org_invites
   where token = p_token and accepted_at is null and expires_at > now()
   for update;
  if not found then
    raise exception 'undangan tidak valid atau kedaluwarsa' using errcode = '22023';
  end if;
  if v_mail is distinct from inv.email then
    raise exception 'undangan untuk email lain' using errcode = '42501';
  end if;
  insert into public.org_members (org_id, user_id, role)
  values (inv.org_id, auth.uid(), inv.role)
  on conflict (org_id, user_id) do update set role = excluded.role;
  update public.org_invites set accepted_at = now() where id = inv.id;
  return inv.org_id;
end $$;

-- ---------------------------------------------------------------------
-- RPC: check-out / check-in / audit (atomik, peran admin/manager/operator)
-- ---------------------------------------------------------------------
create function public.checkout_assets(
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
    (org_id, asset_id, entry_type, description, comments, personnel_id, location_id, actor_id, actor_name)
  select p_org, a.id, 'check_out', 'Check-out', p_comment, p_personnel_id, a.location_id, auth.uid(), v_actor
    from public.assets a
   where a.org_id = p_org and a.id = any (p_asset_ids);

  return v_found;
end $$;

create function public.checkin_assets(
  p_org uuid,
  p_asset_ids uuid[],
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
    raise exception 'tidak punya hak check-in' using errcode = '42501';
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
              where org_id = p_org and id = any (p_asset_ids) and not is_checked_out) then
    raise exception 'sebagian aset tidak sedang dipinjam' using errcode = '23514';
  end if;

  select default_checkin_status_id into v_status from public.org_settings where org_id = p_org;
  v_status := coalesce(p_status_id, v_status);

  perform set_config('app.skip_history', '1', true);

  -- riwayat dulu (butuh custodian lama)
  insert into public.asset_history
    (org_id, asset_id, entry_type, description, comments, personnel_id, location_id, actor_id, actor_name)
  select p_org, a.id, 'check_in', 'Check-in', p_comment, a.custodian_id,
         coalesce(p_location_id, a.location_id), auth.uid(), v_actor
    from public.assets a
   where a.org_id = p_org and a.id = any (p_asset_ids);

  update public.assets a
     set is_checked_out = false,
         custodian_id   = null,
         checked_out_at = null,
         due_date       = null,
         status_id      = coalesce(v_status, a.status_id),
         location_id    = coalesce(p_location_id, a.location_id)
   where a.org_id = p_org and a.id = any (p_asset_ids);

  return v_found;
end $$;

create function public.add_audit(
  p_org uuid,
  p_asset_numbers text[],
  p_audited_on date default current_date,
  p_notes text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_actor     text := public.actor_label();
  v_ids       uuid[];
  v_not_found text[];
begin
  if not public.has_org_role(p_org, array['admin','manager','operator']::public.org_role[]) then
    raise exception 'tidak punya hak audit' using errcode = '42501';
  end if;

  select coalesce(array_agg(id), '{}') into v_ids
    from public.assets
   where org_id = p_org and deleted_at is null
     and asset_number = any (select btrim(x) from unnest(p_asset_numbers) x);

  select coalesce(array_agg(n), '{}') into v_not_found
    from (select distinct btrim(x) n from unnest(p_asset_numbers) x where btrim(x) <> '') q
   where n not in (select asset_number from public.assets where id = any (v_ids));

  perform set_config('app.skip_history', '1', true);

  update public.assets set audited_on = p_audited_on
   where org_id = p_org and id = any (v_ids);

  insert into public.asset_history (org_id, asset_id, entry_type, description, comments, actor_id, actor_name)
  select p_org, id, 'audit', 'Audit', p_notes, auth.uid(), v_actor
    from unnest(v_ids) id;

  return jsonb_build_object('updated', coalesce(array_length(v_ids, 1), 0), 'not_found', to_jsonb(v_not_found));
end $$;

-- ---------------------------------------------------------------------
-- Storage (bucket privat, path: {org_id}/...)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('org-files', 'org-files', false)
on conflict (id) do nothing;

create policy org_files_select on storage.objects for select to authenticated
  using (bucket_id = 'org-files' and public.is_org_member(public.path_org(name)));
create policy org_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'org-files'
              and public.has_org_role(public.path_org(name), array['admin','manager']::public.org_role[]));
create policy org_files_update on storage.objects for update to authenticated
  using (bucket_id = 'org-files'
         and public.has_org_role(public.path_org(name), array['admin','manager']::public.org_role[]));
create policy org_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'org-files'
         and public.has_org_role(public.path_org(name), array['admin','manager']::public.org_role[]));

-- ---------------------------------------------------------------------
-- Hak akses dasar
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.asset_history, public.system_log, public.org_counters from authenticated;
revoke all on public.org_counters from authenticated;

revoke all on function public.create_organization(text, text) from public;
revoke all on function public.accept_invite(text) from public;
revoke all on function public.checkout_assets(uuid, uuid[], uuid, date, uuid, uuid, text) from public;
revoke all on function public.checkin_assets(uuid, uuid[], uuid, uuid, text) from public;
revoke all on function public.add_audit(uuid, text[], date, text) from public;
grant execute on function public.create_organization(text, text) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.checkout_assets(uuid, uuid[], uuid, date, uuid, uuid, text) to authenticated;
grant execute on function public.checkin_assets(uuid, uuid[], uuid, uuid, text) to authenticated;
grant execute on function public.add_audit(uuid, text[], date, text) to authenticated;
