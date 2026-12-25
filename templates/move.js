/* Move your progress (built into /move/ by tools/build.py, move()).
   One text carries everything: https://…/move/#d<data>. The QR code shows it, "Share link" and "Copy link" send it, and the
   backup file is a readable list with that same link as its last line. Browsers never send what follows # to a server, and
   this page carries no analytics, so nothing here is uploaded (the Privacy page says so: keep both true).
   data: "d" + base64url of deflated JSON, or "p" + base64url of plain JSON where the browser can't compress:
     {v:1, d:"2026-12-25", n:[[key, base date, [day offsets], start, flags, intention, [past rounds]]], s:[saved slugs], m:mode, z:text size,
      p:[this code, how many, a name for the set] when it takes more than one}
   A day's entry is null (not prayed), "" (prayed, no date kept) or the days since the base date.
   Whatever arrives is treated as untrusted: checked in unpack(), shown with textContent, and saved only on a tap. */
(function(){
  var TITLES = {{TITLES}};   /* storage key without "novena-" -> card title, in library order */
  var QR_MAX = 1003;         /* longest link shown as a QR code: 105 squares across. Read in every simulated photo with the code only 290 px wide; past 117 some failed */
  var CODES_MAX = 4;         /* past this many codes, scanning is a chore: the link or the file */
  var MAX_TEXT = 4e5, MAX_INTENT = 20000;
  var DEMO = window.MOVE_DEMO || null, box = DEMO ? DEMO.store : null;
  var $ = function(id){ return document.getElementById(id); };
  var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var inApp = /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|; wv\)/i.test(ua);   /* as in install.js */
  var standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  if (DEMO){ ios = DEMO.ios; standalone = DEMO.standalone; inApp = false; }
  var BASE = DEMO ? DEMO.base : location.origin + location.pathname.replace(/index\.html$/, "");
  var DATE = /^\d{4}-\d\d-\d\d$/, KEYRE = /^[a-z0-9][a-z0-9-]{0,59}$/;

  /* ---- what this device keeps ---- */
  function get(k){ if (box) return k in box ? box[k] : null; try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function put(k, v){ if (box){ if (v === null) delete box[k]; else box[k] = v; return; } if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
  function keys(){ var out = []; if (box) return Object.keys(box); try{ for (var i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); }catch(e){} return out; }
  function canSave(){ if (box) return true; try{ localStorage.setItem("novenas-try", "1"); localStorage.removeItem("novenas-try"); return true; }catch(e){ return false; } }
  function parse(t){ try{ return JSON.parse(t); }catch(e){ return null; } }

  function realDate(s){ if (typeof s !== "string" || !DATE.test(s)) return false; var d = new Date(s + "T12:00:00Z"); return !isNaN(d) && d.toISOString().slice(0, 10) === s; }
  function toDay(s){ return Date.parse(s + "T00:00:00Z") / 864e5; }
  function fromDay(n){ return new Date(n * 864e5).toISOString().slice(0, 10); }
  function todayISO(){ var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
  function fmt(s){ return new Date(s + "T12:00:00").toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric"}); }

  /* one novena's saved state, with only the parts that move (never the old per-novena theme and text size, nor the
     calendar reminder, which lives in that device's own calendar) */
  function tidy(s){
    if (!s || typeof s !== "object" || Array.isArray(s)) return null;
    var o = {done: [], on: {}, start: realDate(s.start) ? s.start : null}, on = s.on && typeof s.on === "object" ? s.on : {};
    for (var k = 1; k <= 9; k++) if (Array.isArray(s.done) && s.done.indexOf(k) >= 0){ o.done.push(k); if (realDate(on[k])) o.on[k] = on[k]; }
    if (s.ts === true) o.ts = true;
    if (s.tf === true) o.tf = true;
    if (typeof s.intention === "string" && s.intention.trim()) o.intention = s.intention.slice(0, MAX_INTENT);
    if (Array.isArray(s.prayed)){ var p = s.prayed.slice(0, 200).filter(function(d){ return d === "" || realDate(d); }); if (p.length) o.prayed = p; }
    return o.done.length || o.start || o.intention || o.prayed ? o : null;
  }
  function slugs(v){ return Array.isArray(v) ? v.filter(function(x, i){ return typeof x === "string" && KEYRE.test(x) && v.indexOf(x) === i; }).slice(0, 300) : []; }
  /* {n: {key: state}, s: [slugs], m, z}: everything here worth moving */
  function mine(){
    var o = {n: Object.create(null), s: slugs(parse(get("novenas-saved") || "[]")), d: todayISO()}, order = Object.keys(TITLES);
    keys().forEach(function(k){
      var id = /^novena-/.test(k) ? k.slice(7) : "", s = KEYRE.test(id) ? tidy(parse(get(k))) : null;
      if (s) o.n[id] = s;
    });
    var m = get("novenas-mode"), z = parseFloat(get("novenas-scale"));
    if (m === "light" || m === "dark") o.m = m;
    if ([1, 1.15, 1.35, 1.5].indexOf(z) >= 0) o.z = z;
    o.ids = Object.keys(o.n).sort(function(a, b){ return rank(o.n[a]) - rank(o.n[b]) || order.indexOf(a) - order.indexOf(b); });
    return o;
  }
  function rank(s){ return s.done.length === 9 ? 2 : s.done.length || s.start ? 0 : s.prayed ? 2 : 1; }   /* in progress, then only an intention, then finished */

  /* ---- packing ---- */
  function b64(bytes){ var s = ""; for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function unb64(t){ var s = atob(t.replace(/-/g, "+").replace(/_/g, "/")), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  /* read a stream to the end, giving up past `max` bytes (a tiny text can unfold into a huge one) */
  function drain(stream, max){
    var r = stream.getReader(), parts = [], n = 0;
    return (function next(){ return r.read().then(function(x){
      if (x.done){ var out = new Uint8Array(n), at = 0; parts.forEach(function(p){ out.set(p, at); at += p.length; }); return out; }
      n += x.value.length; if (n > max){ r.cancel(); throw new Error("too big"); }
      parts.push(x.value); return next();
    }); })();
  }
  function squeeze(bytes, how){ return drain(new Blob([bytes]).stream().pipeThrough(how), 4e6); }
  /* the same without the intentions; a novena with nothing else drops out */
  function quiet(o){
    var n = Object.create(null); o.ids.forEach(function(id){ var s = tidy(assign(o.n[id], {intention: ""})); if (s) n[id] = s; });
    return assign(o, {n: n, ids: o.ids.filter(function(id){ return n[id]; })});
  }
  function pack(o){
    var rows = o.ids.map(function(id){
      var s = o.n[id], ds = Object.keys(s.on).map(function(k){ return toDay(s.on[k]); }), base = ds.length ? Math.min.apply(null, ds) : 0, days = [];
      s.done.forEach(function(k){ while (days.length < k - 1) days.push(null); days.push(s.on[k] ? toDay(s.on[k]) - base : ""); });
      return [id, ds.length ? fromDay(base) : 0, days, s.start || 0, (s.ts ? 1 : 0) + (s.tf ? 2 : 0), s.intention || 0, s.prayed || 0];
    });
    var j = {v: 1, d: o.d, n: rows, s: o.s};
    if (o.m) j.m = o.m;
    if (o.z) j.z = o.z;
    if (o.p) j.p = o.p;
    var bytes = new TextEncoder().encode(JSON.stringify(j)), plain = function(){ return "p" + b64(bytes); }, c = null;
    try{ c = new CompressionStream("deflate-raw"); }catch(e){}
    return c ? squeeze(bytes, c).then(function(b){ return "d" + b64(b); }).catch(plain) : Promise.resolve(plain());
  }
  /* any text that holds a move link (a pasted link, a message around it, a backup file) -> what it carries. The last link
     wins: in a backup file the intentions come first and could hold anything */
  function code(text){
    var t = String(text || ""), m, last = null, re = /\/move\/(?:index\.html)?#([dp][A-Za-z0-9_-]{8,})/g;
    while ((m = re.exec(t))) last = m[1];
    if (!last && (m = /^\s*#?([dp][A-Za-z0-9_-]{8,})\s*$/.exec(t))) last = m[1];
    return last;
  }
  function unpack(c){
    if (!c) return Promise.reject(new Error("none"));
    if (c.length > MAX_TEXT) return Promise.reject(new Error("too big"));
    var bytes, get_;
    try{ bytes = unb64(c.slice(1)); }catch(e){ return Promise.reject(new Error("broken")); }
    if (c.charAt(0) === "p") get_ = Promise.resolve(bytes);
    else {
      var how; try{ how = new DecompressionStream("deflate-raw"); }catch(e){ return Promise.reject(new Error("old")); }
      get_ = squeeze(bytes, how);
    }
    return get_.then(function(b){
      var j = parse(new TextDecoder().decode(b));
      if (!j || typeof j !== "object" || !Array.isArray(j.n)) throw new Error("broken");
      if (j.v !== 1) throw new Error("newer");
      var o = {n: Object.create(null), ids: [], s: slugs(j.s), d: realDate(j.d) ? j.d : null};
      j.n.slice(0, 300).forEach(function(r){
        if (!Array.isArray(r) || typeof r[0] !== "string" || !KEYRE.test(r[0]) || o.ids.indexOf(r[0]) >= 0) return;
        var s = {done: [], on: {}, start: r[3], intention: r[5], prayed: r[6], ts: !!(r[4] & 1), tf: !!(r[4] & 2)}, base = realDate(r[1]) ? toDay(r[1]) : null;
        (Array.isArray(r[2]) ? r[2].slice(0, 9) : []).forEach(function(x, i){
          if (x === null) return;
          s.done.push(i + 1);
          if (base !== null && typeof x === "number" && x >= 0 && x < 40000 && x % 1 === 0) s.on[i + 1] = fromDay(base + x);
        });
        s = tidy(s);
        if (s){ o.n[r[0]] = s; o.ids.push(r[0]); }
      });
      if (j.m === "light" || j.m === "dark") o.m = j.m;
      if ([1, 1.15, 1.35, 1.5].indexOf(j.z) >= 0) o.z = j.z;
      if (Array.isArray(j.p) && /^[1-9],[2-9],[a-z0-9]{4}$/.test(j.p.join()) && +j.p[0] <= +j.p[1]) o.p = [+j.p[0], +j.p[1], String(j.p[2])];
      if (!o.ids.length && !o.s.length) throw new Error("empty");
      return o;
    }, function(e){ throw e && e.message === "too big" ? e : new Error("broken"); });
  }

  /* ---- bringing it in: a novena on both devices keeps whichever was prayed most recently ---- */
  function last(s){ var d = ""; Object.keys(s.on).forEach(function(k){ if (s.on[k] > d) d = s.on[k]; }); return d; }
  function same(a, b){
    return a.done.join() === b.done.join() && a.start === b.start && (a.intention || "") === (b.intention || "") && (a.prayed || []).join() === (b.prayed || []).join()
      && a.done.every(function(k){ return a.on[k] === b.on[k]; });
  }
  /* the last day prayed in any round */
  function recent(s){ return (s.prayed || []).reduce(function(a, d){ return d > a ? d : a; }, last(s)); }
  /* b has already closed the round a finished, so b is the later one */
  function closed(a, b){ return a.done.length === 9 && !!last(a) && (b.prayed || []).indexOf(last(a)) >= 0; }
  function newer(came, here){
    if (closed(came, here)) return false;
    if (closed(here, came)) return true;
    var a = recent(came), b = recent(here);
    if (a !== b) return a > b;
    if (came.done.length !== here.done.length) return came.done.length > here.done.length;
    return !here.done.length && !!came.start && !here.start;
  }
  /* here: what this device has (or null), came: what arrives, pick: "came" or "here" when the reader chose
     -> {s: the state to keep, from: "new" | "came" | "here" | "same"} */
  function choose(here, came, pick){
    if (!here) return {s: came, from: "new"};
    if (same(here, came) || (!came.intention && same(here, assign(came, {intention: here.intention})))) return {s: here, from: "same"};
    var win = pick ? pick === "came" : newer(came, here);
    var w = win ? came : here, l = win ? here : came, s = assign(w, {}), rounds = (w.prayed || []).slice();
    if (!s.intention && l.intention) s.intention = l.intention;
    /* rounds prayed to the end on either device stay on the record, each once */
    var undated = (l.prayed || []).filter(function(d){ return !d; }).length - rounds.filter(function(d){ return !d; }).length;
    while (undated-- > 0) rounds.push("");
    (l.prayed || []).concat(l.done.length === 9 && last(l) ? [last(l)] : []).forEach(function(d){ if (d && rounds.indexOf(d) < 0 && !(w.done.length === 9 && last(w) === d)) rounds.push(d); });
    if (rounds.length) s.prayed = rounds.sort();
    return {s: s, from: win ? "came" : "here"};
  }
  function assign(a, b){ var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
  /* the changes keeping `o` would make: rows to show, and the storage keys to write; picks: {key: "came" | "here"} */
  function plan(o, picks){
    var here = mine(), rows = [], write = {};
    o.ids.forEach(function(id){
      var h = here.n[id] || null, c = choose(h, o.n[id], picks[id]);
      rows.push({id: id, s: c.s, from: c.from, here: h, came: o.n[id]});
      if (!h || !same(h, c.s)){
        var cur = parse(get("novena-" + id)), out = assign(cur && typeof cur === "object" && !Array.isArray(cur) ? cur : {}, c.s);
        ["ts", "tf", "prayed", "intention"].forEach(function(k){ if (!(k in c.s)) delete out[k]; });
        if (c.from !== "here") out.tn = c.s.done.slice(1, 8).map(function(d, i){ return i + 2; });   /* the steps this round has passed count as counted (tally() in novena.html) */
        write["novena-" + id] = JSON.stringify(out);
      }
    });
    var add = o.s.filter(function(x){ return here.s.indexOf(x) < 0; });
    if (add.length) write["novenas-saved"] = JSON.stringify(here.s.concat(add));
    var set = [];
    if (o.m && !get("novenas-mode")){ write["novenas-mode"] = o.m; set.push(1); }
    if (o.z && !get("novenas-scale")){ write["novenas-scale"] = String(o.z); set.push(1); }
    return {rows: rows, write: write, saved: o.s, changes: Object.keys(write).length - set.length};
  }

  /* ---- words ---- */
  function name(id){ return Object.prototype.hasOwnProperty.call(TITLES, id) ? TITLES[id] : id.replace(/-/g, " ").replace(/^./, function(c){ return c.toUpperCase(); }); }
  function nextDay(s){ for (var k = 1; k <= 9; k++) if (s.done.indexOf(k) < 0) return k; return 9; }
  function where(s){
    if (s.done.length === 9) return "All 9 days prayed";
    if (s.done.length) return "Day " + nextDay(s) + " next";
    if (s.start && s.start > todayISO()) return "Begins " + fmt(s.start).replace(/, \d{4}$/, "");
    return s.prayed ? "Prayed before" : "Not begun";
  }
  function count(o){
    var c = [0, 0, 0], out = [];
    o.ids.forEach(function(id){ c[rank(o.n[id])]++; });
    if (c[0]) out.push(c[0] + (c[0] === 1 ? " novena" : " novenas") + " in progress");
    if (c[2]) out.push(c[2] + " finished");
    if (c[1]) out.push(c[1] + " not begun");
    if (o.s.length) out.push(o.s.length + " saved");
    return out.join(", ");
  }
  function el(tag, cls, text){ var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function say(id, t){ $(id).textContent = t; }
  function show(id, on){ $(id).hidden = !on; }

  /* ---- the old device ---- */
  var ready = null, turn = 0;
  function backup(o, link){
    var lines = ["Pray a Novena backup", "Saved " + fmt(o.d), "", "To bring it back, open " + BASE.replace(/^https?:\/\//, ""), "on your device and choose this file.", ""];
    o.ids.forEach(function(id){ var s = o.n[id]; lines.push(name(id) + ": " + (s.done.length && s.done.length < 9 ? s.done.length + " of 9 days prayed" : where(s))); if (s.intention) lines.push("  " + s.intention.replace(/\s*\n\s*/g, "\n  ")); });
    if (o.s.length) lines.push("Saved novenas: " + o.s.length);
    return lines.concat(["", "Please keep the line below as it is. It holds everything above.", link, ""]).join("\n");
  }
  function qr(link){
    var q = qrcode(0, "L"), d = "", m, x, y;
    q.addData(link, "Byte"); q.make(); m = q.getModuleCount();
    for (y = 0; y < m; y++) for (x = 0; x < m; x++) if (q.isDark(y, x)) d += "M" + x + " " + y + "h1v1h-1z";
    $("qr").innerHTML = '<svg viewBox="-4 -4 ' + (m + 8) + " " + (m + 8) + '" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><path fill="#000" d="' + d + '"/></svg>';
  }
  /* off: the novenas the reader unticked; at: which code is showing, from 0 */
  var off = Object.create(null), at = 0, drawn = 0, hold = null;
  function only(o, ids, first){ var n = Object.create(null); ids.forEach(function(id){ n[id] = o.n[id]; }); return assign(o, {n: n, ids: ids, s: first ? o.s.filter(function(x){ return !off[x]; }) : []}); }
  /* o over as few codes as it takes, each as full as a camera can read -> [{o, link}], or null when that is too many, or one
     novena's intention is too long for any code. The new device keeps each code on its own, so the order scanned doesn't matter */
  function split(o){
    var out = [], cur = [], ids = o.ids.slice(), was = null;
    function make(l){ return pack(l).then(function(c){ return {o: l, link: BASE + "#" + c}; }); }
    function part(list){ return assign(only(o, list, !out.length), {p: [out.length + 1, CODES_MAX, "0000"]}); }
    function number(){ 
      /* the set's name comes from what is in it, so the new device can tell which codes of this set it already has */
      var h = 7, t = out.map(function(g){ return g.link; }).join(); for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 1679616;
      return Promise.all(out.map(function(g){ return make(assign(g.o, {p: [g.o.p[0], out.length, ("000" + h.toString(36)).slice(-4)]})); }));
    }
    return (function next(){
      if (!ids.length){ out.push(was); return number(); }
      return make(part(cur.concat(ids[0]))).then(function(g){
        if (g.link.length <= QR_MAX - 12){ cur.push(ids.shift()); was = g; }   /* 12 to spare: the real count and name go in last */
        else if (!cur.length || out.length + 1 >= CODES_MAX) return null;
        else { out.push(was); cur = []; was = null; }
        return next();
      });
    })();
  }
  /* o as the codes to show, or null */
  function codes(o, link){ return link.length <= QR_MAX ? Promise.resolve([{o: o, link: link}]) : split(o); }
  function paintTicks(o){
    var ul = $("ticks"), key = JSON.stringify(o.ids.map(function(id){ return [id, where(o.n[id]), !!o.n[id].intention]; }));
    if (ul.getAttribute("data-key") === key) return;
    ul.setAttribute("data-key", key); ul.textContent = "";
    o.ids.forEach(function(id){
      var li = el("li"), l = el("label"), c = el("input"), t = el("span");
      c.type = "checkbox"; c.checked = !off[id];
      t.appendChild(el("b", "", name(id))); t.appendChild(el("small", "", where(o.n[id]) + (o.n[id].intention ? " · with your intention" : "")));
      c.addEventListener("change", function(){ if (c.checked) delete off[id]; else off[id] = true; hold = {e: c, y: c.getBoundingClientRect().top}; changed(); });
      l.appendChild(c); l.appendChild(t); li.appendChild(l); ul.appendChild(li);
    });
  }
  function changed(){ at = 0; ready = null; say("linkSay", ""); say("fileSay", ""); show("fileSend", false); show("byHand", false); paintFrom(); }
  /* after a tick: say in the list how it fits, and keep the tapped box where it was, though a code came or went above it */
  function settle(t){
    say("fitsSay", t);
    if (hold){ window.scrollBy(0, hold.e.getBoundingClientRect().top - hold.y); hold = null; }
  }
  function blank(){ ["qr", "qrHow", "scanHow", "qrBig", "nextCode", "prevCode"].forEach(function(id){ show(id, false); }); say("part", ""); }
  function paintFrom(){
    var o = mine(), any = o.ids.length || o.s.length, withI = $("withI").getAttribute("aria-checked") === "true", me = ++turn;
    show("fromBody", any); show("fromNone", !any);
    if (!any !== $("cols").classList.contains("empty")) opening(any);
    if (!any) return;
    var has = o.ids.some(function(id){ return o.n[id].intention && !off[id]; });
    show("withI", o.ids.some(function(id){ return o.n[id].intention; }));
    if (!withI) o = quiet(o);
    var total = o.ids.length, some = total || o.s.length;   /* nothing left once the intentions are out: no code to show */
    show("choose", total > 1 || o.ids.some(function(id){ return off[id]; })); paintTicks(o);
    o = only(o, o.ids.filter(function(id){ return !off[id]; }), true);
    say("chosen", o.ids.length + " of " + total);
    if (total && !o.ids.length) some = 0;
    show("noI", has && !withI && some); show("byLink", some); show("byFile", some);
    if (!some){ ready = null; drawn = me; blank(); settle(""); say("fromCount", total ? "Tick at least one novena to move." : "Only intentions are saved here, and they are left out."); return; }
    pack(o).then(function(c){
      var link = BASE + "#" + c;
      return codes(o, link).then(function(list){
        if (me !== turn) return;
        drawn = me;
        ready = {link: link, text: backup(o, link), name: "Novenas backup " + fmt(o.d).replace(",", "") + ".txt"};
        blank();
        if (list) try{ at = Math.min(at, list.length - 1); qr(list[at].link); }catch(e){ list = null; }
        if (list){
          var n = list.length, more = at < n - 1;
          show("qr", true); show("qrHow", true); show("scanHow", true); show("nextCode", more); show("prevCode", at > 0);
          say("qrHow", n < 2 ? "Scan this code with your new phone or tablet." : at === 0 ? "Your novenas need " + n + " codes. Scan this one with your new phone or tablet and keep it there. Then come back and tap “Show the next code”."
            : more ? "Now scan this one and keep it too. Then tap “Show the next code”." : "Now scan this one and keep it too. It is the last.");
          if (n > 1) say("part", "Code " + (at + 1) + " of " + n);
          say("fromCount", n > 1 ? list[at].o.ids.map(name).join(", ") + "." : (count(o) || "Nothing but intentions here") + ".");
          settle(n > 1 ? "They need " + n + " codes." : "They fit in one code.");
          return;
        }
        say("fromCount", (count(o) || "Nothing but intentions here") + ".");
        show("qrBig", true);
        /* some chat apps cut a message near 4,000 characters, and a link cut short can't be opened. Messenger's browser can't save a file */
        var file = link.length > 4000 && !inApp;
        $(file ? "byFile" : "byLink").open = true;
        say("qrBigText", (has && withI ? "Your intentions are too long for a few codes. To bring everything, use " : "There are too many days for a few codes. Use ")
          + (file ? "the backup file below. Some chat apps cut off a link this long." : inApp ? "the link below." : "the link or the backup file below.")
          + (total > 1 ? " Or choose fewer novenas." : ""));
        settle("They are too much for a few codes.");
        show("qrLess", false);
        if (has && withI){ var q = quiet(o); if (q.ids.length) pack(q).then(function(c){ return codes(q, BASE + "#" + c); }).then(function(l){ if (me === turn) show("qrLess", !!l); }); }
      });
    });
  }
  /* which parts start open. Nothing saved here: this is the new device, so the pictures are always showing. Scanning can't help a
     computer, or the iPhone's home screen app (a scanned link opens Safari): there the link and file are open and the pictures hidden */
  var noScan = (ios && standalone) || (!!window.matchMedia && matchMedia("(hover:hover) and (pointer:fine)").matches);
  function opening(any){
    $("cols").classList.toggle("empty", !any);
    $("picHow").classList.toggle("showing", !any);
    $("picHow").open = !any; $("bringOther").open = !any && noScan;
  }
  function shareFile(){ try{ var f = new File([ready.text], ready.name, {type: "text/plain"}); return navigator.canShare && navigator.canShare({files: [f]}) ? f : null; }catch(e){ return null; } }
  function sendFile(f){
    navigator.share({files: [f]}).then(function(){ say("fileSay", "Done. Keep the file somewhere other than this device, or send it to the new one."); },
      function(e){ if (!e || e.name !== "AbortError") download(); });
  }
  function download(){
    var a = document.createElement("a"), u = URL.createObjectURL(new Blob([ready.text], {type: "text/plain"}));
    a.href = u; a.download = ready.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); }, 6e4);
    say("fileSay", "Look for “" + ready.name + "” in your downloads. Send it to your other device, or keep a copy somewhere other than this one.");
    show("fileSend", !!shareFile());
  }
  function copy(text, id, ok){
    var p = navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text) : Promise.reject();
    p.then(function(){ say(id, ok); }, function(){
      var t = $("byHand"); t.value = text; $(id).parentNode.insertBefore(t, $(id).nextSibling); t.hidden = false; t.focus(); t.select();
      say(id, "Copy this link yourself:");
    });
  }

  /* ---- the new device ---- */
  var came = null, undo = null;
  var WRONG = {
    none: "There’s no Pray a Novena link in that. On your other device, use Copy link or Save backup file, then try again.",
    broken: "That link or file looks cut short. Copy it again on your other device, or scan the code.",
    old: "This browser is too old to open it. Update the device or the browser, then try again.",
    newer: "This was made by a newer version of the site. Reload this page, then try again.",
    empty: "There are no novenas in that link or file.",
    "too big": "That file is too large to be a Pray a Novena backup."
  };
  function receive(c){
    return unpack(c).then(function(o){ came = {o: o, c: c, picks: Object.create(null)}; paintCame(); return true; },
      function(e){ say("bringSay", WRONG[e.message] || WRONG.broken); $("bringSay").scrollIntoView({block: "center"}); return false; });
  }
  /* several codes: this device remembers which of the set it has kept ("novenas-moving"), so it never says "Done" with one missing */
  function mark(on){
    var p = came.o.p, m = came.got ? {id: p[2], got: came.got} : parse(get("novenas-moving"));
    came.got = (m && m.id === p[2] && Array.isArray(m.got) ? m.got : []).filter(function(k){ return k % 1 === 0 && k !== p[0]; });
    if (on) came.got.push(p[0]);
    try{ put("novenas-moving", came.got.length ? JSON.stringify({id: p[2], got: came.got}) : null); }catch(e){}
  }
  /* the next code still to scan: the first missing one after this, else the first missing; 0 when all are in */
  function missing(){
    var p = came.o.p, i, k; if (!p) return 0;
    for (i = 1; i < p[1]; i++){ k = (p[0] - 1 + i) % p[1] + 1; if (came.got.indexOf(k) < 0) return k; }
    return 0;
  }
  function moreCodes(kept){
    var p = came.o.p, k = missing();
    show("more", !!k);
    if (k){
      say("moreHead", kept ? "Code " + p[0] + " of " + p[1] + " is in" : "There is another code");
      say("moreText", (kept ? "Code " + k + " is still to come. Go" : "After you keep these, go") + " back to your other device, tap “" + (k > p[0] ? "Show the next code" : "Back to the code before") + "”, and scan code " + k + " with this one.");
    }
    return k;
  }
  /* what "Copy my progress" copies: this link, or after several codes everything they brought here */
  var copyText = "";
  function readyCopy(){
    copyText = BASE + "#" + came.c;
    var on = !standalone && (ios || inApp);
    if (!came.o.p){ show("other", on); return; }
    show("other", false);
    if (!on || missing() || plan(came.o, came.picks).changes) return;   /* only once every code is kept */
    show("other", true); pack(mine()).then(function(c){ copyText = BASE + "#" + c; });
  }
  function paintCame(again){
    var p = plan(came.o, came.picks), ul = $("cameList");
    ul.textContent = "";
    p.rows.forEach(function(r){
      var li = el("li"), note = "";
      li.appendChild(el("b", "", name(r.id))); li.appendChild(el("span", "", where(r.s)));
      if (r.s.intention) li.appendChild(el("p", "li-int", r.s.intention));
      /* on both: say which one stays, and let the reader take the other */
      var alt = r.from === "came" ? r.here : r.came, twin = where(alt) === where(r.s) ? "the same days, written differently" : where(alt);
      if (r.from === "came") note = "From your other device. This device has: " + twin + ".";
      else if (r.from === "here") note = "Kept from this device. Your other device has: " + twin + ".";
      else if (r.from === "same") note = "Already on this device.";
      if (note) li.appendChild(el("p", "li-note", note));
      if (r.from === "came" || r.from === "here"){
        var b = el("button", "li-swap", r.from === "came" ? "Keep this device’s instead" : "Use the other device’s instead");
        b.type = "button"; b.id = "swap-" + r.id; b.setAttribute("aria-label", b.textContent + ": " + name(r.id));
        b.addEventListener("click", function(){ came.picks[r.id] = r.from === "came" ? "here" : "came"; paintCame(true); var x = $("swap-" + r.id); if (x) x.focus({preventScroll: true}); });
        li.appendChild(b);
      }
      ul.appendChild(li);
    });
    if (p.saved.length){ var li = el("li"); li.appendChild(el("b", "", "Saved novenas")); li.appendChild(el("span", "", String(p.saved.length))); ul.appendChild(li); }
    say("h1", "Your progress is here");
    say("lede", (came.o.p ? "Code " + came.o.p[0] + " of " + came.o.p[1] + ". " : "") + (came.o.d ? "As they were on " + fmt(came.o.d) + "." : "From your other device."));
    var all = !p.changes, save = canSave(), clash = p.rows.some(function(r){ return r.from === "here"; });
    show("cols", false); show("came", true); show("keep", !all && save); show("cameAct", true);
    say("cameSay", all ? (clash ? "Nothing to change: this device keeps what it has." : "Everything here is already on this device.") : save ? "" : "This browser can’t save here. If you’re in a private tab, open the link in a normal one.");
    /* the iPhone's home screen app, and Safari or Chrome when this is Messenger's own browser, keep their own copy */
    if (came.o.p) mark(all && save);
    var next = moreCodes(all);
    if (!save && !all) show("more", false);
    show("undo", false); show("seeAll", all && !next);
    readyCopy();
    if (inApp){
      say("otherHead", "Opened inside another app?");
      say("otherText", "This looks like the browser inside Messenger or a similar app, which keeps its own copy. Copy your progress here, open " + BASE.replace(/^https?:\/\//, "") + " in " + (ios ? "Safari" : "Chrome") + ", and paste it there.");
    }
    if (!again){ window.scrollTo(0, 0); $("h1").focus({preventScroll: true}); }
  }
  function keep(){
    var p = plan(came.o, came.picks), before = {};
    try{ Object.keys(p.write).forEach(function(k){ before[k] = get(k); put(k, p.write[k]); }); }
    catch(e){   /* storage full or blocked part-way: put everything back */
      Object.keys(before).forEach(function(k){ try{ put(k, before[k]); }catch(x){} });
      say("cameSay", "This browser couldn’t save them. Nothing was changed on this device."); return;
    }
    undo = before;
    show("keep", false); show("undo", true);
    [].forEach.call(document.querySelectorAll(".li-note,.li-swap"), function(n){ n.remove(); });
    if (came.o.p) mark(true);
    readyCopy();
    say("cameSay", $("other").hidden ? "Done. Your novenas continue on this device." : "Done. Your novenas continue in this browser.");
    look();
    var next = moreCodes(true);
    show("seeAll", !next);
    if (next){ say("cameSay", ""); $("moreHead").focus({preventScroll: true}); $("more").scrollIntoView({block: "nearest"}); }
    else $("seeAll").focus({preventScroll: true});
  }
  function look(){ window.dispatchEvent(new Event("novenas-look")); }   /* repaint the theme and text size (templates/move.html) */
  $("keep").addEventListener("click", keep);
  $("undo").addEventListener("click", function(){
    Object.keys(undo).forEach(function(k){ try{ put(k, undo[k]); }catch(e){} });
    look(); paintCame(true); say("cameSay", came.o.p ? "Undone. Only this code was taken back." : "Undone. This device is as it was."); $("keep").focus({preventScroll: true});
  });
  $("otherCopy").addEventListener("click", function(){ copy(copyText, "otherSay", inApp ? "Copied. Now open your browser, and paste." : "Copied. Now open Pray a Novena from your home screen, and paste."); });

  $("qrLess").addEventListener("click", function(){ $("withI").click(); $("withI").focus({preventScroll: true}); $("from").scrollIntoView({block: "start"}); });
  $("withI").addEventListener("click", function(){ this.setAttribute("aria-checked", String(this.getAttribute("aria-checked") !== "true")); changed(); });
  function step(by){ if (drawn !== turn) return; at = Math.max(0, at + by); paintFrom(); $("from").scrollIntoView({block: "start"}); $("part").focus({preventScroll: true}); }
  $("nextCode").addEventListener("click", function(){ step(1); });
  $("prevCode").addEventListener("click", function(){ step(-1); });
  if (navigator.share && !DEMO) show("shareLink", true);
  show("picHow", !noScan);
  show("sameIphone", ios && !standalone && !inApp);
  if (inApp){ show("saveFile", false); show("fileInApp", true); }   /* the browser inside Messenger and the like may drop a download without a word */
  $("shareLink").addEventListener("click", function(){ if (ready) navigator.share({title: "My novena progress", url: ready.link}).catch(function(){}); });
  $("copyLink").addEventListener("click", function(){ if (ready) copy(ready.link, "linkSay", "Link copied. Send it only to yourself."); });
  $("saveFile").addEventListener("click", function(){
    if (!ready) return;
    if (DEMO){ say("fileSay", "On your device, this saves “" + ready.name + "”."); return; }
    var f = ios ? shareFile() : null;   /* iPhone: its share menu (Files, AirDrop); a plain download can trap the home screen app */
    if (f) sendFile(f); else download();
  });
  $("fileSend").addEventListener("click", function(){ var f = shareFile(); if (f) sendFile(f); });

  $("pick").addEventListener("change", function(){
    var f = this.files && this.files[0], input = this;
    if (!f) return;
    say("bringSay", "");
    if (f.size > MAX_TEXT * 4){ say("bringSay", WRONG["too big"]); input.value = ""; return; }
    var r = new FileReader();
    r.onload = function(){ input.value = ""; receive(code(r.result)); };
    r.onerror = function(){ input.value = ""; say("bringSay", "That file couldn’t be opened. If it’s in iCloud or Google Drive, check your connection and try again."); };
    r.readAsText(f);
  });
  function fromPaste(){ var t = $("paste").value; if (!t.trim()){ say("bringSay", "Paste the link from your other device first."); $("paste").focus(); return; } receive(code(t)).then(function(ok){ if (ok) $("paste").value = ""; }); }
  $("pasteForm").addEventListener("submit", function(e){ e.preventDefault(); fromPaste(); });
  $("paste").addEventListener("paste", function(){ setTimeout(function(){ if (code($("paste").value)) fromPaste(); }, 0); });

  /* opened from the code or link: take the data out of the address at once, so a reload or a shared address doesn't carry it. (The browser's own history may
     still list the link: the Privacy page says so.) */
  function arrive(){
    var c = /^#[dp][A-Za-z0-9_-]{8,}$/.test(location.hash) ? location.hash.slice(1) : null;
    if (!c && location.hash.length > 9 && location.hash !== "#bring") c = code(BASE + location.hash);   /* a link with something stuck to its end */
    if (!c) return false;
    try{ history.replaceState(null, "", location.pathname); }catch(e){}
    receive(c); return true;
  }
  paintFrom();
  if (DEMO){ if (DEMO.came) receive(DEMO.came); window.moveDemo = {pack: pack, mine: mine}; }
  else {
    arrive();
    window.addEventListener("hashchange", arrive);
    window.addEventListener("pageshow", function(e){ if (e.persisted && $("came").hidden) paintFrom(); });
  }
})();
