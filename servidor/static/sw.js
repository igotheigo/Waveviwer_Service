/* A casca (pagina, estilos, codigo): rede primeiro; sem rede, ou com a rede travada, a ultima copia. As capas dos albuns baixados saem do cache
   'wv-capas', que o baixados.js enche e esvazia. Musicas ficam no IndexedDB, e contas nunca passam por aqui. */
const CASCA = 'wv-casca-12', CAPAS = 'wv-capas';
const ARQ = ['/', '/css/base.css', '/css/telas.css', '/css/vitrine.css', '/css/vitrola.css', '/css/tocador.css', '/js/app.js', '/js/nucleo.js', '/js/mola.js', '/js/vitrine.js', '/js/vitrola.js', '/js/braco.js', '/js/lados.js', '/js/tv.js', '/js/som.js', '/js/gosto.js', '/js/playlists.js', '/js/tocador.js', '/js/baixados.js', '/js/baixar.js', '/js/ajustes.js', '/icones/icone.svg', '/manifest.webmanifest'];
let travada = false;                                        // a pagina nao chegou a tempo: o resto da casca tambem sai da copia, para nao misturar versoes
const copia = (p) => caches.open(CASCA).then((c) => c.match(p, { ignoreVary: true }));
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CASCA).then((c) => c.addAll(ARQ))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('wv-casca-') && x !== CASCA).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
async function casca(e, p) {
  const pagina = p === '/', tem = await copia(p); if (tem && (!navigator.onLine || (travada && !pagina))) { if (pagina) travada = true; return tem; }
  const rede = fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CASCA).then((k) => k.put(p, c))); } else if (r.status > 499 && tem) throw r; return r; });
  if (!tem) return rede; let vez; const espera = new Promise((_, no) => { vez = setTimeout(no, pagina ? 3500 : 8000); });
  try { const r = await Promise.race([rede, espera]); if (pagina) travada = false; return r; } catch { rede.catch(() => {}); if (pagina) travada = true; return tem; } finally { clearTimeout(vez); }
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), p = u.pathname; if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (p.startsWith('/capas/')) { if (!e.request.referrer.includes('/tv/')) e.respondWith(caches.open(CAPAS).then((c) => c.match(p, { ignoreVary: true })).then((r) => r || fetch(e.request))); }                      // na TV, direto: ela nao baixa nada
  else if (ARQ.includes(p)) e.respondWith(casca(e, p));
});
