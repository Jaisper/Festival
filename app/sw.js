// Offline cache – knows no festival by name (constitution I).
// Shell: pre-cached. Everything else same-origin (festival pages, icons): stale-while-revalidate.
// Data (data/*.json): network-first with cache fallback. Bump VERSION when shell files change.
const VERSION = 'v103';
const SHELL = `shell-${VERSION}`;
const RUNTIME = 'runtime';
const SHELL_URLS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/core.js', 'js/app.js', 'js/festival.js', 'js/install.js', 'js/program.js', 'js/schedule.js', 'js/search.js', 'js/news.js',
  'js/news-view.js', 'js/archive.js', 'js/colors.js', 'js/recommend.js', 'js/recommend-view.js', 'js/ai-key.js', 'js/plans.js', 'js/qr.js', 'js/rumours.js', 'js/countdown.js', 'js/stages-now.js', 'js/weather.js', 'js/weather-chip.js', 'js/mejer.js', 'js/mejer-app.js', 'mejer/', 'mejer/index.html', 'js/dice-cup.js', 'js/yatzy.js', 'js/yatzy-app.js', 'yatzy/', 'yatzy/index.html', 'js/snyd.js', 'js/snyd-app.js', 'js/day-pager.js', 'js/network.js', 'js/related-links.js', 'js/genre-taxonomy.js', 'js/net-model.js', 'js/net-views.js', 'js/band-net-app.js', 'netvaerk/', 'netvaerk/index.html', 'snyd/', 'snyd/index.html', 'nyheder/', 'nyheder/index.html',
  'data/site.json',
  'data/festivals.json', 'icons/app-192.png', 'fonts/anton-latin.woff2',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' – never take the shell from the browser's HTTP cache (GitHub Pages keeps files 10 minutes),
  // or a new version could be installed with yesterday's files.
  event.waitUntil(caches.open(SHELL)
    .then((c) => c.addAll(SHELL_URLS.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // A new version also clears the runtime cache: it may hold older copies of the shell files.
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()));
});

const put = (req, res) => {
  if (res.ok) { const copy = res.clone(); caches.open(RUNTIME).then((c) => c.put(req, copy)); }
  return res;
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // Video asks for byte ranges (Safari always): leave it to the browser – a cached whole file would not play.
  if (req.headers.has('range') || url.pathname.endsWith('.mp4')) return;
  if (url.pathname.includes('/data/')) {
    event.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(req)));
    return;
  }
  // The shell of this version first, then stale-while-revalidate from the runtime cache.
  event.respondWith(caches.open(SHELL).then((c) => c.match(req)).then((shell) => shell || caches.open(RUNTIME).then((c) => c.match(req)).then((hit) => {
    const network = fetch(req).then((res) => put(req, res)).catch(() => hit);
    return hit || network;
  })));
});
