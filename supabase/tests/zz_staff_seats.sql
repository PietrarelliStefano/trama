-- Staff seats (F11, 22/11): Train Pro 4 per team counting open invitations, Club unlimited, nothing counted without Train.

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
  ('00000000-0000-0000-0000-000000000f91', 'mister-posti@example.test'),
  ('00000000-0000-0000-0000-000000000f92', 'vice-posti@example.test'),
  ('00000000-0000-0000-0000-000000000f93', 'prep-posti@example.test'),
  ('00000000-0000-0000-0000-000000000f94', 'portieri-posti@example.test'),
  ('00000000-0000-0000-0000-000000000f95', 'quinto-posti@example.test'),
  ('00000000-0000-0000-0000-000000000f96', 'osservatore-posti@example.test');
create table tests.seat_ids (key text primary key, id uuid, txt text);
grant select, insert on tests.seat_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000f91'', false);'
\set as_vice 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000f92'', false);'
\set as_prep 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000f93'', false);'

:as_coach
insert into tests.seat_ids (key, id) values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.seat_ids where key = 'org'), 'U17 Posti', '2026/27') returning id)
  insert into tests.seat_ids (key, id) select 'team', id from t;
select tests.ok('Train gratuito (ogni organizzazione nuova dal 24/11): 4 posti', (select seats = 4 from public.team_staff_seats((select id from tests.seat_ids where key = 'team'))));
reset role;
delete from public.entitlements where org_id = (select id from tests.seat_ids where key = 'org') and module = 'train';
:as_coach
select tests.ok('senza Train nessun limite di posti', (select seats from public.team_staff_seats((select id from tests.seat_ids where key = 'team'))) is null);

reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.seat_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
select tests.ok('Train Pro: 4 posti, uno già del mister', (select seats = 4 and used = 1 from public.team_staff_seats((select id from tests.seat_ids where key = 'team'))));
insert into tests.seat_ids (key, txt) values ('i1', public.create_invite((select id from tests.seat_ids where key = 'team'), 'staff', 'assistant'));
insert into tests.seat_ids (key, txt) values ('i2', public.create_invite((select id from tests.seat_ids where key = 'team'), 'staff', 'fitness'));
insert into tests.seat_ids (key, txt) values ('i3', public.create_invite((select id from tests.seat_ids where key = 'team'), 'coach', null));
select tests.expect_error('il quinto invito dello staff non si crea (contano gli inviti aperti)',
  $q$select public.create_invite((select id from tests.seat_ids where key = 'team'), 'staff', 'goalkeeping')$q$, 'posti dello staff finiti');
insert into tests.seat_ids (key, txt) values ('v1', public.create_invite((select id from tests.seat_ids where key = 'team'), 'viewer', null));
select tests.ok('un osservatore non occupa un posto', (select used = 4 from public.team_staff_seats((select id from tests.seat_ids where key = 'team'))));

:as_vice
select public.accept_invite((select txt from tests.seat_ids where key = 'i1'));
:as_prep
select public.accept_invite((select txt from tests.seat_ids where key = 'i2'));
:as_coach
select tests.ok('accettati due inviti i posti restano quattro (due membri e un invito aperto più il mister)',
  (select used = 4 from public.team_staff_seats((select id from tests.seat_ids where key = 'team'))));
select public.revoke_invite((select txt from tests.seat_ids where key = 'i3'));
select tests.ok('revocato l''invito il posto si libera', (select used = 3 from public.team_staff_seats((select id from tests.seat_ids where key = 'team'))));

reset role;
insert into public.members (org_id, team_id, user_id, role, staff_function) values
  ((select id from tests.seat_ids where key = 'org'), (select id from tests.seat_ids where key = 'team'), '00000000-0000-0000-0000-000000000f94', 'staff', 'goalkeeping');
select tests.expect_error('aggiunto a mano, il quinto membro dello staff viene rifiutato',
  $q$insert into public.members (org_id, team_id, user_id, role) values ((select id from tests.seat_ids where key = 'org'), (select id from tests.seat_ids where key = 'team'), '00000000-0000-0000-0000-000000000f95', 'staff')$q$,
  'posti dello staff finiti');
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.seat_ids where key = 'org'), (select id from tests.seat_ids where key = 'team'), '00000000-0000-0000-0000-000000000f96', 'viewer');
select tests.expect_error('promuovere un osservatore a staff con i posti finiti viene rifiutato',
  $q$update public.members set role = 'staff' where user_id = '00000000-0000-0000-0000-000000000f96'$q$, 'posti dello staff finiti');
update public.members set staff_function = 'analyst' where user_id = '00000000-0000-0000-0000-000000000f93';
select tests.ok('cambiare la funzione di chi ha già un posto si può', (select staff_function from public.members where user_id = '00000000-0000-0000-0000-000000000f93') = 'analyst');

update public.entitlements set tier = 'club' where org_id = (select id from tests.seat_ids where key = 'org') and module = 'train';
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.seat_ids where key = 'org'), (select id from tests.seat_ids where key = 'team'), '00000000-0000-0000-0000-000000000f95', 'staff');
select tests.ok('con il piano Club nessun limite', (select count(*) from public.members where org_id = (select id from tests.seat_ids where key = 'org') and role in ('owner', 'coach', 'staff')) = 5);
delete from public.orgs where id = (select id from tests.seat_ids where key = 'org');
