/* Решатель. Русский язык — service worker.
   Всё приложение (словарь внутри index.html) кэшируется целиком, поэтому
   после первого открытия оно работает без интернета.
   Запросы к ИИ (text.pollinations.ai) НЕ кэшируются и НЕ подменяются. */
var VER = "ru-1.0.0";
var CACHE = VER;
var ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./favicon.ico",
  "./favicon-32.png"
];

self.addEventListener("install", function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(c){
      // addAll падает целиком, если хоть один файл недоступен — кладём по одному
      return Promise.all(ASSETS.map(function(u){
        return c.add(new Request(u, {cache:"reload"})).catch(function(){});
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){ if(k !== CACHE) return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function(e){
  var req = e.request;
  if(req.method !== "GET") return;               // POST к ИИ — мимо
  var url = new URL(req.url);
  if(url.origin !== self.location.origin) return; // чужие домены — мимо

  // Открытие приложения: сеть, при её отсутствии — кэш (и офлайн-страница)
  if(req.mode === "navigate"){
    e.respondWith(
      fetch(req).then(function(r){
        var copy = r.clone();
        caches.open(CACHE).then(function(c){ c.put("./index.html", copy); });
        return r;
      }).catch(function(){
        return caches.match("./index.html").then(function(r){ return r || caches.match("./"); });
      })
    );
    return;
  }

  // Остальное: сначала кэш, потом сеть
  e.respondWith(
    caches.match(req).then(function(hit){
      if(hit) return hit;
      return fetch(req).then(function(r){
        if(r && r.ok && r.type === "basic"){
          var copy = r.clone();
          caches.open(CACHE).then(function(c){ c.put(req, copy); });
        }
        return r;
      }).catch(function(){
        return caches.match("./index.html");
      });
    })
  );
});

// Кнопка «обновить» из приложения: прислать сообщение — заберём новую версию
self.addEventListener("message", function(e){
  if(e.data === "skip-waiting") self.skipWaiting();
});
