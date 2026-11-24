-- Rights and billing (docs/TRAINMIND_SCORPORO.md §12, docs/ARCHITETTURA.md A13): a new organisation has
-- only board: free; members read their rights, nobody writes them through the API; refresh_entitlements
-- derives rights from subscriptions (highest tier wins, grace after a failed payment, expired = read only).
-- Run by scripts/test-db.sh after the other files (helpers in schema `tests`). Stops at the first failure.

reset role;
create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

create or replace function tests.expect_error(label text, statement text, pattern text) returns void
language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlerrm !~* pattern then
      raise exception 'FAIL % : errore inatteso «%»', label, sqlerrm;
    end if;
    raise notice 'ok - %', label;
    return;
  end;
  raise exception 'FAIL % : nessun errore', label;
end $$;

create or replace function tests.ok(label text, condition boolean) returns void
language plpgsql as $$
begin
  if condition is not true then
    raise exception 'FAIL %', label;
  end if;
  raise notice 'ok - %', label;
end $$;

grant execute on all functions in schema tests to anon, authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'owner-billing@example.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'coach-billing@example.test'),
  ('00000000-0000-0000-0000-0000000000e3', 'stranger-billing@example.test');

create table tests.billing_ids (key text primary key, id uuid);
grant select, insert on tests.billing_ids to authenticated;

