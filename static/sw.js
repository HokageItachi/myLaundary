/**
 * My Laundry — Service Worker
 * Cache-first for static assets, network-first for API calls
 * Background Sync support for offline operations
 */

const CACHE_NAME = "mylaundry-v1";
const STATIC_ASSETS = [
  "/",
  "/add",
  "/status",
  "/history",
  "/analytics",
  "/recycle",
  "/settings",
  "/static/css/styles.css",
  "/static/js/app.js",
  "/static/js/theme.js",
  "/static/js/db.js",
  "/static/js/sync.js",
  "/static/js/dashboard.js",
  "/static/js/add.js",
  "/static/js/status.js",
  "/static/js/analytics.js",
  "/static/js/settings.js",
  "/static/img/logo.png",
  "/manifest.json",
];

// Install — cache static assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

// Activate — clean old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Fetch — cache-first for static, network-first for API
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // API calls: network-first
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          // Cache successful GET responses
          if (event.request.method === "GET" && response.ok) {
            const clone = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request)),
    );
    return;
  }

  // Static assets: cache-first
  event.respondWith(
    caches
      .match(event.request)
      .then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(event.request, clone));
          }
          return response;
        });
      })
      .catch(() => {
        // Fallback for navigation requests
        if (event.request.mode === "navigate") {
          return caches.match("/");
        }
      }),
  );
});

// Background Sync
self.addEventListener("sync", (event) => {
  if (event.tag === "laundry-sync") {
    event.waitUntil(syncOfflineData());
  }
});

async function syncOfflineData() {
  try {
    // Open IndexedDB and read pending queue
    const db = await openDB();
    const tx = db.transaction("pending-queue", "readonly");
    const store = tx.objectStore("pending-queue");
    const allOps = await getAllFromStore(store);

    if (allOps.length === 0) return;

    // Send to server
    const response = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ operations: allOps }),
    });

    if (response.ok) {
      // Clear queue
      const clearTx = db.transaction("pending-queue", "readwrite");
      clearTx.objectStore("pending-queue").clear();

      // Notify clients
      const clients = await self.clients.matchAll();
      clients.forEach((client) => {
        client.postMessage({ type: "SYNC_COMPLETE" });
      });
    }
  } catch (error) {
    console.error("Background sync failed:", error);
  }
}

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("mylaundry-offline", 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

function getAllFromStore(store) {
  return new Promise((resolve, reject) => {
    const request = store.getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}
