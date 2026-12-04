// Réseau d'abord, cache en secours : l'appli reste à jour et s'ouvre même hors ligne.
//
// Deux caches : celui de l'appli, renouvelé à chaque déploiement, et celui des données,
// gardé d'une version à l'autre (sinon, juste après une mise à jour, l'appli s'ouvrirait
// hors ligne sans rien à montrer). La liste des fichiers est écrite au moment du build.
const SHELL_CACHE = "duckdle-fcd34e2-mx8xbidy";
const DATA_CACHE = "duckdle-data";
const SHELL = ["./","assets/index-DUlFaiJR.js","assets/da-CGIa9XMn.js","assets/de-CFqDNRjV.js","assets/dist-BksVCYse.js","assets/en-CGg5dRzY.js","assets/es-D9QxRZij.js","assets/fi-DtWT9cBn.js","assets/it-DahkS4Wv.js","assets/nb-C4-Qo5B_.js","assets/nl-CcHP-1zp.js","assets/pt-B4IalcLg.js","assets/sv-93jg7QYA.js","assets/atkinson-hyperlegible-next-latin-wght-normal-BcXVPD7q.woff2","assets/big-shoulders-display-latin-wght-normal-Bn_gnr7w.woff2","assets/duckdle-zero-CobEtkI1.woff2","assets/index-CeRYccCR.css","assets/newsreader-latin-wght-italic-Bxi8ein9.woff2","manifest.webmanifest","icons/favicon.svg","icons/icon-192.png"];

// Les données de base aussi, pour que le défi du jour s'ouvre hors ligne dès la deuxième
// ouverture : à la première, l'appli les a demandées avant que le service worker la serve.
const BASE_DATA = ["data/meta.json", "data/daily.json", "data/artists.json", "data/archive.json"];

self.addEventListener("install", (event) => {
  // cache: "reload" : la nouvelle version vient du serveur, pas du cache HTTP du navigateur.
  const requests = SHELL.map((path) => new Request(path, { cache: "reload" }));
  const data = BASE_DATA.map((path) => new Request(path, { cache: "reload" }));
  event.waitUntil(
    Promise.all([
      caches.open(SHELL_CACHE).then((cache) => cache.addAll(requests)),
      caches.open(DATA_CACHE).then((cache) => cache.addAll(data)).catch(() => {}),
    ]).then(() => self.skipWaiting()),
  );
});

// Le cache est partagé par tous les sites de jonathan8520.github.io : on ne retire que ceux
// de Duckdle (et de son ancien nom), plus les traductions de l'ancien site, devenues inutiles.
const OURS = /^(duckdle|coup-de-patte)/;

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => OURS.test(key) && key !== SHELL_CACHE && key !== DATA_CACHE).map((key) => caches.delete(key))))
      .then(() => caches.open(DATA_CACHE))
      .then((cache) => cache.keys().then((requests) => Promise.all(requests.filter((r) => new URL(r.url).pathname.includes("/i18n/")).map((r) => cache.delete(r)))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  const data = /\/data\//.test(url.pathname);
  // Fichiers au nom haché : ils ne changent jamais, le cache suffit.
  const immutable = /\/assets\/.+-[\w-]{8,}\.\w+$/.test(url.pathname);
  if (immutable) {
    event.respondWith(caches.match(event.request, { ignoreVary: true }).then((hit) => hit || fetchAndKeep(event, SHELL_CACHE)));
    return;
  }
  event.respondWith(
    fetchAndKeep(event, data ? DATA_CACHE : SHELL_CACHE).catch(async () => {
      // ignoreVary : certains serveurs répondent « Vary: Origin », et une feuille de style ou un
      // module demandés en mode cors ne retrouveraient plus leur copie en cache.
      const hit = await caches.match(event.request, { ignoreSearch: true, ignoreVary: true });
      if (hit) return hit;
      // La page d'accueil seulement pour une page : un fichier JSON ou un module qui
      // recevrait du HTML échouerait de façon bien plus confuse.
      if (event.request.mode === "navigate") return (await caches.match("./", { ignoreVary: true })) || (await caches.match("index.html", { ignoreVary: true })) || Response.error();
      return Response.error();
    }),
  );
});

function fetchAndKeep(event, cacheName) {
  return fetch(event.request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(cacheName).then((cache) => cache.put(event.request, copy)));
    }
    return response;
  });
}
