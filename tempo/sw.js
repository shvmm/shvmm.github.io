"use strict";

// Only Tempo's static files belong in this cache. Workout records stay in local storage.
const prefix = "shvmm-tempo-shell-";
const cacheName = prefix + "v1";
const base = self.registration.scope;
const assets = new Set([
  "./", "app.js", "training.js", "icons.js", "style.css", "dm-sans.woff2",
  "strength.webp", "gym.webp", "home.webp", "activity.webp", "tempo.svg",
  "manifest.webmanifest", "icon-192.png", "icon-512.png", "maskable-512.png"
].map(file => new URL(file, base).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets].map(url => new Request(url, {cache: "reload"})));
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Fetch current files when online so a Pages update does not need an app reinstall.
self.addEventListener("fetch", event => {
  const {request} = event;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  url.search = "";
  const key = url.href === base + "index.html" ? base : url.href;
  if (!assets.has(key)) return;

  const network = fetch(request);
  const cache = caches.open(cacheName);
  event.waitUntil(network.then(async response => {
    if (response.status === 200 && !response.redirected) {
      const copy = response.clone();
      await (await cache).put(key, copy);
    }
  }).catch(() => {}));
  event.respondWith(network.catch(async error => {
    const cached = await (await cache).match(key);
    if (cached) return cached;
    throw error;
  }));
});
