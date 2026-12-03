-- Corsia 6, G4 (docs/PIANO_GIOCATORI.md §6): clips in the sessions behind the `clips` switch, releases of the club,
-- `video` consent for minors, groups of the session, limits, expiry.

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
  ('00000000-0000-0000-0000-00000000c4a1', 'coach-g4@example.test'),
  ('00000000-0000-0000-0000-00000000c4a2', 'adulto-g4@example.test'),
  ('00000000-0000-0000-0000-00000000c4a3', 'genitore-g4@example.test');
create table tests.g4 (key text primary key, id uuid);
grant select, insert on tests.g4 to authenticated;
-- Clip calls with fixed ids: `n` → ...c40n.
create function tests.clip(p_event uuid, n integer, p_group text default 'main', p_seconds integer default 20)
returns void language sql as $$
  select null::void from (select public.add_session_clip(p_event, ('00000000-0000-0000-0000-0000000c40' || lpad(n::text, 2, '0'))::uuid,
    'Clip ' || n, p_group, p_seconds, 2000000)) x
$$;
grant execute on function tests.clip(uuid, integer, text, integer) to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000c4a1'', false);'
\set as_adult 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000c4a2'', false);'
\set as_parent 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-00000000c4a3'', false);'

:as_coach
insert into tests.g4 values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.g4 where key = 'org'), 'Juniores', '2026/27') returning id)
  insert into tests.g4 select 'team', id from t;
with p as (insert into public.players (team_id, first_name, last_name, birth_year, user_id) values
  ((select id from tests.g4 where key = 'team'), 'Primo', 'Adulto', 2000, '00000000-0000-0000-0000-00000000c4a2') returning id)
  insert into tests.g4 select 'adult', id from p;
with p as (insert into public.players (team_id, first_name, last_name, birth_year) values
  ((select id from tests.g4 where key = 'team'), 'Secondo', 'Minore', 2011) returning id)
  insert into tests.g4 select 'minor', id from p;
insert into public.player_guardians values ((select id from tests.g4 where key = 'minor'), '00000000-0000-0000-0000-00000000c4a3');
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values
  ((select id from tests.g4 where key = 'team'), 'training', now() - interval '1 day', 90) returning id) insert into tests.g4 select 's', id from e;
with e as (insert into public.events (team_id, kind, starts_at, duration_min) values
  ((select id from tests.g4 where key = 'team'), 'training', now() - interval '61 days', 90) returning id) insert into tests.g4 select 'old', id from e;
with e as (insert into public.events (team_id, kind, starts_at) values
  ((select id from tests.g4 where key = 'team'), 'match', now() + interval '2 days') returning id) insert into tests.g4 select 'm', id from e;
reset role;
-- The minor is in the extra group «g2»; the adult in the main one (the rest).
insert into public.sessions (event_id, doc) values ((select id from tests.g4 where key = 's'), jsonb_build_object(
  'schema', 'session/3', 'groups', jsonb_build_array(
    jsonb_build_object('id', 'main', 'name', 'Principale', 'kind', 'main', 'playerIds', 'rest', 'items', '[]'::jsonb),
    jsonb_build_object('id', 'g2', 'name', 'Recupero', 'kind', 'recovery',
                       'playerIds', jsonb_build_array((select id from tests.g4 where key = 'minor')), 'items', '[]'::jsonb))));
select tests.ok('gruppo della seduta: il minore in «g2», l''adulto nel principale',
  private.session_group_of((select id from tests.g4 where key = 's'), (select id from tests.g4 where key = 'minor')) = 'g2'
  and private.session_group_of((select id from tests.g4 where key = 's'), (select id from tests.g4 where key = 'adult')) = 'main');

:as_coach
select tests.expect_error('spento: nessun video',
  $q$select tests.clip((select id from tests.g4 where key = 's'), 1)$q$, 'non sono attivi');
reset role;
insert into private.org_features (org_id, feature, enabled_by) values
  ((select id from tests.g4 where key = 'org'), 'players', 'test'), ((select id from tests.g4 where key = 'org'), 'clips', 'test');

:as_coach
select tests.expect_error('solo su una seduta', $q$select tests.clip((select id from tests.g4 where key = 'm'), 1)$q$, 'seduta');
select tests.expect_error('più di 30 secondi: rifiutato', $q$select tests.clip((select id from tests.g4 where key = 's'), 1, 'main', 31)$q$, '30 secondi');
select tests.clip((select id from tests.g4 where key = 's'), n, case when n <= 2 then 'main' else 'g2' end) from generate_series(1, 6) n;
select tests.ok('sei video registrati, percorso org/evento/id.mp4, scadenza a 60 giorni',
  (select count(*) = 6 and bool_and(storage_path = org_id || '/' || event_id || '/' || id || '.mp4')
          and bool_and(delete_after = (now() at time zone 'Europe/Rome')::date - 1 + 60)
   from public.session_clips where event_id = (select id from tests.g4 where key = 's')));
