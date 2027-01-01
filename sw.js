/* Service worker de la app de la plantadora.
   - La página y sus archivos: primero la red (si hay internet, la última versión publicada); si la red no
     contesta en 3 s o no hay, la última copia guardada. Así se actualiza sola al abrirla con cobertura y
     abre rápido con una raya.
   - Librerías (Leaflet, Turf): van en lib/, junto a la página, y se guardan al instalar con ella. Sin ellas la
     página no arranca, así que tienen que estar aunque no haya red. Nada se pide ya a un CDN de terceros.
   - Mapas, SIGPAC, Catastro y terreno: no se guardan (pesan mucho y cambian); sin red no se ven. La excepción es la
     ortofoto de un campo cuando se pide con «Guardar mapa de este campo»: la guarda la página en su propia caché
     (plantadora-teselas-…), que aquí no se toca ni se borra al actualizar. */
const VERSION = '2027.01.01';  // la misma que en plantadora.html (prueba_rend.mjs falla si difieren); cambiarla en cada publicación
const CACHE = 'plantadora-' + VERSION;
const LIBRERIAS = ['./lib/leaflet.min.css', './lib/leaflet.min.js', './lib/turf.min.js', './lib/images/layers.png', './lib/images/layers-2x.png',
  './lib/images/marker-icon.png', './lib/images/marker-icon-2x.png', './lib/images/marker-shadow.png'];
const PROPIOS = ['./plantadora.html', './manifest.webmanifest', './icono-192.png', './icono-512.png', './icono-mascara.png', './logo-agroalmabe.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all([
    c.addAll(PROPIOS),
    // Si no se pueden guardar las librerías, la instalación falla y se reintenta en la próxima visita con red:
    // sin ellas la app no arrancaría en el campo.
    c.addAll(LIBRERIAS),
  ])));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && !k.startsWith('plantadora-teselas')).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Nunca se guardan respuestas opacas: no se sabe qué traen ni si son un error.
const guardar = (r, resp) => { if (resp && resp.ok) { const copia = resp.clone(); caches.open(CACHE).then((c) => c.put(r, copia)); } return resp; };
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      // La página como respaldo solo al abrir la app (no para un icono u otro archivo que no esté guardado).
      const copia = await caches.match(r, { ignoreSearch: true }) || (r.mode === 'navigate' ? await caches.match('./plantadora.html') : null);
      const red = fetch(r, { cache: 'no-cache' }).then((resp) => guardar(r, resp));
      // Con copia guardada no se espera a la red más de 3 s; sin copia, se espera lo que haga falta.
      if (!copia) return red;
      const espera = new Promise((ok) => setTimeout(() => ok(null), 3000));
      const primero = await Promise.race([red.catch(() => null), espera]);
      if (!primero) red.catch(() => {});
      return primero && primero.ok ? primero : copia;
    })());
  }
});
