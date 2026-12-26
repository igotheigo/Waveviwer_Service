/* Rede primeiro; sem rede, usa a ultima copia da casca (pagina, estilos, codigo). Musicas, capas e contas nunca ficam guardadas aqui. */
const CASCA = 'wv-casca-10';
const ARQ = ['/', '/css/base.css', '/css/telas.css', '/css/vitrine.css', '/css/vitrola.css', '/css/tocador.css', '/js/app.js', '/js/nucleo.js', '/js/mola.js', '/js/vitrine.js', '/js/vitrola.js', '/js/braco.js', '/js/lados.js', '/js/tv.js', '/js/som.js', '/js/gosto.js', '/js/playlists.js', '/js/tocador.js', '/js/ajustes.js', '/icones/icone.svg', '/manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CASCA).then((c) => c.addAll(ARQ))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CASCA).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !ARQ.includes(u.pathname)) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CASCA).then((k) => k.put(u.pathname, c))); } return r; }).catch(() => caches.match(u.pathname).then((r) => r || Response.error())));
});
