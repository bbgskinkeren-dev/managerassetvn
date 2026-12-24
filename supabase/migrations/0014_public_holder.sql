-- Halaman publik (scan QR): tampilkan pemakai, jabatan, bagian, dan tanggal serah terima.
-- Siapa pun yang memegang link/QR bisa melihat data ini. Tanpa NIK, email, atau telepon.
create or replace function public.public_asset(p_token text) returns jsonb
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
    'holder', case when a.is_checked_out and a.disposed_on is null then (
      select jsonb_build_object(
        'name', concat_ws(' ', h.first_name, h.last_name),
        'job', j.display_text,
        'group', g.name,
        'since', (a.checked_out_at at time zone 'Asia/Jakarta')::date,
        'due', a.due_date)
      from personnel h
      left join picklist_values j on j.org_id = h.org_id and j.id = h.job_title_id
      left join personnel_groups g on g.org_id = h.org_id and g.id = h.group_id
      where h.org_id = a.org_id and h.id = a.custodian_id) end,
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
