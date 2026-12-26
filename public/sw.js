/* ParkFinder service worker: lets the app open with no signal (basement car parks!).
 * Registered as /sw.js?v=<build id>, so each deployment gets a fresh cache.
 * Data itself lives in IndexedDB; this only caches the app's pages and files. */

const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
const CACHE = `parkfinder-${VERSION}`;
// Car park data is kept across app updates, so places you've looked at work offline.
const DATA = "parkfinder-data";

const PAGES = [
  "/",
  "/find",
  "/save",
  "/parking",
  "/carpark",
  "/history",
  "/session",
  "/edit",
  "/settings",
  "/vehicles",
  "/vehicle",
  "/join",
  "/reset-password",
  "/admin",
];
const EXTRAS = ["/manifest.webmanifest", "/icons/icon-192.png", "/icons/badge-96.png"];

async function precache() {
  const cache = await caches.open(CACHE);
  const assets = new Set(EXTRAS);
  await Promise.all(
    PAGES.map(async (page) => {
      const response = await fetch(page, { cache: "no-cache" });
      if (!response.ok) throw new Error(`Could not cache ${page}`);
      const html = await response.clone().text();
      await cache.put(page, response);
      for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) {
        assets.add(match[1].replace(/&amp;/g, "&"));
      }
    }),
  );
  // Fonts are referenced from the stylesheets; keep the Latin ones offline.
  for (const url of [...assets].filter((u) => u.split("?")[0].endsWith(".css"))) {
    const css = await (await fetch(url)).text();
    for (const match of css.matchAll(/url\(["']?([^"')]+\.woff2[^"')]*)["']?\)/g)) {
      if (/latin-wght/.test(match[1])) assets.add(new URL(match[1], new URL(url, self.location.origin)).pathname);
    }
  }
  await Promise.all([...assets].map((url) => cache.add(url).catch(() => {})));
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("parkfinder-") && key !== CACHE && key !== DATA) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function page(request) {
  const url = new URL(request.url);
  const cache = await caches.open(CACHE);
  const controller = new AbortController();
  // A weak signal can hang for ages: fall back to the cached page after 4s.
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(request, { signal: controller.signal });
    if (response.ok && PAGES.includes(url.pathname)) await cache.put(url.pathname, response.clone());
    return response;
  } catch (error) {
    const cached = (await cache.match(url.pathname)) || (await cache.match("/"));
    if (cached) return cached;
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function staleWhileRevalidate(event, name = CACHE) {
  const cache = await caches.open(name);
  const hit = await cache.match(event.request);
  const fresh = fetch(event.request).then(async (response) => {
    if (response.ok) await cache.put(event.request, response.clone());
    return response;
  });
  if (!hit) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return hit;
}

// Reminders the page scheduled itself carry an internal title, which is swapped
// for "Time to head back to your car"; the tag makes the new one replace the old.
const RETURN_TITLE = "Time to head back to your car";

async function titled(notification) {
  if (!notification.title.startsWith("parkfinder:return:")) return;
  const options = { body: notification.body, icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", data: notification.data || { url: "/find" } };
  if (notification.tag) options.tag = notification.tag;
  notification.close();
  await self.registration.showNotification(RETURN_TITLE, options);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Never touch Supabase, map tiles or other sites: only our own files.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // Next.js data requests for client navigation go straight to the network.
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;

  if (request.mode === "navigate") {
    event.respondWith(page(request));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
  } else if (url.pathname.startsWith("/data/")) {
    event.respondWith(staleWhileRevalidate(event, DATA));
  } else if (url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest") {
    event.respondWith(staleWhileRevalidate(event));
  }
});

// A reminder whose time came while ParkFinder was closed (see lib/scheduled-reminders.ts).
// The tag is the one the page would use, so the same reminder never shows twice.
self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = { body: event.data ? event.data.text() : "" };
  }
  const url = typeof message.url === "string" && message.url.startsWith("/") ? message.url : "/find";
  const options = {
    body: typeof message.body === "string" ? message.body : "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    data: { url },
  };
  if (typeof message.tag === "string" && message.tag) options.tag = message.tag;
  event.waitUntil(self.registration.showNotification(message.title || "Time to head back to your car", options));
});

self.addEventListener("notificationclick", (event) => {
  const notification = event.notification;
  notification.close();
  const target = new URL(notification.data?.url || "/find", self.location.origin).href;
  event.waitUntil(
    (async () => {
      // A scheduled alert that was tapped before its title was tidied up: show it properly, then open the app.
      await titled(notification).catch(() => {});
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client && client.url !== target) await client.navigate(target).catch(() => {});
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
