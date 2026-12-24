# Duckdle

Chaque jour, quatre petits jeux avec de vraies planches de BD Disney. Chaque jeu fini imprime une encre ; les quatre finis, la planche du jour apparaît en couleurs. Gratuit, sans pub, en onze langues.

![L'accueil de Duckdle](docs/accueil.png)

Jouer : **https://jonathan8520.github.io/duckdle/**

## Comment ça marche

- **Le site** est statique (Svelte 5, TypeScript, Vite), publié sur GitHub Pages par `pages.yml`.
- **Les planches** : chaque lundi, `data.yml` télécharge l'export public d'[Inducks](https://inducks.org). `pipeline/build_data.py` en garde les premières pages d'histoires Canards et Souris dessinées par un seul dessinateur. `scripts/build-games.mjs` en tire les éditions du jour et les parties sans fin (`public/data/`), avec les règles de `src/lib/minis.ts`. Une édition déjà sortie ne change plus.
- **Les images** ne sont pas dans ce dépôt : le navigateur les demande à Inducks, sinon à [Duck Database](https://duckdatabase.org), sinon à une copie de secours (`src/lib/images.ts`).
- **La base** ([Supabase](https://supabase.com), migrations dans `supabase/migrations/`) garde deux choses : les comptes facultatifs avec leur progression, et un compteur anonyme de jeux finis (jour, jeu, langue, bonnes réponses). `keepalive.yml` le lit quatre fois par jour, ce qui évite la mise en pause de l'offre gratuite ; son journal montre les totaux.

## En local

Node 22 ou plus, Python 3.13 pour le pipeline.

```bash
npm install
npm run dev            # http://localhost:5173 (ajouter ?offline pour jouer sans la base)
npm run build          # site dans dist/
npm run check          # types, données, traductions
npm test               # règles des jeux, progression, synchronisation
npm run test:data      # pipeline
npm run test:sql       # base, sur un Postgres jetable
npm run test:e2e       # après npm run build : le site entier, téléphone et ordinateur
npm run icons          # icônes et image de partage
```

Refaire les données :

```bash
python3 pipeline/build_data.py --archive isv.tgz --out public/data   # la réserve de planches, dans .cache/
node scripts/build-games.mjs                                         # les éditions et les parties sans fin
```

À la main, onglet *Actions* : *Données Inducks* (décocher *publish* pour un essai), *Pourquoi ce dessinateur ?* (ce qui retient ou écarte un nom) et *Audit des planches* (dessins douteux encore en jeu).

Une langue est un fichier `src/i18n/<code>.json` avec les mêmes clés que `fr.json`, et une ligne dans `LANGS` (`src/lib/i18n.svelte.ts`). `npm run check` signale ce qui manque et ce qui ne sert plus.

Mise en place de la base : le secret `SUPABASE_DB_URL` du dépôt (adresse « Session pooler », mot de passe compris), et « Confirm email » décoché dans *Authentication*. L'adresse et la clé publique sont dans `src/lib/online.svelte.ts`.

## Crédits

- Données : [Inducks](https://inducks.org), utilisées selon [la licence Inducks](https://inducks.org/inducks/COPYING).
- Idée d'origine : Duckguessr, par l'équipe de [DucksManager](https://github.com/bperel/DucksManager).
- Les personnages et histoires Disney sont © Disney. Projet de fan, sans lien avec Disney.
- Polices (licence OFL) : Atkinson Hyperlegible Next, Big Shoulders Display, Newsreader ; « Duckdle Zero » en est dérivée (`scripts/make_zero_font.py`). Pictogrammes : [Lucide](https://lucide.dev).
