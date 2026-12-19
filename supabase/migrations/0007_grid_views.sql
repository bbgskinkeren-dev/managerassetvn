-- Fase 2F: tampilan kolom daftar per user. Satu baris per (organisasi, user, daftar).
-- columns = urutan kunci kolom ("name", "brand", "cf:<uuid field kustom>", ...). Validasi isi di aplikasi.

create table public.grid_views (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  grid        text not null check (grid in ('assets')),
  columns     text[] not null check (cardinality(columns) between 1 and 40),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (org_id, user_id, grid)
);
create trigger grid_views_updated_at before update on public.grid_views
  for each row execute function public.set_updated_at();

create function public.tg_grid_views_check() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from unnest(new.columns) c where c is null or length(c) not between 1 and 80) then
    raise exception 'kunci kolom harus 1-80 karakter' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger grid_views_check before insert or update on public.grid_views
  for each row execute function public.tg_grid_views_check();

-- Hanya pemilik (dan hanya selama masih anggota organisasi).
alter table public.grid_views enable row level security;
create policy grid_views_select on public.grid_views for select to authenticated
  using (user_id = auth.uid() and public.is_org_member(org_id));
create policy grid_views_insert on public.grid_views for insert to authenticated
  with check (user_id = auth.uid() and public.is_org_member(org_id));
create policy grid_views_update on public.grid_views for update to authenticated
  using (user_id = auth.uid() and public.is_org_member(org_id))
  with check (user_id = auth.uid() and public.is_org_member(org_id));
create policy grid_views_delete on public.grid_views for delete to authenticated
  using (user_id = auth.uid() and public.is_org_member(org_id));
grant select, insert, update, delete on public.grid_views to authenticated;
