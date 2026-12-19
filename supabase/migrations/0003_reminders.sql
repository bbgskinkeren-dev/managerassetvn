-- Fase 2C: pengingat email otomatis (cron harian). Pengiriman memakai service_role di server (Vercel cron).

create table public.reminder_settings (
  org_id             uuid primary key references public.organizations(id) on delete cascade,
  enabled            boolean  not null default false,
  notify_borrowers   boolean  not null default true,   -- pinjaman terlambat -> email ke peminjam (personel.email)
  notify_staff       boolean  not null default true,   -- ringkasan harian -> admin + pengelola aset
  repeat_days        smallint not null default 7  check (repeat_days between 1 and 90),
  service_ahead_days smallint not null default 7  check (service_ahead_days between 0 and 90),
  warranty_ahead_days smallint not null default 30 check (warranty_ahead_days between 0 and 365),
  reply_to           text check (reply_to is null or (length(reply_to) <= 200 and reply_to ~ '^[^@[:space:]<>,;]+@[^@[:space:]<>,;]+\.[^@[:space:]<>,;]+$')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger reminder_settings_updated_at before update on public.reminder_settings
  for each row execute function public.set_updated_at();

-- Catatan kirim. Juga kunci anti-ganda: satu penerima, satu jenis, satu hari = satu email.
create table public.reminder_log (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  kind        text not null check (kind in ('borrower','staff')),
  recipient   text not null check (recipient = lower(recipient)),
  sent_on     date not null,
  item_count  integer not null default 0 check (item_count >= 0),
  created_at  timestamptz not null default now(),
  unique (org_id, kind, recipient, sent_on)
);
create index reminder_log_org_idx on public.reminder_log (org_id, sent_on desc);

alter table public.reminder_settings enable row level security;
alter table public.reminder_log      enable row level security;

create policy reminder_settings_select on public.reminder_settings for select to authenticated
  using (public.is_org_member(org_id));
create policy reminder_settings_insert on public.reminder_settings for insert to authenticated
  with check (public.has_org_role(org_id, array['admin']::public.org_role[]));
create policy reminder_settings_update on public.reminder_settings for update to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]))
  with check (public.has_org_role(org_id, array['admin']::public.org_role[]));

-- Log: admin hanya baca. Tulis HANYA lewat service_role (bypass RLS), tidak ada policy tulis.
create policy reminder_log_select on public.reminder_log for select to authenticated
  using (public.has_org_role(org_id, array['admin']::public.org_role[]));

-- Email admin + pengelola aset sebuah org. Membaca auth.users, jadi HANYA service_role yang boleh panggil.
create function public.reminder_staff_emails(p_org uuid)
returns table (user_id uuid, email text, role public.org_role)
language sql stable security definer set search_path = public, auth as $$
  select m.user_id, lower(u.email), m.role
  from public.org_members m join auth.users u on u.id = m.user_id
  where m.org_id = p_org and m.role in ('admin','manager') and u.email is not null
  order by m.created_at;
$$;
revoke all on function public.reminder_staff_emails(uuid) from public, anon, authenticated;
grant execute on function public.reminder_staff_emails(uuid) to service_role;


-- Hak tabel (Supabase biasanya sudah memberi default; dibuat eksplisit seperti 0001).
grant select, insert, update, delete on public.reminder_settings to authenticated;
grant select on public.reminder_log to authenticated;
revoke insert, update, delete on public.reminder_log from authenticated;
grant all on public.reminder_settings, public.reminder_log to service_role;
