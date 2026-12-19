-- Fase 2D: perjanjian pinjam + kontrak servis. Tabel sudah ada di 0001; di sini hanya pengaman data.

alter table public.loan_agreements
  add constraint loan_agreements_name_chk check (length(btrim(name)) between 1 and 120);
create unique index loan_agreements_name_uq on public.loan_agreements (org_id, lower(btrim(name)));

alter table public.service_agreements
  add constraint service_agreements_len_chk check (
    coalesce(length(agreement_number), 0) <= 60 and coalesce(length(description), 0) <= 500 and coalesce(length(notes), 0) <= 2000);
create unique index service_agreements_number_uq on public.service_agreements (org_id, lower(btrim(agreement_number)))
  where agreement_number is not null and btrim(agreement_number) <> '';
create index service_agreements_exp_idx on public.service_agreements (org_id, expires_on);
create index assets_loan_agr_idx on public.assets (org_id, loan_agreement_id) where loan_agreement_id is not null;
create index assets_svc_agr_idx  on public.assets (org_id, service_agreement_id) where service_agreement_id is not null;
