-- AI credits and the cap of the free plan (migration 20261125150000_ai_credits): requests only through ai_begin and
-- ai_end, credits by kind within the plan's monthly allowance, credits back for a failed request, the cap in euro only
-- for the free plan, the admin without limits, each person sees only their own credits.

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

create table tests.ai_ids (key text primary key, id uuid);
grant select, insert, update on tests.ai_ids to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000ad1', 'coach-ai@example.test'),
  ('00000000-0000-0000-0000-000000000ad2', 'other-ai@example.test'),
  ('00000000-0000-0000-0000-000000000ad3', 'admin-ai@example.test');
insert into private.admins (user_id) values ('00000000-0000-0000-0000-000000000ad3');
\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ad1'', false);'
\set as_other 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ad2'', false);'
\set as_admin 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000ad3'', false);'

:as_coach
insert into tests.ai_ids (key, id) values ('org1', public.ensure_personal_org());
select tests.expect_error('le richieste non si scrivono a mano',
  $q$insert into public.ai_usage (kind) values ('chat')$q$, 'permission denied');
select tests.expect_error('le richieste non si leggono dall''API',
  $q$select count(*) from public.ai_usage$q$, 'permission denied');
select tests.ok('Train gratuito: 20 crediti al mese, nessuno usato',
  (select (c->>'allowance')::int = 20 and (c->>'used')::int = 0 and c->>'plan' = 'free'
     from public.my_ai_credits((select id from tests.ai_ids where key = 'org1')) c));

insert into tests.ai_ids (key, id)
select 'week', (b->>'id')::uuid from public.ai_begin((select id from tests.ai_ids where key = 'org1'), 'week') b
 where (b->>'ok')::boolean and (b->>'used')::int = 4;
select tests.ok('una settimana proposta costa 4 crediti', exists (select 1 from tests.ai_ids where key = 'week'));
select public.ai_end((select id from tests.ai_ids where key = 'week'), true, 9000, 7000, 3000, 0);
select public.ai_end((select id from tests.ai_ids where key = 'week'), false, 1, 1, 0, 0);

reset role;
select tests.ok('il costo vero si calcola dai token e si chiude una volta sola',
  (select ok and cost_eur > 0 and cost_eur <= est_cost_eur * 8 and output_tokens = 7000 and plan = 'free'
     from public.ai_usage where id = (select id from tests.ai_ids where key = 'week')));

:as_coach
select tests.ok('16 domande all''assistente stanno nei crediti rimasti',
  (select count(*) = 16 from generate_series(1, 16) g
     cross join lateral public.ai_begin((select id from tests.ai_ids where key = 'org1'), 'chat' || left(g::text, 0)) b
    where (b->>'ok')::boolean));
select tests.ok('finiti i crediti la richiesta si ferma e dice quando tornano',
  b->>'reason' = 'credits' and (b->>'used')::int = 20 and (b->>'allowance')::int = 20 and b->>'resets' is not null)
  from public.ai_begin((select id from tests.ai_ids where key = 'org1'), 'chat') b;
select tests.expect_error('un tipo di richiesta sconosciuto non passa',
  $q$select public.ai_begin((select id from tests.ai_ids where key = 'org1'), 'video')$q$, 'sconosciuto');

-- Another person: a failed request gives its credits back; outside one's organisation nothing.
:as_other
insert into tests.ai_ids (key, id) values ('org2', public.ensure_personal_org());
select tests.expect_error('non si usa l''AI su un''organizzazione di altri',
  $q$select public.ai_begin((select id from tests.ai_ids where key = 'org1'), 'chat')$q$, 'organizzazione');
insert into tests.ai_ids (key, id)
select 'fail', (b->>'id')::uuid from public.ai_begin((select id from tests.ai_ids where key = 'org2'), 'session') b;
select public.ai_end((select id from tests.ai_ids where key = 'fail'), false, 0, 0, 0, 0);
select tests.ok('una richiesta fallita restituisce i crediti',
  (select (c->>'used')::int = 0 from public.my_ai_credits((select id from tests.ai_ids where key = 'org2')) c));
select public.ai_end((select id from tests.ai_ids where key = 'week'), false, 0, 0, 0, 0);
reset role;
select tests.ok('nessuno chiude la richiesta di un altro',
  (select ok from public.ai_usage where id = (select id from tests.ai_ids where key = 'week')));

-- The cap of the free plan: 0,10 € this month, the coach already spent more.
update private.ai_settings set free_cap_eur = 0.10;
:as_other
select tests.ok('raggiunto il tetto del piano gratuito l''AI gratuita si ferma per tutti',
  (select b->>'reason' = 'budget' from public.ai_begin((select id from tests.ai_ids where key = 'org2'), 'chat') b));

-- Paying plans are not stopped by the cap of the free plan and have their own allowance.
reset role;
update public.entitlements set tier = 'pro', source = 'manual'
 where org_id = (select id from tests.ai_ids where key = 'org1') and module = 'train';
:as_coach
select tests.ok('Train Pro: 60 crediti al mese e nessun tetto del gratuito',
  (select (b->>'ok')::boolean and (b->>'allowance')::int = 60
     from public.ai_begin((select id from tests.ai_ids where key = 'org1'), 'week') b));

-- The admin: no limit, outside the cap; the dashboard and the cap only for the admin.
:as_admin
insert into tests.ai_ids (key, id) values ('org3', public.ensure_personal_org());
select tests.ok('l''amministratore non ha limiti',
  (select count(*) = 30 from generate_series(1, 30) g
     cross join lateral public.ai_begin((select id from tests.ai_ids where key = 'org3'), 'week' || left(g::text, 0)) b
    where (b->>'ok')::boolean and (b->>'admin')::boolean));
select tests.ok('la spesa del mese per piano e il tetto nella dashboard',
  (select (o->>'freeCapEur')::numeric = 0.10 and (o->'byPlan'->'admin'->>'requests')::int = 30
          and (o->'byPlan'->'free'->>'requests')::int >= 17
     from public.admin_ai_overview() o));
select public.admin_ai_set_cap(40);
:as_coach
select tests.expect_error('solo l''amministratore vede la spesa', $q$select public.admin_ai_overview()$q$, 'amministratore');
select tests.expect_error('solo l''amministratore cambia il tetto', $q$select public.admin_ai_set_cap(1000)$q$, 'amministratore');
reset role;
select tests.ok('il tetto cambiato dall''amministratore', (select free_cap_eur = 40 from private.ai_settings));
select tests.ok('l''uso dell''amministratore non conta nel tetto del gratuito', private.ai_free_spent() < 2);
