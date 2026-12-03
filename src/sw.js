// Réseau d'abord, cache en secours : l'appli reste à jour et s'ouvre même hors ligne.
//
// Deux caches : celui de l'appli, renouvelé à chaque déploiement, et celui des données,
// gardé d'une version à l'autre (sinon, juste après une mise à jour, l'appli s'ouvrirait
// hors ligne sans rien à montrer). La liste des fichiers est écrite au moment du build.
const SHELL_CACHE = "duckdle-__VERSION__";
const DATA_CACHE = "duckdle-data";
const SHELL = "__SHELL__";

self.addEventListener("install", (event) => {
  // cache: "reload" : la nouvelle version vient du serveur, pas du cache HTTP du navigateur.
  const requests = SHELL.map((path) => new Request(path, { cache: "reload" }));
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(requests)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== SHELL_CACHE && key !== DATA_CACHE).map((key) => caches.delete(key))))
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
    event.respondWith(caches.match(event.request).then((hit) => hit || fetchAndKeep(event, SHELL_CACHE)));
    return;
  }
  event.respondWith(
    fetchAndKeep(event, data ? DATA_CACHE : SHELL_CACHE).catch(async () => {
      const hit = await caches.match(event.request, { ignoreSearch: true });
      if (hit) return hit;
      // La page d'accueil seulement pour une page : un fichier JSON ou un module qui
      // recevrait du HTML échouerait de façon bien plus confuse.
      if (event.request.mode === "navigate") return (await caches.match("./")) || (await caches.match("index.html")) || Response.error();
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
