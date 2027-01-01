const CACHE_NAME = "synaux-pedidos-v304";
const ASSETS = ["./index.html", "./styles.css", "./js/constants.js", "./js/horarios.js", "./js/inicio.js", "./js/reservas.js", "./js/cocina.js", "./js/cuentas.js", "./js/resumen.js", "./js/pos.js", "./js/carta-abm.js", "./js/cliente.js", "./js/pwa.js", "./app.js", "./supabase-config.js", "./manifest.json", "./manifest-admin.json", "./icon.svg", "./icon-admin.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.url.includes("supabase.co")) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