\set as_owner 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000e1'', false);'
\set as_coach 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000e2'', false);'
\set as_stranger 'reset role; set role authenticated; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-0000000000e3'', false);'
\set as_anon 'reset role; set role anon; select set_config(''request.jwt.claim.sub'', '''', false);'

-- ── a new organisation: board and train free (since 24/11/2026: no enabling by hand) ────────────
:as_owner
insert into tests.billing_ids values ('club', public.create_org('Società billing'));
insert into tests.billing_ids values ('personal', public.ensure_personal_org());
select tests.ok('una società nuova ha board e train free, attivi e senza scadenza',
  (select array_agg(module || ':' || tier || ':' || status || ':' || coalesce(valid_until::text, '-') || ':' || source
                    order by module)
   from public.entitlements where org_id = (select id from tests.billing_ids where key = 'club'))
  = array['board:free:active:-:free', 'train:free:active:-:free']);
select tests.ok('anche lo spazio personale nasce con board e train free, senza squad',
  (select array_agg(module || ':' || tier order by module) from public.entitlements
   where org_id = (select id from tests.billing_ids where key = 'personal')) = array['board:free', 'train:free']);
select tests.ok('my_entitlements dà il diritto, se è attivo e i limiti del livello',
  (select active and tier = 'free' and limits ->> 'ai_monthly' = '3' and limits ->> 'boards_max' = '-1'
          and limits ->> 'video_watermark' = 'true'
   from public.my_entitlements((select id from tests.billing_ids where key = 'club')) where module = 'board'));
select tests.ok('train free ha i 4 posti dello staff',
  (select limits ->> 'staff_seats' = '4'
   from public.my_entitlements((select id from tests.billing_ids where key = 'club')) where module = 'train'));
select tests.ok('my_entitlements senza argomento: tutte le organizzazioni dell''utente',
  (select count(*) from public.my_entitlements()) = 4);
select tests.ok('il catalogo è leggibile', (select count(*) from public.plan_limits where module = 'board' and tier = 'free') = 9);
select tests.expect_error('nessuno scrive i propri diritti',
  $q$insert into public.entitlements (org_id, module, tier, status, source) values ((select id from tests.billing_ids where key = 'club'), 'train', 'club', 'active', 'manual')$q$,
  'permission denied');
select tests.expect_error('nessuno cambia il proprio livello',
  $q$update public.entitlements set tier = 'club'$q$, 'permission denied');
select tests.expect_error('nessuno inventa un abbonamento',
  $q$insert into public.subscriptions (id, org_id, product_id, status, updated_from_event_at) values ('sub_x', (select id from tests.billing_ids where key = 'club'), 'p', 'active', now())$q$,
  'permission denied');
select tests.expect_error('nessuno modifica il catalogo',
  $q$update public.plan_limits set value = '-1' where key = 'ai_monthly'$q$, 'permission denied');
select tests.expect_error('nessuno legge gli eventi del webhook',
  $q$select count(*) from public.webhook_events$q$, 'permission denied');
select tests.expect_error('nessuno ricalcola i diritti da sé',
  $q$select private.refresh_entitlements((select id from tests.billing_ids where key = 'club'))$q$, 'permission denied');
select tests.ok('has_module e limit_of per le policy dei moduli',
  private.has_module((select id from tests.billing_ids where key = 'club'), 'board')
  and private.has_module((select id from tests.billing_ids where key = 'club'), 'train')
  and not private.has_module((select id from tests.billing_ids where key = 'club'), 'squad')
  and private.limit_of((select id from tests.billing_ids where key = 'club'), 'board', 'ai_monthly') = '3'::jsonb
  and private.limit_of((select id from tests.billing_ids where key = 'club'), 'train', 'ai_daily') is null
  and private.limit_of((select id from tests.billing_ids where key = 'club'), 'board', 'non_esiste') is null);

-- A coach of a team of the club: sees the rights, not the subscriptions.
insert into public.teams (id, org_id, name, season) values
  ('00000000-0000-0000-0000-0000000000f1', (select id from tests.billing_ids where key = 'club'), 'U19', '2026/27');
insert into public.members (org_id, team_id, user_id, role) values
  ((select id from tests.billing_ids where key = 'club'), '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e2', 'coach');

-- ── subscriptions (as the webhook would write them, with the server's key) ──
reset role;
-- A test product, not in the catalog: Coach-like, with board at pro.
insert into public.plan_products (product_id, module, tier, seats) values
  ('test-coach', 'board', 'pro', null), ('test-coach', 'train', 'pro', null), ('test-coach', 'squad', 'pro', null),
  ('test-club', 'board', 'club', 10);
insert into public.subscriptions (id, org_id, product_id, status, current_period_end, updated_from_event_at)
values ('sub_coach', (select id from tests.billing_ids where key = 'club'), 'test-coach', 'active', now() + interval '30 days', now());
select tests.ok('un abbonamento attivo accende i moduli del prodotto, board passa a pro',
  (select array_agg(module || ':' || tier || ':' || status order by module) from public.entitlements
   where org_id = (select id from tests.billing_ids where key = 'club'))
  = array['board:pro:active', 'squad:pro:active', 'train:pro:active']);

create temp table before_refresh as
  select module, updated_at from public.entitlements where org_id = (select id from tests.billing_ids where key = 'club');
select private.refresh_entitlements((select id from tests.billing_ids where key = 'club'));
select tests.ok('il ricalcolo è idempotente: nessuna riga riscritta',
  not exists (select 1 from public.entitlements e join before_refresh b using (module)
              where e.org_id = (select id from tests.billing_ids where key = 'club') and e.updated_at <> b.updated_at));

insert into public.subscriptions (id, org_id, product_id, status, current_period_end, seats, updated_from_event_at)
values ('sub_club', (select id from tests.billing_ids where key = 'club'), 'test-club', 'active', now() + interval '1 year', 12, now());
select tests.ok('con due abbonamenti vince il livello più alto, con i suoi posti',
  (select tier = 'club' and seats = 12 and source = 'subscription:sub_club' from public.entitlements
   where org_id = (select id from tests.billing_ids where key = 'club') and module = 'board'));
delete from public.subscriptions where id = 'sub_club';

:as_coach
select tests.ok('un membro vede i diritti della società ma non gli abbonamenti',
  (select count(*) from public.entitlements) = 3 and (select count(*) from public.subscriptions) = 0
  and (select count(*) from public.my_entitlements()) = 3);
:as_owner
select tests.ok('il proprietario vede gli abbonamenti', (select count(*) from public.subscriptions) = 1);

reset role;
update public.subscriptions set status = 'past_due', current_period_end = now() - interval '2 days' where id = 'sub_coach';
select tests.ok('pagamento non riuscito: 7 giorni di accesso pieno (grace)',
  (select status = 'grace' and valid_until > now() from public.entitlements
   where org_id = (select id from tests.billing_ids where key = 'club') and module = 'train')
  and private.has_module((select id from tests.billing_ids where key = 'club'), 'train'));

update public.subscriptions set current_period_end = now() - interval '10 days' where id = 'sub_coach';
select tests.ok('finita la tolleranza il modulo scade: resta la riga, sola lettura',
  (select status from public.entitlements where org_id = (select id from tests.billing_ids where key = 'club') and module = 'squad') = 'expired'
  and not private.has_module((select id from tests.billing_ids where key = 'club'), 'squad'));
select tests.ok('train torna al livello gratuito, che non scade',
  (select tier || ':' || status || ':' || source from public.entitlements
   where org_id = (select id from tests.billing_ids where key = 'club') and module = 'train') = 'free:active:free');
select tests.ok('board torna al livello gratuito, che non scade',
  (select tier || ':' || status || ':' || source from public.entitlements
   where org_id = (select id from tests.billing_ids where key = 'club') and module = 'board') = 'free:active:free'
  and private.limit_of((select id from tests.billing_ids where key = 'club'), 'board', 'ai_monthly') = '3'::jsonb);

update public.subscriptions set status = 'active', current_period_end = now() + interval '30 days' where id = 'sub_coach';
update public.subscriptions set status = 'canceled' where id = 'sub_coach';
select tests.ok('un abbonamento disdetto spegne i moduli (scaduti, leggibili)',
  (select array_agg(module || ':' || status order by module) from public.entitlements
   where org_id = (select id from tests.billing_ids where key = 'club'))
  = array['board:active', 'squad:expired', 'train:active']);

insert into public.entitlements (org_id, module, tier, status, source)
values ((select id from tests.billing_ids where key = 'club'), 'match', 'pro', 'active', 'manual')
  on conflict (org_id, module) do update set tier = excluded.tier, status = excluded.status, source = excluded.source;
select private.refresh_entitlements((select id from tests.billing_ids where key = 'club'));
select tests.ok('un diritto concesso a mano non viene toccato dal ricalcolo',
  private.has_module((select id from tests.billing_ids where key = 'club'), 'match'));

-- ── outsiders ───────────────────────────────────────────────────────────
:as_stranger
select tests.ok('un estraneo non vede i diritti di altre organizzazioni',
  (select count(*) from public.entitlements) = 0 and (select count(*) from public.subscriptions) = 0
  and (select count(*) from public.my_entitlements((select id from tests.billing_ids where key = 'club'))) = 0);
:as_anon
select tests.expect_error('un anonimo non legge i diritti', $q$select count(*) from public.my_entitlements()$q$, 'permission denied');
select tests.expect_error('un anonimo non legge il catalogo', $q$select count(*) from public.plan_limits$q$, 'permission denied');
reset role;
select tests.ok('nessuno esegue le funzioni dei trigger di billing',
  not has_function_privilege('authenticated', 'private.orgs_grant_free()', 'execute')
  and not has_function_privilege('authenticated', 'private.subscriptions_refresh()', 'execute'));

delete from public.orgs where id = (select id from tests.billing_ids where key = 'club');
select tests.ok('eliminare la società elimina diritti e abbonamenti',
  (select count(*) from public.entitlements where org_id = (select id from tests.billing_ids where key = 'club')) = 0
  and (select count(*) from public.subscriptions where org_id = (select id from tests.billing_ids where key = 'club')) = 0);
