/* Sculpt Coach service worker: offline support + workout reminders.
   Bump VERSION whenever you change any file, so phones pick up the new app. */
const VERSION = "v1";
const APP = "sculpt-app-" + VERSION;
const FONTS = "sculpt-fonts";
const REM = "sculpt-rem";
const FILES = ["./", "index.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/badge-96.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys())
      if (k.startsWith("sculpt-app-") && k !== APP) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Google Fonts: cache first, so the app looks right offline
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === "opaque") c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;

  // The page: network first so updates arrive, cache when offline
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        const c = await caches.open(APP);
        c.put("index.html", res.clone());
        return res;
      } catch (err) {
        return (await caches.match("index.html")) || (await caches.match("./")) || Response.error();
      }
    })());
    return;
  }

  // Everything else from this site: cache first
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req)));
});

/* ---------- reminders ---------- */
const localDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const localTime = d => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

async function checkReminder() {
  const c = await caches.open(REM);
  const res = await c.match("./reminder.json");
  if (!res) return;
  const cfg = await res.json();
  if (!cfg.on || self.Notification?.permission !== "granted") return;

  const now = new Date(), today = localDate(now);
  if (localTime(now) < cfg.time) return;
  if ((cfg.finished || []).includes(today)) return;
  const w = (cfg.days || []).find(x => x.d === today);
  if (!w) return;

  const shown = await c.match("./shown");
  if (shown && (await shown.text()) === today) return; // once a day
  await c.put("./shown", new Response(today));

  await self.registration.showNotification(cfg.name ? `Time to train, ${cfg.name} 💪` : "Time to train 💪", {
    body: `Today: ${w.t}. Tap to open your workout.`,
    icon: "icons/icon-192.png",
    badge: "icons/badge-96.png",
    tag: "workout-" + today,
    data: { url: "./#train" }
  });
}

// Installed app on Android Chrome: the browser wakes us up now and then (it picks the timing)
self.addEventListener("periodicsync", e => {
  if (e.tag === "workout-reminder") e.waitUntil(checkReminder());
});

// The open page asks us to check every minute
self.addEventListener("message", e => {
  if (e.data && e.data.type === "check") e.waitUntil(checkReminder());
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const cl of all) {
      if (cl.url.startsWith(self.registration.scope)) {
        await cl.focus();
        if ("navigate" in cl) return cl.navigate(target);
        return;
      }
    }
    return self.clients.openWindow(target);
  })());
});
