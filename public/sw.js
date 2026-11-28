const CACHE_NAME = "clanroots-pwa-v1";
const PRECACHE_ASSETS = [
  "/",
  "/family",
  "/reunion",
  "/register",
  "/images/patriarch-matriarch.jpg",
  "/images/reunion-lodge.jpg",
  "/images/branch-antonio.jpg",
  "/images/branch-beatriz.jpg",
  "/images/branch-carlos.jpg",
  "/images/branch-elena.jpg",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never serve stale cached responses for API mutations/queries or /edit/* screens
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/edit") ||
    url.pathname.startsWith("/_next/webpack-hmr")
  ) {
    return;
  }

  // Static images & fonts: Stale-while-revalidate
  if (
    url.pathname.startsWith("/images/") ||
    url.hostname.includes("fonts.googleapis.com") ||
    url.hostname.includes("fonts.gstatic.com")
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // Pages & app shell: Network-first with offline cache fallback (so Option A edits always show fresh when online!)
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || (await caches.match("/"));
        })
    );
  }
});
