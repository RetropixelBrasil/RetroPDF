const CACHE_VERSION = "retropdf-v1";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

const APP_FILES = [
    "./",
    "./index.html",
    "./leitor.html",
    "./criar.html",
    "./termos.html",
    "./privacidade.html",
    "./style.css",
    "./app.js",
    "./manifest.webmanifest"
];

const ASSETS = [
  "./assets/logo.png",
  "./assets/icon.png",
  "./assets/folder-open.png",
  "./assets/document-new.png",
  "./assets/document-text.png",
  "./assets/save.png",
  "./assets/pencil.png",
  "./assets/print.png",
  "./assets/arrow-left.png",
  "./assets/arrow-right.png",
  "./assets/zoom-in.png",
  "./assets/zoom-out.png",
  "./assets/home.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png"
];

// Instalação: guarda os arquivos principais.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(async (cache) => {
      await cache.addAll(APP_FILES);

      // Arquivos de imagem são adicionados individualmente.
      // A ausência de algum deles não impede a instalação.
      await Promise.allSettled(
        ASSETS.map(async (file) => {
          try {
            const response = await fetch(file);

            if (response.ok) {
              await cache.put(file, response);
            }
          } catch (error) {
            console.warn("Não foi possível armazenar:", file);
          }
        })
      );

      return self.skipWaiting();
    })
  );
});

// Ativação: remove caches antigos.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      await Promise.all(
        keys
          .filter((key) =>
            key.startsWith("retropdf-") &&
            key !== STATIC_CACHE &&
            key !== RUNTIME_CACHE
          )
          .map((key) => caches.delete(key))
      );

      await self.clients.claim();
    })
  );
});

// Busca: prioriza arquivos locais e mantém cópias em cache.
self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Navegação entre páginas.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && url.origin === self.location.origin) {
            const copy = response.clone();

            caches.open(RUNTIME_CACHE).then((cache) => {
              cache.put(request, copy);
            });
          }

          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);

          return cached || (
            await caches.match("./index.html")
          );
        })
    );

    return;
  }

  // Arquivos locais e bibliotecas externas.
  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) return cached;

      try {
        const response = await fetch(request);

        if (response.ok || response.type === "opaque") {
          const cache = await caches.open(RUNTIME_CACHE);
          cache.put(request, response.clone());
        }

        return response;
      } catch (error) {
        return cached || Response.error();
      }
    })
  );
});
