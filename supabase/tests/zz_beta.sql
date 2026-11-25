-- Beta and admin dashboard (docs/BETA_ADMIN.md, P1): events only from the closed list, nothing readable as a
-- table, testers never see each other, only the admin reads, and only counts and timelines.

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

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000be7a1', 'tester-a@example.test', '{"full_name": "Tester A"}'),
  ('00000000-0000-0000-0000-0000000be7a2', 'tester-b@example.test', null),
  ('00000000-0000-0000-0000-0000000bead1', 'admin@example.test', null);
insert into private.admins (user_id) values ('00000000-0000-0000-0000-0000000bead1');
\set as_a 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000be7a1'', false);'
\set as_b 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000be7a2'', false);'
\set as_admin 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000bead1'', false);'
\set sess '''00000000-0000-0000-0000-000000005e55'''

-- Tester A: a team with 15 players, an event and three sessions in one week (steps up to «week planned»).
:as_a
select public.my_beta() is not null;
select tests.ok('un account nuovo entra nella beta con la coorte «spontanei», senza informativa vista',
  public.my_beta() @> '{"admin": false, "noticeSeen": false, "optedOut": false}'::jsonb);
do $$
declare
  v_org uuid := public.ensure_personal_org('Spazio di A');
  v_team uuid;
  v_ev uuid;
  i integer;
begin
  insert into public.teams (org_id, name, season) values (v_org, 'Allievi', '2026/27') returning id into v_team;
  for i in 1..15 loop
    insert into public.players (team_id, last_name) values (v_team, 'Giocatore ' || i);
  end loop;
  for i in 0..2 loop
    insert into public.events (team_id, kind, starts_at) values (v_team, 'training', '2026-11-17 18:00+01'::timestamptz + make_interval(days => i))
    returning id into v_ev;
    insert into public.sessions (event_id, doc) values (v_ev, '{"schema": "session/3", "groups": [{"id": "main", "name": "Principale", "playerIds": "rest", "items": [{"id": "e1"}]}]}');
  end loop;
end $$;

