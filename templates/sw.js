/* Pray a Novena service worker: keeps the whole library on this device so it opens without signal.
   Pages: the saved copy at once, so a page opens in a moment even on a weak signal (Chav, 2026-12-24). The
   newest copy is then fetched for next time, and the browser looks for a new sw.js, which saves the whole library again. A page reloaded by hand asks the network first, and shows the saved copy when offline or after
   {{TIMEOUT}} ms. An address with no saved copy waits for the network; offline it gets the saved 404 page (it uses root
   paths, so it opens whole at any depth).
   Everything else (images, fonts, icons): saved once and reused. Each page is saved once, under <dir>/index.html. Built by tools/build.py; do not edit site/sw.js. */
var VERSION = "{{VERSION}}";
var CACHE = "novenas-" + VERSION;
var FILES = {{FILES}};
var TIMEOUT = {{TIMEOUT}};

function url(p){ return new URL(p, self.registration.scope).href; }
/* a redirected response can't answer a page request, so keep only its body */
function clean(r){
  if (!r || !r.redirected) return Promise.resolve(r);
  return r.blob().then(function(b){ return new Response(b, {status: r.status, statusText: r.statusText, headers: r.headers}); });
}
function isPage(req){ return req.mode === "navigate" || (req.headers.get("accept") || "").indexOf("text/html") >= 0; }

/* one cache key per page: /grieving/ and /grieving/index.html are the same page, saved once */
function pageKey(u){
  var p = u.pathname;
  if (/\/$/.test(p)) p += "index.html";
  else if (!/\.[a-z0-9]+$/i.test(p)) p += "/index.html";
  return u.origin + p;
}
/* pages and the shared styles and scripts they load must all be saved, or the install fails and the phone keeps its
   previous complete copy (a page without its assets/ file would open bare offline). Everything else (pictures, fonts,
   icons) is best effort: skipped when it fails, and filled in the next time a page opens (topUp). */
function needed(p){ return /(^|\/)index\.html$/.test(p) || p === "404.html" || /^assets\//.test(p); }
/* content-named files (img/, assets/) never change under the same name: reuse a copy from an older cache first */
function named(p){ return /^(img|assets)\//.test(p); }
/* one file at a time: the whole library at once took most of a slow signal from the page being read, so a novena tapped
   during a first visit opened 2 seconds later. A save cut short goes on from where it stopped */
function fill(c, strict){
  function save(p){
    var u = url(p), old = named(p) ? caches.match(u) : Promise.resolve(null);
    return old.then(function(m){
      if (m) return c.put(u, m);
      return fetch(u, {cache: "no-cache"}).then(function(r){
        if (!r.ok) throw new Error(p + " " + r.status);
        return clean(r).then(function(cr){ return c.put(u, cr); });
      });
    }).catch(function(err){ if (strict && needed(p)) throw err; return null; });
  }
  return c.keys().then(function(ks){
    var have = {};
    ks.forEach(function(k){ have[k.url] = true; });
    return FILES.filter(function(p){ return !have[url(p)]; }).reduce(function(prev, p){ return prev.then(function(){ return save(p); }); }, Promise.resolve());
  });
}
var toppedUp = false;
function topUp(){ if (toppedUp) return Promise.resolve(); toppedUp = true; return caches.open(CACHE).then(function(c){ return fill(c, false); }); }

self.addEventListener("install", function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return fill(c, true); }).then(function(){ return self.skipWaiting(); }));
});

self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k.indexOf("novenas-") === 0 && k !== CACHE; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

/* a saved page was just shown: fetch the newest one for next time, so a correction arrives even when a weak signal keeps
   the whole new build from being saved. It is kept only once the styles and scripts it names are saved too, so it never
   opens bare offline */
function refresh(req, c, key){
  return fetch(req).then(clean).then(function(r){
    if (!r || !r.ok) return null;
    return r.clone().text().then(function(t){
      var need = (t.match(/assets\/[0-9a-f]+\.(css|js)/g) || []).map(url);
      return Promise.all(need.map(function(u){ return c.match(u).then(function(m){ return m ? null : c.add(u); }); }));
    }).then(function(){ return c.put(key, r); });
  });
}

/* the page from the network; the saved copy when that fails or takes longer than TIMEOUT */
function fresh(req, c, key){
  var net = fetch(req).then(clean).then(function(r){ if (r && r.ok) c.put(key, r.clone()); return r; });
  var saved = c.match(key);   /* no saved copy: wait for the network (a slow answer beats a wrong page) */
  return new Promise(function(resolve){
    var done = false;
    function give(r){ if (!done && r){ done = true; resolve(r); } }
    var t = setTimeout(function(){ saved.then(give); }, TIMEOUT);
    net.then(function(r){ clearTimeout(t); give(r); }, function(){ clearTimeout(t); saved.then(function(m){ return m || c.match(url("404.html")); }).then(function(m){ give(m || Response.error()); }); });
  });
}

self.addEventListener("fetch", function(e){
  var req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  if (/^\/(tally|remind)\//.test(new URL(req.url).pathname)) return;   /* the anonymous novena counts (begun, Day 2 to 8, finished, printed) and the calendar file: network only, never saved */
  if (isPage(req)){
    e.waitUntil(topUp());
    var reloaded = req.cache === "no-cache" || req.cache === "reload";
    e.respondWith(caches.open(CACHE).then(function(c){
      var key = pageKey(new URL(req.url));
      return c.match(key).then(function(m){
        if (!m || reloaded) return fresh(req, c, key);
        e.waitUntil(refresh(req, c, key).catch(function(){}));
        return m;
      });
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(function(c){
    return c.match(req, {ignoreSearch: true}).then(function(m){
      return m || fetch(req).then(function(r){ if (r && r.ok && r.type === "basic") c.put(req, r.clone()); return r; });
    });
  }));
});
