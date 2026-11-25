-- Minimal stand-in for Supabase's auth schema and roles, to run migrations and RLS tests on a
-- plain local Postgres (scripts/test-db.sh). Never applied to a real Supabase project.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now(),
                         last_sign_in_at timestamptz);
-- Like Supabase: the user id comes from the JWT claims set for the request.
create function auth.uid() returns uuid
language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated;
-- Like Supabase: new objects in public are granted to anon and authenticated by default, so
-- every migration must revoke what those roles must not reach (tests check it).
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
