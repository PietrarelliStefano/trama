-- Corsia 6, G1 (docs/PIANO_GIOCATORI.md §3.4): accounts of players and guardians behind the switch, consents from the
-- app with age and notice version, invitation limits.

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
  ('00000000-0000-0000-0000-00000000a6a1', 'coach-g1@example.test'),
  ('00000000-0000-0000-0000-00000000a6a2', 'adulto-g1@example.test'),
  ('00000000-0000-0000-0000-00000000a6a3', 'genitore-g1@example.test'),
  ('00000000-0000-0000-0000-00000000a6a4', 'minore-g1@example.test'),
  ('00000000-0000-0000-0000-00000000a6a5', 'estraneo-g1@example.test');
create table tests.g1 (key text primary key, id uuid, txt text);
grant select, insert, update on tests.g1 to authenticated, anon;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000a6a1'', false);'
\set as_adult 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000a6a2'', false);'
\set as_parent 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000a6a3'', false);'
\set as_minor 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000a6a4'', false);'
\set as_other 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000a6a5'', false);'
\set as_anon 'reset role; set role anon; select set_config(''request.jwt.claim.sub'', '''', false);'

:as_coach
insert into tests.g1 (key, id) values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.g1 where key = 'org'), 'Juniores', '2026/27') returning id)
  insert into tests.g1 (key, id) select 'team', id from t;
-- An adult for sure (born 2000), a minor of 16 (14 for sure: own account allowed), a child of 12, one without a year.
with p as (insert into public.players (team_id, first_name, last_name, birth_year) values
  ((select id from tests.g1 where key = 'team'), 'Primo', 'Adulto', 2000) returning id) insert into tests.g1 (key, id) select 'adult', id from p;
with p as (insert into public.players (team_id, first_name, last_name, birth_year) values
  ((select id from tests.g1 where key = 'team'), 'Secondo', 'Minore', extract(year from now())::integer - 16) returning id) insert into tests.g1 (key, id) select 'minor', id from p;
with p as (insert into public.players (team_id, first_name, last_name, birth_year) values
  ((select id from tests.g1 where key = 'team'), 'Terzo', 'Bambino', extract(year from now())::integer - 12) returning id) insert into tests.g1 (key, id) select 'child', id from p;
with p as (insert into public.players (team_id, first_name, last_name) values
  ((select id from tests.g1 where key = 'team'), 'Quarto', 'Senzanno') returning id) insert into tests.g1 (key, id) select 'noyear', id from p;
insert into public.availability (player_id, status, from_date, note) values ((select id from tests.g1 where key = 'minor'), 'injured', '2026-11-01', 'nota dello staff');

-- ── switch off ─────────────────────────────────────────────────────────
select tests.expect_error('spento: nessun invito per i giocatori',
  $q$select public.create_player_invite((select id from tests.g1 where key = 'adult'), 'player')$q$, 'non sono attivi');
select tests.ok('spento: l''app non vede interruttori accesi', public.org_features((select id from tests.g1 where key = 'org')) = '{}');
-- A link left from a test (written by hand) opens nothing while the switch is off.
reset role;
update public.players set user_id = '00000000-0000-0000-0000-00000000a6a2' where id = (select id from tests.g1 where key = 'adult');
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.g1 where key = 'org'), (select id from tests.g1 where key = 'team'), '00000000-0000-0000-0000-00000000a6a2', 'player');
:as_adult
select tests.ok('spento: un collegamento rimasto non vede né giocatore né squadra né calendario',
  (select count(*) from public.players) = 0 and (select count(*) from public.teams) = 0 and public.my_players() = '[]'::jsonb);
select tests.expect_error('spento: nessun consenso dall''app',
  $q$select public.grant_consent((select id from tests.g1 where key = 'adult'), 'wellness', 'bozza-2026-12')$q$, 'permessi');
reset role;
update public.players set user_id = null where id = (select id from tests.g1 where key = 'adult');
delete from public.members where user_id = '00000000-0000-0000-0000-00000000a6a2';

-- ── switch on ──────────────────────────────────────────────────────────
insert into private.org_features (org_id, feature, enabled_by) values ((select id from tests.g1 where key = 'org'), 'players', 'test');
:as_coach
select tests.ok('acceso: l''app lo sa', public.org_features((select id from tests.g1 where key = 'org')) = '{players}');
select tests.expect_error('nessun account suo sotto i 14 anni',
  $q$select public.create_player_invite((select id from tests.g1 where key = 'child'), 'player')$q$, '14 anni');
select tests.expect_error('senza anno di nascita nessun account suo',
  $q$select public.create_player_invite((select id from tests.g1 where key = 'noyear'), 'player')$q$, '14 anni');
insert into tests.g1 (key, txt) values
  ('inv_adult', public.create_player_invite((select id from tests.g1 where key = 'adult'), 'player')),
  ('inv_parent', public.create_player_invite((select id from tests.g1 where key = 'minor'), 'guardian')),
  ('inv_minor', public.create_player_invite((select id from tests.g1 where key = 'minor'), 'player'));
:as_other
select tests.expect_error('chi non è dello staff non crea inviti',
  $q$select public.create_player_invite((select id from tests.g1 where key = 'adult'), 'guardian')$q$, 'permessi');
:as_anon
select tests.ok('il link mostra squadra, nome e iniziale, ruolo',
  public.player_invite_info((select txt from tests.g1 where key = 'inv_parent'))
    = jsonb_build_object('team', 'Juniores', 'player', 'Secondo M.', 'role', 'guardian',
                         'expiresAt', (public.player_invite_info((select txt from tests.g1 where key = 'inv_parent')) -> 'expiresAt')));
:as_coach
select tests.expect_error('lo staff non accetta un invito da giocatore per la propria squadra',
  $q$select public.accept_player_invite((select txt from tests.g1 where key = 'inv_adult'))$q$, 'staff');
:as_adult
select tests.ok('il maggiorenne entra come giocatore',
  public.accept_player_invite((select txt from tests.g1 where key = 'inv_adult')) = (select id from tests.g1 where key = 'adult'));
select tests.ok('e vede solo sé stesso, la squadra e il calendario',
  (select array_agg(last_name) from public.players) = array['Adulto'] and (select count(*) from public.teams) = 1);
select tests.ok('my_players dice giocatore e maggiorenne',
  (public.my_players() -> 0 ->> 'role') = 'player' and (public.my_players() -> 0 ->> 'adult')::boolean
  and (public.my_players() -> 0 ->> 'policyVersion') = 'bozza-2026-12');
select tests.expect_error('una versione dell''informativa diversa da quella corrente si rifiuta',
  $q$select public.grant_consent((select id from tests.g1 where key = 'adult'), 'wellness', 'vecchia')$q$, 'informativa');
select public.grant_consent((select id from tests.g1 where key = 'adult'), 'wellness', 'bozza-2026-12');
select tests.ok('il maggiorenne dà il consenso come giocatore',
  (select granted_as from public.consents where player_id = (select id from tests.g1 where key = 'adult') and revoked_at is null) = 'player');
select tests.expect_error('un invito si usa una volta',
  $q$select public.accept_player_invite((select txt from tests.g1 where key = 'inv_adult'))$q$, 'già usato');

:as_minor
select public.accept_player_invite((select txt from tests.g1 where key = 'inv_minor'));
select tests.expect_error('il minore non dà consensi',
  $q$select public.grant_consent((select id from tests.g1 where key = 'minor'), 'wellness', 'bozza-2026-12')$q$, 'genitore');
select tests.ok('il giocatore minore vede la propria disponibilità', (select count(*) from public.availability) = 1);

:as_parent
select public.accept_player_invite((select txt from tests.g1 where key = 'inv_parent'));
select tests.ok('il genitore vede solo il figlio', (select array_agg(last_name) from public.players) = array['Minore']);
select tests.ok('il genitore non vede la rosa né i membri dello staff', (select count(*) from public.members) = 1);
select public.grant_consent((select id from tests.g1 where key = 'minor'), 'video', 'bozza-2026-12');
select tests.ok('il genitore dà il consenso video come genitore',
  (select granted_as from public.consents where player_id = (select id from tests.g1 where key = 'minor') and kind = 'video' and revoked_at is null) = 'guardian');
:as_minor
select tests.expect_error('il minore non revoca il consenso del genitore',
  $q$select public.revoke_consent((select id from tests.g1 where key = 'minor'), 'video')$q$, 'permessi');
:as_parent
select public.revoke_consent((select id from tests.g1 where key = 'minor'), 'video');
select tests.ok('il genitore revoca in un tocco',
  not exists (select 1 from public.consents where player_id = (select id from tests.g1 where key = 'minor') and kind = 'video' and revoked_at is null));

:as_other
select tests.ok('un estraneo non vede nulla', (select count(*) from public.players) = 0 and public.my_players() = '[]'::jsonb
  and public.player_accounts((select id from tests.g1 where key = 'team')) = '[]'::jsonb);

-- ── staff view, unlink, limit ──────────────────────────────────────────
:as_coach
select tests.ok('lo staff vede account e consensi per giocatore',
  jsonb_array_length((select e -> 'accounts' from jsonb_array_elements(public.player_accounts((select id from tests.g1 where key = 'team'))) e
                      where e ->> 'playerId' = (select id::text from tests.g1 where key = 'minor'))) = 2);
select public.revoke_player_access((select id from tests.g1 where key = 'minor'), '00000000-0000-0000-0000-00000000a6a3');
:as_parent
select tests.ok('scollegato, il genitore non vede più il figlio', (select count(*) from public.players) = 0 and (select count(*) from public.members) = 0);
reset role;
update public.plan_limits set value = '2' where module = 'train' and tier = 'pro' and key = 'player_accounts_max';
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.g1 where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
select tests.expect_error('oltre il limite degli account dei giocatori si rifiuta',
  $q$select public.create_player_invite((select id from tests.g1 where key = 'child'), 'guardian')$q$, 'finiti');
select tests.ok('un altro invito per un giocatore già con account non conta due volte',
  length(public.create_player_invite((select id from tests.g1 where key = 'adult'), 'guardian')) = 22);
reset role;
update public.plan_limits set value = '35' where module = 'train' and tier = 'pro' and key = 'player_accounts_max';

-- ── switch off again: everything closes ────────────────────────────────
delete from private.org_features where org_id = (select id from tests.g1 where key = 'org');
:as_adult
select tests.ok('rispento, il giocatore non vede più nulla', (select count(*) from public.players) = 0 and public.my_players() = '[]'::jsonb);
:as_anon
select tests.ok('rispento, i link aperti non dicono nulla', public.player_invite_info((select txt from tests.g1 where key = 'inv_minor')) is null);

reset role;
delete from public.orgs where id = (select id from tests.g1 where key = 'org');
