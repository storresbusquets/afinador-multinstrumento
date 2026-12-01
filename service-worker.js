// Service Worker: guarda todos los archivos de la app en el dispositivo para
// que funcione sin conexión.
//
// IMPORTANTE: al publicar cualquier cambio en la app hay que subir VERSION.
// El navegador solo detecta una versión nueva cuando cambia este archivo; si
// no se sube, quienes ya la instalaron seguirán usando la anterior.

const VERSION = '0.7.0';
const CACHE_PREFIX = 'afinador-';
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`;

// Todos los archivos que necesita la app, relativos a este archivo.
// Una prueba (tests/pwa.test.js) verifica que la lista esté completa.
const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/app.js',
  './js/audio.js',
  './js/gauge.js',
  './js/instrument-panel.js',
  './js/instruments.js',
  './js/notes.js',
  './js/pwa.js',
  './js/settings-dialog.js',
  './js/settings.js',
  './js/tone.js',
  './js/tuner.js',
  './js/pitch/fft.js',
  './js/pitch/yin.js',
  './assets/fonts/atkinson-hyperlegible-next-latin.woff2',
  './assets/icons/icon.svg',
  './assets/icons/icon-180.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      // `cache: 'reload'` evita guardar copias viejas de la caché HTTP.
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))),
  );
  // La versión nueva queda esperando hasta que el usuario acepte actualizar
  // (ver js/pwa.js), para no recargar la app en medio de una afinación.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // Primero lo guardado: la app abre al instante y sin conexión.
      const cached =
        request.mode === 'navigate'
          ? await cache.match('./index.html')
          : await cache.match(request, { ignoreSearch: true });
      return cached ?? fetch(request);
    })(),
  );
});
