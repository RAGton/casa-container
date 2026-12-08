const CACHE_NAME = 'casa-container-v39';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './data.js',
  './budget.js',
  './geometry/wall-geometry.js',
  './geometry/vertical-datum.js',
  './geometry/foundation-geometry.js',
  './geometry/wall-mesh-builder.js',
  './arch-model.js',
  './geometry/viewport-transform.js',
  './geometry/plan2d-geometry.js',
  './construction/component-registry.js',
  './construction/assembly-engine.js',
  './construction/material-intelligence.js',
  './engineering/quantity-engine.js',
  './engineering/cost-engine.js',
  './ai/construction-tools.js',
  './template-registry.js',
  './pbr-material-registry.js',
  './selection-manager.js',
  './snap-engine.js',
  './command-manager.js',
  './project-security.js',
  './project-storage.js',
  './renderer2d.js',
  './lot2d.js',
  './section.js',
  './compras.js',
  './renderer3d.js',
  './app.js',
  './manifest.json',
  './icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Estratégia network-first: sempre busca versão mais nova online e usa cache no canteiro offline
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && event.request.url.startsWith(self.location.origin)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
