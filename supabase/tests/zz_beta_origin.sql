-- Origin of the testers (docs/PIANO_BETA_PUBBLICA.md, block 3): normalised in the database, saved once, never for those who
-- object; shown to the admin and counted in the Monday email.

reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000da001', 'da-ig@example.test', null),
  ('00000000-0000-0000-0000-0000000da002', 'da-meta@example.test', '{"da": "ig-reel"}'),
  ('00000000-0000-0000-0000-0000000da003', 'da-oppone@example.test', null),
  ('00000000-0000-0000-0000-0000000da004', 'da-dopo@example.test', null),
  ('00000000-0000-0000-0000-0000000da005', 'da-nulla@example.test', null),
  ('00000000-0000-0000-0000-0000000daad1', 'da-admin@example.test', null);
insert into private.admins (user_id) values ('00000000-0000-0000-0000-0000000daad1');
\set as_ig 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000da001'', false);'
\set as_meta 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000da002'', false);'
\set as_out 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000da003'', false);'
\set as_later 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000da004'', false);'
\set as_admin 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000daad1'', false);'
\set as_none 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000da005'', false);'

select tests.ok('i valori dell''elenco restano come sono',
  (select bool_and((private.beta_origin_of(v)).origin = v and (private.beta_origin_of(v)).detail is null)
     from unnest(array['ig-bio', 'ig-reel', 'tiktok', 'yt', 'sito', 'passaparola']) v));
select tests.ok('maiuscole e spazi non contano', (private.beta_origin_of('  IG-Bio ')).origin = 'ig-bio');
select tests.ok('invito-<id> diventa invito con l''id',
  (private.beta_origin_of('invito-mario7')).origin = 'invito' and (private.beta_origin_of('invito-mario7')).detail = 'mario7');
select tests.ok('invito da solo (email della dashboard) diventa invito senza id',
  (private.beta_origin_of('invito')).origin = 'invito' and (private.beta_origin_of(' Invito ')).detail is null);
select tests.ok('fuori elenco: altro con il testo ripulito e troncato a 40',
  (private.beta_origin_of('Newsletter di Dicembre!! <script>' || repeat('x', 80))).origin = 'altro'
  and (private.beta_origin_of('Newsletter di Dicembre!! <script>' || repeat('x', 80))).detail
      = left('newsletterdidicembrescript' || repeat('x', 80), 40));
select tests.ok('assente: diretto', (private.beta_origin_of(null)).origin = 'diretto'
  and (private.beta_origin_of('   ')).origin = 'diretto');

:as_ig
select public.beta_origin('ig-bio');
select public.beta_origin('tiktok');
reset role;
select tests.ok('la provenienza si salva una volta sola, la prima',
  (select origin from public.beta_testers where user_id = '00000000-0000-0000-0000-0000000da001') = 'ig-bio');

:as_meta
select public.beta_origin(null);
reset role;
select tests.ok('senza argomento vale il da dei metadati dell''accesso via email',
  (select origin from public.beta_testers where user_id = '00000000-0000-0000-0000-0000000da002') = 'ig-reel');

:as_none
select public.beta_origin();
reset role;
select tests.ok('senza niente: diretto',
  (select origin from public.beta_testers where user_id = '00000000-0000-0000-0000-0000000da005') = 'diretto');

:as_out
select public.beta_set_opt_out(true);
select public.beta_origin('ig-bio');
reset role;
select tests.ok('chi si oppone alla misura non ha provenienza',
  (select origin is null and origin_at is not null from public.beta_testers
    where user_id = '00000000-0000-0000-0000-0000000da003'));
:as_out
select public.beta_set_opt_out(false);
select public.beta_origin('ig-bio');
reset role;
select tests.ok('e non la riceve neanche dopo, tornando a farsi misurare',
  (select origin is null from public.beta_testers where user_id = '00000000-0000-0000-0000-0000000da003'));

:as_later
select public.beta_origin('yt');
select public.beta_set_opt_out(true);
reset role;
select tests.ok('opporsi dopo cancella la provenienza già salvata',
  (select origin is null and origin_detail is null from public.beta_testers
    where user_id = '00000000-0000-0000-0000-0000000da004'));

:as_ig
select tests.expect_error('il tester non scrive la colonna a mano', $$update public.beta_testers set origin = 'yt'$$, 'permission');
select tests.expect_error('il tester non legge la lista dell''admin', $$select public.admin_testers()$$, 'amministratore');

:as_admin
select tests.ok('la lista dei tester mostra la provenienza',
  (select r ->> 'origin' from jsonb_array_elements(public.admin_testers()) r
    where r ->> 'userId' = '00000000-0000-0000-0000-0000000da001') = 'ig-bio');
select tests.ok('la lista ha ancora le colonne di prima',
  (select r ? 'steps' and r ? 'days' and r ? 'cohort' from jsonb_array_elements(public.admin_testers()) r limit 1));
select tests.ok('la scheda del tester mostra la provenienza',
  public.admin_tester('00000000-0000-0000-0000-0000000da002') #>> '{profile,origin}' = 'ig-reel'
  and public.admin_tester('00000000-0000-0000-0000-0000000da002') ? 'counts');

reset role;
grant usage on schema tests to service_role;
grant execute on all functions in schema tests to service_role;
set role service_role;
select tests.ok('l''email del lunedì conta i nuovi per provenienza',
  (public.beta_digest() #>> '{newByOrigin,ig-bio}')::int >= 1 and (public.beta_digest() #>> '{newByOrigin,ig-reel}')::int >= 1
  and public.beta_digest() ? 'stopped');
reset role;
