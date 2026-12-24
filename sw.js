// prefixul conteaza: pe tomitaro25.github.io stau si alte aplicatii, cu cache-urile lor
const CACHE_PREFIX = 'boite-de-fiches-';
const CACHE_NAME = CACHE_PREFIX + 'v43'; // aceeasi versiune ca APP_VERSION din index.html
// cache:'reload' = direct de pe server; altfel instalarea putea lua fisierele vechi din cache-ul HTTP
const fresh = (f) => new Request(f, { cache: 'reload' });
const APP_SHELL = [
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-192-maskable.png',
  './icon-512-maskable.png',
  './vocab-data.js'
];
// Fonturile se salvează separat, fiecare pe cont propriu: dacă vreunul lipsește de pe server,
// instalarea versiunii noi NU eșuează (cache.addAll e "totul sau nimic") - textul cade doar
// pe fonturile de rezervă, iar aplicația continuă să se actualizeze normal.
const FONT_FILES = [
  './fonts/literata-latin-opsz-normal.woff2',
  './fonts/literata-latin-ext-opsz-normal.woff2',
  './fonts/literata-latin-opsz-italic.woff2',
  './fonts/literata-latin-ext-opsz-italic.woff2',
  './fonts/ibm-plex-mono-latin-400-normal.woff2',
  './fonts/ibm-plex-mono-latin-ext-400-normal.woff2',
  './fonts/ibm-plex-mono-latin-600-normal.woff2',
  './fonts/ibm-plex-mono-latin-ext-600-normal.woff2',
  './fonts/special-elite-latin-400-normal.woff2',
  './fonts/special-elite-latin-ext-400-normal.woff2'
];

// Cititorul Excel (~880 KB) se salveaza tot la instalare, ca importul .xlsx sa mearga offline
// chiar daca n-a fost folosit niciodata online. Separat si "pe cont propriu", ca fonturile.
const OPTIONAL_FILES = FONT_FILES.concat(['./lib/xlsx.full.min.js']);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(APP_SHELL.map(fresh));
      await Promise.allSettled(OPTIONAL_FILES.map((f) => cache.add(fresh(f))));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fiecare versiune are propria copie, care nu se mai schimba dupa instalare: pagina si vocabularul
// raman mereu din aceeasi versiune. Fisierele noi vin numai cu o versiune noua a acestui fisier.
const OWN_FILES = new Set(APP_SHELL.concat(OPTIONAL_FILES).map((f) => new URL(f, self.location.href).pathname));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Aplicatia se deschide la /la-boite-de-fiches/, la index.html sau cu ?...: toate sunt aceeasi pagina
  const scopePath = new URL('./', self.location.href).pathname;
  const isApp = req.mode === 'navigate' && (url.pathname === scopePath || url.pathname === scopePath + 'index.html');
  if (!isApp && !OWN_FILES.has(url.pathname)) return;
  const cacheKey = isApp ? './index.html' : url.pathname;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
    // lipseste (ex. un font nesalvat la instalare): de pe server, apoi pastrat
    const response = await fetch(req);
    if (response.ok && response.type === 'basic') event.waitUntil(cache.put(cacheKey, response.clone()).catch(() => {}));
    return response;
  })());
});
