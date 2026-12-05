(function(){
  var DAYS = NV.DAYS;
  var ICONS = NV.ICONS;
  var ART = NV.ART;
  var SHARE = NV.SHARE;
  var ENDS_ON = NV.ENDS_ON;
  var KEY = NV.KEY, MODEKEY = "novenas-mode", canStore = true;
  var SLUG = NV.SLUG, SAVEDKEY = "novenas-saved"; /* saved novenas: slugs on this device only, newest first */
  function load(){ try{ var v = localStorage.getItem(KEY); return v ? JSON.parse(v) : {}; }catch(e){ canStore = false; return {}; } }
  function save(s){ if (!canStore) return; try{ localStorage.setItem(KEY, JSON.stringify(s)); }catch(e){ canStore = false; noteStore(); } }
  var state = load(); if (!state || typeof state !== "object") state = {};
  state.done = Array.isArray(state.done) ? state.done : [];
  state.on = state.on && typeof state.on === "object" ? state.on : {};   /* the date each day was prayed (days ticked before Nov 2026 have none) */
  if (typeof state.start !== "string" || !/^\d{4}-\d\d-\d\d$/.test(state.start)) state.start = null;
  var $ = function(id){ return document.getElementById(id); };
  var root = document.documentElement;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function noteStore(){
    if (canStore) return;
    $("storeHint").textContent = "This page cannot save on this device, so the intention clears when you close it.";
    var sf = $("storeFoot"); sf.textContent = "This page cannot save here, so progress resets when you close it."; sf.hidden = false;
  }
  noteStore();

  /* theme: follow the phone (or the host page) until someone picks one */
  function isDark(){ try{ return getComputedStyle(root).colorScheme.indexOf("dark") >= 0; }catch(e){ return false; } }
  function paintTheme(){
    var gm = null; try{ gm = localStorage.getItem(MODEKEY); }catch(e){}
    var md = gm || state.mode;
    if (md) root.setAttribute("data-mode", md); else root.removeAttribute("data-mode");
    var d = isDark();
    [].forEach.call(document.querySelectorAll(".sz-mode"), function(b){ b.setAttribute("aria-pressed", String((b.getAttribute("data-mode") === "dark") === d)); });
    [].forEach.call(document.querySelectorAll('meta[name="theme-color"]'), function(m){ m.setAttribute("content", d ? "#0E1524" : "#FFFDF9"); });
  }
  [].forEach.call(document.querySelectorAll(".sz-mode"), function(b){ b.addEventListener("click", function(e){
    e.stopPropagation(); state.mode = b.getAttribute("data-mode"); save(state); try{ localStorage.setItem(MODEKEY, state.mode); }catch(e){} paintTheme();
  }); });
  if (window.matchMedia){ var mq = matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", paintTheme); }
  try{ new MutationObserver(paintTheme).observe(root, {attributes:true, attributeFilter:["data-theme"]}); }catch(e){}

  /* text size */
  var SCALES = [1, 1.15, 1.35], sizeBtns = [].slice.call(document.querySelectorAll("#sizer button[data-scale]"));
  function paintScale(){
    var gs = null; try{ gs = parseFloat(localStorage.getItem("novenas-scale")); }catch(e){}
    var s = SCALES.indexOf(gs) >= 0 ? gs : (SCALES.indexOf(state.scale) >= 0 ? state.scale : 1);
    root.style.setProperty("--scale", s);
    sizeBtns.forEach(function(b){ b.setAttribute("aria-pressed", String(+b.dataset.scale === s)); });
    if (typeof fitIntent === "function") fitIntent();
  }
  function closeSizer(){ $("sizer").classList.remove("open"); $("sizeBtn").setAttribute("aria-expanded", "false"); }
  $("sizeBtn").addEventListener("click", function(e){ e.stopPropagation(); var o = $("sizer").classList.toggle("open"); $("sizeBtn").setAttribute("aria-expanded", String(o)); });
  sizeBtns.forEach(function(b){ b.addEventListener("click", function(e){ e.stopPropagation(); state.scale = +b.dataset.scale; save(state); try{ localStorage.setItem("novenas-scale", state.scale); }catch(e){} paintScale(); }); });
  document.addEventListener("click", closeSizer);
  document.addEventListener("focusin", function(e){ if (e.target !== $("sizeBtn") && !$("sizer").contains(e.target)) closeSizer(); });
  document.addEventListener("keydown", function(e){ if (e.key === "Escape" && $("sizer").classList.contains("open")){ closeSizer(); $("sizeBtn").focus(); } });

  /* which day: progress leads, dates follow. The day to pray is always the next unprayed day (a missed day never
     moves "today" ahead); the dates of the coming days are a forecast from today, so after a gap they simply move. */
  function todayISO(){ var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0,10); }
  function addDays(iso, k){ var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + k); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0,10); }
  function daysBetween(a, b){ return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000); }
  function isDone(i){ return state.done.indexOf(i) >= 0; }
  function firstOpen(){ for (var i = 1; i <= 9; i++) if (!isDone(i)) return i; return 9; }
  function facts(){
    var today = todayISO(), open = [], last = null, lastDay = null, todayCount = 0, first = null, undated = false;
    for (var k = 1; k <= 9; k++){
      if (!isDone(k)){ open.push(k); continue; }
      var d = state.on[k]; if (typeof d !== "string"){ undated = true; continue; }
      if (d === today) todayCount++;
      if (!last || d >= last){ last = d; lastDay = k; }
      if (!first || d < first) first = d;
    }
    var count = 9 - open.length, future = !count && state.start && state.start > today;
    var base = future ? state.start : (todayCount ? addDays(today, 1) : today), plan = {};
    open.forEach(function(k, i){ plan[k] = addDays(base, i); });
    var finish = open.length ? plan[open[open.length - 1]] : last;
    /* a dated novena (Christmas: "endsOn": "12-24") keeps its fixed last day; others have no deadline */
    var target = ENDS_ON ? (state.start || today).slice(0, 4) + "-" + ENDS_ON : null;
    return {today:today, count:count, open:open, next:open[0] || null, plan:plan, finish:finish, future:future,
            last:last, lastDay:lastDay, first:(undated || !first) && state.start && (!first || state.start < first) ? state.start : first, todayCount:todayCount,
            behind:target && open.length ? daysBetween(target, finish) : 0, target:target,
            gap:last ? daysBetween(last, today) : 0,
            now:!future && !todayCount && open.length && (count || state.start) ? open[0] : null};   /* the day marked "today" */
  }
  function suggested(){ var f = facts(); return f.todayCount && f.lastDay ? f.lastDay : (f.next || 9); }
  function fmt(iso){ try{ return new Date(iso + "T00:00:00").toLocaleDateString(undefined, {weekday:"short", month:"short", day:"numeric"}); }catch(e){ return iso; } }
  function fmtShort(iso){ try{ return new Date(iso + "T00:00:00").toLocaleDateString(undefined, {month:"short", day:"numeric"}); }catch(e){ return iso; } }
  /* "Pray it with them" (Dec 2026): a link from the share sheet may carry the sender's Day 1 as ?start=YYYY-MM-DD, and
     nothing else. Until this phone prays Day 1, the today card says when they begin and offers that date. A date over
     2 weeks old, more than a year ahead or broken is ignored, and so is any date on a dated novena (Christmas) */
  var INVITE = (function(){
    var m = /[?&]start=(\d{4})-(\d\d)-(\d\d)(?:&|$)/.exec(location.search); if (!m || ENDS_ON) return null;
    var d = new Date(+m[1], m[2] - 1, +m[3]), iso = m[1] + "-" + m[2] + "-" + m[3];
    if (d.getMonth() !== m[2] - 1 || d.getDate() !== +m[3]) return null;
    var g = daysBetween(iso, todayISO());
    return g <= 14 && g >= -366 ? iso : null;
  })();
  function dropInvite(){
    if (!INVITE) return; INVITE = null;
    var q = location.search.replace(/([?&])start=[^&]*&?/, "$1").replace(/[?&]$/, "");
    try{ history.replaceState(null, "", location.pathname + q + location.hash); }catch(e){}
  }

  var sel = suggested();
  var m = /^#day-([1-9])$/.exec(location.hash);
  if (m){ sel = +m[1]; try{ history.replaceState(null, "", location.pathname + location.search); }catch(e){} }

  /* the nine day buttons, built once so focus stays put: the top or bottom strip, and the desktop sidebar grid */
  var chips = [];
  ["track", "track2"].forEach(function(id){
    for (var i = 1; i <= 9; i++){
      var li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.textContent = i; b.setAttribute("data-day", i);
      (function(k){ b.addEventListener("click", function(){
        var reading = $("prayer").getBoundingClientRect().top < 140;
        choose(k);
        if (reading) $("prayer").scrollIntoView({behavior: reduce ? "auto" : "smooth"});
      }); })(i);
      li.appendChild(b); $(id).appendChild(li); chips.push(b);
    }
  });

  /* the day picture: a blank frame until it loads (never the previous day's picture), hidden if it can't load
     (offline and not seen before: pictures are cached when first seen, not with the offline download) */
  var artFor = 0, artOpener = null;
  function showArt(){
    if (!ART.length || artFor === sel) return;
    artFor = sel;
    var a = ART[sel-1], img = $("dArtImg");
    $("dArt").hidden = $("dLook").hidden = !a;
    if (!a){ img.removeAttribute("src"); return; }
    img.classList.add("loading");
    img.onload = function(){ img.classList.remove("loading"); preloadArt(sel + 1); };
    img.onerror = function(){ $("dArt").hidden = $("dLook").hidden = true; };
    img.alt = a.alt; img.src = a.d;
    $("dArtCap").innerHTML = a.cap; $("dLookText").textContent = a.look;
  }
  function preloadArt(k){ var c = navigator.connection; if (ART[k-1] && !(c && c.saveData)) (new Image()).src = ART[k-1].d; }
  function openArt(from, withLine){
    var a = ART[sel-1]; if (!a) return;
    artOpener = from;
    $("vImg").src = a.f; $("vImg").alt = a.alt;
    $("vLook").hidden = !withLine; $("vLook").textContent = withLine ? a.look : "";
    $("vCap").innerHTML = a.info;
    $("viewer").showModal(); $("vClose").focus();
  }
  if (ART.length){
    $("dArtBtn").addEventListener("click", function(){ openArt($("dArtBtn"), false); });
    $("dArtImg").addEventListener("click", function(){ openArt($("dArtBtn"), false); });
    $("dLookBtn").addEventListener("click", function(){ openArt($("dLookBtn"), true); });
    $("vClose").addEventListener("click", function(){ $("viewer").close(); });
    $("viewer").addEventListener("click", function(e){ if (e.target === $("viewer")) $("viewer").close(); });
    $("viewer").addEventListener("close", function(){ if (artOpener) artOpener.focus(); });
  }

  var unarm = null, armT = null, armBtn = null, armR = null, picking = false, shownDay = 0;
  function render(){
    if (unarm){ clearTimeout(unarm); unarm = null; }
    var d = DAYS[sel-1], done = isDone(sel), f = facts(), n = f.now, count = f.count, st, plan = "", alt = "";
    var prayedToday = done && state.on[sel] === f.today;
    if (INVITE && (count || state.start === INVITE)) dropInvite();   /* begun, or joined them: the page is back to normal */
    var inv = INVITE, ahead = inv && inv > f.today, mine = inv && f.future;   /* mine: they planned their own later start, which keeps its lines */
    $("tNum").firstChild.nodeValue = sel;
    $("tTitle").textContent = d.title;
    $("dCap").innerHTML = "<b>DAY " + sel + "</b> · " + esc(d.title) + (done ? " · prayed" : (sel === n ? " · today" : ""));
    if (count === 9) st = f.first && f.last ? "All 9 days prayed, from " + fmt(f.first) + " to " + fmt(f.last) + ". Thanks be to God." : "All 9 days prayed. Thanks be to God.";
    else if (prayedToday) st = f.next ? "Today’s prayer is done. Come back tomorrow for Day " + f.next + "." : "Today’s prayer is done.";
    else if (sel !== f.next) st = done ? (state.on[sel] ? "Prayed on " + fmt(state.on[sel]) + ". " : "Prayed. ") + "Your next day is Day " + f.next + "."
                                       : "Day " + sel + " comes after Day " + f.next + ". You can read ahead any time.";
    else if (inv && !mine) st = ahead ? "Begin together on " + fmt(inv) + ", or start on your own day." : "Begin with Day 1 today.";
    else if (f.future) st = "Your novena begins on " + fmt(state.start) + ". You can also begin early.";
    else if (!count && !state.start) st = NV.START_HINT;
    else if (!count && state.start < f.today) st = "You planned to begin on " + fmt(state.start) + ". Begin with Day 1 today.";
    else if (f.todayCount) st = "You’ve prayed Day " + f.lastDay + " today. Praying Day " + sel + " now as well is fine.";
    else if (f.gap >= 8){ st = "Welcome back. Pick up with Day " + sel + ", or start again from Day 1. Either is fine."; alt = armR ? "Tap again to start from Day 1" : "Start again from Day 1"; }
    else if (f.gap >= 2) st = "Welcome back. Pick up with Day " + sel + " today.";
    else st = count ? "Today is Day " + sel + ". " + count + " of 9 days prayed." : "Today is Day 1. Your novena begins today.";
    if (sel !== f.next && f.next && !prayedToday && !alt) alt = "Back to Day " + f.next;
    if (count < 9 && (count || state.start)){
      var left = f.target ? daysBetween(f.today, f.target) + (f.todayCount ? 0 : 1) : 0;   /* days left to pray in, today included */
      if (f.future) plan = "Day 9 falls on " + fmt(f.finish) + ".";
      else if (f.behind > 0 && f.behind <= left) plan = "To end on " + fmtShort(f.target) + ", pray 2 days at once on " + (f.behind === 1 ? "one" : f.behind) + " of the days left. One a day is fine too, ending " + fmt(f.finish) + ".";
      else plan = "Ends " + fmt(f.finish) + ".";
    }
    if (inv && !mine){   /* the note says when they begin; once they have begun, say when this phone ends beside them */
      var fin = addDays(f.today, 8), lag = daysBetween(addDays(inv, 8), fin);
      plan = ahead ? "" : "Ends " + fmt(fin) + (lag ? ", " + lag + (lag === 1 ? " day" : " days") + " after them." : ", the same day as them.");
    }
    $("invite").hidden = !inv;
    if (inv){
      $("inviteText").innerHTML = "Someone shared this to pray it with you. " + (ahead ? "<b>Day 1 is " + esc(fmt(inv)) + "</b>, and Day 9 is " + esc(fmt(addDays(inv, 8))) + "."
        : inv === f.today ? "<b>They begin today.</b>" : daysBetween(inv, f.today) < 9 ? "<b>They\u2019re on Day " + (daysBetween(inv, f.today) + 1) + ".</b> Joining a little later is fine."
        : "<b>They began on " + esc(fmt(inv)) + ".</b> Joining later is fine.");
      $("inviteJoin").hidden = !ahead; $("inviteJoinText").innerHTML = "Begin with them <span class=\"nw\">on " + esc(fmtShort(inv)) + "</span>";
    }
    $("tStatus").textContent = st;
    if ($("fit")) $("fit").hidden = count > 0;   /* once a day is prayed, the choice is made */
    document.documentElement.classList.toggle("begun", count > 0);   /* phones drop the cover once a day is prayed */
    $("tPlan").hidden = !plan; $("tPlanText").textContent = plan;
    $("altBtn").hidden = !alt; $("altBtn").textContent = alt;
    $("beginLabel").textContent = done ? "Pray Day " + sel + " again" : "Pray Day " + sel;
    $("prayHeadText").textContent = "Pray Day " + sel;
    $("prayHeadN").textContent = "DAY " + sel + " OF 9";
    var lab = $("dIconLabel"); lab.querySelector("use").setAttribute("href", "#i-" + ICONS[sel-1]); lab.querySelector("span").textContent = "DAY " + sel;
    $("dTitle").textContent = d.title; $("dVerse").innerHTML = fmtVerse(d.verse); $("dRef").textContent = d.ref; $("dMore").textContent = d.more; $("dStep").textContent = d.step; 
    $("dRefl").textContent = d.refl; $("dPrayer").textContent = d.prayer;
    showArt();
    [].forEach.call(document.querySelectorAll("#days9 a"), function(a){
      var k = +a.getAttribute("data-day"), st = a.querySelector(".st"), lab = [];
      if (k === sel) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
      a.classList.toggle("done", isDone(k));
      if (isDone(k)) lab.push(state.on[k] === f.today ? "prayed today" : state.on[k] ? "prayed " + fmtShort(state.on[k]) : "prayed");
      else if (k === n) lab.push("today");
      else if (f.plan[k] && count + (state.start ? 1 : 0)) lab.push(f.plan[k] === addDays(f.today, 1) ? "tomorrow" : fmt(f.plan[k]));
      st.textContent = lab.length ? " · " + lab.join(" · ") : "";
    });
    var mb = $("markBtn"); mb.classList.toggle("is-done", done); mb.setAttribute("aria-pressed", String(done));
    $("markLabel").textContent = done ? "Day " + sel + " prayed" : "Mark Day " + sel + " as prayed";
    $("prevBtn").disabled = sel === 1; $("prevBtn").innerHTML = '<span aria-hidden="true">‹ </span>' + (sel > 1 ? "Day " + (sel-1) : "");
    $("nextBtn").disabled = sel === 9; $("nextBtn").innerHTML = (sel < 9 ? "Day " + (sel+1) : "") + '<span aria-hidden="true"> ›</span>';
    /* the start row: one "Choose a start date" link before starting; afterwards just when it began, and Start over */
    $("startText").textContent = count === 9 ? (f.first && f.last ? "Prayed " + fmt(f.first) + " – " + fmt(f.last) : "") : count ? (f.first ? "Began " + fmt(f.first) : "")
      : state.start ? (state.start > f.today ? "Begins " : "Planned for ") + fmt(state.start) : (picking ? "" : "Beginning on another day?");
    $("pickWrap").hidden = !(picking && !count);
    $("pickStart").hidden = count > 0 || picking; $("pickStart").textContent = state.start ? "Change" : "Choose a start date";
    $("beginNow").hidden = !(f.future && !picking);
    $("startDate").value = state.start || ""; $("startDate").min = f.today;
    $("resetAll").hidden = !count;
    if (armBtn !== $("resetAll")) $("resetAll").textContent = count === 9 ? "Begin a new round" : "Start over";
    var dn = $("doneNote"), msg = "";
    if (prayedToday && f.next && count < 9) msg = "Come back tomorrow for Day " + f.next + ".";
    dn.textContent = msg; dn.hidden = !msg; $("litMark").hidden = !msg;
    $("after").hidden = count < 9;
    if (count === 9) $("afterNote").textContent = f.first && f.last ? "All 9 days prayed, " + (f.first === f.last ? fmtShort(f.first) : fmtShort(f.first) + " – " + fmtShort(f.last)) + ". Thanks be to God." : "All 9 days prayed. Thanks be to God.";
    if (armBtn !== $("againBtn")) $("againBtn").textContent = "Begin a new round";
    /* the "Add to home screen" offer rides with "Come back tomorrow" (templates/install.js decides if this browser can add it) */
    var io = $("instOffer"); if (io){ io.setAttribute("data-on", prayedToday && f.next && count < 9 ? "1" : ""); if (window.novenaInstall) novenaInstall.paint(); }
    chips.forEach(function(c){
      var k = +c.getAttribute("data-day"), j = k - 1, dn = isDone(k);
      c.classList.toggle("done", dn); c.classList.toggle("sel", k === sel); c.classList.toggle("now", k === n);
      c.setAttribute("aria-label", "Day " + k + ": " + DAYS[j].title + (k === n ? ", today" : "") + (dn ? ", prayed" : ""));
      if (k === sel) c.setAttribute("aria-current", "step"); else c.removeAttribute("aria-current");
    });
  }
  function esc(t){ return t.replace(/[&<>]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;"}[c]; }); }
  function fmtVerse(t){ var h = esc(t).replace(/LORD/g, '<span class="sc">Lord</span>'); var parts = h.split(" / "); return parts.length > 1 ? parts.map(function(l){ return '<span class="ln">' + l + '</span>'; }).join("") : h; }
  function choose(k){ sel = k; render(); }
  function toast(msg, ms){ var el = $("toast"); el.textContent = msg; el.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(function(){ el.classList.remove("show"); }, ms || 2400); }
  /* move to the prayer and put focus on its heading, so keyboard and screen-reader users land where everyone else does */
  function goPrayer(smooth){ $("prayer").scrollIntoView({behavior: smooth && !reduce ? "smooth" : "auto"}); try{ $("prayHead").focus({preventScroll: true}); }catch(e){} }

  /* Save: keeps this novena first in the library (All novenas), on this device only */
  var saveBtn = $("saveBtn");
  function savedList(){ try{ var v = JSON.parse(localStorage.getItem(SAVEDKEY) || "[]"); return Array.isArray(v) ? v.filter(function(x){ return typeof x === "string"; }) : []; }catch(e){ return []; } }
  function paintSave(){
    if (!saveBtn) return;
    var on = savedList().indexOf(SLUG) >= 0;
    saveBtn.setAttribute("aria-pressed", String(on));
    saveBtn.firstElementChild.firstElementChild.setAttribute("href", on ? "#i-bookmark-simple-fill" : "#i-bookmark-simple");
    $("saveLabel").textContent = on ? "Saved" : "Save";
    saveBtn.title = on ? "Remove from saved" : "Save this novena";
  }
  if (saveBtn && SLUG){
    saveBtn.addEventListener("click", function(){
      var list = savedList().filter(function(x){ return x !== SLUG; }), on = saveBtn.getAttribute("aria-pressed") !== "true";
      if (on) list.unshift(SLUG);
      try{ localStorage.setItem(SAVEDKEY, JSON.stringify(list)); }catch(e){ toast("This browser cannot save here, so it can\u2019t keep this novena.", 4000); return; }
      paintSave();
      toast(on ? "Saved. It now comes first in All novenas." : "Removed from your saved novenas.", 3200);
    });
    window.addEventListener("storage", function(e){ if (e.key === SAVEDKEY || e.key === null) paintSave(); });
    window.addEventListener("pageshow", function(e){ if (e.persisted) paintSave(); });
    paintSave();
  }

  $("beginBtn").addEventListener("click", function(){ goPrayer(true); });
  if ($("homeLink").getAttribute("href") === "#top") $("homeLink").addEventListener("click", function(e){ e.preventDefault(); window.scrollTo({top:0, behavior: reduce ? "auto" : "smooth"}); });
  if ($("instLater")) $("instLater").addEventListener("click", function(){
    if (window.novenaInstall) novenaInstall.later();
    toast("You can add it any time from the bottom of the page.", 3600);
    try{ $("markBtn").focus({preventScroll: true}); }catch(e){}
  });
  $("prevBtn").addEventListener("click", function(){ if (sel > 1){ choose(sel-1); goPrayer(false); } });
  $("nextBtn").addEventListener("click", function(){ if (sel < 9){ choose(sel+1); goPrayer(false); } });
  $("markBtn").addEventListener("click", function(){
    if (isDone(sel)){
      if (!unarm){ $("markLabel").textContent = "Tap again to unmark Day " + sel; toast("Tap again to unmark Day " + sel + ".", 3000); unarm = setTimeout(function(){ unarm = null; render(); }, 3000); return; }
      state.done.splice(state.done.indexOf(sel), 1); delete state.on[sel]; save(state); render(); return;
    }
    state.done.push(sel); state.on[sel] = todayISO(); if (!state.start || state.start > todayISO()) state.start = todayISO(); picking = false;
    save(state); render();
    var lm = $("litMark"); lm.classList.remove("lit"); void lm.offsetWidth; lm.classList.add("lit");   /* the flame lights once */
    if (facts().count === 9) setTimeout(function(){ openClosing($("markBtn")); }, reduce ? 0 : 300);   /* a beat to see the button turn gold */ else toast("Day " + sel + " prayed. God bless you.");
  });
  /* the closing screen: the ring draws in, the candle lights, then thanks, their intention (if they wrote one) and a blessing */
  var cl = $("closing"), clOpener = null;
  function openClosing(from){
    var v = ($("intention").value || "").trim();
    $("clIntent").hidden = !v; $("clIntentText").textContent = v;
    clOpener = from; $("clBless").hidden = false; $("clNext").hidden = true;
    if (!cl.showModal){ toast("All 9 days prayed. Thanks be to God."); return; }
    cl.showModal(); cl.scrollTop = 0; try{ $("clHead").focus({preventScroll: true}); }catch(e){}
  }
  /* a soft exit: fade, then close (Esc too); straight away when motion is reduced */
  function closeCl(){
    if (reduce || !cl.open || cl.classList.contains("leaving")){ if (cl.open && reduce) cl.close(); return; }
    cl.classList.add("leaving"); setTimeout(function(){ cl.classList.remove("leaving"); cl.close(); }, 220);
  }
  cl.addEventListener("cancel", function(e){ e.preventDefault(); closeCl(); });
  $("clX").addEventListener("click", closeCl);
  /* Amen: the same screen turns into "What now?", the next steps; Done, X and Esc close it */
  function showNext(){
    var a = $("clBless"), b = $("clNext");
    function swap(){ a.classList.remove("out"); a.hidden = true; b.hidden = false; b.classList.remove("fresh"); void b.offsetWidth; b.classList.add("fresh");
      cl.scrollTop = 0; try{ $("clNextHead").focus({preventScroll: true}); }catch(e){} }
    if (reduce) swap(); else { a.classList.add("out"); setTimeout(swap, 180); }
  }
  $("clAmen").addEventListener("click", showNext);
  $("clDone").addEventListener("click", closeCl);
  cl.addEventListener("click", function(e){ if (e.target === cl) closeCl(); });   /* the backdrop around the card on wider screens */
  cl.addEventListener("close", function(){ if (clOpener && clOpener.offsetParent) clOpener.focus(); });
  $("seeBless").addEventListener("click", function(){ openClosing($("seeBless")); });
  /* a date counts only once it's whole and from today to a year ahead (typing fires change on every part); the box closes when focus leaves it */
  $("startDate").addEventListener("change", function(e){
    var v = e.target.value, t = todayISO();
    if (!v || v < t || v > addDays(t, 366)) return;
    state.start = v; dropInvite(); save(state); sel = suggested(); render();
  });
  $("inviteJoin").addEventListener("click", function(){
    if (!INVITE) return;
    state.start = INVITE; dropInvite(); picking = false; save(state); sel = suggested(); render();
    toast("You\u2019ll begin together on " + fmt(state.start) + ".", 3200); $("pickStart").focus();
  });
  $("startDate").addEventListener("blur", function(){ if (picking && state.start){ picking = false; render();
    setTimeout(function(){ var a = document.activeElement; if (!a || a === document.body) $("pickStart").focus(); }, 0); } });
  $("pickStart").addEventListener("click", function(){ picking = true; render(); try{ $("startDate").focus(); }catch(e){} });
  $("cancelPick").addEventListener("click", function(){ picking = false; render(); $("pickStart").focus(); });
  $("beginNow").addEventListener("click", function(){ state.start = null; save(state); sel = suggested(); render(); $("pickStart").focus(); });
  /* the button that was pressed hides itself, so keep keyboard and screen-reader users on the open day's button */
  function focusDay(){ chips.some(function(c){ if (c.classList.contains("sel") && c.offsetParent){ c.focus(); return true; } }); }
  /* "Start again from Day 1" (after a long gap) or "Back to Day N" (when another day is open) */
  $("altBtn").addEventListener("click", function(){
    var f = facts();
    if (!(f.gap >= 8 && sel === f.next)){ choose(f.next); focusDay(); return; }
    if (!armR){ armR = setTimeout(function(){ armR = null; render(); }, 3500); render(); toast("Tap again to start from Day 1.", 3500); return; }
    clearTimeout(armR); armR = null;
    state.done = []; state.on = {}; state.start = null; save(state); sel = 1; render(); focusDay(); toast("Starting again from Day 1. Your intention is kept.");
  });
  /* two taps on the same button: the first arms it, the second clears (a tap on the other button arms that one instead) */
  function clearAll(r){
    if (!armT || armBtn !== r){ clearTimeout(armT); armBtn = r; render(); r.textContent = "Tap again to clear"; toast("Tap again to clear your progress.", 3500); armT = setTimeout(function(){ armT = null; armBtn = null; render(); }, 3500); return; }
    clearTimeout(armT); armT = null; armBtn = null;
    state.done = []; state.on = {}; state.start = null; save(state); sel = 1; render(); toast("Progress cleared. Your intention is kept.");
    if (r.id === "againBtn"){ clOpener = null; cl.close(); goPrayer(false); } else focusDay();   /* the tapped button is gone now, so keep focus somewhere useful */
  }
  $("resetAll").addEventListener("click", function(){ clearAll($("resetAll")); });
  $("againBtn").addEventListener("click", function(){ clearAll($("againBtn")); });
  var it = $("intention"); it.value = state.intention || "";
  it.addEventListener("input", function(){ state.intention = it.value; save(state); fitIntent(); });
  /* size the intention box to the taller of its placeholder and its text, so the placeholder is never cut off
     and the box does not jump when typing starts; CSS keeps it at 2 lines at least and it grows with no cap */
  var itCopy = it.cloneNode(false);
  itCopy.removeAttribute("id"); itCopy.removeAttribute("placeholder"); itCopy.className = "measure";
  itCopy.setAttribute("aria-hidden", "true"); itCopy.tabIndex = -1;
  it.parentNode.insertBefore(itCopy, it);
  function fitIntent(){
    var w = it.offsetWidth; if (!w) return;
    itCopy.style.width = w + "px";
    var edge = it.offsetHeight - it.clientHeight;
    itCopy.value = it.placeholder; var hp = itCopy.scrollHeight;
    itCopy.value = it.value; var hv = itCopy.scrollHeight;
    var h = Math.ceil(Math.max(hp, hv) + edge) + "px";
    if (it.style.height !== h) it.style.height = h;
  }
  if (window.ResizeObserver){ var itW = 0; new ResizeObserver(function(){ if (it.offsetWidth !== itW){ itW = it.offsetWidth; fitIntent(); } }).observe(it); }
  else window.addEventListener("resize", fitIntent);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitIntent);
  /* share: our share sheet on touch screens; on a computer, copy the link */
  function copyText(t){
    var viaApi = navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(t) : Promise.reject();
    return viaApi.catch(function(){
      var ta = document.createElement("textarea"), ok = false;
      ta.value = t; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(ta); ta.select();
      try{ ok = document.execCommand("copy"); }catch(e){}
      document.body.removeChild(ta);
      if (!ok) throw new Error("copy failed");
    });
  }
  function copyLink(u){
    u = u || SHARE.url;
    copyText(u).then(function(){ toast("Link copied. Paste it in a message to share."); },
      function(){ toast("Copy this link: " + u.replace(/^https:\/\//, ""), 6000); });
  }
  var touch = !!window.matchMedia && matchMedia("(pointer: coarse)").matches;
  /* our own share sheet on every phone (Chav, Nov 2026): the apps people use most, then the phone's own menu under "More apps".
     Plain links to each app's own share address; nothing loads until a person taps one */
  var ua = navigator.userAgent, android = /Android/i.test(ua), ios = /iPhone|iPad|iPod/i.test(ua);
  var inApp = /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|; wv\)/i.test(ua);
  var sh = $("shareSheet"), shOpener = null, shTimer = null, enc = encodeURIComponent;
  var cur = {url: SHARE.url, text: SHARE.text};   /* what the sheet sends: the plain link, or with "Pray it with them" on, the link and one date */
  var APPS = {messenger: {name: "Messenger", app: true}, whatsapp: {}, viber: {name: "Viber", app: true}, telegram: {}, facebook: {},
              email: {name: "your email app", app: true}, sms: {name: "your messages app", app: true}};
  function paintApps(){
    var u = cur.url, t = cur.text, msg = t + " " + u, href = {
      messenger: "fb-messenger://share/?link=" + enc(u),   /* Messenger and Facebook send the link alone, so the date rides in the link */
      whatsapp: "https://wa.me/?text=" + enc(msg),
      viber: "viber://forward?text=" + enc(msg),
      telegram: "https://t.me/share/url?url=" + enc(u) + "&text=" + enc(t),
      facebook: "https://www.facebook.com/sharer/sharer.php?u=" + enc(u),
      email: "mailto:?subject=" + enc(SHARE.title) + "&body=" + enc(msg),
      sms: (ios ? "sms:&body=" : "sms:?body=") + enc(msg)
    };
    [].forEach.call(sh.querySelectorAll("a[data-app]"), function(a){ a.href = href[a.getAttribute("data-app")]; });
  }
  paintApps();
  /* "Pray it with them": off each time the sheet opens. The link carries the day this phone's novena lines up with
     (its Day 1 at today's pace, a planned Day 1, or today), so the other phone can begin beside it. Hidden when it
     can't help: all 9 prayed, or a dated novena, where everyone already shares the same days */
  var withBtn = $("shWith");
  function inviteDate(){
    var f = facts(), t = f.today;
    if (ENDS_ON || f.count === 9) return null;
    return f.count ? addDays(t, (f.todayCount ? 1 : 0) - f.count) : (state.start && state.start > t ? state.start : t);   /* begun: the Day 1 that today's day lines up with */
  }
  function paintWith(){
    var on = withBtn.getAttribute("aria-checked") === "true", d = inviteDate(), t = todayISO(), n = d ? daysBetween(d, t) + 1 : 0;
    withBtn.hidden = !d;
    if (!d){ on = false; withBtn.setAttribute("aria-checked", "false"); }
    else $("shWithSub").textContent = d > t ? "Their Day 1 will be " + fmt(d) + ", like yours." : n > 1 ? "They\u2019ll see you\u2019re on Day " + n + "." : "Day 1 for you both: today, " + fmt(t) + ".";
    cur = !on ? {url: SHARE.url, text: SHARE.text} : {url: SHARE.url + "?start=" + d,
      text: (d > t ? "Let\u2019s pray this novena together, starting " + fmt(d) + ": " : n > 1 ? "I\u2019m on Day " + n + " of this novena. Pray it with me: " : "Let\u2019s pray this novena together, starting today: ")
            + SHARE.title + ". 9 days of prayer, one day at a time."};
    paintApps();
  }
  withBtn.addEventListener("click", function(){ withBtn.setAttribute("aria-checked", String(withBtn.getAttribute("aria-checked") !== "true")); paintWith(); });
  /* one wide row under the apps: the phone's own share menu where the page may open it; in Messenger's and Facebook's
     browsers on Android (no navigator.share) a link to Chrome instead, which Messenger lets through (tested Nov 2026) */
  if (navigator.share) $("shMore").hidden = false;
  else if (android && inApp){
    $("shOpen").href = "intent://" + SHARE.url.replace(/^https:\/\//, "") + "#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=" + enc(SHARE.url) + ";end";
    $("shOpen").hidden = false;
  } else if (inApp){
    $("shNote").textContent = "For other apps, open this page in your browser from the menu, then tap Share.";
    $("shNote").hidden = false;
  }
  $("shMore").addEventListener("click", function(){
    sh.close();
    var c = cur;
    navigator.share({title: SHARE.title, text: c.text, url: c.url})
      .catch(function(e){ if (!e || e.name !== "AbortError") copyLink(c.url); });
  });
  function leftPage(){ clearTimeout(shTimer); }
  document.addEventListener("visibilitychange", function(){ if (document.hidden) leftPage(); });
  window.addEventListener("pagehide", leftPage);
  window.addEventListener("blur", leftPage);
  sh.addEventListener("click", function(e){
    if (e.target === sh) return sh.close();
    var t = e.target.closest("[data-app]"); if (!t) return;
    var key = t.getAttribute("data-app"), app = APPS[key];
    if (key === "copy"){ sh.close(); return copyLink(cur.url); }
    /* an app link opens the app; if it can't (app missing, or the in-app browser won't hand it over), the link is already copied */
    if (app.app){
      copyText(cur.url).then(function(){
        clearTimeout(shTimer);
        shTimer = setTimeout(function(){ toast("Link copied. If " + app.name + " didn\u2019t open, paste it in a chat.", 5000); }, 1600);
      }, function(){});
    }
    setTimeout(function(){ sh.close(); }, 300);
  });
  $("shCancel").addEventListener("click", function(){ sh.close(); });
  sh.addEventListener("close", function(){ if (shOpener) shOpener.focus(); });
  function openSheet(b){ shOpener = b; withBtn.setAttribute("aria-checked", "false"); paintWith(); sh.showModal(); }
  $("clShare").addEventListener("click", function(){ var o = clOpener || $("markBtn"); cl.close(); if (touch && sh.showModal) openSheet(o); else copyLink(); });
  [].forEach.call(document.querySelectorAll("[data-share]"), function(b){
    b.addEventListener("click", function(){ if (touch && sh.showModal) openSheet(b); else copyLink(); });
  });
  /* "The 9 Days" list: open that day and go to its prayer (the links stay real #day-N links for sharing and search) */
  $("days9").addEventListener("click", function(e){
    var a = e.target.closest("a[data-day]"); if (!a) return;
    e.preventDefault(); choose(+a.getAttribute("data-day")); goPrayer(true);
  });
  window.addEventListener("hashchange", function(){ var h = /^#day-([1-9])$/.exec(location.hash); if (h) choose(+h[1]); });

  /* a page left open overnight moves to the new day */
  var lastDay = todayISO();
  function refreshDay(){ if (todayISO() !== lastDay){ lastDay = todayISO(); sel = suggested(); render(); } }
  document.addEventListener("visibilitychange", function(){ if (!document.hidden) refreshDay(); });
  window.addEventListener("pageshow", refreshDay);
  setInterval(refreshDay, 60000);

  /* keep the screen awake, only where the phone and page allow it */
  var lock = null, want = false, wb = $("wakeBtn");
  function paintWake(){ wb.setAttribute("aria-pressed", String(want)); $("wakeLabel").textContent = want ? "Screen stays on" : "Keep screen on while praying"; }
  function acquire(){ navigator.wakeLock.request("screen").then(function(l){ lock = l; l.addEventListener("release", function(){ lock = null; }); })
    .catch(function(){ want = false; paintWake(); wb.hidden = true; }); }
  var allowed = true; try{ if (document.featurePolicy) allowed = document.featurePolicy.allowsFeature("screen-wake-lock"); }catch(e){}
  if ("wakeLock" in navigator && allowed){
    wb.hidden = false;
    wb.addEventListener("click", function(){ want = !want; paintWake(); if (want) acquire(); else if (lock) lock.release(); });
    document.addEventListener("visibilitychange", function(){ if (!document.hidden && want && !lock) acquire(); });
  }

  /* desktop sidebar: mark the part of the prayer on screen (the last one whose top has passed under the bar) */
  var tocLinks = [].slice.call(document.querySelectorAll(".toc a")).map(function(a){
    var el = document.getElementById(a.getAttribute("href").slice(1)); if (el && el.tagName === "H2") el = el.parentNode; return {a: a, el: el}; });
  var tocTick = false;
  function paintToc(){
    tocTick = false; var cur = null;
    if (getComputedStyle(document.querySelector(".toc")).display === "none") return;
    tocLinks.forEach(function(t){ if (t.el && t.el.getBoundingClientRect().top <= 140) cur = t; });
    tocLinks.forEach(function(t){ if (t === cur) t.a.setAttribute("aria-current", "true"); else t.a.removeAttribute("aria-current"); });
  }
  window.addEventListener("scroll", function(){ if (!tocTick){ tocTick = true; requestAnimationFrame(paintToc); } }, {passive: true});
  window.addEventListener("resize", paintToc);
  paintToc();

  /* desktop sidebar taller than the window: let it ride along with the page instead of scrolling inside itself.
     Scrolling down shows its lower part (the prayer list), scrolling up brings the 9 days back. */
  var side = document.querySelector(".side"), sideTop = 72, sideY = window.scrollY, sideAt = sideTop, wide = matchMedia("(min-width:1024px)");
  function placeSide(){
    var y = window.scrollY, dy = y - sideY; sideY = y;
    if (!wide.matches){ side.style.removeProperty("--side-top"); sideAt = sideTop; return; }
    var low = Math.min(sideTop, window.innerHeight - side.offsetHeight - 16);
    sideAt = Math.max(low, Math.min(sideTop, sideAt - dy));
    side.style.setProperty("--side-top", Math.round(sideAt) + "px");
  }
  window.addEventListener("scroll", placeSide, {passive: true});
  window.addEventListener("resize", placeSide);
  if (window.ResizeObserver) new ResizeObserver(placeSide).observe(side);
  placeSide();

  paintTheme(); paintScale(); render();
})();
