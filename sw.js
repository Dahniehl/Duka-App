// Duka — service worker
// Only handles same-origin requests. Firebase SDK/API calls (a different origin)
// always go straight to the network — we never want stale auth or order data.

const CACHE_VERSION = "duka-v3";
const PRECACHE = [
  "/index.html",
  "/signup.html",
  "/login.html",
  "/dashboard.html",
  "/store.html",
  "/manifest.json",
  "/css/style.css",
  "/js/utils.js",
  "/js/firebase-init.js",
  "/js/firebase-config.js",
  "/js/signup.js",
  "/js/login.js",
  "/js/dashboard.js",
  "/js/store.js",
  "/assets/icon-192.png",
  "/assets/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Only ever handle our own origin. Let Firebase Auth/Firestore/Storage/CDN
  // requests pass straight through, untouched, on every load.
  if (url.origin !== self.location.origin || req.method !== "GET") return;

  if (req.mode === "navigate") {
    // Network-first for pages, so merchants/customers see live data when online.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match("/index.html")))
    );
    return;
  }

  // Cache-first for static assets (css/js/icons) — they rarely change.
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
        return res;
      });
    })
  );
});
