-- Fonctions de la base : score recalculé, un défi par compte, envois freinés, écriture
-- prudente de la progression, tables fermées. Chaque bloc lève une erreur si un cas casse.
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id) values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');

-- Fabrique une partie : n réponses, les « ok » premières justes, chacune en ms millisecondes.
create function pg_temp.game(kind text, day date, n int, ok int, ms int, mode text default 'it') returns jsonb language sql as $$
  select jsonb_build_object(
    'kind', kind, 'mode', mode, 'day', day, 'lang', 'fr', 'score', 1600,
    'answers', (select jsonb_agg(jsonb_build_object(
      'item', 'I TL ' || i, 'artist', 'GCa' || i,
      'guess', case when i <= ok then 'GCa' || i else 'RSc' end,
      'elapsed', ms)) from generate_series(1, n) i)
  )
$$;

do $$
declare gid bigint; g record;
begin
  -- Le score envoyé (1600) est ignoré : 3 bonnes réponses instantanées sur 8 = 600.
  gid := public.submit_game(pg_temp.game('mode', null, 8, 3, 0));
  select * into g from public.games where games.id = gid;
  assert g.score = 600 and g.correct = 3 and g.rounds = 8, format('score recalculé : %s', row_to_json(g));
  -- Bonus de rapidité : 3,75 s donne 50 ; au-delà de 7,5 s, rien.
  gid := public.submit_game(pg_temp.game('mode', null, 2, 2, 3750));
  assert (select score from public.games where games.id = gid) = 300, 'bonus à mi-temps';
  gid := public.submit_game(pg_temp.game('mode', null, 1, 1, 9000));
  assert (select score from public.games where games.id = gid) = 100, 'pas de bonus après 7,5 s';
  -- Nouvelles catégories : identifiants avec chiffres et tirets.
  gid := public.submit_game(pg_temp.game('mode', null, 1, 1, 0, 'annees-80-90'));
  assert gid is not null, 'mode annees-80-90 accepté';
  assert (select count(*) from public.answers where game_id = gid) = 1, 'réponses enregistrées';
end $$;

-- Défi du jour : seulement autour du jour même, et un seul par compte.
do $$
declare today date := (now() at time zone 'utc')::date; first bigint; second bigint;
begin
  begin
    perform public.submit_game(pg_temp.game('daily', today - 5, 8, 8, 0));
    raise exception 'un vieux défi du jour ne doit pas passer';
  exception when raise_exception then
    if sqlerrm not like '%hors de sa journée%' then raise; end if;
  end;
  begin
    perform public.submit_game(pg_temp.game('archive', today + 3, 8, 8, 0));
    raise exception 'un défi à venir ne doit pas passer';
  exception when raise_exception then
    if sqlerrm not like '%pas encore paru%' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
  first := public.submit_game(pg_temp.game('daily', today, 8, 5, 1000));
  second := public.submit_game(pg_temp.game('daily', today, 8, 8, 0));
  assert first is not null and second is null, 'un seul défi du jour par compte';
  -- Anonyme : pas reconnaissable, la partie compte.
  perform set_config('request.jwt.claim.sub', '', true);
  assert public.submit_game(pg_temp.game('daily', today, 8, 2, 0)) is not null, 'partie anonyme';
  assert (public.daily_stats(today, 600) ->> 'players')::int = 2, 'deux joueurs du jour';
  assert (public.daily_stats(today, 600) -> 'correct' ->> 5)::int = 1, 'répartition par cases trouvées';
end $$;

-- Envois freinés : 60 parties en dix minutes par adresse, les autres adresses passent.
do $$
declare sent int := 0;
begin
  perform set_config('request.headers', '{"x-forwarded-for": "203.0.113.7, 10.0.0.1"}', true);
  for i in 1..61 loop
    if public.submit_game(pg_temp.game('mode', null, 1, 1, 0)) is not null then sent := sent + 1; end if;
  end loop;
  assert sent = 60, format('60 envois acceptés, pas %s', sent);
  perform set_config('request.headers', '{"cf-connecting-ip": "198.51.100.1"}', true);
  assert public.submit_game(pg_temp.game('mode', null, 1, 1, 0)) is not null, 'autre adresse acceptée';
  -- L'adresse n'est jamais gardée en clair.
  assert not exists (select 1 from duckdle_private.submissions where sender like '%203.0.113.7%'), 'empreinte seulement';
  perform set_config('request.headers', '', true);
end $$;

-- Mauvaises entrées refusées.
do $$
begin
  begin
    perform public.submit_game('{"kind": "mode", "mode": "it", "answers": []}');
    raise exception 'partie vide acceptée';
  exception when raise_exception then
    if sqlerrm not like '%de 1 à 8%' then raise; end if;
  end;
  begin
    perform public.submit_game(pg_temp.game('mode', null, 1, 1, 0, 'Mode Invalide!'));
    raise exception 'mode invalide accepté';
  exception when check_violation then null;
  end;
end $$;

-- Progression : écriture prudente, un autre appareil ne s'écrase pas.
do $$
declare a timestamptz; b timestamptz;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
  a := public.save_progress('{"v": 1}', null);
  assert a is not null, 'première écriture';
  assert public.save_progress('{"v": 1, "x": 1}', null) is null, 'deuxième création refusée';
  b := public.save_progress('{"v": 1, "x": 2}', a);
  assert b is not null, 'écriture sur la version lue';
  assert public.save_progress('{"v": 1, "x": 3}', a) is null, 'écriture sur une version périmée refusée';
  assert (public.load_progress() -> 'state' ->> 'x') = '2', 'version gardée';
  perform public.delete_account();
  assert not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000002'), 'compte supprimé';
  assert not exists (select 1 from public.progress where user_id = '00000000-0000-0000-0000-000000000002'), 'progression supprimée';
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

-- Tables fermées : le site ne passe que par les fonctions.
set role anon;
do $$
begin
  begin
    perform 1 from public.games limit 1;
    raise exception 'anon lit games';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.load_progress();
    raise exception 'anon lit une progression';
  exception when insufficient_privilege then null;
  end;
  assert (public.live_stats() ->> 'games_total')::int > 0, 'statistiques communes lisibles';
end $$;
reset role;

select 'base : tous les cas passent' as resultat;
