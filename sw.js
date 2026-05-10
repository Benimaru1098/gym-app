const CACHE_NAME = "gym-cycle-v23";

const APP_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./src/app.js",
  "./src/styles.css",
  "./src/assets/fonts/roboto/roboto-400.ttf",
  "./src/assets/fonts/roboto/roboto-500.ttf",
  "./src/assets/fonts/roboto/roboto-600.ttf",
  "./src/data/seed.js",
  "./src/data/storage.js",
  "./src/domain/selectors.js",
  "./src/domain/templateRules.js",
  "./src/ui/icons.js",
  "./src/ui/render.js",
  "./src/assets/icons/icon-192.png",
  "./src/assets/icons/icon-512.png",
  "./src/assets/icons/edit.svg",
  "./src/assets/illustrations/gym1.svg",
  "./src/assets/illustrations/gym2.svg",
  "./src/assets/illustrations/gym3.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(cacheNames.filter((cacheName) => cacheName !== CACHE_NAME).map((cacheName) => caches.delete(cacheName))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") {
    return;
  }

  if (shouldUseCacheFirst(event.request)) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }

        return fetch(event.request).then((networkResponse) => {
          const responseClone = networkResponse.clone();

          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });

          return networkResponse;
        });
      }),
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        const responseClone = networkResponse.clone();

        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseClone);
        });

        return networkResponse;
      })
      .catch(() => caches.match(event.request)),
  );
});

function shouldUseCacheFirst(request) {
  const url = new URL(request.url);

  return request.destination === "image" || request.destination === "font" || url.pathname.includes("/src/assets/");
}
