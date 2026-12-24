-- L'état d'une base qui a servi à l'ancien jeu, juste avant la migration « plays ».
insert into auth.users (id) values ('00000000-0000-0000-0000-000000000001');
insert into public.progress (user_id, state) values ('00000000-0000-0000-0000-000000000001', '{"v": 1, "x": 1}');

create function pg_temp.game(lang text, kind text, day date, ok int, test boolean) returns jsonb language sql as $$
  select jsonb_build_object('kind', kind, 'mode', 'it', 'day', day, 'lang', lang, 'test', test, 'answers', (
    select jsonb_agg(jsonb_build_object('item', 'I TL ' || i, 'artist', 'GCa' || i, 'guess', case when i <= ok then 'GCa' || i else 'RSc' end, 'elapsed', 900)) from generate_series(1, 8) i))
$$;
select set_config('request.headers', '{"cf-connecting-ip": "198.51.100.1"}', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select public.submit_game(pg_temp.game('it', 'daily', (now() at time zone 'utc')::date, 5, false));
select set_config('request.jwt.claim.sub', '', false);
select public.submit_game(pg_temp.game('it', 'daily', (now() at time zone 'utc')::date, 5, false));
select public.submit_game(pg_temp.game('fr', 'mode', null, 2, false));
select public.submit_game(pg_temp.game('fr', 'mode', null, 8, true));
