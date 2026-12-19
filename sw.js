const RELEASE = {
  version: "0.2.1",
  changes: [
    "Нижняя системная панель Android теперь подбирается под светлую или тёмную тему.",
    "Для этого приложение использует отдельный manifest для каждой темы.",
    "Если цвет панели не обновился сразу, переустановите приложение.",
  ],
};
const CACHE = `howday-v${RELEASE.version}`;
const ASSETS = [
  "./",
  "./index.html",
  "./app/",
  "./app/index.html",
  "./css/styles.css",
  "./js/app.js",
  "./js/landing.js",
  "./js/ui.js",
  "./js/calc.js",
  "./js/storage.js",
  "./js/i18n.js",
  "./js/version.js",
  "./manifest.webmanifest",
  "./manifest-dark.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./fonts/montserrat-cyrillic.woff2",
  "./fonts/montserrat-latin.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("howday-") && key !== CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) {
        fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === "basic") {
              cache.put(request, response.clone()).catch(() => {});
            }
          })
          .catch(() => {});
        return cached;
      }
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === "basic") {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        if (request.mode === "navigate") {
          const fallback = await cache.match("./index.html");
          if (fallback) return fallback;
        }
        return new Response("Нет подключения к интернету", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    })(),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  if (data.type === "GET_VERSION") {
    const port = event.ports?.[0];
    if (port) {
      port.postMessage(RELEASE);
    } else if (event.source) {
      event.source.postMessage(RELEASE);
    }
  }
});
