// Guarda toda la app para usarla sin conexión. Primero la copia guardada (en un avión no hay que esperar a la red).
// Sube CACHE en cada cambio: así el móvil descarga la versión nueva y avisa.
const PREFIJO = 'ajedrez-', CACHE = PREFIJO + 'v1.0';
const PZ = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'].map(p => `piezas/${p}.svg`);
const ARCHIVOS = ['./', 'index.html', 'app.css', 'reglas.js', 'ideas.js', 'tablero.js', 'motor.js', 'app.js', 'libro.json', 'manifest.webmanifest',
  'motor/stockfish-19-lite-single.js', 'motor/stockfish-19-lite-single.wasm', 'iconos/icono-180.png', 'iconos/icono-192.png', 'iconos/icono-512.png', ...PZ];
const nueva = a => new Request(a, { cache: 'reload' });

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(nueva)))));
self.addEventListener('activate', e => e.waitUntil(
  // Solo borra cachés propias: las otras apps comparten dominio
  caches.keys().then(k => Promise.all(k.filter(x => x.startsWith(PREFIJO) && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));

// Comprueba que está todo y repone lo que falte
async function comprueba() {
  const c = await caches.open(CACHE); let ok = true;
  for (const a of ARCHIVOS) if (!(await c.match(a))) { try { await c.add(nueva(a)); } catch (e) { ok = false; } }
  return ok;
}
self.addEventListener('message', e => {
  if (e.data === 'activa') self.skipWaiting();
  if (e.data === 'comprueba') e.waitUntil(comprueba().then(ok => e.source.postMessage({ tipo: 'estado', ok })));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