select tests.ok('track registra un invio valido',
  public.track('[{"name": "app.open", "props": {"entry": "direct"}, "route": "#/oggi"},
                 {"name": "attendance.saved", "props": {"with_rpe": true}, "route": "#/settimana/seduta/:id"},
                 {"name": "fieldmode.synced", "props": {"ops": 12}}]', :sess, 'phone', true, 'abc1234') = 3);
select tests.expect_error('un evento fuori elenco rifiuta l''invio',
  $q$select public.track('[{"name": "player.deleted"}]', '00000000-0000-0000-0000-000000005e55')$q$, 'evento sconosciuto');
select tests.expect_error('una proprietà non dichiarata rifiuta l''invio',
  $q$select public.track('[{"name": "player.created", "props": {"name": "Rossi"}}]', '00000000-0000-0000-0000-000000005e55')$q$, 'proprietà non prevista');
select tests.expect_error('un valore fuori elenco rifiuta l''invio',
  $q$select public.track('[{"name": "event.created", "props": {"kind": "Rossi"}}]', '00000000-0000-0000-0000-000000005e55')$q$, 'valore non previsto');
select tests.expect_error('un numero non intero rifiuta l''invio',
  $q$select public.track('[{"name": "fieldmode.synced", "props": {"ops": 1.5}}]', '00000000-0000-0000-0000-000000005e55')$q$, 'numero non valido');
select tests.expect_error('una pagina con un nome dentro non entra',
  $q$select public.track('[{"name": "page.view", "route": "#/giocatore/Mario Rossi"}]', '00000000-0000-0000-0000-000000005e55')$q$, 'check');
select tests.expect_error('al massimo 50 eventi per invio',
  $q$select public.track((select jsonb_agg('{"name": "page.view"}'::jsonb) from generate_series(1, 51)), '00000000-0000-0000-0000-000000005e55')$q$, '50 eventi');
select tests.expect_error('gli eventi non si leggono come tabella', 'select count(*) from public.usage_events', 'permission denied');
select tests.expect_error('i tester non si leggono come tabella', 'select count(*) from public.beta_testers', 'permission denied');
select tests.expect_error('le segnalazioni non si leggono come tabella', 'select count(*) from public.feedback', 'permission denied');
select tests.expect_error('gli errori non si leggono come tabella', 'select count(*) from public.client_errors', 'permission denied');
select tests.expect_error('un tester non legge la dashboard', 'select public.admin_testers()', 'amministratore');
select tests.expect_error('un tester non legge la scheda di un altro',
  $q$select public.admin_tester('00000000-0000-0000-0000-0000000be7a2')$q$, 'amministratore');
select tests.expect_error('un tester non cambia la coorte',
  $q$select public.admin_set_tester('00000000-0000-0000-0000-0000000be7a1', 'colleghi', 'active', null)$q$, 'amministratore');
select tests.expect_error('le funzioni interne non si chiamano',
  $q$select private.tester_steps('00000000-0000-0000-0000-0000000be7a2')$q$, 'permission denied');

select public.send_feedback('idea', 'Il carico della settimana anche nella seduta', '#/settimana', 'abc1234', 'phone', null) is not null;
select tests.ok('chi segnala vede la propria segnalazione', (select count(*) from public.my_feedback()) = 1);
select public.report_error('abc123', 'TypeError: x is undefined', 'at f (a.js:1)', '#/settimana', 'abc1234', 'phone', 'safari');
select public.beta_notice_seen();
select tests.ok('l''informativa vista resta registrata', (public.my_beta() ->> 'noticeSeen')::boolean);

:as_b
select tests.ok('un altro tester non vede le segnalazioni di A', (select count(*) from public.my_feedback()) = 0);
select public.beta_set_opt_out(true);
select tests.ok('chi si oppone non viene misurato', public.track('[{"name": "app.open"}]', :sess) = 0);
select tests.ok('chi si oppone lo vede nelle impostazioni', (public.my_beta() ->> 'optedOut')::boolean);
select public.report_error('def456', 'Errore', null, null, null, null, null);

:as_admin
select tests.ok('l''amministratore non viene misurato', public.track('[{"name": "app.open"}]', :sess) = 0);
select tests.ok('l''amministratore lo sa', (public.my_beta() ->> 'admin')::boolean);
select tests.ok('l''amministratore vede i tester ma non sé stesso',
  (select count(*) from jsonb_array_elements(public.admin_testers()) t
   where t ->> 'userId' like '00000000-0000-0000-0000-0000000be%') = 2
  and not exists (select 1 from jsonb_array_elements(public.admin_testers()) t where t ->> 'email' = 'admin@example.test'));
select tests.ok('nome dal profilo Google, altrimenti dall''email',
  exists (select 1 from jsonb_array_elements(public.admin_testers()) t where t ->> 'name' = 'Tester A')
  and exists (select 1 from jsonb_array_elements(public.admin_testers()) t where t ->> 'name' = 'tester-b'));
select tests.ok('tappe di A: squadra pronta, prima seduta e settimana programmata, non ancora la lavagna',
  (select (t -> 'steps' ->> 'teamReady') is not null and (t -> 'steps' ->> 'firstSession') is not null
          and (t -> 'steps' ->> 'weekPlanned') is not null and (t -> 'steps' ->> 'firstBoard') is null
          and (t -> 'steps' ->> 'onField') is not null
   from jsonb_array_elements(public.admin_testers()) t where t ->> 'email' = 'tester-a@example.test'));
select tests.ok('giorni attivi: aprire l''app non conta, segnare le presenze sì',
  (select (t ->> 'activeDays')::int = 1 and (t -> 'days' ->> 13)::boolean and t -> 'products' ? 'train'
   from jsonb_array_elements(public.admin_testers()) t where t ->> 'email' = 'tester-a@example.test'));
select tests.ok('panoramica: due tester, uno attivo, uno attivato, una segnalazione nuova, due errori',
  (select (o ->> 'testers')::int = 2 and (o ->> 'active')::int = 1 and (o ->> 'activated')::int = 1
          and (o ->> 'feedbackNew')::int = 1 and (o ->> 'errors24')::int = 2 and jsonb_array_length(o -> 'daily') = 28
   from public.admin_overview(7) o));
select tests.ok('scheda di A: conteggi dalle tabelle, mai i nomi dei giocatori',
  (select (x -> 'counts' ->> 'players')::int = 15 and (x -> 'counts' ->> 'sessions')::int = 3
          and jsonb_array_length(x -> 'timeline') = 3 and jsonb_array_length(x -> 'feedback') = 1
          and jsonb_array_length(x -> 'errors') = 1 and x::text not like '%Giocatore 1%'
   from public.admin_tester('00000000-0000-0000-0000-0000000be7a1') x));
select public.admin_set_tester('00000000-0000-0000-0000-0000000be7a1', 'Social-1', 'active', 'Allena due squadre');
select tests.ok('l''amministratore sposta di coorte e scrive la nota',
  (select x -> 'profile' ->> 'cohort' = 'social-1' and x -> 'profile' ->> 'note' = 'Allena due squadre'
   from public.admin_tester('00000000-0000-0000-0000-0000000be7a1') x));

reset role;
select tests.ok('la cancellazione dell''account porta via eventi, segnalazioni ed errori',
  (select count(*) from public.usage_events where user_id = '00000000-0000-0000-0000-0000000be7a1') = 3);
-- Tidy up for the tests that follow (they count sessions as superuser).
delete from public.orgs where name = 'Spazio di A';
delete from auth.users where id = '00000000-0000-0000-0000-0000000be7a1';
select tests.ok('… e non ne resta niente',
  (select count(*) from public.usage_events where user_id = '00000000-0000-0000-0000-0000000be7a1') = 0
  and (select count(*) from public.feedback where user_id = '00000000-0000-0000-0000-0000000be7a1') = 0
  and (select count(*) from public.client_errors where user_id = '00000000-0000-0000-0000-0000000be7a1') = 0);
