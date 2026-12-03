-- Le strict nécessaire de Supabase pour appliquer les migrations hors de Supabase :
-- rôles de l'API, table des comptes et auth.uid() lu dans le jeton (ici, un réglage).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
