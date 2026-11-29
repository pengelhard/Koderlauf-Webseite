-- Additive change log for Fassjagd-Admin assignments that Race Result does not store.
-- test.koderlauf.de and koderlauf.de share this Supabase project. Do NOT apply this
-- migration to the live project without an explicit OK: the table would exist in the
-- shared (prod) database. The application treats a missing table as a skipped log
-- and still saves the group assignment.

create table if not exists public.racesolution_aenderungen (
  id bigint generated always as identity primary key,
  geaendert_am date not null default ((timezone('Europe/Berlin', now()))::date),
  startnr text,
  name text not null default '',
  feld text not null,
  alt text,
  neu text,
  quelle text not null default 'Fassjagd-Admin',
  person_id text,
  created_at timestamptz not null default now()
);

comment on table public.racesolution_aenderungen is
  'Änderungsprotokoll für Race Result: Zuweisungen aus dem Fassjagd-Admin.';

alter table public.racesolution_aenderungen enable row level security;

revoke all on table public.racesolution_aenderungen from anon, authenticated, public;

grant select, insert, update, delete on table public.racesolution_aenderungen to service_role;

do $$
begin
  grant usage, select on sequence public.racesolution_aenderungen_id_seq to service_role;
exception
  when undefined_object then
    null;
end $$;
