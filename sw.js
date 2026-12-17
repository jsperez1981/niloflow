// Guarda o app para abrir sem internet. Versão nova fica esperando até a pessoa tocar em Atualizar.
const PREFIXO = 'niloflow-';
const CACHE = PREFIXO + 'app-10';
const ARQUIVOS = ['./', './estilo.css', './manifest.webmanifest', './app/ui.mjs', './app/dados.mjs', './app/regras.mjs', './app/pecas.mjs', './app/consultas.mjs', './app/copia.mjs', './app/juncao.mjs', './app/nuvem.mjs', './app/agenda.mjs', './app/ia.mjs', './app/ideias.mjs', './app/privacidade.mjs', './app/entender.mjs', './app/tempo.mjs',
  './fontes/instrument-sans-latin-400-normal.woff2', './fontes/instrument-sans-latin-600-normal.woff2', './fontes/instrument-sans-latin-700-normal.woff2', './icones/180.png', './icones/192.png'];

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(ARQUIVOS.map((f) => new Request(f, { cache: 'reload' })));
  // A página de teste antiga não sabe pedir a troca, então sai sozinha.
  if ((await caches.keys()).some((k) => k.startsWith('niloflow-teste-'))) await self.skipWaiting();
})()));

self.addEventListener('message', (e) => { if (e.data === 'trocar') self.skipWaiting(); });

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIXO) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/google/')) return; // isso é sempre pela internet
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const achado = e.request.mode === 'navigate' ? await c.match('./') : await c.match(e.request, { ignoreSearch: true });
    return achado || fetch(e.request);
  })());
});
