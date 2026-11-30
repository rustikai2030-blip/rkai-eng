// public/sw.js
const CACHE_VERSION = 6;
const CACHE_NAME = `eng-rkai-cache-v${CACHE_VERSION}`;

const CORE_ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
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
  return Boolean(response && response.ok && response.status === 200 && response.type === "basic");
}

async function putInCache(request, response) {
  if (!isCacheableResponse(response)) return;
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  } catch (_) {
    // Игнорируем ошибки записи в кэш (например, при нехватке квоты на устройстве)
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(CORE_ASSETS);
      } catch (_) {
        // Частичный сбой прекэша не должен блокировать установку SW
      }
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
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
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

  // Навигационные запросы (включая URL с параметрами вроде ?_v=...):
  // Сначала пробуем сеть, при офлайне возвращаем кэшированный index.html
  if (request.mode === "navigate" || url.pathname === "/" || url.pathname.endsWith(".html")) {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          if (isCacheableResponse(networkResponse)) {
            await putInCache("/index.html", networkResponse);
            if (url.pathname !== "/") {
              await putInCache(request, networkResponse);
            }
          }
          return networkResponse;
        } catch (_) {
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

  // Статические ассеты (JS, CSS, шрифты, иконки, картинки):
  // Cache First + фоновое обновление при наличии сети
  event.respondWith(
    (async () => {
      const cachedResponse = await caches.match(request);

      const networkPromise = fetch(request)
        .then(async (networkResponse) => {
          if (isCacheableResponse(networkResponse)) {
            await putInCache(request, networkResponse);
          }
          return networkResponse;
        })
        .catch(() => null);

      if (cachedResponse) {
        event.waitUntil(networkPromise);
        return cachedResponse;
      }

      const freshResponse = await networkPromise;
      if (freshResponse) {
        return freshResponse;
      }

      return new Response("", {
        status: 504,
        statusText: "Gateway Timeout"
      });
    })()
  );
});