// sw.js — сохраняет сайт в телефоне после первого открытия, чтобы он открывался без интернета.
// При изменении файлов увеличить номер версии, иначе телефоны покажут старую копию.
var CACHE = 'skolko-v1';
var FILES = ['./', 'index.html', 'style.css', 'manifest.json', 'data/data.js', 'js/i18n.js', 'js/calc.js', 'js/app.js'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  // удаляем старые версии кэша
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }));
});

// Сначала сеть (свежие цифры), если сети нет — сохранённая копия.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      return res;
    }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); })
  );
});
