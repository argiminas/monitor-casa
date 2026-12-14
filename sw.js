/* monitor-casa — guarda o app no aparelho para abrir sem internet.
   Os dados ficam guardados pelo próprio app (e as fotos/manuais no cache "mc-arq"), não aqui. */
const VERSAO = 'mc-v1';
const ARQUIVOS = [
  './', 'index.html', 'style.css?v=1', 'js/base.js?v=1', 'js/dados.js?v=1', 'js/telas.js?v=1', 'js/mais.js?v=1', 'manifest.webmanifest',
  'fontes/quicksand.woff2', 'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png',
  'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // apaga só as versões velhas do app (o "mc-arq", com fotos e manuais, fica)
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => /^mc-v/.test(k) && k !== VERSAO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // GitHub: direto
  // rede primeiro (pega atualizações do app); sem internet, usa a cópia guardada
  e.respondWith(
    fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache' })
      .then((r) => { if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(e.request, copia)); } return r; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match(e.request, { ignoreSearch: true }))
        .then((r) => r || (e.request.mode === 'navigate' ? caches.match('./') : r))),
  );
});
