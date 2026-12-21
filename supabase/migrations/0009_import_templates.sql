-- Fase 3B: template impor tersimpan = pemetaan kolom CSV -> field, dipakai ulang per organisasi.
-- mapping = {"<kunci field>": "<judul kolom di file>"}. Isi dicek lagi di aplikasi (kunci field harus dikenal).

create table public.import_templates (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  kind        text not null check (kind in ('assets','personnel','vendors')),
  name        text not null check (name = btrim(name) and length(name) between 1 and 60),
  name_key    text generated always as (lower(name)) stored,
  mapping     jsonb not null check (jsonb_typeof(mapping) = 'object' and octet_length(mapping::text) <= 8000),
  created_by  uuid default auth.uid() references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (org_id, kind, name_key)
);
create trigger import_templates_updated_at before update on public.import_templates
  for each row execute function public.set_updated_at();

create function public.tg_import_templates_check() returns trigger
language plpgsql as $$
begin
  if jsonb_typeof(new.mapping) <> 'object' then
    raise exception 'pemetaan harus berupa objek {field: judul kolom}' using errcode = '23514';
  end if;
  if exists (
    select 1 from jsonb_each(new.mapping) e
     where length(e.key) not between 1 and 60
        or jsonb_typeof(e.value) <> 'string'
        or length(e.value #>> '{}') not between 1 and 200
  ) then
    raise exception 'pemetaan harus {field: judul kolom}, field 1-60 dan judul 1-200 karakter' using errcode = '23514';
  end if;
  if (select count(*) from jsonb_object_keys(new.mapping)) > 40 then
    raise exception 'pemetaan maksimal 40 kolom' using errcode = '23514';
  end if;
  if (select count(*) from public.import_templates
       where org_id = new.org_id and kind = new.kind and id <> new.id) >= 20 then
    raise exception 'maksimal 20 template impor per jenis data' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger import_templates_check before insert or update on public.import_templates
  for each row execute function public.tg_import_templates_check();

alter table public.import_templates enable row level security;
create policy import_templates_select on public.import_templates for select to authenticated
  using (public.is_org_member(org_id));
create policy import_templates_insert on public.import_templates for insert to authenticated
  with check (public.has_org_role(org_id, array['admin','manager']::public.org_role[]));
create policy import_templates_update on public.import_templates for update to authenticated
  using (public.has_org_role(org_id, array['admin','manager']::public.org_role[]))
  with check (public.has_org_role(org_id, array['admin','manager']::public.org_role[]));
create policy import_templates_delete on public.import_templates for delete to authenticated
  using (public.has_org_role(org_id, array['admin','manager']::public.org_role[]));
grant select, insert, update, delete on public.import_templates to authenticated;
