// public/sw.js
const CACHE_VERSION = 8;
const CACHE_PREFIX = "pareto-eng-cache";
const CACHE_NAME = `${CACHE_PREFIX}-v${CACHE_VERSION}`;

const CORE_ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/version.json",
  "/favicon.svg",
  "/icons.svg",
  "/icon-48.png",
  "/icon-72.png",
  "/icon-96.png",
  "/icon-144.png",
  "/icon-192.png",
  "/icon-512.png",
  "/splash-512.png"
];

function isCacheableResponse(response) {
  return Boolean(
    response &&
    response.ok &&
    response.status === 200 &&
    response.type === "basic"
  );
}

async function putInCache(request, response) {
  if (!isCacheableResponse(response)) return;
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  } catch (_) {
    // Игнорируем ошибки квоты/хранилища на устройстве
  }
}

async function notifyClientsAboutUpdate() {
  try {
    const clientList = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    });
    for (const client of clientList) {
      client.postMessage({
        type: "SW_UPDATED",
        cacheVersion: CACHE_VERSION
      });
    }
  } catch (_) {}
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        await Promise.allSettled(
          CORE_ASSETS.map(async (assetUrl) => {
            const resp = await fetch(new Request(assetUrl, { cache: "reload" }));
            if (isCacheableResponse(resp)) {
              await cache.put(assetUrl, resp);
            }
          })
        );
      } catch (_) {}
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              (key.startsWith(`${CACHE_PREFIX}-`) || key.startsWith("eng-rkai-cache-")) &&
              key !== CACHE_NAME
          )
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
      await notifyClientsAboutUpdate();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isVersionManifest = url.pathname === "/version.json";
  const isNavigation =
    request.mode === "navigate" ||
    url.pathname === "/" ||
    url.pathname.endsWith(".html");

  // 1. Навигация и /version.json — всегда сначала сеть (с обходом HTTP-кэша), при офлайне — кэш
  if (isNavigation || isVersionManifest) {
    event.respondWith(
      (async () => {
        try {
          const networkRequest = new Request(request, { cache: "no-store" });
          const networkResponse = await fetch(networkRequest);

          if (isCacheableResponse(networkResponse)) {
            if (isNavigation) {
              await putInCache("/index.html", networkResponse);
              if (url.pathname !== "/") {
                await putInCache(request, networkResponse);
              }
            } else if (isVersionManifest) {
              await putInCache("/version.json", networkResponse);
            }
          }
          return networkResponse;
        } catch (_) {
          if (isVersionManifest) {
            const cachedVersion = await caches.match("/version.json");
            if (cachedVersion) return cachedVersion;
          }

          const cachedExact = await caches.match(request);
          if (cachedExact) return cachedExact;

          const cachedIndex = await caches.match("/index.html");
          if (cachedIndex) return cachedIndex;

          const cachedRoot = await caches.match("/");
          if (cachedRoot) return cachedRoot;

          return new Response("Офлайн-версия недоступна", {
            status: 503,
            statusText: "Service Unavailable",
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
        }
      })()
    );
    return;
  }

  // 2. Остальные статические ресурсы: Stale-While-Revalidate (быстро из кэша + фоновое обновление)
  event.respondWith(
    (async () => {
      const cachedResponse = await caches.match(request);

      const networkFetchPromise = fetch(request)
        .then(async (networkResponse) => {
          if (isCacheableResponse(networkResponse)) {
            await putInCache(request, networkResponse);
          }
          return networkResponse;
        })
        .catch(() => null);

      if (cachedResponse) {
        event.waitUntil(networkFetchPromise);
        return cachedResponse;
      }

      const freshResponse = await networkFetchPromise;
      if (freshResponse) return freshResponse;

      return new Response("", {
        status: 504,
        statusText: "Gateway Timeout"
      });
    })()
  );
});