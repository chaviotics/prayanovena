/* "Add to home screen" (built into every site page by tools/build.py, install_kit()).
   Every [data-install] button opens it: the browser's own install box where the browser offers one (Chrome, Edge,
   Samsung Internet), otherwise short steps in #instSheet: iPhone and iPad (Share > Add to Home Screen), Mac Safari
   (File > Add to Dock), and in-app browsers like Messenger, which can't add anything (open in Chrome or Safari first).
   [data-inst] elements show only when this browser has a way to add the site and it isn't already opened from its icon;
   data-inst="offer" also needs data-on="1" (set by the novena page) and no earlier "Not now".
   #ibar, the bar at the bottom of phones, is the one thing that comes to the reader: see "the bar" below. */
(function(){
  var d = document, ua = navigator.userAgent, mm = function(q){ return !!window.matchMedia && matchMedia(q).matches; };
  var installed = mm("(display-mode: standalone)") || mm("(display-mode: window-controls-overlay)") || navigator.standalone === true;
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var android = /Android/i.test(ua), touch = mm("(pointer: coarse)");
  var inApp = /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|; wv\)/i.test(ua);
  var macSafari = !ios && /Macintosh/.test(ua) && /Version\/(1[7-9]|[2-9]\d)\./.test(ua) && !/Chrome|Chromium|CriOS|Edg|Firefox|OPR/.test(ua);
  var OFFER = "novenas-install";   /* "no" after "Not now" on the offer; cleared with everything else on the Privacy page */
  var deferred = null, kind = null, opener = null;
  if (!installed){
    if (ios) kind = inApp ? "ios-app" : "ios";
    else if (android && inApp) kind = "android-app";
    else if (macSafari) kind = "mac";
  }
  /* Chrome, Edge and Samsung Internet say when the site can be installed; keep that, so our button can open their box
     (this also stops Chrome's own bar from popping up on a first visit) */
  window.addEventListener("beforeinstallprompt", function(e){ e.preventDefault(); deferred = e; if (!installed){ kind = "prompt"; paint(); } });
  window.addEventListener("appinstalled", function(){ deferred = null; kind = null; paint(); });

  function offerOff(){ try{ return localStorage.getItem(OFFER) === "no"; }catch(e){ return false; } }

  /* the bar: phones only, from the second visit (a visit = a page opened 30+ minutes after the last one), where the phone
     can add the site: Chrome's own box on Android, the steps on iPhone; never in Messenger-type browsers, never once added.
     It rests 30 days after its X, any Add button, or "Not now" on the offer, and after showing on 3 visits with no tap
     (a visit counts once the bar has stayed 2 seconds, so a glimpse on the way into a prayer doesn't use one up).
     On the home page it waits while a novena is in progress (#cont).
     On a novena page it hangs under the top bar instead (templates/novena.html), waits while the offer under "Come back
     tomorrow" shows, and leaves for good once the day's prayer (#prayer) comes into view, so it never sits over the words. "novenas-installbar" keeps
     {v: visits, t: last page opened, off: when it began resting, n: visits it showed on, s: the last of those} */
  var BAR = "novenas-installbar", bar = d.getElementById("ibar"), space = d.getElementById("ibarSpace");
  var phone = touch && !inApp && Math.min(screen.width, screen.height) < 600, bs = {}, gone = false, ready = false, seen = null;
  var prayer = d.getElementById("instOffer") && d.getElementById("prayer");
  function intoPrayer(){ if (!gone && prayer && prayer.getBoundingClientRect().top < innerHeight - 40){ gone = true; barPaint(); } }
  function save(){ try{ localStorage.setItem(BAR, JSON.stringify(bs)); }catch(e){} }
  /* where focus goes when the bar (or the sheet it opened) closes: the footer's own Add button, else nowhere special */
  function footBtn(){ var b = d.querySelector(".foot-inst [data-install]"); return b && !b.closest("[hidden]") ? b : null; }
  function rest(){
    var had = bar.contains(d.activeElement);
    bs.off = Date.now(); bs.n = 0; save(); barPaint();
    if (had && footBtn()) footBtn().focus({preventScroll: true});
  }
  if (bar && phone && !installed){
    try{ bs = JSON.parse(localStorage.getItem(BAR)) || {}; }catch(e){}
    var now = Date.now();
    if (!(now - (bs.t || 0) < 18e5)) bs.v = (bs.v || 0) + 1;
    bs.t = now;
    if (bs.off && now - bs.off >= 30 * 864e5){ delete bs.off; bs.n = 0; }
    if (offerOff() && !bs.no){ bs.off = now; bs.no = 1; }   /* "Not now" said on the offer before the bar existed */
    save();
    setTimeout(function(){ ready = true; intoPrayer(); barPaint(); }, 1200);   /* let the page settle first */
    if (prayer) addEventListener("scroll", intoPrayer, {passive: true});
    d.addEventListener("click", function(e){ if (e.target.closest && e.target.closest("[data-install]")) setTimeout(rest, 0); });   /* any Add, after start() has used the tap */
    d.getElementById("ibarX").addEventListener("click", rest);
  }
  function barPaint(){
    if (!bar) return;
    var offer = d.querySelector('[data-inst="offer"]');
    var going = d.getElementById("cont");   /* home page: "Continue praying" is showing, and the bar would cover its button */
    var want = ready && phone && !gone && !bs.off && bs.v >= 2 && (kind === "ios" || kind === "prompt") && !(offer && !offer.hidden) && !(going && !going.hidden);
    if (want && bs.s !== bs.v && (bs.n || 0) >= 3){ bs.off = Date.now(); bs.n = 0; save(); want = false; }
    if (want){
      bar.classList.remove("out"); bar.hidden = false; space.hidden = false; space.style.height = bar.offsetHeight + "px";
      if (bs.s !== bs.v && !seen) seen = setTimeout(function(){
        seen = null;
        if (!bar.hidden && !bar.classList.contains("out") && bs.s !== bs.v){ bs.n = (bs.n || 0) + 1; bs.s = bs.v; save(); }
      }, 2000);
    }
    else if (!bar.hidden && !bar.classList.contains("out")){
      bar.classList.add("out"); space.hidden = true;
      setTimeout(function(){ if (bar.classList.contains("out")) bar.hidden = true; }, 260);
    }
  }
  var pc = function(){ return (kind === "prompt" || kind === "menu") && !touch; };
  function label(){ return kind === "mac" ? "Add to Dock" : pc() ? "Install on this computer" : "Add to home screen"; }
  function paint(){
    [].forEach.call(d.querySelectorAll("[data-inst]"), function(el){
      var show = !!kind;
      if (el.getAttribute("data-inst") === "offer") show = show && el.getAttribute("data-on") === "1" && !offerOff();
      el.hidden = !show;
    });
    [].forEach.call(d.querySelectorAll("[data-inst-label]"), function(el){ el.textContent = label(); });
    [].forEach.call(d.querySelectorAll("[data-inst-title]"), function(el){
      el.textContent = kind === "mac" ? "Keep it in your Dock" : pc() ? "Keep it on this computer" : "Keep it on your home screen"; });
    [].forEach.call(d.querySelectorAll("[data-inst-sub]"), function(el){
      el.textContent = kind === "mac" || pc() ? "Tomorrow’s prayer will be one click away, even offline." : "Tomorrow’s prayer will be one tap away, even without signal."; });
    barPaint();
  }

  /* the steps for each case: [icon html or "", text html] */
  function key(name){ return '<span class="is-key" aria-hidden="true"><svg focusable="false"><use href="#i-' + name + '"/></svg></span>'; }
  function begun(){ try{ for (var i = 0; i < localStorage.length; i++) if (/^novena-/.test(localStorage.key(i))) return true; }catch(e){} return false; }
  function guide(){
    var t = "Add to your home screen", sub = "", steps = [], note = "", open = false;
    var share = /CriOS/.test(ua) ? "Tap <b>Share</b> " + key("export") + " in the address bar."
      : /FxiOS|EdgiOS|OPiOS/.test(ua) ? "Open the browser’s menu, then tap <b>Share</b> " + key("export") + "."
      : "Tap <b>Share</b> " + key("export") + ". On iOS 26 it’s in the menu " + key("list") + " beside the address.";
    var add = "Tap <b>View More</b>, then <b>Add to Home Screen</b> " + key("plus-square") + ". On older iPhones, scroll down to it.";
    var ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (kind === "ios"){
      sub = "It opens from its own icon like an app, even without signal.";
      steps = [share, add, "Leave <b>Open as Web App</b> on and tap <b>Add</b>. The 9 days icon appears on your home screen."];
      if (begun()) note = (ipad ? "Your iPad" : "Your iPhone") + " keeps the home screen copy separate from the browser, so a novena you’ve begun starts fresh there. <a href=\"/move/\">Bring your progress along</a>.";
    } else if (kind === "ios-app"){
      sub = "Messenger and Facebook open pages in their own browser, which can’t do this. Open the page in Safari first.";
      steps = ["Tap <b>•••</b> " + key("dots-three") + " or the menu, then <b>Open in Safari</b> (or Open in browser).",
               "In Safari, tap <b>Share</b> " + key("export") + ", then <b>View More</b> and <b>Add to Home Screen</b>.", "Leave <b>Open as Web App</b> on and tap <b>Add</b>."];
    } else if (kind === "android-app"){
      sub = "Messenger and Facebook open pages in their own browser, which can’t do this. Open the page in Chrome first.";
      steps = ["Tap <b>Open in Chrome</b> below.", "In Chrome, tap the menu " + key("dots-three-vertical") + ", then <b>Add to home screen</b>."];
      open = true;
    } else if (kind === "mac"){
      t = "Add to your Dock"; sub = "It opens in its own window, even offline.";
      steps = ["In the menu bar, choose <b>File</b>, then <b>Add to Dock</b>.", "Click <b>Add</b>."];
    } else {   /* the browser's box was closed earlier: its menu still has it */
      t = pc() ? "Install on this computer" : t; sub = "It opens from its own icon like an app, even offline.";
      steps = ["Open your browser’s menu " + key("dots-three-vertical") + ".", "Look for <b>" + (pc() ? "Install" : "Add to home screen") + "</b>, then confirm."];
    }
    var $ = function(id){ return d.getElementById(id); };
    $("instTitle").textContent = t; $("instSub").textContent = sub;
    /* keep an icon and the stop after it together, so a lone "." never starts a line */
    $("instSteps").innerHTML = steps.map(function(s, i){ return '<li><span class="is-n" aria-hidden="true">' + (i + 1) + '</span><span>' + s.replace(/(<span class="is-key"[\s\S]*?<\/svg><\/span>)([.,])/g, '<span class="is-nw">$1$2</span>') + '</span></li>'; }).join("");
    $("instNote").innerHTML = note; $("instNote").hidden = !note;
    var o = $("instOpen"); o.hidden = !open;
    if (open) o.href = "intent://" + location.host + location.pathname + "#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=" + encodeURIComponent(location.origin + location.pathname) + ";end";
    var sh = $("instSheet");
    if (sh.showModal) sh.showModal(); else sh.setAttribute("open", "");
  }
  function start(btn){
    opener = btn;
    if (kind === "prompt" && deferred){
      var e = deferred; deferred = null;
      e.prompt();
      e.userChoice.then(function(c){ kind = c && c.outcome === "accepted" ? null : "menu"; paint(); }, function(){ kind = "menu"; paint(); });
      return;
    }
    if (kind) guide();
  }
  d.addEventListener("click", function(e){ var b = e.target.closest && e.target.closest("[data-install]"); if (b){ e.preventDefault(); start(b); } });
  var sheet = d.getElementById("instSheet");
  if (sheet){
    d.getElementById("instDone").addEventListener("click", function(){ sheet.close ? sheet.close() : sheet.removeAttribute("open"); });
    sheet.addEventListener("click", function(e){ if (e.target === sheet && sheet.close) sheet.close(); });
    sheet.addEventListener("close", function(){
      var o = opener && d.contains(opener) && !opener.closest("[hidden]") ? opener : opener && opener.closest("#ibar") ? footBtn() : null;
      if (o) o.focus({preventScroll: o !== opener});
    });
  }
  window.novenaInstall = {
    paint: paint,
    later: function(){ try{ localStorage.setItem(OFFER, "no"); }catch(e){} if (bar && phone){ bs.off = Date.now(); bs.no = 1; save(); } paint(); }
  };
  paint();
})();
