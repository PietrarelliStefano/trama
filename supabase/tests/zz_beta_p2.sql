-- Beta P2 (docs/BETA_ADMIN.md §10): the reports' inbox, screenshots only on one's own report, features, errors
-- grouped, modules switched on from the dashboard. Everything only for the admin.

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
  ('00000000-0000-0000-0000-0000000b2a01', 'p2-tester@example.test'),
  ('00000000-0000-0000-0000-0000000b2a02', 'p2-other@example.test'),
  ('00000000-0000-0000-0000-0000000b2ad1', 'p2-admin@example.test');
insert into private.admins (user_id) values ('00000000-0000-0000-0000-0000000b2ad1');
create table tests.p2 (key text primary key, id uuid);
grant all on tests.p2 to authenticated;
\set as_t 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000b2a01'', false);'
\set as_o 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000b2a02'', false);'
\set as_admin 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000b2ad1'', false);'
\set sess '''00000000-0000-0000-0000-00000000b255'''

:as_t
insert into tests.p2 values ('org', public.ensure_personal_org('Spazio P2'));
insert into tests.p2 values ('fb', public.send_feedback('problem', 'La seduta non si sincronizza', '#/settimana', 'abc', 'tablet', null));
select public.track('[{"name": "session.saved"}, {"name": "session.saved"}, {"name": "board.saved"}]', :sess);
select public.report_error('aaa111', 'TypeError: x', 'at f', '#/settimana', 'abc', 'tablet', 'safari');
select public.report_error('aaa111', 'TypeError: x', 'at f', '#/settimana', 'abd', 'tablet', 'safari');
select tests.ok('chi segnala allega l''immagine alla propria segnalazione, nella propria cartella',
  public.attach_feedback_screenshot((select id from tests.p2 where key = 'fb'))
    = '00000000-0000-0000-0000-0000000b2a01/' || (select id from tests.p2 where key = 'fb') || '.jpg');
select tests.expect_error('l''immagine si allega una volta sola',
  format('select public.attach_feedback_screenshot(%L)', (select id from tests.p2 where key = 'fb')), 'non trovata');
select tests.expect_error('un tester non legge la casella', 'select public.admin_feedback()', 'amministratore');
select tests.expect_error('un tester non risponde', format('select public.admin_feedback_update(%L, ''done'', ''ok'')',
  (select id from tests.p2 where key = 'fb')), 'amministratore');
select tests.expect_error('un tester non legge le funzioni', 'select public.admin_features()', 'amministratore');
select tests.expect_error('un tester non legge gli errori', 'select public.admin_errors()', 'amministratore');
select tests.expect_error('un tester non si accende i moduli',
  format('select public.admin_grant(%L, ''squad'', ''pro'')', (select id from tests.p2 where key = 'org')), 'amministratore');

:as_o
select public.report_error('aaa111', 'TypeError: x', 'at f', '#/oggi', 'abd', 'phone', 'chrome');
select tests.expect_error('nessuno allega immagini alle segnalazioni altrui',
  format('select public.attach_feedback_screenshot(%L)', (select id from tests.p2 where key = 'fb')), 'non trovata');

:as_admin
select tests.ok('la casella mostra chi ha scritto e l''immagine',
  (select f ->> 'name' = 'p2-tester' and f ->> 'screenshot' like '%.jpg' and f ->> 'status' = 'new'
   from jsonb_array_elements(public.admin_feedback()) f where f ->> 'id' = (select id::text from tests.p2 where key = 'fb')));
select public.admin_feedback_update((select id from tests.p2 where key = 'fb'), 'in_progress', ' Riprodotto, correzione in arrivo ');
select tests.ok('filtro per stato', jsonb_array_length(public.admin_feedback('new')) = 0
  and jsonb_array_length(public.admin_feedback('in_progress')) >= 1);
:as_t
select tests.ok('il tester legge stato e risposta',
  (select status = 'in_progress' and admin_reply = 'Riprodotto, correzione in arrivo' from public.my_feedback() limit 1));
:as_admin
select tests.ok('funzioni: ogni evento dell''elenco, anche a zero, con tester e volte',
  (select (x ->> 'users')::int = 1 and (x ->> 'total')::int = 2 and (x ->> 'median')::numeric = 2
   from jsonb_array_elements(public.admin_features(28) -> 'features') x where x ->> 'name' = 'session.saved')
  and exists (select 1 from jsonb_array_elements(public.admin_features(28) -> 'features') x
              where x ->> 'name' = 'staff.invited' and (x ->> 'users')::int = 0)
  and not exists (select 1 from jsonb_array_elements(public.admin_features(28) -> 'features') x where x ->> 'name' = 'page.view'));
select tests.ok('errori raggruppati: tre volte, due tester, due versioni, la cronologia prima',
  (select (e ->> 'n')::int = 3 and (e ->> 'users')::int = 2 and jsonb_array_length(e -> 'versions') = 2
          and jsonb_typeof(e -> 'trail') = 'array'
   from jsonb_array_elements(public.admin_errors(7)) e where e ->> 'fingerprint' = 'aaa111'));
select public.admin_grant((select id from tests.p2 where key = 'org'), 'squad', 'pro', null);
reset role;
select tests.ok('l''amministratore accende Squad a mano',
  exists (select 1 from public.entitlements where org_id = (select id from tests.p2 where key = 'org')
          and module = 'squad' and tier = 'pro' and source = 'manual' and status = 'active'));
:as_admin
select public.admin_grant((select id from tests.p2 where key = 'org'), 'squad', null);
reset role;
select tests.ok('e lo restituisce al piano',
  not exists (select 1 from public.entitlements where org_id = (select id from tests.p2 where key = 'org')
              and module = 'squad' and source = 'manual'));
:as_admin
select tests.ok('la scheda del tester porta l''id delle società',
  (select (public.admin_tester('00000000-0000-0000-0000-0000000b2a01') -> 'orgs' -> 0 ->> 'id')
          = (select id::text from tests.p2 where key = 'org')));
select tests.ok('l''amministratore elimina una segnalazione e riceve il percorso dell''immagine',
  public.admin_feedback_delete((select id from tests.p2 where key = 'fb')) like '%.jpg');

reset role;
delete from public.orgs where id = (select id from tests.p2 where key = 'org');
drop table tests.p2;
