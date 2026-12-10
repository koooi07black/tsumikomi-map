/* 積み込みマップ：電波がなくても開けるようにする
   画面と地名データ … つながるときは新しいものを取り、だめなら保存分を使う
   読み取りの部品   … 一度使ったら保存分を使う
   ※ ocr/ paddle/ の辞書（.txt）は index.html 側で保存しているので、ここでは扱わない
   ocr/ paddle/ の .js などを差し替えたときは、下の番号を上げる */
var CACHE = "tsumikomi-app-v11";
var SHELL = ["./", "geo.json", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "tsukuyomi-mark.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("tsumikomi-app-") === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function save(req, res) {
  if (res.ok || res.type === "opaque") {
    var copy = res.clone();
    return caches.open(CACHE).then(function (c) { return c.put(req, copy); })
      .catch(function () {}).then(function () { return res; });
  }
  return res;
}

function cacheFirst(req) {
  return caches.match(req, { cacheName: CACHE }).then(function (hit) {
    return hit || fetch(req).then(function (res) { return save(req, res); });
  });
}

function networkFirst(req) {
  var cached = function () { return caches.match(req, { cacheName: CACHE, ignoreSearch: true }); };
  var net = fetch(req).then(function (res) { return save(req, res); });
  /* 電波が弱いときは、4秒待っても返事がなければ保存分を出す */
  return new Promise(function (resolve, reject) {
    var timer = setTimeout(function () { cached().then(function (hit) { if (hit) resolve(hit); }); }, 4000);
    net.then(function (res) { clearTimeout(timer); resolve(res); }, function (err) {
      clearTimeout(timer);
      cached().then(function (hit) { if (hit) resolve(hit); else reject(err); });
    });
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(cacheFirst(req));
    return;
  }
  if (url.origin !== location.origin || /\.txt$/.test(url.pathname)) return;
  e.respondWith(/\/(ocr|paddle)\//.test(url.pathname) ? cacheFirst(req) : networkFirst(req));
});
