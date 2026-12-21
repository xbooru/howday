const RELEASE = {
  version: "0.2.34",
  changes: [
    "Кнопки «+» и «⚙» перенесены из верхних углов в правый нижний угол, «!» обновления — над ними.",
    "Итог месяца оставляет справа место под кнопки; верхняя панель убрана, шапка листа на прежнем месте.",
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
  "./fonts/open-sans-cyrillic.woff2",
  "./fonts/open-sans-latin.woff2",
  "./fonts/urbanist-latin.woff2",
];

function compareVersions(left, right) {
  const a = String(left).split(".").map((part) => Number.parseInt(part, 10) || 0);
  const b = String(right).split(".").map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const x = a[index] || 0;
    const y = b[index] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function versionedRequest(asset) {
  const url = new URL(asset, self.registration.scope);
  url.searchParams.set("v", RELEASE.version);
  return new Request(url, { cache: "reload" });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const newerCache = keys.some(
        (key) =>
          key.startsWith("howday-v") &&
          compareVersions(key.slice("howday-v".length), RELEASE.version) > 0,
      );
      if (newerCache) {
        throw new Error(`Stale HowDay service worker: ${RELEASE.version}`);
      }
      const cache = await caches.open(CACHE);
      await cache.addAll(ASSETS.map(versionedRequest));
    })(),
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
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === "basic") {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        if (request.mode === "navigate") {
          const fallback = await cache.match("./index.html", {
            ignoreSearch: true,
          });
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
