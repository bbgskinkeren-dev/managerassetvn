-- Log sistem (PRD 4.16): jenis, nilai, user, mesin, waktu.
-- Ditulis oleh pemicu DB (tidak bisa dilewati app). Klien tidak boleh insert/update/delete (sudah di-revoke di 0001).
-- Hanya admin yang boleh baca (policy system_log_select, 0001) dan hapus log lama (purge_system_log).

alter table public.system_log add column if not exists client text;   -- "mesin": User-Agent dari header PostgREST (null bila tak ada)
alter table public.system_log add column if not exists ref_id uuid;   -- id rekaman terkait (aset, personel, ...)
create index if not exists system_log_type_idx on public.system_log (org_id, log_type, created_at desc);

-- Tulis satu baris log. Hanya dipanggil dari fungsi pemicu / RPC di bawah.
create or replace function public.log_event(p_org uuid, p_type text, p_value text, p_ref uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_name text; v_client text;
begin
  if v_uid is not null then
    select coalesce(nullif(p.full_name, ''), u.email) into v_name
      from auth.users u left join public.profiles p on p.id = u.id where u.id = v_uid;
  end if;
  begin
    v_client := left(nullif((current_setting('request.headers', true))::json ->> 'user-agent', ''), 200);
  exception when others then v_client := null;
  end;
  insert into public.system_log (org_id, log_type, log_value, actor_id, actor_name, client, ref_id)
  values (p_org, p_type, left(p_value, 500), v_uid, v_name, v_client, p_ref);
end $$;

-- Pemicu umum untuk tabel data: argumen = awalan jenis, kolom nomor, kolom nama.
create or replace function public.tg_system_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  nj jsonb; oj jsonb; v_org uuid; v_id uuid; v_val text; v_cols text; v_arr text[];
  v_pre text := tg_argv[0];
begin
  nj := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  oj := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_org := coalesce(nj, oj) ->> 'org_id';
  v_id  := coalesce(nj, oj) ->> 'id';
  -- organisasi sedang dibuat (seed) atau dihapus (cascade): tidak dicatat
  if not exists (select 1 from public.organizations where id = v_org)
     or not exists (select 1 from public.org_members where org_id = v_org) then
    return null;
  end if;
  v_val := trim(concat_ws(' ', coalesce(nj, oj) ->> tg_argv[1], nullif(coalesce(nj, oj) ->> tg_argv[2], '')));

  if tg_op = 'INSERT' then
    perform public.log_event(v_org, v_pre || '.create', v_val, v_id);
  elsif tg_op = 'DELETE' then
    perform public.log_event(v_org, v_pre || '.purge', v_val, v_id);
  else
    if (oj ->> 'deleted_at') is null and (nj ->> 'deleted_at') is not null then
      perform public.log_event(v_org, v_pre || '.delete', v_val, v_id); return null;
    elsif (oj ->> 'deleted_at') is not null and (nj ->> 'deleted_at') is null then
      perform public.log_event(v_org, v_pre || '.restore', v_val, v_id); return null;
    end if;
    if (oj ->> 'disposed_on') is null and (nj ->> 'disposed_on') is not null then
      perform public.log_event(v_org, v_pre || '.dispose', v_val, v_id); return null;
    elsif (oj ->> 'disposed_on') is not null and (nj ->> 'disposed_on') is null then
      perform public.log_event(v_org, v_pre || '.reinstate', v_val, v_id); return null;
    end if;
    select string_agg(n.key, ', ' order by n.key) into v_cols
      from jsonb_each(nj) n join jsonb_each(oj) o using (key)
     where n.value is distinct from o.value and n.key <> 'updated_at';
    if v_cols is null then return null; end if;
    v_arr := string_to_array(v_cols, ', ');
    -- check-out/in, audit, servis sudah punya riwayat sendiri (asset_history): jangan gandakan
    if v_pre = 'asset'
       and v_arr && array['is_checked_out', 'audited_on', 'next_service_due_on']
       and v_arr <@ array['is_checked_out', 'custodian_id', 'checked_out_at', 'due_date', 'status_id', 'location_id', 'audited_on', 'next_service_due_on'] then
      return null;
    end if;
    perform public.log_event(v_org, v_pre || '.update', v_val || ' [' || v_cols || ']', v_id);
  end if;
  return null;
end $$;

create or replace function public.tg_system_log_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_uid uuid; v_email text;
begin
  v_org := case when tg_op = 'DELETE' then old.org_id else new.org_id end;
  v_uid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
  if not exists (select 1 from public.organizations where id = v_org) then return null; end if;
  select email into v_email from auth.users where id = v_uid;
  v_email := coalesce(v_email, v_uid::text);
  if tg_op = 'INSERT' then
    perform public.log_event(v_org, 'member.add', v_email || ' (' || new.role || ')', v_uid);
  elsif tg_op = 'UPDATE' then
    if new.role is distinct from old.role then
      perform public.log_event(v_org, 'member.role', v_email || ': ' || old.role || ' -> ' || new.role, v_uid);
    end if;
  else
    perform public.log_event(v_org, 'member.remove', v_email || ' (' || old.role || ')', v_uid);
  end if;
  return null;
end $$;

create or replace function public.tg_system_log_invite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_event(new.org_id, 'invite.create', new.email || ' (' || new.role || ')', new.id);
  elsif old.accepted_at is null and new.accepted_at is not null then
    perform public.log_event(new.org_id, 'invite.accept', new.email || ' (' || new.role || ')', new.id);
  end if;
  return null;
end $$;

create or replace function public.tg_system_log_settings() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_cols text;
begin
  select string_agg(n.key, ', ' order by n.key) into v_cols
    from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
   where n.value is distinct from o.value and n.key <> 'updated_at';
  if v_cols is not null then perform public.log_event(new.org_id, 'settings.update', v_cols); end if;
  return null;
end $$;

create trigger tg_log_assets            after insert or update or delete on public.assets            for each row execute function public.tg_system_log('asset', 'asset_number', 'name');
create trigger tg_log_personnel         after insert or update or delete on public.personnel         for each row execute function public.tg_system_log('personnel', 'personnel_number', 'first_name');
create trigger tg_log_vendors           after insert or update or delete on public.vendors           for each row execute function public.tg_system_log('vendor', 'vendor_number', 'name');
create trigger tg_log_asset_types       after insert or update or delete on public.asset_types       for each row execute function public.tg_system_log('type', 'name', '');
create trigger tg_log_locations         after insert or update or delete on public.locations         for each row execute function public.tg_system_log('location', 'name', '');
create trigger tg_log_personnel_groups  after insert or update or delete on public.personnel_groups  for each row execute function public.tg_system_log('group', 'name', '');
create trigger tg_log_loan_agreements   after insert or update or delete on public.loan_agreements   for each row execute function public.tg_system_log('loan_agreement', 'name', '');
create trigger tg_log_service_agreements after insert or update or delete on public.service_agreements for each row execute function public.tg_system_log('service_agreement', 'name', '');
create trigger tg_log_members           after insert or update or delete on public.org_members       for each row execute function public.tg_system_log_member();
create trigger tg_log_invites           after insert or update on public.org_invites                 for each row execute function public.tg_system_log_invite();
create trigger tg_log_settings          after update on public.org_settings                          for each row execute function public.tg_system_log_settings();

-- Admin menghapus log lama (minimal 30 hari). Penghapusan sendiri dicatat.
create or replace function public.purge_system_log(p_org uuid, p_days integer)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.has_org_role(p_org, array['admin']::public.org_role[]) then
    raise exception 'hanya admin' using errcode = '42501';
  end if;
  if p_days is null or p_days < 30 then
    raise exception 'minimal 30 hari' using errcode = '22023';
  end if;
  delete from public.system_log where org_id = p_org and created_at < now() - make_interval(days => p_days);
  get diagnostics n = row_count;
  perform public.log_event(p_org, 'log.purge', n || ' baris lebih tua dari ' || p_days || ' hari dihapus');
  return n;
end $$;

revoke all on function public.log_event(uuid, text, text, uuid) from public;
revoke all on function public.tg_system_log() from public;
revoke all on function public.tg_system_log_member() from public;
revoke all on function public.tg_system_log_invite() from public;
revoke all on function public.tg_system_log_settings() from public;
revoke all on function public.purge_system_log(uuid, integer) from public;
grant execute on function public.purge_system_log(uuid, integer) to authenticated;
