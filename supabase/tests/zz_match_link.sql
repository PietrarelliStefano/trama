-- Match → Train link: analyses sent through the RPC only (idempotent), by analyst or coach with `match`;
-- unknown principles refused row by row; the model for Match; tag mapping.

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
  ('00000000-0000-0000-0000-000000000db1', 'coach-link@example.test'),
  ('00000000-0000-0000-0000-000000000db2', 'fitness-link@example.test'),
  ('00000000-0000-0000-0000-000000000db3', 'analyst-link@example.test'),
  ('00000000-0000-0000-0000-000000000db4', 'other-link@example.test');
create table tests.link_ids (key text primary key, id uuid);
grant select, insert on tests.link_ids to authenticated;

\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000db1'', false);'
\set as_fitness 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000db2'', false);'
\set as_analyst 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000db3'', false);'
\set as_other 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000db4'', false);'

:as_coach
insert into tests.link_ids values ('org', public.ensure_personal_org());
with t as (insert into public.teams (org_id, name, season) values ((select id from tests.link_ids where key = 'org'), 'U19', '2026/27') returning id)
  insert into tests.link_ids select 'team', id from t;
with e as (insert into public.events (team_id, kind, starts_at, match) values ((select id from tests.link_ids where key = 'team'), 'match', '2026-11-14T15:30:00+01', '{"opponent":"Avversaria"}') returning id)
  insert into tests.link_ids select 'match', id from e;
insert into public.members (org_id, team_id, user_id, role, staff_function) values
  ((select id from tests.link_ids where key = 'org'), (select id from tests.link_ids where key = 'team'), '00000000-0000-0000-0000-000000000db2', 'staff', 'fitness'),
  ((select id from tests.link_ids where key = 'org'), (select id from tests.link_ids where key = 'team'), '00000000-0000-0000-0000-000000000db3', 'staff', 'analyst');
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.link_ids where key = 'org'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_coach
with p as (insert into public.principles (org_id, phase, name) values ((select id from tests.link_ids where key = 'org'), 'transition_neg', 'Riaggressione') returning id)
  insert into tests.link_ids select 'p1', id from p;
:as_other
insert into tests.link_ids values ('org2', public.ensure_personal_org());
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.link_ids where key = 'org2'), 'train', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
:as_other
with p as (insert into public.principles (org_id, phase, name) values ((select id from tests.link_ids where key = 'org2'), 'possession', 'Di un altro') returning id)
  insert into tests.link_ids select 'p-other', id from p;

reset role;
create or replace function tests.payload(p_clips int) returns jsonb language sql as $$
  select jsonb_build_object('schema', 'match-analysis/1', 'client_id', '11111111-1111-4111-8111-111111111111',
    'team_id', (select id from tests.link_ids where key = 'team'), 'event_id', (select id from tests.link_ids where key = 'match'),
    'opponent', 'Avversaria', 'played_on', '2026-11-14', 'competition', 'Juniores', 'score_for', 1, 'score_against', 3,
    'analyzed_minutes', 90, 'app_version', '1.8.0',
    'findings', jsonb_build_array(
      jsonb_build_object('principle_id', (select id from tests.link_ids where key = 'p1'), 'outcome', 'negative', 'clip_count', p_clips, 'total_seconds', 60, 'minutes', jsonb_build_array(8, 23)),
      jsonb_build_object('principle_id', (select id from tests.link_ids where key = 'p-other'), 'outcome', 'negative', 'clip_count', 2, 'total_seconds', 20, 'minutes', '[]'::jsonb)))
$$;
reset role;
grant execute on function tests.payload(int) to authenticated;

:as_coach
select tests.expect_error('senza Trama Match attivo non si invia',
  $q$select public.submit_match_analysis(tests.payload(6))$q$, 'non puoi inviare');
reset role;
insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.link_ids where key = 'org'), 'match', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;

:as_fitness
select tests.expect_error('il preparatore atletico non invia analisi',
  $q$select public.submit_match_analysis(tests.payload(6))$q$, 'non puoi inviare');
:as_analyst
select tests.ok('l''analista invia: un principio accettato, quello di un''altra organizzazione rifiutato',
  (select (r ->> 'findings')::int = 1 and jsonb_array_length(r -> 'rejected') = 1 from public.submit_match_analysis(tests.payload(6)) r));
select public.submit_match_analysis(tests.payload(4));
select public.submit_match_analysis(tests.payload(5));
select tests.ok('tre invii della stessa analisi lasciano una riga con i dati dell''ultimo',
  (select count(*) from public.match_analyses) = 1 and (select clip_count from public.match_findings) = 5);
select tests.expect_error('niente scritture dirette sulle analisi',
  $q$insert into public.match_findings (analysis_id, principle_id, outcome, clip_count, total_seconds) values ((select id from public.match_analyses), (select id from tests.link_ids where key = 'p1'), 'positive', 1, 1)$q$,
  'permission denied|row-level security');
select tests.ok('mappatura dei tag: principi altrui scartati',
  public.upsert_tag_mapping((select id from tests.link_ids where key = 'org'),
    jsonb_build_array(
      jsonb_build_object('match_tag', '  Perdita  Palla ', 'principle_id', (select id from tests.link_ids where key = 'p1'), 'default_outcome', 'negative'),
      jsonb_build_object('match_tag', 'altro', 'principle_id', (select id from tests.link_ids where key = 'p-other')))) = 1);
select tests.ok('il tag è salvato normalizzato', (select match_tag from public.tag_principle_map) = 'perdita palla');
select tests.ok('il modello per Match: principi, tag, squadre e versione',
  (select jsonb_array_length(m -> 'principles') = 1 and jsonb_array_length(m -> 'tags') = 1
          and jsonb_array_length(m -> 'teams') = 1 and length(m ->> 'version') = 32
   from public.match_model((select id from tests.link_ids where key = 'org')) m));
select tests.ok('Match vede le squadre a cui può inviare', (select count(*) from public.match_teams()) = 1 and (select team_name from public.match_teams()) = 'U19');
select tests.ok('la partita del calendario viene proposta',
  (select event_id from public.suggest_match_event((select id from tests.link_ids where key = 'team'), '2026-11-15', 'avversaria') limit 1)
  = (select id from tests.link_ids where key = 'match'));

:as_fitness
select tests.ok('chi non può inviare non ha squadre per Match', (select count(*) from public.match_teams()) = 0);
select tests.ok('lo staff legge le analisi', (select count(*) from public.match_analyses) = 1 and (select count(*) from public.match_findings) = 1);
:as_other
select tests.ok('un''altra organizzazione non vede nulla', (select count(*) from public.match_analyses) + (select count(*) from public.match_findings) + (select count(*) from public.tag_principle_map) = 0);
select tests.expect_error('né scarica il modello', $q$select public.match_model((select id from tests.link_ids where key = 'org'))$q$, 'non accessibile');
:as_coach
delete from public.principles where id = (select id from tests.link_ids where key = 'p1');
select tests.ok('eliminato il principio, i suoi risultati spariscono', (select count(*) from public.match_findings) = 0);
reset role;
delete from public.orgs where id in (select id from tests.link_ids where key in ('org', 'org2'));
select tests.ok('eliminare l''organizzazione elimina le analisi', (select count(*) from public.match_analyses) = 0);
