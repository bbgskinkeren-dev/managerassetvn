-- Riwayat serah terima di halaman scan QR + TTD pemakai dengan PIN 6 digit (maks 5 salah).
create table public.ba_signatures (
  history_id uuid primary key references public.asset_history(id) on delete cascade,
  org_id uuid not null,
  pin text not null,
  tries int not null default 0,
  signature text,
  signed_at timestamptz
);
alter table public.ba_signatures enable row level security;
revoke all on public.ba_signatures from anon, authenticated;
grant select on public.ba_signatures to authenticated;
create policy ba_read on public.ba_signatures for select to authenticated
  using (public.has_org_role(org_id, array['admin','manager','operator']::public.org_role[]));

-- satu PIN per Berita Acara (transaksi + pemakai yang sama)
create function public.ba_new_pin() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into ba_signatures (history_id, org_id, pin) values (new.id, new.org_id, coalesce(
    (select b.pin from ba_signatures b join asset_history h on h.id = b.history_id
      where h.org_id = new.org_id and h.created_at = new.created_at and h.entry_type = new.entry_type
        and h.personnel_id is not distinct from new.personnel_id limit 1),
    lpad((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 7))::bit(28)::int % 1000000)::text, 6, '0')));
  return new;
end $$;
create trigger ba_pin after insert on public.asset_history for each row
  when (new.entry_type in ('check_out', 'check_in')) execute function public.ba_new_pin();

-- transaksi lama ikut diberi PIN
insert into public.ba_signatures (history_id, org_id, pin)
select id, org_id, lpad((('x' || substr(md5(gen_random_uuid()::text || created_at || coalesce(personnel_id::text, '')), 1, 7))::bit(28)::int % 1000000)::text, 6, '0')
from (select h.*, first_value(id) over (partition by org_id, created_at, entry_type, personnel_id order by id) as f
      from public.asset_history h where entry_type in ('check_out', 'check_in')) x;
update public.ba_signatures b set pin = f.pin from public.asset_history h, public.asset_history h2, public.ba_signatures f
 where h.id = b.history_id and h2.org_id = h.org_id and h2.created_at = h.created_at and h2.entry_type = h.entry_type
   and h2.personnel_id is not distinct from h.personnel_id and f.history_id = h2.id
   and h2.id = (select id from public.asset_history z where z.org_id = h.org_id and z.created_at = h.created_at and z.entry_type = h.entry_type
                 and z.personnel_id is not distinct from h.personnel_id order by id limit 1);

create function public.public_history(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]'::jsonb) from (
    select h.id, h.entry_type as type, h.created_at as at, concat_ws(' ', p.first_name, p.last_name) as name,
           g.name as "group", b.signed_at
    from assets a
    join asset_history h on h.org_id = a.org_id and h.asset_id = a.id and h.entry_type in ('check_out', 'check_in')
    left join personnel p on p.org_id = h.org_id and p.id = h.personnel_id
    left join personnel_groups g on g.org_id = p.org_id and g.id = p.group_id
    left join ba_signatures b on b.history_id = h.id
    where a.public_token = p_token and a.public_page and a.deleted_at is null
    order by h.created_at desc limit 30) x
$$;

create function public.public_sign(p_token text, p_history uuid, p_pin text, p_signature text) returns text
language plpgsql security definer set search_path = public as $$
declare h asset_history; b ba_signatures; ids uuid[];
begin
  select x.* into h from asset_history x join assets a on a.org_id = x.org_id and a.id = x.asset_id
   where x.id = p_history and a.public_token = p_token and a.public_page and a.deleted_at is null;
  if h.id is null then return 'invalid'; end if;
  select * into b from ba_signatures where history_id = h.id for update;
  if b.history_id is null then return 'invalid'; end if;
  if b.signed_at is not null then return 'signed'; end if;
  if b.tries >= 5 then return 'locked'; end if;
  if coalesce(length(p_signature), 0) > 200000 or p_signature is null or p_signature not like 'data:image/png;base64,%' then return 'invalid'; end if;
  select array_agg(id) into ids from asset_history z where z.org_id = h.org_id and z.created_at = h.created_at
     and z.entry_type = h.entry_type and z.personnel_id is not distinct from h.personnel_id;
  if b.pin is distinct from p_pin then
    update ba_signatures set tries = tries + 1 where history_id = any (ids);
    return 'pin';
  end if;
  update ba_signatures set signature = p_signature, signed_at = now() where history_id = any (ids);
  return 'ok';
end $$;
revoke all on function public.public_history(text), public.public_sign(text, uuid, text, text), public.ba_new_pin() from public;
grant execute on function public.public_history(text), public.public_sign(text, uuid, text, text) to anon, authenticated;
