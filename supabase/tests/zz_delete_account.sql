-- C7: deleting one's own account. The team data left to other members keep no author; an organisation with no other
-- member goes with the account; the only owner of an organisation with other members must pass ownership first.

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

-- solo: alone in their organisations; owner: owner of the club; coach: member of the club, writes in it.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000c7a01', 'solo-c7@example.test'),
  ('00000000-0000-0000-0000-0000000c7a02', 'owner-c7@example.test'),
  ('00000000-0000-0000-0000-0000000c7a03', 'coach-c7@example.test');
create table tests.del_ids (key text primary key, id uuid);
grant select, insert on tests.del_ids to authenticated;
\set as_solo 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c7a01'', false);'
\set as_owner 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c7a02'', false);'
\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000c7a03'', false);'

:as_solo
insert into tests.del_ids values ('solo_org', public.ensure_personal_org());
:as_owner
insert into tests.del_ids values ('club', public.ensure_personal_org());
:as_coach
insert into tests.del_ids values ('coach_org', public.ensure_personal_org());
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
select o.id, m, 'pro', 'active', 'manual'
from tests.del_ids o cross join unnest(array['train', 'board']) m
where o.key in ('solo_org', 'club', 'coach_org')
on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
insert into public.members (org_id, user_id, role)
values ((select id from tests.del_ids where key = 'club'), '00000000-0000-0000-0000-0000000c7a03', 'coach');

-- The data of each organisation, written by who is signed in (the triggers take the author from there).
:as_solo
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.del_ids where key = 'solo_org'), 'U15 Sola', '2026/27') returning id)
  insert into tests.del_ids select 'solo_team', id from t;
with p as (insert into public.players (team_id, last_name) values ((select id from tests.del_ids where key = 'solo_team'), 'Giocatore Uno') returning id)
  insert into tests.del_ids select 'solo_player', id from p;
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.del_ids where key = 'solo_team'), 'training', '2026-11-24 18:00+01') returning id)
  insert into tests.del_ids select 'solo_event', id from e;
insert into public.sessions (event_id, focus) values ((select id from tests.del_ids where key = 'solo_event'), 'Uscita');
insert into public.consents (player_id, kind, granted_as, policy_version) values ((select id from tests.del_ids where key = 'solo_player'), 'wellness', 'staff', '2026-11');
insert into public.drills (org_id, name) values ((select id from tests.del_ids where key = 'solo_org'), 'Rondo solo');

:as_owner
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.del_ids where key = 'club'), 'U17 Club', '2026/27') returning id)
  insert into tests.del_ids select 'club_team', id from t;
with p as (insert into public.players (team_id, last_name) values ((select id from tests.del_ids where key = 'club_team'), 'Giocatore Due') returning id)
  insert into tests.del_ids select 'club_player', id from p;
with e as (insert into public.events (team_id, kind, starts_at) values ((select id from tests.del_ids where key = 'club_team'), 'training', '2026-11-24 18:00+01') returning id)
  insert into tests.del_ids select 'club_event', id from e;

:as_coach
insert into public.consents (player_id, kind, granted_as, policy_version) values ((select id from tests.del_ids where key = 'club_player'), 'wellness', 'staff', '2026-11');
insert into public.wellness (player_id, day, sleep, stress, fatigue, soreness, source)
values ((select id from tests.del_ids where key = 'club_player'), (now() at time zone 'Europe/Rome')::date, 2, 2, 2, 2, 'staff');
insert into public.drills (org_id, name) values ((select id from tests.del_ids where key = 'club'), 'Rondo del coach');
insert into public.session_ratings (event_id, player_id, value) values ((select id from tests.del_ids where key = 'club_event'), (select id from tests.del_ids where key = 'club_player'), 3);
insert into public.evaluations (player_id, template_snapshot, evaluated_on, scores) values ((select id from tests.del_ids where key = 'club_player'), '[]', '2026-11-20', '{"pass": 4}');
insert into public.week_models (team_id, name, sessions) values ((select id from tests.del_ids where key = 'club_team'), 'Settimana tipo', '[]');
select public.create_invite((select id from tests.del_ids where key = 'club_team'), 'viewer');
select public.create_share('session', (select id from tests.del_ids where key = 'club_event'));

-- ── the only owner with other members ──
:as_owner
select tests.expect_error('l''unico proprietario di una società con altri membri passa prima la proprietà',
  'select public.delete_my_account()', 'unico proprietario di');
select tests.ok('la società e il suo proprietario restano',
  exists (select 1 from public.orgs where id = (select id from tests.del_ids where key = 'club')));

-- ── a member of a club: their work stays, without their name ──
:as_coach
select public.delete_my_account();
reset role;
select tests.ok('l''account del coach non c''è più',
  not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000c7a03'));
select tests.ok('la sua organizzazione personale se ne va con lui',
  not exists (select 1 from public.orgs where id = (select id from tests.del_ids where key = 'coach_org')));
select tests.ok('non è più membro del club',
  not exists (select 1 from public.members where user_id = '00000000-0000-0000-0000-0000000c7a03'));
select tests.ok('consenso, benessere, esercizio, voto, valutazione e modello restano al club, senza autore',
  (select granted_by is null from public.consents where player_id = (select id from tests.del_ids where key = 'club_player'))
  and (select entered_by is null from public.wellness where player_id = (select id from tests.del_ids where key = 'club_player'))
  and (select created_by is null from public.drills where name = 'Rondo del coach')
  and (select rater is null from public.session_ratings where player_id = (select id from tests.del_ids where key = 'club_player'))
  and (select evaluator is null from public.evaluations where player_id = (select id from tests.del_ids where key = 'club_player'))
  and (select created_by is null from public.week_models where name = 'Settimana tipo'));
select tests.ok('i link condivisi e gli inviti che aveva creato non ci sono più',
  not exists (select 1 from public.share_links where target_id = (select id from tests.del_ids where key = 'club_event'))
  and not exists (select 1 from public.invites where team_id = (select id from tests.del_ids where key = 'club_team')));

-- ── alone: the organisation goes with the account, nothing left behind ──
:as_solo
select public.delete_my_account();
reset role;
select tests.ok('account e organizzazione eliminati',
  not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000c7a01')
  and not exists (select 1 from public.orgs where id = (select id from tests.del_ids where key = 'solo_org')));
select tests.ok('nessuna riga orfana: squadra, giocatori, eventi, sedute, consensi, esercizi',
  not exists (select 1 from public.teams where id = (select id from tests.del_ids where key = 'solo_team'))
  and not exists (select 1 from public.players where id = (select id from tests.del_ids where key = 'solo_player'))
  and not exists (select 1 from public.events where id = (select id from tests.del_ids where key = 'solo_event'))
  and not exists (select 1 from public.sessions where event_id = (select id from tests.del_ids where key = 'solo_event'))
  and not exists (select 1 from public.consents where player_id = (select id from tests.del_ids where key = 'solo_player'))
  and not exists (select 1 from public.drills where name = 'Rondo solo'));

-- ── without signing in ──
reset role;
set role anon;
select tests.expect_error('senza accesso non si elimina nulla', 'select public.delete_my_account()', 'permission denied|accesso');
reset role;

-- Other files count rows of the whole database: leave nothing behind.
delete from public.orgs where id = (select id from tests.del_ids where key = 'club');
delete from auth.users where id = '00000000-0000-0000-0000-0000000c7a02';
