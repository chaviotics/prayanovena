/* Pray a Novena service worker: keeps the whole library on this device so it opens without signal.
   Pages: the saved copy at once, so a page opens in a moment even on a weak signal (Chav, 2026-12-24). The
   newest copy is then fetched for next time, and the browser looks for a new sw.js, which saves the whole library again. A page reloaded by hand asks the network first, and shows the saved copy when offline or after
   4000 ms. An address with no saved copy waits for the network; offline it gets the saved 404 page (it uses root
   paths, so it opens whole at any depth).
   Everything else (images, fonts, icons): saved once and reused. Each page is saved once, under <dir>/index.html. Built by tools/build.py; do not edit site/sw.js. */
var VERSION = "5143f41ce051";
var CACHE = "novenas-" + VERSION;
var FILES = ["404.html", "apple-touch-icon.png", "favicon.ico", "favicon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "index.html", "manifest.webmanifest", "search.js", "search.json", "about/index.html", "about/img/acutis.jpg", "about/img/angelus.jpg", "about/img/aquinas.jpg", "about/img/augustine.jpg", "about/img/bosco.jpg", "about/img/camillus.jpg", "about/img/cupertino.jpg", "about/img/ignatius.jpg", "about/img/lamb.jpg", "about/img/longo.jpg", "about/img/mary.jpg", "about/img/paul.jpg", "about/img/pentecost.jpg", "about/img/peter.jpg", "about/img/savio.jpg", "after-a-breakup/index.html", "anxiety/index.html", "assets/02f69c2e9d.css", "assets/377ac5f0a6.js", "assets/7427f6b9ba.js", "assets/7a27424111.js", "assets/7a28b94f75.js", "assets/acbd4b1c28.js", "caring-for-parents/index.html", "christmas/index.html", "chronic-illness/index.html", "discipline/index.html", "drawn-to-the-catholic-faith/index.html", "drought/index.html", "engaged-couples/index.html", "expectant-parents/index.html", "family-reconciliation/index.html", "feeling-lost/index.html", "finding-a-job/index.html", "finding-love/index.html", "finishing-a-thesis/index.html", "fonts/cormorant-garamond-italic.woff2", "fonts/cormorant-garamond.woff2", "fonts/crimson-pro-italic-var.woff2", "fonts/eb-garamond-italic-var.woff2", "fonts/eb-garamond.woff2", "fonts/fonts.css", "friendship/index.html", "gift-of-knowledge/index.html", "grieving/index.html", "habitual-sin/index.html", "healing/index.html", "hearts-desire/index.html", "holy-spirit/index.html", "img/albert-14d8d3262b.webp", "img/albert_face-7a2f28baa4.webp", "img/alphonsus-bc6648251d.webp", "img/alphonsus_face-ad65383127.webp", "img/anne-739573c1a6.webp", "img/anne_face-508a17c9db.webp", "img/anthony-b3b54e66f6.webp", "img/anthony_face-0509e203cb.webp", "img/aquinas-4e03a5de87.webp", "img/aquinas_face-9763014d52.webp", "img/augustine-d3b169cb29.webp", "img/augustine_face-40529b735c.webp", "img/bakhita-e5e5e23e74.webp", "img/bakhita_face-5b9a84fec2.webp", "img/basil-89ce78e4ce.webp", "img/basil_face-3bb23ed593.webp", "img/benedict-bfd13d1223.webp", "img/benedict_face-b9fb63ac22.webp", "img/bernadette-529333ce98.webp", "img/bernadette_face-bb96541c3d.webp", "img/bosco-b4df36ee0b.webp", "img/bosco_face-2536a575c2.webp", "img/cabrini-428145aa62.webp", "img/cabrini_face-fff169cd93.webp", "img/cafasso-629167bb5e.webp", "img/cafasso_face-4053bea265.webp", "img/cajetan-82a5e83b94.webp", "img/cajetan_face-c7f77be76a.webp", "img/camillus-046abf4641.webp", "img/camillus_face-78f13ca103.webp", "img/carmel_face-946dd0af48.webp", "img/catherine-genoa-a227d0bbbe.webp", "img/catherine-genoa_face-fb1ae0c591.webp", "img/cecilia-f230a894c0.webp", "img/cecilia_face-1c6e82b3e6.webp", "img/chantal-f9a87947fd.webp", "img/chantal_face-6166124308.webp", "img/chrysostom-90a6fbc533.webp", "img/chrysostom_face-ba6015c8c0.webp", "img/claude-05f432cba2.webp", "img/claude_face-1868be49a4.webp", "img/cosmas-c5852d8859.webp", "img/cosmas_face-04d39ff3d2.webp", "img/cupertino-5817b66ab9.webp", "img/cupertino_face-c9437ba852.webp", "img/desales-4de65b8f9c.webp", "img/desales_face-00a35ca91d.webp", "img/dismas-6564320d79.webp", "img/dismas_face-10e6f2727d.webp", "img/dove_face-0d9aab5929.webp", "img/dymphna-8ed0df9c70.webp", "img/dymphna_face-fdb715bdd2.webp", "img/elijah-2521447dc2.webp", "img/elijah_face-b0ff80cc49.webp", "img/elizabeth-69123d1b97.webp", "img/elizabeth-portugal-301094566b.webp", "img/elizabeth-portugal_face-fd591e3fa1.webp", "img/elizabeth_face-3e7e9e2ec7.webp", "img/ezequiel-30f5a79d14.webp", "img/ezequiel_face-e6e0bc80a6.webp", "img/foucauld-203d3a44a8.webp", "img/foucauld_face-e2891f7288.webp", "img/francis-79b091d358.webp", "img/francis_face-5d955ddc7e.webp", "img/frassati-7bc49dadd3.webp", "img/frassati_face-b6bbeb9601.webp", "img/gerard-fde1b1576c.webp", "img/gerard_face-42e973c6b3.webp", "img/goretti-328eeddf80.webp", "img/goretti_face-7480b7d7e1.webp", "img/gregory-6247b79f81.webp", "img/gregory-8d59b114e4.webp", "img/gregory_face-04c7498919.webp", "img/gregory_face-d346f6129a.webp", "img/helena-698ff376c1.webp", "img/helena_face-2fd133a944.webp", "img/hildegard-8c77d847c7.webp", "img/hildegard_face-3bc29437de.webp", "img/homobonus-2bc1537509.webp", "img/homobonus_face-b7d8c54528.webp", "img/ignatius-5c91156422.webp", "img/ignatius_face-57cc2f9948.webp", "img/isidore-3552b6796a.webp", "img/isidore_face-c6a6c5a056.webp", "img/ivo-25c40aea09.webp", "img/ivo_face-2da8c6d4b8.webp", "img/jeanne-jugan-ce1870f780.webp", "img/jeanne-jugan_face-90bf3159ab.webp", "img/jerome-emiliani-8d74ecce46.webp", "img/jerome-emiliani_face-dba72bc30b.webp", "img/joachim-7537572b09.webp", "img/joachim_face-0e89c9c0c5.webp", "img/john-1d47ae7b97.webp", "img/john-aa6eda49bc.webp", "img/john-apostle-7e587c9806.webp", "img/john-apostle_face-8d22cec726.webp", "img/john_face-032809bdbd.webp", "img/john_face-639a240c03.webp", "img/johnofgod-be78c4c0b4.webp", "img/johnofgod_face-874f976683.webp", "img/joseph-3eee70f4c3.webp", "img/joseph_face-3c48ba43c3.webp", "img/jude-19a2733c4f.webp", "img/jude_face-dd18da22bb.webp", "img/justin-482ba9435a.webp", "img/justin_face-df5a3ebe29.webp", "img/lidwina-67c0e154af.webp", "img/lidwina_face-131e2cd3b9.webp", "img/longo-c3ec0e125a.webp", "img/longo_face-e7e27dc07b.webp", "img/louis-4f2acc82ae.webp", "img/louis-zelie-ab66df6ae3.webp", "img/louis-zelie_face-8b5045f0f7.webp", "img/louis_face-00ce5645c6.webp", "img/magdalene-0ab7973e87.webp", "img/magdalene_face-be47e78000.webp", "img/margaret-bf2d1a058b.webp", "img/margaret_face-a50a1a463b.webp", "img/markji-5649aaf67c.webp", "img/markji_face-1fded6b474.webp", "img/martha-8d78d2fd20.webp", "img/martha_face-a7ea5c1bf2.webp", "img/martin-54f957743e.webp", "img/martin_face-6dc9c954d5.webp", "img/mary_face-08c0131858.webp", "img/mary_face-0a3d1981de.webp", "img/mary_face-197e6b47d9.webp", "img/mary_face-2df7099fe0.webp", "img/mary_face-4287b20c96.webp", "img/mary_face-4b265553a1.webp", "img/mary_face-4d03bfb92e.webp", "img/mary_face-557bc1cf85.webp", "img/mary_face-5d1c43ff3a.webp", "img/mary_face-86ec3407ff.webp", "img/mary_face-9f1e4e4f5f.webp", "img/mary_face-a12e9c1cce.webp", "img/mary_face-b489e7c82e.webp", "img/mary_face-b6da8ad18e.webp", "img/mary_face-cc86cb1d81.webp", "img/mary_face-d4efa45578.webp", "img/mary_face-dd65635078.webp", "img/mary_face-f053613d4f.webp", "img/mary_face-faff948e27.webp", "img/michael-971a362d0b.webp", "img/michael_face-aa2b7fc2e4.webp", "img/monica-96fa3edaae.webp", "img/monica_face-53c6f8fa21.webp", "img/more-29420ea66b.webp", "img/more-501e67be70.webp", "img/more_face-1cd8dccdae.webp", "img/more_face-c2042fca7d.webp", "img/moscati-76c4a2d9ba.webp", "img/moscati_face-29b4dcbc23.webp", "img/newman-c14f1fce50.webp", "img/newman_face-89070d6da7.webp", "img/nicholas-flue-14e1694054.webp", "img/nicholas-flue_face-da8561a3a6.webp", "img/paul-ab9fdd2eac.webp", "img/paul_face-df78859a4f.webp", "img/peregrine-df2eba732c.webp", "img/peregrine_face-1289b24d3b.webp", "img/peter-9059399495.webp", "img/peter_face-8d42906971.webp", "img/philip-cfaa7feef7.webp", "img/philip-howard-d860e61fbc.webp", "img/philip-howard_face-cc037ab4f8.webp", "img/philip_face-c33deb27d3.webp", "img/priscilla-aquila-5c84e02545.webp", "img/priscilla-aquila_face-f62fc61742.webp", "img/raphael-a43efd9d8b.webp", "img/raphael_face-4d43b688d2.webp", "img/rita-d587153cef.webp", "img/rita_face-770e061bee.webp", "img/santo-nino_face-35d74f93fe.webp", "img/scholastica-7a60c94ee4.webp", "img/scholastica_face-4506023113.webp", "img/seton-5c2e2c3692.webp", "img/seton_face-1a1edf7331.webp", "img/stanislaus-kostka-6ad426e010.webp", "img/stanislaus-kostka_face-8573e56f25.webp", "img/stein-cd7126c5d1.webp", "img/stein_face-e05f081212.webp", "img/stephen-79ac4ea164.webp", "img/stephen_face-fcaa1a95ee.webp", "img/teresa-1aca41ee59.webp", "img/teresa-831d8ad74c.webp", "img/teresa_face-129f67fde1.webp", "img/teresa_face-bd47538b0e.webp", "img/therese-95bf290b83.webp", "img/therese_face-2bb937bc4a.webp", "img/vianney-83e3818ad8.webp", "img/vianney_face-c3e1f944a7.webp", "img/vincent-b6f43c9aa3.webp", "img/vincent_face-78946caa91.webp", "img/xavier-e6ac4995a0.webp", "img/xavier_face-34235e04fc.webp", "img/zechariah-61fb9a49e5.webp", "img/zechariah_face-6b27d57d7a.webp", "img/zelie-931ed068ac.webp", "img/zelie_face-3d6f21efb4.webp", "impossible-cases/index.html", "justice/index.html", "learn/index.html", "learn/dogma-and-doctrine/index.html", "learn/what-is-a-novena/index.html", "left-the-faith/index.html", "lent/index.html", "life-decisions/index.html", "longing-for-a-child/index.html", "loved-one-in-prison/index.html", "move/index.html", "move/qrcode.js", "new-year/index.html", "passing-an-exam/index.html", "peace-in-the-family/index.html", "peace-in-the-world/index.html", "priests/index.html", "privacy/index.html", "rekindling-love/index.html", "relief-from-debt/index.html", "safe-travels/index.html", "santo-nino/index.html", "serving-in-ministry/index.html", "sick-pet/index.html", "spiritual-dryness/index.html", "storms-and-calamities/index.html", "strength-and-growth-at-work/index.html", "support/gift-qr.png", "support/index.html", "surgery-or-medical-results/index.html", "talents/index.html", "thanksgiving/index.html", "unrequited-love/index.html", "waiting-to-adopt-or-foster/index.html", "weary-servants/index.html"];
var TIMEOUT = 4000;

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
