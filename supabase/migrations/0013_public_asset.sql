-- Halaman publik per aset (dibuka lewat scan QR). Tanpa login, hanya kolom aman.
-- Token acak 122 bit; nomor aset tidak cukup untuk membuka halaman.
alter table public.assets
  add column public_token text not null default replace(gen_random_uuid()::text, '-', ''),
  add column public_page  boolean not null default true;
alter table public.assets add constraint assets_public_token_chk check (public_token ~ '^[0-9a-f]{32}$');
create unique index assets_public_token_uq on public.assets (public_token);

-- SECURITY DEFINER: anon tetap tanpa hak baca tabel. TIDAK mengembalikan harga/biaya,
-- orang (peminjam, teknisi), no. seri, catatan, deskripsi/komentar servis, atau lampiran.
create function public.public_asset(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'org', o.name,
    'number', a.asset_number,
    'name', a.name,
    'type', t.name,
    'location', l.name,
    'brand', a.brand,
    'model', a.model,
    'condition', c.display_text,
    'status', s.display_text,
    'disposed', a.disposed_on is not null,
    'in_use', a.is_checked_out,
    'next_service', a.next_service_due_on,
    'services', coalesce((
      select jsonb_agg(jsonb_build_object('type', x.type, 'completed_on', x.completed_on, 'due_on', x.due_on) order by x.sort desc)
      from (select p.display_text as type, e.completed_on, e.due_on, coalesce(e.completed_on, e.due_on) as sort
              from service_entries e
              left join picklist_values p on p.org_id = e.org_id and p.id = e.service_type_id
             where e.org_id = a.org_id and e.asset_id = a.id
             order by coalesce(e.completed_on, e.due_on) desc limit 10) x), '[]'::jsonb))
  from assets a
  join organizations o on o.id = a.org_id
  left join asset_types t on t.org_id = a.org_id and t.id = a.asset_type_id
  left join locations l on l.org_id = a.org_id and l.id = a.location_id
  left join picklist_values c on c.org_id = a.org_id and c.id = a.condition_id
  left join picklist_values s on s.org_id = a.org_id and s.id = a.status_id
  where a.public_token = p_token and a.public_page and a.deleted_at is null
$$;
revoke all on function public.public_asset(text) from public;
grant execute on function public.public_asset(text) to anon, authenticated;
