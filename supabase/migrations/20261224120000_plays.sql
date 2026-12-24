-- Un compteur de jeux finis, anonyme pour de bon, à la place des parties enregistrées une à une.
--
-- Jusqu'ici, chaque partie de l'ancien jeu gardait ses réponses, l'identifiant du joueur connecté,
-- et une empreinte de l'adresse IP pour freiner les envois. Tout cela servait à un classement et à
-- des pourcentages que le site n'affiche plus. Désormais, un jeu fini ajoute un à une ligne : le
-- jour, le jeu, le genre de partie, la langue, le nombre de bonnes réponses. Rien d'autre n'arrive
-- jusqu'à la base.
--
-- Les comptes (auth.users) et leur progression (public.progress) ne sont pas touchés.

create table public.plays (
  day date not null,
  game text not null check (game in ('odd', 'line', 'title', 'artist')),
  -- L'édition du jour, une édition passée, ou une partie sans fin.
  kind text not null check (kind in ('today', 'past', 'endless')),
  lang text not null check (lang ~ '^[a-z]{2}$'),
  -- Bonnes réponses ; les parties sans fin s'arrêtent de compter à 99.
  score smallint not null check (score between 0 and 99),
  n integer not null default 0 check (n >= 0),
  primary key (day, game, kind, lang, score)
);
alter table public.plays enable row level security;
revoke all on public.plays from anon, authenticated;

create function public.count_play(game text, kind text, lang text, score integer)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.plays as p (day, game, kind, lang, score, n)
  values ((now() at time zone 'utc')::date, count_play.game, count_play.kind, count_play.lang, least(greatest(count_play.score, 0), 99), 1)
  on conflict (day, game, kind, lang, score) do update set n = p.n + 1;
$$;

-- Jeux finis ces derniers jours, par jeu et par langue : des totaux, que tout le monde peut lire.
-- C'est aussi la lecture qui garde la base éveillée (.github/workflows/keepalive.yml).
create function public.play_counts(days integer default 30)
returns table (game text, kind text, lang text, played bigint, average numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select p.game, p.kind, p.lang, sum(p.n), round(sum(p.n * p.score)::numeric / sum(p.n), 1)
  from public.plays p
  where p.day > (now() at time zone 'utc')::date - days
  group by p.game, p.kind, p.lang
  order by sum(p.n) desc, p.game, p.kind, p.lang;
$$;

revoke all on function public.count_play(text, text, text, integer), public.play_counts(integer) from public, anon, authenticated;
grant execute on function public.count_play(text, text, text, integer), public.play_counts(integer) to anon, authenticated;

-- Les parties de l'ancien jeu gardent leur place dans le compte, sans plus rien sur le joueur.
insert into public.plays (day, game, kind, lang, score, n)
select (created_at at time zone 'utc')::date, 'artist', case kind when 'daily' then 'today' when 'archive' then 'past' else 'endless' end, left(coalesce(lang, 'fr'), 2), correct, count(*)
from public.games
where not test
group by 1, 2, 3, 4, 5;

-- Ce qui servait aux classements et aux pourcentages.
drop function public.submit_game(jsonb);
drop function public.live_stats(date);
drop function public.daily_stats(date, integer);
drop function public.panel_stats(text[]);
drop function public.artist_stats();

-- Les anciennes parties ne sont pas effacées : elles quittent le site pour un schéma que son API
-- n'expose pas. Pour les supprimer pour de bon : drop schema duckdle_archive cascade;
create schema duckdle_archive;
revoke all on schema duckdle_archive from public;
alter table public.answers set schema duckdle_archive;
alter table public.games set schema duckdle_archive;

-- Les empreintes d'adresses IP devaient disparaître au bout de dix minutes ; elles attendaient en
-- fait la partie suivante. Elles s'en vont, avec le sel qui servait à les calculer.
drop schema duckdle_private cascade;
