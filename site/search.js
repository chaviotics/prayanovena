/* Pray a Novena: the top bar's search panel, on every page (home also keeps its own box in the hero).
   On a novena, About or Privacy page the search icon is a link to the library (?search), so it still works without
   this script; on home it is a button. A tap opens a panel over the
   page, wherever you are on it (on desktop also "/" or Ctrl/Cmd+K): the box (focused), then the same suggestions as home (intentions, "Pray with a saint");
   typing lists the saints and novenas that match. Cancel, Escape, a tap outside or the phone's Back closes it and
   leaves the page as it was. The list of novenas comes from search.json (built by tools/build.py), fetched on first
   use. Copied to site/search.js by build.py; edit templates/search.js. */
(function(){
  var link = document.querySelector(".barsearch");
  var me = document.currentScript;
  if (!link || !me || !window.fetch) return;
  var ROOT = new URL(".", me.src).href;   /* the site's root: search.json and its paths are from here */
  var data = null, loading = null, panel, box, q, clear, idle, live, none, help, opened = false, pushed = false, keepY = 0, act = -1, liveQ = null, moreSaints = false;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");

  function esc(x){ return String(x).replace(/[&<>"]/g, function(ch){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]; }); }
  function norm(t){ return (t || "").toLowerCase().replace(/[’']/g, "'").normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); }
  function plain(t){ return norm(t).replace(/[^a-z0-9\s-]/g, ""); }
  function words(t){ return plain(t).split(/[\s-]+/).filter(Boolean); }
  function hits(name, qw){ var nw = words(name); return qw.every(function(w){ return nw.some(function(x){ return x.indexOf(w) === 0; }); }); }
  function mark(name, qw){   /* the typed start of each word in bold */
    return name.split(" ").map(function(tok){
      var p = plain(tok), n = 0;
      qw.forEach(function(w){ if (p.indexOf(w) === 0 && w.length > n) n = w.length; });
      return n ? "<b>" + esc(tok.slice(0, n)) + "</b>" + esc(tok.slice(n)) : esc(tok);
    }).join(" ");
  }
  /* which novenas a search finds, closest first: the same on the home page and in the search panel (build.py puts this in
     both). items: {title, hay (its search text, normed), first (words that mean this one before the others, from
     "_first" in novenas/search_words.json)}. Small words ("my", "for") are skipped. When no novena has every word, the
     ones with the most of them come back as "close" instead of an empty page; a family word alone is not enough for that */
  var SMALL = /^(a|an|the|and|or|for|to|of|in|on|at|is|am|are|was|be|been|i|i'm|im|i've|my|me|we|our|us|he|she|they|his|her|their|it|this|that|from|about|with|who|have|has|had|just|so|very|feel|feeling|need|help|novena|novenas|prayer|prayers|pray)$/,
      KIN = "(?:grand)?(?:mother|father|mom|mum|dad|parent|husband|wife|son|daughter|brother|sister|friend|baby|child|aunt|uncle|cousin|lola|lolo|nanay|tatay)s?",
      FAMILY = new RegExp("^" + KIN + "$"), LOST_KIN = new RegExp("\\blost (?:my|our|his|her|their) (?=" + KIN + "\\b)", "g"),
      LOST_THING = /\blost (?:my|our|his|her|their) (?!way|purpose|direction|hope|joy|peace)/g;
  function starts(h, w){   /* a word in h starts with w: "dying" is not in "studying" */
    for (var i = h.indexOf(w); i >= 0; i = h.indexOf(w, i + 1)) if (!i || !/[\p{L}\p{N}]/u.test(h.charAt(i - 1))) return true;
    return false;
  }
  function findNovenas(v, items){
    v = norm(v).replace(LOST_KIN, "died ").replace(LOST_THING, "");   /* "lost my friend" is grief, "lost my job" is about the job: neither is feeling lost */
    var all = v.split(/\s+/).map(function(w){ return w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""); }).filter(Boolean),
        qw = all.filter(function(w){ return !SMALL.test(w); }), most = 0;
    if (!qw.length) qw = all;
    var got = items.map(function(x, i){
      var r = {i: i, n: 0, near: 0, s: 0};
      qw.forEach(function(w){
        if (x.hay.indexOf(w) < 0) return;
        r.n++;
        if (w.length < 3 || !starts(x.hay, w)) return;
        r.near += FAMILY.test(w) ? .1 : 1; r.s++;
        if (starts(norm(x.title), w)) r.s += 2;
        if (x.first.some(function(f){ return f.indexOf(w) === 0; })) r.s += 3;
      });
      most = Math.max(most, r.near);
      return r;
    });
    var full = qw.length ? got.filter(function(r){ return r.n === qw.length; }) : [],
        list = full.length ? full : got.filter(function(r){ return qw.length > 1 && most >= 1 && r.near === most; });
    list.sort(function(a, b){ return b.s - a.s || a.i - b.i; });
    return {list: list.map(function(r){ return r.i; }), close: !full.length && list.length > 0};
  }
  /* words that may mean someone is in danger: the helpline line (HELP_NOW in build.py) shows with the results */
  function needsHelp(v){ return /suicid|self[\s-]?harm|(kill|hurt|harm|cutt?)(ing)? my ?self|(end|ending|take|taking) (my (own )?life|it all)|(want(ed)? to|wanna) (die|be dead)|(don'?t|do not) want to (live|be alive)|wish i (was|were) dead|magpakamatay|gusto ko(ng| ?na(ng)?)?( po(ng)?)? mamatay|ayoko(ng| ?na(ng)?)?( po(ng)?)? mabuhay/.test(norm(v)); }
  function url(p){ return new URL(p, ROOT).href; }
  function icon(n){ return '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-' + esc(n) + '"/></svg>'; }

  function load(){
    if (!loading) loading = fetch(url("search.json")).then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); }).then(function(d){
      data = d;
      d.novenas.forEach(function(n){ n.hay = norm(n.search); });
      var tmp = document.createElement("div");   /* the icons this panel uses, where the page has none of them */
      tmp.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">' + d.sprite + "</svg>";
      var sp = tmp.firstChild;
      [].slice.call(sp.querySelectorAll("symbol")).forEach(function(s){ if (document.getElementById(s.id)) s.remove(); });
      document.body.appendChild(sp);
      return d;
    });
    return loading;
  }

  var CSS = '.ns{position:fixed;inset:0;z-index:60}'
    + '.ns-scrim{position:absolute;inset:0;background:rgb(10 8 6 / .42)}'
    + '.ns-box{position:absolute;left:50%;top:max(10vh,24px);width:min(640px,calc(100% - 32px));max-height:min(78vh,720px);transform:translateX(-50%);display:flex;flex-direction:column;background:var(--sheet);color:var(--ink);border:1px solid var(--rule);border-radius:18px;box-shadow:0 24px 60px rgb(0 0 0 / .28);overflow:hidden;text-align:left}'
    + '.ns.in .ns-box{animation:nsIn .18s cubic-bezier(.2,.8,.2,1)}.ns.in .ns-scrim{animation:nsFade .18s ease}'
    + '@keyframes nsIn{from{opacity:0;transform:translate(-50%,-10px)}}@keyframes nsFade{from{opacity:0}}'
    + '@media (prefers-reduced-motion:reduce){.ns.in .ns-box,.ns.in .ns-scrim{animation:none}}'
    + '.ns-top{display:flex;align-items:center;gap:8px;padding:12px;border-bottom:1px solid var(--rule)}'
    + '.ns-field{position:relative;flex:1;min-width:0}'
    + '.ns-field>.i{position:absolute;left:15px;top:50%;transform:translateY(-50%);width:20px;height:20px;color:var(--gold)}'
    + '.ns-field input{width:100%;height:50px;padding:0 46px;border:1px solid var(--gold);border-radius:999px;background:var(--sheet);color:var(--ink);font:inherit;font-size:calc(17px * var(--scale,1));-webkit-appearance:none;appearance:none;box-shadow:0 0 0 2px color-mix(in srgb,var(--gold) 35%,transparent)}'
    + '.ns-field input:focus{outline:none}.ns-field input::-webkit-search-cancel-button{display:none}.ns-field input::placeholder{color:var(--muted);opacity:1}'
    + '.ns-clear{position:absolute;right:3px;top:50%;transform:translateY(-50%);width:44px;height:44px;border:0;border-radius:50%;background:none;color:var(--muted);display:grid;place-items:center;cursor:pointer}.ns-clear .i{width:18px;height:18px;color:inherit}.ns-clear[hidden]{display:none}'
    + '.ns-close{flex:none;min-height:44px;padding:0 10px;border:0;background:none;color:var(--wine);font:inherit;font-size:calc(16px * var(--scale,1));font-weight:600;cursor:pointer;border-radius:10px}'
    + '.ns-close .k{display:none}@media (hover:hover) and (pointer:fine){.ns-close .w{display:none}.ns-close .k{display:inline-block;padding:0 7px;border:1px solid var(--rule-strong);border-radius:6px;font-size:13px;font-weight:500;color:var(--muted)}}'
    + '.ns-body{overflow-y:auto;overscroll-behavior:contain;padding:4px 0 10px}'
    + '.ns-sec{padding:12px 16px 6px}.ns-sec+.ns-sec{border-top:1px solid var(--rule)}'
    + '.ns-h{margin:0 0 8px;font-size:calc(13px * var(--scale,1));font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--gold-text)}'
    + '.ns-live .ns-sec{padding:12px 0 4px}.ns-live .ns-h{padding:0 16px}'
    + '.ns-pills{display:flex;flex-wrap:wrap;gap:8px}'
    + '.ns-pill{display:inline-flex;align-items:center;gap:7px;min-height:40px;padding:0 14px 0 11px;border:1px solid var(--rule);border-radius:999px;background:var(--wash);color:var(--ink);font:inherit;font-size:calc(15.5px * var(--scale,1));cursor:pointer;text-decoration:none}'
    + '.ns-pill:hover{border-color:var(--gold)}.ns-pill .i{width:17px;height:17px;color:var(--gold)}'
    + '.ns-pill.face{padding-left:4px}.ns-pill.face img{width:32px;height:32px;border-radius:50%;object-fit:cover;box-shadow:0 0 0 1px var(--gold)}'
    + '.ns-pill .n{font-size:.86em;font-weight:600;color:var(--gold-text)}'
    + '.ns-row{display:flex;align-items:center;gap:12px;min-height:52px;padding:6px 16px;color:var(--ink);text-decoration:none;cursor:pointer}'
    + '.ns-row:hover,.ns-row[aria-selected="true"]{background:var(--wash)}'
    + '.ns-row .th{width:56px;height:40px;border-radius:8px;object-fit:cover;flex:none}'
    + '.ns-row .ic{width:56px;height:40px;border-radius:8px;flex:none;display:grid;place-items:center;background:var(--wash)}.ns-row .ic .i{width:22px;height:22px;color:var(--gold)}'
    + '.ns-row .fc{width:40px;height:40px;border-radius:50%;object-fit:cover;flex:none;box-shadow:0 0 0 1px var(--gold)}'
    + '.ns-row .tx{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.25}'
    + '.ns-row .t{font-family:var(--display);font-weight:700;font-size:calc(19px * var(--scale,1));color:var(--wine)}'
    + '.ns-row .t b{font-weight:700;text-decoration:underline;text-decoration-color:var(--gold);text-underline-offset:3px}'
    + '.ns-row .s{font-size:calc(14.5px * var(--scale,1));color:var(--muted)}'
    + '.ns-row.more,.ns-row.all{min-height:46px;color:var(--wine);font-weight:600;font-size:calc(15.5px * var(--scale,1))}'
    + '.ns-row.all{justify-content:space-between;margin-top:4px;border-top:1px solid var(--rule)}.ns-row.all .i{width:18px;height:18px;color:var(--gold)}'
    + '.ns-help{margin:12px 16px 4px;padding:12px 14px;border-radius:12px;background:var(--wash);font-size:calc(16px * var(--scale,1));line-height:1.5}.ns-help[hidden]{display:none}.ns-help a{color:var(--wine);font-weight:600}.ns-help .tel{white-space:nowrap}'
    + '.ns-none{margin:0;padding:14px 16px 2px;color:var(--muted)}'
    + '.ns-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}'
    /* phones: the whole screen, the box at the top */
    + '@media (max-width:759px){.ns-scrim{display:none}.ns-box{inset:0;left:0;top:0;width:auto;max-height:none;transform:none;border:0;border-radius:0;box-shadow:none;padding-top:env(safe-area-inset-top,0px)}'
    + '.ns.in .ns-box{animation-name:nsUp}@keyframes nsUp{from{opacity:0;transform:translateY(-12px)}}.ns-top{padding:22px 12px 14px}}'   /* breathing room under the phone's status bar (Chav, Dec 2) */;

  function build(){
    var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    panel = document.createElement("div");
    panel.className = "ns"; panel.hidden = true;
    panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "true"); panel.setAttribute("aria-label", "Search novenas");
    panel.innerHTML = '<div class="ns-scrim"></div><div class="ns-box"><div class="ns-top"><div class="ns-field">'
      + '<svg class="i" aria-hidden="true" focusable="false" viewBox="0 0 256 256"><path d="M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"/></svg>'
      + '<label class="ns-sr" for="nsQ">Search novenas</label><input id="nsQ" type="search" placeholder="Search by intention or saint" autocomplete="off" enterkeyhint="search" role="combobox" aria-autocomplete="list" aria-controls="nsList" aria-expanded="false">'
      + '<button type="button" class="ns-clear" aria-label="Clear search" hidden><svg class="i" aria-hidden="true" focusable="false" viewBox="0 0 256 256"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/></svg></button></div>'
      + '<button type="button" class="ns-close" aria-label="Close search"><span class="w">Cancel</span><span class="k" aria-hidden="true">Esc</span></button></div>'
      + '<div class="ns-body"><p class="ns-help" role="status" hidden></p><p class="ns-none" hidden></p><div class="ns-idle"></div><div class="ns-live" id="nsList" role="listbox" aria-label="Suggestions"></div></div></div>';
    document.body.appendChild(panel);
    box = panel.querySelector(".ns-box"); q = panel.querySelector("#nsQ"); clear = panel.querySelector(".ns-clear");
    idle = panel.querySelector(".ns-idle"); live = panel.querySelector(".ns-live"); none = panel.querySelector(".ns-none"); help = panel.querySelector(".ns-help");

    panel.querySelector(".ns-scrim").addEventListener("click", function(){ close(); });
    panel.querySelector(".ns-close").addEventListener("click", function(){ close(); });
    clear.addEventListener("click", function(){ q.value = ""; paint(); q.focus(); });
    q.addEventListener("input", function(){ moreSaints = false; paint(); });
    panel.addEventListener("pointerdown", function(e){ if (e.target.closest("[role=option]")) e.preventDefault(); });   /* the box keeps focus */
    panel.addEventListener("click", function(e){
      var el = e.target.closest("[data-q],[data-saint],[data-more],a[href]");
      if (!el || !panel.contains(el) || help.contains(el)) return;
      if (el.hasAttribute("data-q")){ q.value = el.getAttribute("data-q"); moreSaints = false; paint(); if (e.detail === 0 || matchMedia("(pointer: fine)").matches) q.focus(); else q.blur(); return; }
      if (el.hasAttribute("data-more")){ moreSaints = true; liveQ = null; paint(); return; }
      if (el.hasAttribute("data-saint")){ go(saintHref(el.getAttribute("data-saint"))); return; }
      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0){ e.preventDefault(); go(el.href); }   /* a result replaces this step in history */
    });
    panel.addEventListener("keydown", function(e){
      if (e.key === "Escape"){ e.preventDefault(); close(); return; }   /* (a search box would clear itself) */
      if (e.key === "Tab"){   /* focus stays in the panel */
        var f = [].slice.call(box.querySelectorAll("input,button:not([hidden]),a[href]:not([role=option])")).filter(function(x){ return x.offsetParent; });
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]){ e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]){ e.preventDefault(); f[0].focus(); }
        return;
      }
      if (e.target !== q) return;
      var o = opts();
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && o.length){ e.preventDefault(); setAct(act < 0 && e.key === "ArrowUp" ? -1 : act + (e.key === "ArrowDown" ? 1 : -1)); return; }
      if (e.key === "Enter"){
        e.preventDefault();
        if (act >= 0 && o[act]){ o[act].click(); return; }
        var all = live.querySelector(".all");
        if (all) go(all.href);   /* Enter: every match, in the library */
        else if (q.value.trim() && matches(q.value).length === 1) go(live.querySelector('[data-kind="n"]').href);
      }
    });
  }

  function saintHref(k){
    var x = data.saints.filter(function(s){ return s.key === k; })[0];
    return x.count === 1 ? url(x.slug + "/index.html") : url("index.html?saint=" + encodeURIComponent(k));
  }
  function go(h){ location.replace(h); }
  function opts(){ return [].slice.call(live.querySelectorAll("[role=option]")); }
  function setAct(i){
    var o = opts(); act = o.length ? (i + o.length) % o.length : -1;
    o.forEach(function(el, j){ el.setAttribute("aria-selected", String(j === act)); });
    if (act >= 0){ q.setAttribute("aria-activedescendant", o[act].id); o[act].scrollIntoView({block: "nearest"}); }
    else q.removeAttribute("aria-activedescendant");
  }
  function matches(v){ var r = findNovenas(v, data.novenas), l = r.list.map(function(i){ return data.novenas[i]; }); l.close = r.close; return l; }

  function paintIdle(){
    if (idle.firstChild || !data) return;
    var h = '<div class="ns-sec"><p class="ns-h" id="nsH1">What are you praying for?</p><div class="ns-pills" role="group" aria-labelledby="nsH1">'
      + data.sugg.map(function(s){ return '<button type="button" class="ns-pill" data-q="' + esc(s[1]) + '">' + icon(s[2]) + esc(s[0]) + "</button>"; }).join("") + "</div></div>";
    var pills = data.saints.filter(function(s){ return s.pill; });
    if (pills.length) h += '<div class="ns-sec"><p class="ns-h" id="nsH2">Pray with a saint</p><div class="ns-pills" role="group" aria-labelledby="nsH2">'
      + pills.map(function(s){ return '<button type="button" class="ns-pill face" data-saint="' + esc(s.key) + '" aria-label="' + esc(s.name) + ", " + s.count + ' novenas"><img src="' + esc(url(s.face)) + '" alt="" width="32" height="32">' + esc(s.label) + '<span class="n" aria-hidden="true">' + s.count + "</span></button>"; }).join("") + "</div></div>";
    idle.innerHTML = h;
  }
  function paintLive(v){   /* true when something matches */
    var qw = words(v);
    if (v === liveQ) return !!live.firstChild;
    liveQ = v; act = -1; q.removeAttribute("aria-activedescendant");
    var ss = data.saints.filter(function(x){ return hits(x.name, qw); }), ns = matches(v), h = "", id = 0;
    function opt(){ return ' role="option" tabindex="-1" id="nso' + (id++) + '" aria-selected="false"'; }
    if (ss.length){
      var cut = moreSaints || ss.length <= 5 ? ss.length : 4;
      h += '<div class="ns-sec" role="group" aria-labelledby="nsS"><p class="ns-h" id="nsS">Saints</p>';
      ss.slice(0, cut).forEach(function(x){
        var one = x.count === 1, sub = one ? data.novenas.filter(function(n){ return n.slug === x.slug; })[0].title : x.count + " novenas";
        h += '<div class="ns-row" data-saint="' + esc(x.key) + '"' + opt() + '><img class="fc" src="' + esc(url(x.face)) + '" alt="" width="40" height="40">'
          + '<span class="tx"><span class="t">' + mark(x.name, qw) + '</span><span class="s">' + esc(sub) + "</span></span></div>";
      });
      if (cut < ss.length){
        var rest = ss.slice(cut).map(function(x){ return x.name; });
        h += '<div class="ns-row more" data-more' + opt() + ">" + (rest.length === 1 ? "1 more saint: " : rest.length + " more saints: ") + esc(rest.join(", ")) + "</div>";
      }
      h += "</div>";
    }
    if (ns.length){
      h += '<div class="ns-sec" role="group" aria-labelledby="nsN"><p class="ns-h" id="nsN">' + (ns.close ? "Closest novenas" : "Novenas") + "</p>";
      ns.slice(0, 5).forEach(function(n){
        h += '<a class="ns-row" data-kind="n" href="' + esc(url(n.slug + "/index.html")) + '"' + opt() + ">"
          + (n.pic ? '<img class="th" src="' + esc(url(n.pic)) + '" alt="" width="56" height="40">' : '<span class="ic">' + icon(n.icon) + "</span>")
          + '<span class="tx"><span class="t">' + mark(n.title, qw) + '</span><span class="s">' + esc(n.through) + "</span></span></a>";
      });
      if (ns.length > 5) h += '<a class="ns-row all" href="' + esc(url("index.html?q=" + encodeURIComponent(v))) + '"' + opt() + "><span>See all " + ns.length + " novenas for “" + esc(v) + "”</span>" + icon("arrow-right") + "</a>";
      h += "</div>";
    }
    live.innerHTML = h;
    return !!h;
  }
  function paint(){
    if (!data) return;
    var v = q.value.trim(), has = !!v && paintLive(v);
    if (!v){ live.innerHTML = ""; liveQ = null; }
    clear.hidden = !q.value;
    paintIdle();
    var hn = needsHelp(v); if (hn === help.hidden){ help.innerHTML = hn ? data.help : ""; help.hidden = !hn; }
    idle.hidden = has;
    none.hidden = !v || has;
    if (v && !has) none.textContent = "No novena matches “" + v + "”. Try one of these, or a saint’s name.";
    q.setAttribute("aria-expanded", String(has));
  }

  function open(){
    if (!panel) build();
    if (opened) return;
    opened = true; keepY = window.scrollY;
    panel.hidden = false;
    panel.classList.toggle("in", !reduce.matches);
    document.documentElement.style.overflow = "hidden";
    q.focus({preventScroll: true});   /* in the tap itself, so a phone shows its keyboard */
    try{ history.pushState({ns: 1}, ""); pushed = true; }catch(e){ pushed = false; }
    load().then(paint, function(){ shut(); fallback(); });
  }
  function fallback(){   /* no list (offline, first visit): the library's own box */
    if (link.href){ location.href = link.href; return; }
    var hb = document.querySelector(".hero .finder input");
    if (hb){ hb.focus({preventScroll: true}); try{ hb.scrollIntoView({block: "center"}); }catch(e){} }
  }
  function shut(){
    if (!opened) return;
    opened = false; panel.hidden = true; panel.classList.remove("in");
    document.documentElement.style.overflow = "";
    window.scrollTo(0, keepY);   /* the page as it was */
    link.focus({preventScroll: true});
  }
  function close(){ if (pushed && history.state && history.state.ns){ pushed = false; history.back(); } else shut(); }   /* popstate shuts it */
  window.addEventListener("popstate", function(){ pushed = false; shut(); });

  link.addEventListener("click", function(e){
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault(); open();
  });
  /* desktop: "/" or Ctrl/Cmd+K, except while typing */
  document.addEventListener("keydown", function(e){
    var k = e.key, cmd = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (k === "k" || k === "K");
    if (opened || !(cmd || (k === "/" && !e.metaKey && !e.ctrlKey && !e.altKey))) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.documentElement.classList.contains("sheet-open") || document.querySelector("dialog[open]")) return;   /* another sheet is open */
    e.preventDefault();
    load().catch(function(){}); open();
  });
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) link.title = "Search novenas (/)";
  window.novenaSearch = {open: open};   /* home's button leaves its tap to this panel */
  ["pointerenter", "focus", "touchstart"].forEach(function(t){ link.addEventListener(t, function(){ load().catch(function(){}); }, {passive: true, once: true}); });
})();
