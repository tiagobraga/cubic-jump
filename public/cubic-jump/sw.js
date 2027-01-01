/**
 * Service Worker do Cubic Jump (PWA / Webapp instalável no celular).
 * Guarda em cache os arquivos estáticos principais para abrir rapidinho!
 */

const CACHE_NOME = "cubic-jump-v3";
const ARQUIVOS_BASE = [
  "/cubic-jump/",
  "/cubic-jump/index.html",
  "/cubic-jump/estilo.css",
  "/cubic-jump/manifest.webmanifest",
  "/cubic-jump/assets/capa.jpg",
  "/cubic-jump/assets/icone-192.png",
  "/cubic-jump/assets/icone-512.png",
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches.open(CACHE_NOME).then((cache) => cache.addAll(ARQUIVOS_BASE)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys().then((chaves) =>
      Promise.all(
        chaves
          .filter((chave) => chave !== CACHE_NOME)
          .map((chave) => caches.delete(chave))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (evento) => {
  const req = evento.request;
  const url = new URL(req.url);
  // Nunca faz cache de WebSocket, origens externas (ex.: Matomo) ou métodos fora de GET
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.includes("/ws/")) {
    return;
  }

  evento.respondWith(
    fetch(req)
      .then((resposta) => {
        if (resposta && resposta.status === 200) {
          const clone = resposta.clone();
          caches.open(CACHE_NOME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return resposta;
      })
      .catch(() => caches.match(req))
  );
});