select tests.expect_error('il settimo video è rifiutato', $q$select tests.clip((select id from tests.g4 where key = 's'), 7)$q$, '6 video');
select tests.ok('lo staff vede i video', (select count(*) from public.session_clips) = 6);
select tests.ok('caricamento: percorso della propria seduta sì, un altro no',
  private.can_upload_clip_file((select id from tests.g4 where key = 'org') || '/' || (select id from tests.g4 where key = 's') || '/00000000-0000-0000-0000-0000000c4099.mp4')
  and not private.can_upload_clip_file(gen_random_uuid() || '/' || (select id from tests.g4 where key = 's') || '/00000000-0000-0000-0000-0000000c4099.mp4')
  and not private.can_upload_clip_file('../x.mp4'));

:as_adult
select tests.ok('senza liberatorie il giocatore non vede nulla', (select count(*) from public.session_clips) = 0);
select tests.ok('my_session_clips: motivo «release»',
  public.my_session_clips((select id from tests.g4 where key = 'adult')) ->> 'reason' = 'release');
select tests.expect_error('il giocatore non conferma le liberatorie',
  $q$select public.confirm_video_release((select id from tests.g4 where key = 'org'))$q$, 'proprietario');

:as_coach
select public.confirm_video_release((select id from tests.g4 where key = 'org'));
select tests.ok('liberatorie confermate dal proprietario',
  public.video_release((select id from tests.g4 where key = 'org')) ->> 'confirmedAt' is not null);

:as_adult
select tests.ok('maggiorenne con liberatorie: solo i video del suo gruppo',
  (select count(*) from public.session_clips) = 2 and not exists (select 1 from public.session_clips where group_id <> 'main'));
select tests.ok('my_session_clips: la seduta con i due video',
  (select jsonb_array_length(s -> 'clips') from jsonb_array_elements(public.my_session_clips((select id from tests.g4 where key = 'adult')) -> 'sessions') s
   where s ->> 'eventId' = (select id from tests.g4 where key = 's')::text) = 2);
select tests.ok('file: letto il proprio, non quello di un altro gruppo',
  private.can_read_clip_file((select storage_path from public.session_clips where id = '00000000-0000-0000-0000-0000000c4001'))
  and not private.can_read_clip_file((select storage_path from public.session_clips c where c.id = '00000000-0000-0000-0000-0000000c4003')));
select tests.expect_error('il giocatore non carica video', $q$select tests.clip((select id from tests.g4 where key = 's'), 8)$q$, 'permessi');
delete from public.session_clips;
reset role;
select tests.ok('il giocatore non elimina video', (select count(*) from public.session_clips) = 6);

:as_parent
select tests.ok('minore senza consenso «video»: nulla', (select count(*) from public.session_clips) = 0);
select tests.ok('my_session_clips: motivo «consent»',
  public.my_session_clips((select id from tests.g4 where key = 'minor')) ->> 'reason' = 'consent');
select public.grant_consent((select id from tests.g4 where key = 'minor'), 'video', 'bozza-2026-12');
select tests.ok('con il consenso del genitore: solo i video del gruppo «g2»',
  (select count(*) from public.session_clips) = 4 and not exists (select 1 from public.session_clips where group_id <> 'g2'));

-- Expiry: an old clip is hidden at once, listed for the purge, removed with its file.
reset role;
insert into public.session_clips (id, org_id, event_id, title, storage_path, duration_s, size_bytes, delete_after)
values ('00000000-0000-0000-0000-0000000c4050', (select id from tests.g4 where key = 'org'), (select id from tests.g4 where key = 'old'),
        'Vecchio', 'x/old.mp4', 10, 1000, (now() at time zone 'Europe/Rome')::date - 1);
:as_coach
select tests.ok('scaduto: nascosto anche allo staff', not exists (select 1 from public.session_clips where title = 'Vecchio'));
delete from public.session_clips where id = '00000000-0000-0000-0000-0000000c4006';
select tests.ok('lo staff elimina un video', (select count(*) from public.session_clips) = 5);
select tests.expect_error('lo staff non legge l''elenco da cancellare', $q$select public.clips_expired()$q$, 'permission denied');
reset role;
select tests.ok('da cancellare: il file scaduto e quello eliminato',
  (select array_agg(p order by p) from public.clips_expired() p)
  = array[(select id from tests.g4 where key = 'org') || '/' || (select id from tests.g4 where key = 's') || '/00000000-0000-0000-0000-0000000c4006.mp4', 'x/old.mp4']);
select public.clips_purged(array(select public.clips_expired()));
select tests.ok('dopo la cancellazione: righe e cestino vuoti',
  not exists (select 1 from public.session_clips where title = 'Vecchio') and not exists (select 1 from private.clip_trash)
  and (select count(*) from public.session_clips) = 5);

-- Switch off: nothing for anybody.
delete from private.org_features where org_id = (select id from tests.g4 where key = 'org') and feature = 'clips';
:as_coach
select tests.ok('spento: lo staff non vede più i video', (select count(*) from public.session_clips) = 0);
:as_parent
select tests.ok('spento: il genitore non vede nulla', (select count(*) from public.session_clips) = 0);

reset role;
delete from public.orgs where id = (select id from tests.g4 where key = 'org');
delete from private.clip_trash;
