-- Fonctions de la base : compteur de jeux finis, écriture prudente de la progression, tables
-- fermées. Chaque bloc lève une erreur si un cas casse.
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id) values ('00000000-0000-0000-0000-000000000002');

-- Compteur : une ligne par jour, jeu, genre, langue et score, qui s'additionne.
do $$
declare row record;
begin
  perform public.count_play('odd', 'today', 'fr', 4) from generate_series(1, 3);
  perform public.count_play('odd', 'today', 'fr', 5);
  perform public.count_play('odd', 'today', 'it', 1);
  perform public.count_play('artist', 'endless', 'fi', 250);
  assert (select count(*) from public.plays where game = 'odd') = 3, 'trois lignes pour cinq jeux';
  select * into row from public.play_counts() where game = 'odd' and lang = 'fr';
  assert row.played = 4 and row.average = 4.3, format('total par langue : %s', row_to_json(row));
  assert (select max(score) from public.plays where game = 'artist' and lang = 'fi') = 99, 'score plafonné';
end $$;

-- Rien d'autre n'entre dans le compteur.
do $$
begin
  begin
    perform public.count_play('poker', 'today', 'fr', 1);
    raise exception 'jeu inconnu accepté';
  exception when check_violation then null;
  end;
  begin
    perform public.count_play('odd', 'today', 'pas une langue', 1);
    raise exception 'langue invalide acceptée';
  exception when check_violation then null;
  end;
end $$;

-- Les parties de l'ancien jeu (tests/sql/before.sql) ont été reportées ; plus rien ne les relie à un
-- joueur, et sa progression est intacte.
do $$
begin
  assert (select n from public.plays where game = 'artist' and kind = 'today' and lang = 'it' and score = 5) = 2, 'anciens défis du jour reportés';
  assert (select sum(n) from public.plays where game = 'artist' and lang in ('it', 'fr')) = 3, 'parties de test écartées';
  assert to_regclass('public.games') is null and to_regclass('public.answers') is null, 'anciennes tables hors du site';
  assert (select count(*) from duckdle_archive.games) > 0 and (select count(*) from duckdle_archive.answers) > 0, 'anciennes parties gardées de côté';
  assert not has_schema_privilege('anon', 'duckdle_archive', 'usage') and not has_schema_privilege('authenticated', 'duckdle_archive', 'usage'), 'anciennes parties hors de portée';
  assert not exists (select 1 from information_schema.schemata where schema_name = 'duckdle_private'), 'empreintes effacées';
  assert (select state ->> 'x' from public.progress where user_id = '00000000-0000-0000-0000-000000000001') = '1', 'progression gardée';
  assert (select count(*) from auth.users where id = '00000000-0000-0000-0000-000000000001') = 1, 'compte gardé';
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
    perform 1 from public.plays limit 1;
    raise exception 'anon lit plays';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.load_progress();
    raise exception 'anon lit une progression';
  exception when insufficient_privilege then null;
  end;
  perform public.count_play('line', 'past', 'de', 6);
  assert (select count(*) from public.play_counts(7)) > 0, 'totaux lisibles';
end $$;
reset role;

select 'base : tous les cas passent' as resultat;
