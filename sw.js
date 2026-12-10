"use strict";

const CACHE_NAME = "mealie-shopping-shell-v1";
const APP_SHELL = [
  "/",
  "/index.php",
  "/assets/app.css",
  "/assets/app.js",
  "/manifest.webmanifest",
  "/assets/icons/icon-192.png",
  "/assets/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((name) => name.startsWith("mealie-shopping-shell-") && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin || url.pathname === "/api.php") return;
  const isAppDocument = request.method === "GET"
    && request.mode === "navigate"
    && request.destination === "document"
    && ["/", "/index.php"].includes(url.pathname);
  const isStaticAsset = request.method === "GET"
    && request.mode !== "navigate"
    && APP_SHELL.includes(url.pathname)
    && !["/", "/index.php"].includes(url.pathname);
  if (!isAppDocument && !isStaticAsset) return;

  event.respondWith(
    fetch(request, { cache: "no-cache" })
      .then((response) => {
        if (response.ok && response.type === "basic") {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        throw new Error("The app shell is not available offline.");
      }),
  );
});
