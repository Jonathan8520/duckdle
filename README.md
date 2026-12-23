# Duckdle

**Quatre petits jeux par jour, avec de vraies planches de BD Disney. Chaque jeu terminé imprime une encre sur la planche du jour.**

Jouer : **https://jonathan8520.github.io/duckdle/**

[![Tests](https://github.com/Jonathan8520/duckdle/actions/workflows/tests.yml/badge.svg)](https://github.com/Jonathan8520/duckdle/actions/workflows/tests.yml)
[![Données Inducks](https://github.com/Jonathan8520/duckdle/actions/workflows/data.yml/badge.svg)](https://github.com/Jonathan8520/duckdle/actions/workflows/data.yml)
[![Site](https://github.com/Jonathan8520/duckdle/actions/workflows/pages.yml/badge.svg)](https://github.com/Jonathan8520/duckdle/actions/workflows/pages.yml)

Un jeu pour reconnaître le trait des dessinateurs des BD Canards et Souris (Barks, Rosa, Scarpa, Cavazzano, Vicar…), dans l'esprit de Duckguessr, le jeu de l'équipe DucksManager aujourd'hui hors ligne.

## L'édition du jour

Quatre jeux, quatre encres. Les trois premiers ne demandent pas de connaître les dessinateurs. Une fois les quatre finis, la planche du jour apparaît en couleurs, avec son histoire.

- **L'intrus** (jaune) : quatre planches, trois du même dessinateur. Cinq manches, de plus en plus serrées ; les quatre planches viennent toujours du même pays, pour que la langue des bulles ne trahisse personne.
- **Avant, après** (cyan) : six planches à ranger sur une frise, de la plus ancienne à la plus récente. Une planche mal placée rejoint sa vraie place.
- **Le bon titre** (magenta) : une planche sans son bandeau, quatre titres dans la langue du joueur. Les titres qui nomment le héros sont écartés.
- **Le grand défi** (noir) : huit cases, neuf dessinateurs, quinze secondes par case. Chaque dessinateur n'est la bonne réponse qu'une fois : l'un des neuf est un leurre. 100 points par bonne réponse, plus un bonus de rapidité (jusqu'à 100) pendant 7,5 secondes. Une seule tentative ; un défi quitté se reprend là où il s'est arrêté (la case ouverte compte comme ratée). Après une erreur, une planche de chacun des deux dessinateurs s'affiche côte à côte, pour apprendre à les distinguer.

La planche du jour s'imprime vraiment par couches : chaque encre est un canal de l'image d'origine (`src/ui/Poster.svelte`). Jouer à un seul des quatre jeux suffit pour la série. Les **éditions précédentes** se rejouent, avec leurs planches déjà imprimées.

## Et ensuite

- **Sans fin** : L'intrus, Avant après et Le bon titre avec trois vies et un record.
- **Qui a dessiné ?**, le jeu des connaisseurs, par étagères : *Pour commencer* (Débutant, Tous, Canards, Souris), *Époques* (avant 1980, 1980 à 1999, depuis 2000), *Par pays* (les dessinateurs d'un pays, dès qu'il en a vingt avec assez de planches) et *Publications* : le kiosque du pays de la langue choisie (tout ce qui y a paru depuis vingt ans) et les histoires Egmont. Les kiosques des autres pays restent jouables par leur adresse.
- Dans chaque mode : **Jouer**, **Entraînement sans chrono** (ni points ni statistiques, pour regarder chaque case), **Réviser mes points faibles** (une partie centrée sur les dessinateurs les moins reconnus, une fois six d'entre eux rencontrés) et **Voir leurs planches**.
- **L'atelier** : quelques planches de chaque dessinateur, par mode, avec recherche par n'importe lequel de ses noms.
- **Défi entre amis** : un lien qui rejoue exactement les mêmes cases, avec le score à battre.
- **Stats** : séries, record par mode, médailles, dessinateurs les mieux et les moins reconnus.
- **Profil** : compte facultatif (pseudo et mot de passe) pour retrouver sa progression sur un autre appareil, langue, thème clair, sombre ou automatique.
- **Onze langues** : français, anglais, italien, allemand, espagnol, portugais (Brésil), néerlandais, danois, norvégien, suédois et finnois. Les titres des histoires s'affichent dans la langue choisie quand Inducks en connaît une traduction.
- **Une appli** : barre d'onglets en bas sur téléphone, installable (manifeste, icônes, raccourcis) ; une fois ouverte, elle se rouvre hors ligne avec ses résultats (les cases, servies par Inducks, demandent une connexion). Le bouton Retour du téléphone ferme d'abord la fenêtre ouverte et demande avant de quitter une partie. Clavier : touches 1 à 9 pour répondre, Entrée pour la case suivante, Échap pour quitter la partie.

## Quelles cases

`pipeline/build_data.py` lit l'export public d'Inducks (`isv.tgz`) et garde les scans publics de **premières pages** d'histoires (pas de couvertures ni de strips de journaux) dessinées par **un seul** dessinateur, de préférence dans une édition française.

- **Canards et Souris seulement.** Une histoire n'entre dans le jeu que si ses héros ou ses personnages appartiennent aux univers Canards (Donald, Picsou, DuckTales…) ou Souris (Mickey, Dingo, Pluto…), d'après les univers d'Inducks. Winnie l'ourson, José Carioca, Zorro, Grand Loup, bébés Disney et adaptations de films sont écartés, même publiés dans les mêmes revues ; un invité venu d'ailleurs (le Père Noël, Gus et Jaq…) ne suffit pas à faire entrer une histoire.
- **De la main du dessinateur crédité.** Sont écartés les remakes et reprises de dessin d'une autre histoire, les parutions redessinées ou décalquées, les jeux et quiz, et les séries non Disney rangées sous l'en-tête « Q » d'Inducks.
- **Qui est de la partie** : dans chaque mode, les dessinateurs qui ont au moins 30 planches jouables, ceux dont les histoires ont paru au moins 400 fois dans le monde, et au moins les 40 plus connus. Les neuf noms d'une partie sont tirés au sort en favorisant les plus connus, mesurés au nombre de parutions de leurs histoires.
- **Noms d'usage** : quand Inducks donne un nom complet (« Francisco Rodriguez Peinado »), le jeu affiche celui sous lequel on le connaît (« Paco Rodriguez »).
- Les images ne sont pas copiées : le navigateur les affiche depuis Inducks. Quand Inducks ne répond pas, il les demande à [Duck Database](https://duckdatabase.org), puis à la copie de secours d'InducksButBetter (`src/lib/images.ts`).
- Chaque histoire mène à sa fiche sur [InducksButBetter](https://inducksbutbetter-demo.pages.dev), le site frère, qui parcourt la même base.

## Mises à jour automatiques

```
chaque lundi    data.yml   tests du pipeline, export Inducks, build_data.py,
                           build-edition.mjs, vérification, commit de public/data
                    │
                    ▼
                pages.yml  vérification, build Vite, publication sur gh-pages
```

- Le calendrier des défis du jour est prolongé de cinq semaines à chaque passage. **Un jour passé, celui du jour et celui du lendemain ne sont jamais modifiés** ; leurs cases restent dans `public/data/archive.json`. Un jour plus lointain dont une case vient d'être écartée est refait.
- `scripts/build-edition.mjs` écrit une édition par jour du calendrier (`public/data/edition/`), à partir des mêmes générateurs que les parties sans fin (`src/lib/minis.ts`). Une édition écrite ne change plus.
- `tests.yml` lance tous les tests à chaque envoi (voir plus bas).
- À la main, onglet *Actions* : *Données Inducks* (décocher *publish* pour un essai à blanc, données jointes au run), *Pourquoi ce dessinateur ?* (ce qui retient ou écarte un nom), *Fiche d'une histoire* (tout ce qu'Inducks sait d'un code), *Audit des cases* (cases écartées par raison, avec exemples).

## En ligne (Supabase)

Le site reste statique sur GitHub Pages ; une base [Supabase](https://supabase.com) (offre gratuite) ajoute ce qui se partage entre joueurs :

- **Statistiques communes** : chaque partie terminée envoie le mode, les cases, les réponses et leurs temps, sans nom ni identifiant. Le site en tire les parties des dernières 24 heures, les joueurs du défi du jour, le rang, la part des joueurs qui ont trouvé chaque case et le taux de reconnaissance de chaque dessinateur.
- **Joueurs en ligne** : compte des onglets ouverts (Supabase Realtime), sans rien enregistrer.
- **Comptes** : pseudo et mot de passe, sans e-mail (chaque pseudo devient une adresse fictive en `.invalid`). La progression du navigateur s'ajoute au compte à la première connexion, puis se synchronise entre appareils sans rien compter deux fois (`src/lib/sync.ts`, testé dans `tests/unit/sync.test.ts`). Un mot de passe oublié ne se récupère pas.
- **Une seule tentative au défi du jour** : l'appareil garde la trace des derniers défis joués, même après une déconnexion ; côté base, un compte ne compte qu'une fois par jour.
- **Parties vérifiées** : la base recalcule les cases trouvées et le score à partir des réponses et des temps ; le score du navigateur n'est pas lu. Une même adresse peut envoyer 60 parties en dix minutes (empreinte salée de l'IP, effacée au bout de dix minutes, reliée à aucune partie).

Tout passe par des fonctions SQL (`supabase/migrations/`) : les tables sont fermées, le site ne peut qu'envoyer une partie et lire des totaux. Sans réseau, le jeu continue en local. Les réponses du défi du jour sont forcément dans les données du site : le classement repose sur la bonne foi des joueurs, comme sur tous les jeux de ce genre.

Mise en place :

1. Secret `SUPABASE_DB_URL` du dépôt (adresse « Session pooler », mot de passe compris) : le workflow *Base Supabase* applique chaque nouvelle migration.
2. Dans Supabase, *Authentication*, *Sign In / Providers*, *Email* : « Confirm email » décoché.
3. L'adresse et la clé publique du projet sont dans `src/lib/online.svelte.ts`.

Les parties envoyées avec `?test` dans l'adresse sont gardées mais jamais comptées. Un projet Supabase gratuit se met en pause sans requêtes régulières : le workflow *Réveil Supabase* lit les statistiques publiques quatre fois par jour.

L'ancienne adresse (`/coup-de-patte/`) est servie par le dépôt [Jonathan8520/coup-de-patte](https://github.com/Jonathan8520/coup-de-patte), qui redirige vers Duckdle.

## Organisation

```
src/          l'appli (Svelte 5, TypeScript)
  shell/      en-tête, barre d'onglets, choix de la langue
  home/       accueil : édition du jour, parties sans fin, série, modes
  minis/      L'intrus, Avant après, Le bon titre
  game/       le jeu des dessinateurs : cadre, minuteur, réponses, fin de partie
  screens/    éditions précédentes, atelier, stats, profil, aide
  ui/         composants communs (feuille, visionneuse, logo…)
  lib/        moteur de jeu, progression, synchronisation, données, i18n
  i18n/       textes, un fichier par langue (fr.json fait référence)
  styles/     jetons de design, polices, base
public/       fichiers servis tels quels : icônes, manifeste
  data/       données générées par le workflow, à ne pas modifier à la main
pipeline/     construction des données (Python, sans dépendance) et ses tests
scripts/      vérification des données, icônes, police du zéro, migrations
supabase/     structure de la base (migrations SQL)
tests/        unit/ (Vitest), e2e/ (Playwright), sql/ (Postgres)
```

## En local

```bash
npm install
npm run dev            # http://localhost:5173 (ajouter ?offline pour jouer sans Supabase)
npm run build          # site dans dist/
npm run check          # types, traductions, cohérence des données
npm test               # règles du jeu, liens de défi, séries, synchronisation
npm run test:data      # pipeline de données
npm run test:sql       # fonctions de la base sur un Postgres jetable (Postgres 14+)
npm run test:e2e       # après npm run build : parties complètes dans Chromium, téléphone et ordinateur
npm run icons          # régénère icônes et image de partage
```

Les tests de bout en bout tournent hors ligne : les planches d'Inducks sont remplacées par une image factice et le jour est fixé sur le calendrier publié.

## Traduire

Chaque langue est un fichier `src/i18n/<code>.json` avec les mêmes clés que `fr.json`. Les pluriels sont des objets (`one`, `other`). `npm run check` signale une clé ou une variable oubliée. Pour ajouter une langue : créer son fichier et l'ajouter à la liste `LANGS` de `src/lib/i18n.svelte.ts`.

## Crédits

- Données : [Inducks](https://inducks.org), utilisées selon [la licence Inducks](https://inducks.org/inducks/COPYING).
- Idée originale : Duckguessr, par l'équipe de [DucksManager](https://github.com/bperel/DucksManager).
- Les personnages et histoires Disney sont © Disney. Projet de fan, sans lien avec Disney.
- Polices (licence OFL) : Atkinson Hyperlegible Next, Big Shoulders Display, Newsreader ; « Duckdle Zero » en est dérivée (`scripts/make_zero_font.py`). Pictogrammes : [Lucide](https://lucide.dev).
