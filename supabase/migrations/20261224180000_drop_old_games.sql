-- Les parties de l'ancien jeu, mises de côté par la migration précédente, sont supprimées pour de bon.
-- Leur total reste dans public.plays. Les comptes et leur progression ne sont pas touchés.
--
-- Sans « cascade » : si autre chose en dépendait, la migration échouerait sans rien retirer.
do $$
begin
  raise notice 'Anciennes parties supprimées : % (dont % de test), % réponses',
    (select count(*) from duckdle_archive.games),
    (select count(*) from duckdle_archive.games where test),
    (select count(*) from duckdle_archive.answers);
end $$;
drop table duckdle_archive.answers;
drop table duckdle_archive.games;
drop schema duckdle_archive;
