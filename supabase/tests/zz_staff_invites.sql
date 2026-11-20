-- F11, staff invitations: only owner or coach create them; whoever accepts becomes a member of the team with
-- the role and the function, once; revoked or used links do nothing.

reset role;
create schema if not exists tests;
grant usage on schema tests to anon, authenticated;
create or replace function tests.ok(label text, condition boolean) returns void
language plpgsql as $$
begin
  if condition is not true then raise exception 'FAIL %', label; end if;
  raise notice 'ok - %', label;
end $$;
create or replace function tests.expect_error(label text, statement text, pattern text) returns void
language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlerrm !~* pattern then raise exception 'FAIL % : errore inatteso «%»', label, sqlerrm; end if;
    raise notice 'ok - %', label;
    return;
  end;
  raise exception 'FAIL % : nessun errore', label;
end $$;
grant execute on all functions in schema tests to anon, authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000ab1', 'coach-inv@example.test'),
  ('00000000-0000-0000-0000-000000000ab2', 'prep-inv@example.test'),
  ('00000000-0000-0000-0000-000000000ab3', 'altro-inv@example.test');
create table tests.inv_ids (key text primary key, id uuid, txt text);
grant select, insert, update on tests.inv_ids to authenticated, anon;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ab1'', false);'
\set as_prep 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ab2'', false);'
\set as_other 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ab3'', false);'
\set as_anon 'reset role; set role anon; select set_config(''request.jwt.claim.sub'', '''', false);'

:as_coach
insert into tests.inv_ids (key, id) values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.inv_ids where key = 'org'), 'U11', '2026/27') returning id)
  insert into tests.inv_ids (key, id) select 'team', id from t;
insert into tests.inv_ids (key, txt) values ('inv', public.create_invite((select id from tests.inv_ids where key = 'team'), 'staff', 'fitness'));
:as_anon
select tests.ok('chi apre il link vede squadra e ruolo prima di accettare',
  (select public.invite_info((select txt from tests.inv_ids where key = 'inv')) ->> 'team') = 'U11');
:as_other
select tests.expect_error('chi non è proprietario né allenatore non crea inviti',
  $q$select public.create_invite((select id from tests.inv_ids where key = 'team'), 'coach')$q$, 'permessi');
:as_prep
select tests.ok('accettando si entra nella squadra', public.accept_invite((select txt from tests.inv_ids where key = 'inv')) = (select id from tests.inv_ids where key = 'team'));
select tests.ok('con ruolo, funzione e nome', (select role = 'staff' and staff_function = 'fitness' and display_name = 'prep-inv@example.test'
  from public.members where user_id = '00000000-0000-0000-0000-000000000ab2'));
select tests.ok('il nuovo membro vede la squadra', (select count(*) from public.teams where id = (select id from tests.inv_ids where key = 'team')) = 1);
:as_other
select tests.expect_error('un invito si usa una volta sola',
  $q$select public.accept_invite((select txt from tests.inv_ids where key = 'inv'))$q$, 'già usato');
:as_coach
insert into tests.inv_ids (key, txt) values ('inv2', public.create_invite((select id from tests.inv_ids where key = 'team'), 'viewer'));
select public.revoke_invite((select txt from tests.inv_ids where key = 'inv2'));
:as_other
select tests.expect_error('un invito revocato non vale',
  $q$select public.accept_invite((select txt from tests.inv_ids where key = 'inv2'))$q$, 'revocato');
reset role;
delete from public.orgs where id = (select id from tests.inv_ids where key = 'org');
