(function(){
  var DAYS = NV.DAYS;
  var ICONS = NV.ICONS;
  var ART = NV.ART;
  var SHARE = NV.SHARE;
  var ENDS_ON = NV.ENDS_ON, SEASON = NV.SEASON;
  var KEY = NV.KEY, MODEKEY = "novenas-mode", canStore = true;
  var SLUG = NV.SLUG, SAVEDKEY = "novenas-saved"; /* saved novenas: slugs on this device only, newest first */
  var seen = null;   /* what storage held when this page last read or wrote it */
  function load(){ try{ var v = seen = localStorage.getItem(KEY); return v ? JSON.parse(v) : {}; }catch(e){ canStore = false; return {}; } }
  function save(s){ if (!canStore) return; try{ var v = JSON.stringify(s); localStorage.setItem(KEY, v); seen = v; }catch(e){ canStore = false; noteStore(); } }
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
  /* changed elsewhere since (another tab, or progress just brought from another device on /move/): read it again before
     anything here is saved over it */
  function reread(){ if (!canStore || document.hidden) return; try{ if (localStorage.getItem(KEY) !== seen) location.reload(); }catch(e){} }
  document.addEventListener("visibilitychange", reread);
  window.addEventListener("focus", reread);
  window.addEventListener("pageshow", function(e){ if (e.persisted) reread(); });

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

  /* phones: a question box still in the hero is an urgent one (a helpline, a storm). It moves below today's card, never away,
     when it would push "Pray Day N" off the first screen: once a day is prayed, with a shared link's note, with larger text,
     or on a very short screen. H0 is the height when the page opens (the browser's bars showing), so scrolling moves nothing */
  var H0 = window.innerHeight, hnotes = [].slice.call(document.querySelectorAll(".hero .heronote"));
  function placeNotes(low){
    var phone = !!window.matchMedia && matchMedia("(max-width:600px)").matches;
    low = phone && (low || H0 < 600 || level() > 0);
    if (!hnotes[0] || low === !!hnotes[0].closest(".before")) return;
    if (low) $("before").prepend.apply($("before"), hnotes); else hnotes.forEach(function(n){ document.querySelector(".hero").appendChild(n); });
  }

  /* text size */
  var SCALES = [1, 1.15, 1.35, 1.5], steps = [].slice.call(document.querySelectorAll("#sizer .sz-step")), dots = [].slice.call(document.querySelectorAll("#sizer .sz-dots i"));
  function level(){
    var gs = null; try{ gs = parseFloat(localStorage.getItem("novenas-scale")); }catch(e){}
    var i = SCALES.indexOf(gs); if (i < 0) i = SCALES.indexOf(state.scale); return i < 0 ? 0 : i;
  }
  function paintScale(){
    var i = level();
    root.style.setProperty("--scale", SCALES[i]); root.classList.toggle("bigtext", i > 0);
    steps.forEach(function(b){ var j = i + +b.getAttribute("data-step"); b.setAttribute("aria-disabled", String(j < 0 || j >= SCALES.length)); });
    dots.forEach(function(d, k){ d.className = k <= i ? "on" : ""; });
    document.getElementById("szSize").setAttribute("aria-label", "Text size, " + (i + 1) + " of " + SCALES.length);
    if (typeof fitIntent === "function") fitIntent();
  }
  function closeSizer(){ $("sizer").classList.remove("open"); $("sizeBtn").setAttribute("aria-expanded", "false"); }
  $("sizeBtn").addEventListener("click", function(e){ e.stopPropagation(); var o = $("sizer").classList.toggle("open"); $("sizeBtn").setAttribute("aria-expanded", String(o)); });
  steps.forEach(function(b){ b.addEventListener("click", function(e){
    e.stopPropagation(); var i = level() + +b.getAttribute("data-step"); if (i < 0 || i >= SCALES.length) return;
    state.scale = SCALES[i]; save(state); try{ localStorage.setItem("novenas-scale", state.scale); }catch(e){} paintScale(); placeNotes(facts().count > 0 || !!INVITE);
    $("szSay").textContent = "Text size " + (i + 1) + " of " + SCALES.length;
  }); });
  document.addEventListener("click", closeSizer);
  document.addEventListener("focusin", function(e){ if (e.target !== $("sizeBtn") && !$("sizer").contains(e.target)) closeSizer(); });
  document.addEventListener("keydown", function(e){ if (e.key === "Escape" && $("sizer").classList.contains("open")){ closeSizer(); $("sizeBtn").focus(); } });

  /* which day: progress leads, dates follow. The day to pray is always the next unprayed day (a missed day never
     moves "today" ahead); the dates of the coming days are a forecast from today, so after a gap they simply move. */
  function todayISO(){ var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0,10); }
  function addDays(iso, k){ var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + k); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0,10); }
  function daysBetween(a, b){ return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000); }
  /* the dates of a novena tied to a time of year (novenas/seasons.json says how the rules read), for the season that is on
     or comes next as of iso: {from, start, end, last}, YYYY-MM-DD. "from" is 10 days before the start (or S.lead days),
     when the home page's In season card first shows; "last" is the last day the season counts as on */
  function seasonDates(S, iso){
    function out(y, m, d, k){ return new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10); }
    function day(rule, y, more){
      var r = /^(?:easter|(\d\d)-(?:sun(\d)|(\d\d)))([+-]\d+)?$/.exec(rule), k = +(r[4] || 0) + (more || 0);
      if (r[3]) return out(y, +r[1], +r[3], k);
      if (r[2]) return out(y, +r[1], 1 + (7 - new Date(Date.UTC(y, r[1] - 1, 1)).getUTCDay()) % 7 + 7 * (r[2] - 1), k);
      /* Easter Sunday, Gregorian calendar (Meeus/Jones/Butcher) */
      var a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30,
          l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
      return out(y, Math.floor(n / 31), n % 31 + 1, k);
    }
    for (var y = +iso.slice(0, 4), last; ; y++){
      last = day(S.end || S.last, y);
      if (last >= iso) return {from: day(S.start, y, -(S.lead || 10)), start: day(S.start, y), end: S.end ? last : null, last: last};
    }
  }
  /* opened once its In season card is on the home page: the card leaves until next year, or, opened before the start day,
     until that day (paintSeason in library.html reads this) */
  if (SEASON) try{
    var now = todayISO(), sd = seasonDates(SEASON, now), seen = JSON.parse(localStorage.getItem("novenas-season") || "{}") || {};
    if (now >= sd.from && seen[SLUG] !== sd.start){ seen[SLUG] = now < sd.start ? sd.from : sd.start; localStorage.setItem("novenas-season", JSON.stringify(seen)); }
  }catch(e){}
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
    var recent = state.start && daysBetween(state.start, today) <= 30;   /* an old start (last year's) doesn't hold this season's last day */
    var target = SEASON ? seasonDates(SEASON, recent ? state.start : today).end : null;
    return {today:today, count:count, open:open, next:open[0] || null, plan:plan, finish:finish, future:future,
            last:last, lastDay:lastDay, first:(undated || !first) && state.start && (!first || state.start < first) ? state.start : first, todayCount:todayCount,
            behind:target && open.length ? daysBetween(target, finish) : 0, target:target,
            gap:last ? daysBetween(last, today) : 0,
            now:!future && !todayCount && open.length && (count || state.start) ? open[0] : null};   /* the day marked "today" */
  }
  /* the line before Day 1. A dated novena already under way says so, that today is fine, and when it would end */
  function startHint(f){
    var began = f.target ? seasonDates(SEASON, f.today).start : null;
    if (!began || f.today < began) return NV.START_HINT;
    if (f.today === began) return "Begin today to end on " + SEASON.goal + ". Each day takes about 10 minutes.";
    return "This novena began on " + fmtShort(began) + ", and starting today is fine. " + (f.behind <= 9 - f.behind
      ? "To end on " + SEASON.goal + ", pray 2 days at once on " + (f.behind === 1 ? "one" : f.behind) + " of the days left."
      : "One day at a time, you\u2019ll end on " + fmt(f.finish) + ", " + SEASON.after + ".");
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
    var left = f.target ? daysBetween(f.today, f.target) + (f.todayCount ? 0 : 1) : 0;   /* days left to pray in, today included */
    /* a dated novena (Christmas) still behind after today's prayer: offer the next day now, tomorrow just as fine */
    var catchUp = prayedToday && f.next && count < 9 && f.todayCount < 2 && f.behind > 0 && f.behind <= left + 1   /* today can take one more */
      ? "To end on " + fmt(f.target) + ", you can pray Day " + f.next + " now too" + (left ? ", or come back tomorrow." : ". Ending tomorrow is also fine.") : "";
    if (INVITE && (count || state.start === INVITE)) dropInvite();   /* begun, or joined them: the page is back to normal */
    var inv = INVITE, ahead = inv && inv > f.today, mine = inv && f.future;   /* mine: they planned their own later start, which keeps its lines */
    $("tNum").firstChild.nodeValue = sel;
    $("tTitle").textContent = d.title;
    $("dCap").innerHTML = "<b>DAY " + sel + "</b> · " + esc(d.title) + (done ? " · prayed" : (sel === n ? " · today" : ""));
    if (count === 9) st = f.first && f.last ? "All 9 days prayed, from " + fmt(f.first) + " to " + fmt(f.last) + ". Thanks be to God." : "All 9 days prayed. Thanks be to God.";
    else if (catchUp){ st = "Day " + sel + " prayed. " + catchUp; alt = "Pray Day " + f.next + " now"; }
    else if (prayedToday) st = f.next ? "Today’s prayer is done. Come back tomorrow for Day " + f.next + "." : "Today’s prayer is done.";
    else if (sel !== f.next) st = done ? (state.on[sel] ? "Prayed on " + fmt(state.on[sel]) + ". " : "Prayed. ") + "Your next day is Day " + f.next + "."
                                       : "Day " + sel + " comes after Day " + f.next + ". You can read ahead any time.";
    else if (inv && !mine) st = ahead ? "Begin together on " + fmt(inv) + ", or start on your own day." : "Begin with Day 1 today.";
    else if (f.future) st = "Your novena begins on " + fmt(state.start) + ". You can also begin early.";
    else if (!count && !state.start) st = startHint(f);
    else if (!count && state.start < f.today) st = "You planned to begin on " + fmt(state.start) + ". Begin with Day 1 today.";
    else if (f.todayCount) st = "You’ve prayed Day " + f.lastDay + " today. Praying Day " + sel + " now as well is fine.";
    else if (f.gap >= 8){ st = "Welcome back. Pick up with Day " + sel + ", or start again from Day 1. Either is fine."; alt = armR ? "Tap again to start from Day 1" : "Start again from Day 1"; }
    else if (f.gap >= 2) st = "Welcome back. Pick up with Day " + sel + " today.";
    else st = count ? "Today is Day " + sel + ". " + count + " of 9 days prayed." : "Today is Day 1. Your novena begins today.";
    if (sel !== f.next && f.next && !prayedToday && !alt) alt = "Back to Day " + f.next;
    if (count < 9 && (count || state.start)){
      if (f.future) plan = "Day 9 falls on " + fmt(f.finish) + ".";
      else if (f.behind > 0 && f.behind <= left) plan = "To end on " + fmtShort(f.target) + ", pray 2 days at once on " + (f.behind === 1 ? "one" : f.behind) + " of the days left. One a day is fine too, ending " + fmt(f.finish) + ".";
      else plan = "Ends " + fmt(f.finish) + (f.behind > 0 && f.behind <= 12 ? ", " + SEASON.after : "") + ".";   /* past the fixed last day; much later, the season is over too */
    }
    else if (count === 9 && f.first && f.last) plan = "Prayed " + (f.first === f.last ? fmtShort(f.first) : fmtShort(f.first) + " – " + fmtShort(f.last)) + ".";   /* the calendar stays as a record */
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
    document.documentElement.classList.toggle("invited", !!inv && H0 < 700);
    placeNotes(count > 0 || !!inv);
    $("tPlan").hidden = !plan; $("tPlanText").textContent = plan;
    if ($("calv").open){ var hadF = $("cvCal").contains(document.activeElement); paintCal(); if (hadF) cvFocusCell(cvFocus); }   /* the calendar, if open, follows */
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
    if (prayedToday && f.next && count < 9) msg = catchUp ? catchUp + (left ? " Both are fine." : "") : "God bless you. Come back tomorrow for Day " + f.next + ".";
    dn.textContent = msg; dn.hidden = !msg; $("litMark").hidden = !msg;
    $("nowBtn").hidden = !catchUp; $("nowBtn").textContent = catchUp ? "Pray Day " + f.next + " now" : "";
    $("after").hidden = count < 9;
    if (count === 9) $("afterNote").textContent = f.first && f.last ? "All 9 days prayed, " + (f.first === f.last ? fmtShort(f.first) : fmtShort(f.first) + " – " + fmtShort(f.last)) + ". Thanks be to God." : "All 9 days prayed. Thanks be to God.";
    if (armBtn !== $("againBtn")) $("againBtn").textContent = "Begin a new round";
    var asking = paintRem(f, prayedToday && count < 9, !!catchUp);
    /* the "Add to home screen" offer rides with "Come back tomorrow" (templates/install.js decides if this browser can add it).
       One question at a time: the calendar reminder goes first, so this waits until they answer it, or 2 days */
    var io = $("instOffer"); if (io){ io.setAttribute("data-on", prayedToday && f.next && count < 9 && !catchUp && !asking && !(rmCan && count === 1) ? "1" : ""); if (window.novenaInstall) novenaInstall.paint(); }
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
      paintSave(); saveBtn.classList.toggle("pop", on);
      toast(on ? "Saved. It now comes first in All novenas." : "Removed from your saved novenas.", 3200);
    });
    window.addEventListener("storage", function(e){ if (e.key === SAVEDKEY || e.key === null) paintSave(); });
    window.addEventListener("pageshow", function(e){ if (e.persisted) paintSave(); });
    paintSave();
  }

  document.addEventListener("touchstart", function(){}, {passive: true});   /* iPhones show :active only on a page that listens for touches */
  $("beginBtn").addEventListener("click", function(){ goPrayer(true); });
  if ($("homeLink").getAttribute("href") === "#top") $("homeLink").addEventListener("click", function(e){ e.preventDefault(); window.scrollTo({top:0, behavior: reduce ? "auto" : "smooth"}); });
  if ($("instLater")) $("instLater").addEventListener("click", function(){
    if (window.novenaInstall) novenaInstall.later();
    toast("You can add it any time from the bottom of the page.", 3600);
    try{ $("markBtn").focus({preventScroll: true}); }catch(e){}
  });
  $("nowBtn").addEventListener("click", function(){ var f = facts(); if (f.next){ choose(f.next); goPrayer(true); } });
  $("prevBtn").addEventListener("click", function(){ if (sel > 1){ choose(sel-1); goPrayer(false); } });
  $("nextBtn").addEventListener("click", function(){ if (sel < 9){ choose(sel+1); goPrayer(false); } });
  $("markBtn").addEventListener("click", function(){
    if (isDone(sel)){
      if (!unarm){ $("markLabel").textContent = "Tap again to unmark Day " + sel; toast("Tap again to unmark Day " + sel + ".", 3000); unarm = setTimeout(function(){ unarm = null; render(); }, 3000); return; }
      state.done.splice(state.done.indexOf(sel), 1); delete state.on[sel]; save(state); render(); return;
    }
    state.done.push(sel); state.on[sel] = todayISO(); if (!state.start || state.start > todayISO()) state.start = todayISO(); picking = false; rmMark = {d: todayISO(), m: nowMin()};
    tally(); save(state); render();
    var lm = $("litMark"); lm.classList.remove("lit"); void lm.offsetWidth; lm.classList.add("lit");   /* the flame lights once */
    if (facts().count === 9) setTimeout(function(){ openClosing($("markBtn")); }, reduce ? 0 : 300);   /* a beat to see the button turn gold */
    else $("toast").textContent = "Day " + sel + " prayed.";   /* said to screen readers only: the button, candle and note already show it */
    chips.forEach(function(c){ c.classList.toggle("fresh", +c.getAttribute("data-day") === sel); });
  });
  /* one anonymous count when a round begins (its first day marked), when it reaches its 2nd to 8th marked day, and when
     all 9 are marked: a hidden frame opens /tally/started|day2..day8|finished/<slug>/ and Cloudflare counts that address
     like a page (tally_page in tools/build.py). It says how far rounds get, so we can see where people stop. Only the
     novena and the number of days marked go, never the intention, dates or which days. Once per round (state.ts /
     state.tn / state.tf, cleared when a round starts over); offline it is simply skipped */
  function tally(){
    var c = facts().count, k = c === 9 && !state.tf ? "finished" : c === 1 && !state.ts ? "started" : "";
    if (!k && c > 1 && c < 9){ state.tn = Array.isArray(state.tn) ? state.tn : []; if (state.tn.indexOf(c) < 0){ state.tn.push(c); k = "day" + c; } }
    if (!k) return;
    if (k === "finished") state.tf = true; else if (k === "started") state.ts = true;
    sendCount(k);
  }
  function sendCount(k){
    if (navigator.onLine === false || !SLUG || location.protocol !== "https:") return;
    try{ var fr = document.createElement("iframe"); fr.hidden = true; fr.tabIndex = -1; fr.setAttribute("aria-hidden", "true");
      fr.src = "/tally/" + k + "/" + encodeURIComponent(SLUG) + "/"; document.body.appendChild(fr); }catch(e){}
  }
  /* opening the printable PDF from this page counts once per visit (a PDF opened straight from Google can't be counted) */
  var printed = false;
  [].forEach.call(document.querySelectorAll(".printlink"), function(a){ a.addEventListener("click", function(){ if (!printed){ printed = true; sendCount("print"); } }); });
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

  /* the calendar (Dec 2026): the plan line opens the weeks this novena covers, so you can see which day you prayed when,
     and fix a date: a day tapped late ("I prayed Day 3 yesterday") or a prayer never tapped. It only edits the dates
     already kept in state.on: never after today, and each day stays between the dates of the days before and after it */
  var cv = $("calv"), cvPick = null, cvMsg = null, cvFocus = null, cvRoomH = 0;
  var WK0 = (function(){ try{ var l = new Intl.Locale(navigator.language || "en-US"), w = l.getWeekInfo ? l.getWeekInfo() : l.weekInfo;
    if (w && w.firstDay) return w.firstDay % 7; }catch(e){} return 0; })();   /* the phone's first day of the week (0 = Sunday) */
  function dow(iso){ return new Date(iso + "T12:00:00").getDay(); }
  function fmtLong(iso){ try{ return new Date(iso + "T00:00:00").toLocaleDateString(undefined, {weekday:"long", month:"long", day:"numeric"}); }catch(e){ return iso; } }
  function relDay(iso){ var t = todayISO(); return iso === t ? "Today" : iso === addDays(t, -1) ? "Yesterday" : fmt(iso); }
  function dated(k){ return isDone(k) && typeof state.on[k] === "string" ? state.on[k] : null; }
  function daysOn(d){ var r = []; for (var k = 1; k <= 9; k++) if (dated(k) === d) r.push(k); return r; }
  function cvBounds(k){
    var lo = null, hi = todayISO(), j;
    for (j = k - 1; j >= 1; j--) if (dated(j)){ lo = dated(j); break; }
    for (j = k + 1; j <= 9; j++) if (dated(j)){ if (dated(j) < hi) hi = dated(j); break; }
    return {lo: lo || addDays(todayISO(), -13), hi: hi};
  }
  function canMove(k, d){ var b = cvBounds(k); return d >= b.lo && d <= b.hi; }
  /* an empty past date: mark the next day there if it fits between the days around it (a prayer never tapped); otherwise
     offer the prayed days that may move there, the one marked just after it first (prayed, then tapped a day late) */
  function cvOffers(f, d){
    var t = todayISO(), m = [];
    if (f.future || d >= t || daysBetween(d, t) > 13) return {add: false, move: m};
    if (f.count < 9 && f.next){ var nb = cvBounds(f.next); if (d >= nb.lo && d <= nb.hi) return {add: true, move: m}; }
    for (var k = 1; k <= 9; k++) if (dated(k) && canMove(k, d)) m.push(k);
    m.sort(function(a, b){ var da = daysBetween(d, dated(a)), db = daysBetween(d, dated(b)); return Math.abs(da) - Math.abs(db) || db - da; });
    return {add: false, move: m.slice(0, 2)};
  }
  function cvLab(ks){ return ks.length === 1 ? "Day " + ks[0] : ks.length === 2 ? ks[0] + " & " + ks[1] : ks[ks.length - 1] - ks[0] === ks.length - 1 ? ks[0] + "–" + ks[ks.length - 1] : ks.join(", "); }
  function paintCal(){
    var f = facts(), t = f.today, html = "", live = [];
    var lo = f.future ? state.start : (f.first || t), hi = f.finish || t;
    if (f.count === 9){ if (daysBetween(lo, hi) > 41) lo = addDays(hi, -41); if (daysBetween(hi, t) <= 13) hi = t; }   /* a record: its own weeks */
    else if (!f.future){ if (daysBetween(lo, t) > 20) lo = addDays(t, -20); if (t > hi) hi = t; }   /* about 3 weeks back at most */
    if (f.future && daysBetween(t, state.start) <= 6) lo = t;
    var a = addDays(lo, -((dow(lo) - WK0 + 7) % 7)), b = addDays(hi, 6 - ((dow(hi) - WK0 + 7) % 7));
    var from = f.future ? state.start : (f.first || t);
    $("cvRange").textContent = f.finish ? fmt(from) + " – " + fmt(f.finish) : fmt(from);
    var wd = ""; for (var w = 0; w < 7; w++) wd += "<span>" + esc(new Date(2026, 10, 29 + (WK0 + w) % 7).toLocaleDateString(undefined, {weekday: "short"})) + "</span>";
    $("cvWd").innerHTML = wd;
    var pk = cvPick && cvPick.day, cells = [];
    for (var d = a; d <= b; d = addDays(d, 1)){
      var ks = daysOn(d), planK = f.open.filter(function(k){ return f.plan[k] === d; }), isT = d === t;
      var first = d === a || +d.slice(8) === 1, target = pk && !ks.length && canMove(pk, d), o = ks.length ? null : cvOffers(f, d);
      var on = ks.length || planK.length || isT || target || (o && (o.add || o.move.length)), cls = "cv-c", lab = "", say = [fmtLong(d)];
      if (isT) say[0] = "Today, " + say[0];
      if (ks.length){ cls += " cv-p"; lab = cvLab(ks); say.push((ks.length > 1 ? "Days " + ks.join(" and ") : "Day " + ks[0]) + " prayed"); }
      else if (planK.length){ cls += " cv-plan"; lab = "Day " + planK[0]; say.push("Day " + planK[0] + " coming"); }
      else if (target) say.push("Move Day " + pk + " here");
      else if (on) say.push("Nothing marked");
      if (isT) cls += " cv-now";
      if (target) cls += " cv-to";
      var picked = cvPick && cvPick.date === d; if (picked) cls += " cv-pick";
      if (on) live.push(d);
      cells.push('<li><button type="button" class="' + cls + '" data-d="' + d + '" tabindex="-1"' + (on ? "" : " disabled") + ' aria-label="' + esc(say.join(". ")) + '"'
        + (ks.length ? ' aria-pressed="' + !!picked + '"' : "") + '><span class="mo">'
        + (first ? esc(new Date(d + "T12:00:00").toLocaleDateString(undefined, {month: "short"}).toUpperCase()) : "") + '</span><span class="n">' + (+d.slice(8))
        + '</span><span class="lab">' + lab + "</span></button></li>");
    }
    for (var i = 0; i < cells.length; i += 7) html += '<li><ol class="cv-wk">' + cells.slice(i, i + 7).join("") + "</ol></li>";
    $("cvCal").innerHTML = html;
    /* one Tab stop for all the dates (roving tabindex): the picked date, else today, else the first that does something */
    if (!cvFocus || live.indexOf(cvFocus) < 0) cvFocus = cvPick && live.indexOf(cvPick.date) >= 0 ? cvPick.date : live.indexOf(t) >= 0 ? t : live[0];
    var fb = cv.querySelector('[data-d="' + cvFocus + '"]'); if (fb) fb.tabIndex = 0;
    paintPane(f);
    $("cvSumText").textContent = $("tPlanText").textContent;
  }
  function paintPane(f){
    var h = "", t = f.today, undated = [];
    for (var k = 1; k <= 9; k++) if (isDone(k) && !dated(k)) undated.push(k);
    if (cvMsg) h = '<p tabindex="-1" id="cvMsg">' + esc(cvMsg.text) + "</p>" + (cvMsg.undo ? '<p><button type="button" class="tlink" id="cvUndo">Undo</button></p>' : "");
    else if (!cvPick){
      h = '<p class="cv-hint">' + (f.future ? "These are the dates if you begin as planned. Today is " + esc(fmt(t)) + "."
        : f.count === 9 ? "Tap a gold day to change its date."
        : f.count ? "Tap a gold day to change the date you prayed it, or an empty day to mark a prayer you forgot to tap."
        : "Nothing prayed yet. The dashed days show when each day would fall.") + "</p>"
        + (undated.length ? '<p class="cv-hint">' + (undated.length === 1 ? "Day " + undated[0] + " was" : "Days " + undated.join(", ") + " were") + " marked before dates were kept, so the calendar can’t show " + (undated.length === 1 ? "it" : "them") + ".</p>" : "")
        + (f.future ? '<p><button type="button" class="tlink" id="cvStart">Change the start date</button></p>' : "");
    }
    else if (cvPick.day){
      var kk = cvPick.day, ks = daysOn(cvPick.date), b = cvBounds(kk), opts = [];
      if (ks.length > 1) h += '<div class="cv-days" role="group" aria-label="Which day to change">' + ks.map(function(j){ return '<button type="button" data-k="' + j + '" aria-pressed="' + (j === kk) + '">Day ' + j + "</button>"; }).join("") + "</div>";
      h += "<p><b>Day " + kk + " · " + esc(DAYS[kk-1].title) + "</b><br>You marked it " + (dated(kk) === t ? "today" : "on " + esc(fmt(dated(kk)))) + ".</p>";
      for (var d = b.hi; d >= b.lo && opts.length < 4; d = addDays(d, -1)) opts.push(d);
      if (opts.length > 1) h += "<p>When did you pray it?</p>" + '<div class="cv-chips" role="group" aria-label="When did you pray Day ' + kk + '">'
        + opts.reverse().map(function(d){ var cur = dated(kk) === d;
            return '<button type="button" class="cv-chip" data-move="' + d + '" aria-pressed="' + cur + '">' + (cur ? '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-check"/></svg>' : "") + esc(relDay(d)) + "</button>"; }).join("") + "</div>";
      else h += '<p class="cv-hint">It sits between the days before and after it, so its date can’t move.</p>';
      /* prayed two days that date but tapped only one: the next day may join it, if it fits between its neighbours */
      var nx = f.count < 9 && f.next, nb = nx ? cvBounds(nx) : null;
      if (nx && cvPick.date < t && daysBetween(cvPick.date, t) <= 13 && cvPick.date >= nb.lo && cvPick.date <= nb.hi)
        h += '<button type="button" class="cv-act cv-also" data-add="' + nx + '"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-check"/></svg>I also prayed Day ' + nx + " on " + esc(fmtShort(cvPick.date)) + "</button>";
    }
    else {
      var dd = cvPick.date, o = cvOffers(f, dd), pl = f.open.filter(function(k){ return f.plan[k] === dd; });
      if (o.add) h = "<p><b>" + esc(fmt(dd)) + "</b> · nothing marked.</p>" + '<button type="button" class="cv-act" data-add="' + f.next + '"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-check"/></svg>I prayed Day ' + f.next + " on " + esc(fmtShort(dd)) + "</button>";
      else if (o.move.length) h = "<p><b>" + esc(fmt(dd)) + "</b> · nothing marked.</p>" + '<button type="button" class="cv-act" data-mv="' + o.move[0] + '">I prayed Day ' + o.move[0] + " on " + esc(fmtShort(dd)) + "</button>"
        + (o.move[1] ? '<p class="cv-alt"><button type="button" class="tlink" data-mv="' + o.move[1] + '">It was Day ' + o.move[1] + "</button></p>" : "");
      else if (dd === t && !f.future && f.next) h = "<p><b>Today</b> · Day " + f.next + '.</p><p class="cv-hint">Mark it at the end of the prayer, as usual.</p>';
      else if (pl.length) h = "<p><b>" + esc(fmt(dd)) + "</b> · Day " + pl[0] + ' coming.</p><p class="cv-hint">If you pause, the later dates move with you.</p>';
      else h = "<p><b>" + esc(fmt(dd)) + "</b> · nothing marked.</p>";
    }
    $("cvPane").innerHTML = h;
    /* the sheet fits what it shows (no empty room below). On phones it sits on the bottom edge, so while open it only
       grows: a shorter detail keeps the height already reached, so the dates move only when a taller detail appears (the computer dialog
       hangs from the top, so it simply fits) */
    var room = $("cvPane").parentNode; room.style.minHeight = "";
    if (!matchMedia("(min-width:601px)").matches){ cvRoomH = Math.max(cvRoomH, room.offsetHeight); room.style.minHeight = cvRoomH + "px"; }
  }
  function cvSay(s){ var l = $("cvLive"); l.textContent = ""; setTimeout(function(){ l.textContent = s; }, 40); }
  function cvFlash(){ [$("cvSum"), $("tPlan")].forEach(function(el){ el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); setTimeout(function(){ el.classList.remove("flash"); }, 1600); }); }
  /* after a change: the start follows the earliest date (unless older undated days exist), the page and the 9 days update */
  function cvApply(prevFinish, text, undo){
    var und = false, e = null;
    for (var k = 1; k <= 9; k++){ if (isDone(k) && !dated(k)) und = true; else if (dated(k) && (!e || dated(k) < e)) e = dated(k); }
    if (e && (!und || !state.start || e < state.start)) state.start = e;
    save(state); sel = suggested(); cvPick = null;
    var f = facts();
    cvMsg = {text: text + (f.count === 9 ? " All 9 days prayed. Thanks be to God." : f.finish !== prevFinish ? " Your novena ends " + fmt(f.finish) + "." : ""), undo: undo};
    render(); if (f.finish !== prevFinish) cvFlash(); cvSay(cvMsg.text);
    var u = $("cvUndo"); if (u) u.focus();
  }
  function snapshot(){ return {done: state.done.slice(), on: JSON.parse(JSON.stringify(state.on)), start: state.start, invite: INVITE}; }
  function restore(s){ state.done = s.done; state.on = s.on; state.start = s.start; if (s.invite && !state.done.length) INVITE = s.invite; }   /* Undo brings back the invitation note too */
  function cvMove(k, d){
    if (dated(k) === d) return;
    var was = snapshot(), prev = dated(k), pf = facts().finish; state.on[k] = d;
    cvApply(pf, "Day " + k + " moved to " + fmt(d) + ".", function(){ restore(was); return "Day " + k + " is back on " + fmt(prev) + "."; });
  }
  function cvAdd(k, d){
    var was = snapshot(), pf = facts().finish; state.done.push(k); state.on[k] = d; tally();
    cvApply(pf, "Day " + k + " marked as prayed on " + fmt(d) + ".", function(){ restore(was); return "Day " + k + " is unmarked again."; });
  }
  function cvFocusCell(d){ cvFocus = d; var c = cv.querySelector('[data-d="' + d + '"]');
    if (c){ [].forEach.call(cv.querySelectorAll(".cv-c"), function(x){ x.tabIndex = -1; }); c.tabIndex = 0; c.focus(); } }
  $("cvCal").addEventListener("click", function(e){
    var b = e.target.closest(".cv-c"); if (!b || b.disabled) return;
    var d = b.getAttribute("data-d"), ks = daysOn(d); cvMsg = null; cvFocus = d;
    if (ks.length) cvPick = {date: d, day: ks[0]};
    else if (cvPick && cvPick.day && canMove(cvPick.day, d)){ cvMove(cvPick.day, d); return; }
    else cvPick = {date: d, day: null};
    paintCal(); cvFocusCell(d);
  });
  /* arrow keys: a day left or right, a week up or down, skipping dates with nothing to do; Home and End */
  $("cvCal").addEventListener("keydown", function(e){
    var b = e.target.closest(".cv-c"); if (!b) return;
    var all = [].slice.call(cv.querySelectorAll(".cv-c")), i = all.indexOf(b), j = -1, step = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7}[e.key];
    if (step){ for (var x = i + step; x >= 0 && x < all.length; x += step) if (!all[x].disabled){ j = x; break; } }
    else if (e.key === "Home" || e.key === "End"){ var lv = all.filter(function(c){ return !c.disabled; }); j = all.indexOf(e.key === "Home" ? lv[0] : lv[lv.length - 1]); }
    else return;
    e.preventDefault(); if (j >= 0) cvFocusCell(all[j].getAttribute("data-d"));
  });
  $("cvPane").addEventListener("click", function(e){
    var b = e.target.closest("button"); if (!b) return;
    if (b.id === "cvUndo"){ var back = cvMsg.undo(); save(state); sel = suggested(); cvMsg = {text: back}; render(); cvFlash(); cvSay(back); var m = $("cvMsg"); if (m) m.focus(); return; }
    if (b.id === "cvStart"){ closeCal(function(){ picking = true; render(); try{ $("startDate").focus(); }catch(e){} }); return; }
    if (b.getAttribute("data-add")){ cvAdd(+b.getAttribute("data-add"), cvPick.date); return; }
    if (b.getAttribute("data-mv")){ cvMove(+b.getAttribute("data-mv"), cvPick.date); return; }
    if (b.getAttribute("data-k")){ cvPick.day = +b.getAttribute("data-k"); paintCal(); var n = $("cvPane").querySelector('[data-k="' + cvPick.day + '"]'); if (n) n.focus(); return; }
    if (b.getAttribute("data-move")) cvMove(cvPick.day, b.getAttribute("data-move"));
  });
  function openCal(){
    if (!cv.showModal) return;
    cvPick = null; cvMsg = null; cvFocus = null;
    cvRoomH = 0; cv.showModal(); paintCal(); cv.scrollTop = 0; try{ $("cvHead").focus({preventScroll: true}); }catch(e){}
  }
  /* a soft exit like the closing screen's; then focus goes back to the plan line (or wherever "then" sends it) */
  function closeCal(then){
    function done(){ cv.classList.remove("leaving"); if (cv.open) cv.close(); if (typeof then === "function") then(); else ($("tPlan").hidden ? $("beginBtn") : $("tPlan")).focus(); }
    if (!cv.open || cv.classList.contains("leaving")) return;
    if (reduce) done(); else { cv.classList.add("leaving"); setTimeout(done, 220); }
  }
  if (cv.showModal) $("tPlan").addEventListener("click", openCal);
  else { cv.hidden = true; $("tPlan").disabled = true; $("tPlan").classList.add("still"); $("tPlan").removeAttribute("aria-haspopup"); }   /* old browsers: the plain line, as before */
  cv.addEventListener("cancel", function(e){ e.preventDefault(); closeCal(); });
  cv.addEventListener("click", function(e){ if (e.target === cv){ var r = cv.getBoundingClientRect();   /* a tap on the backdrop */
    if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) closeCal(); } });
  $("cvX").addEventListener("click", function(){ closeCal(); }); $("cvDone").addEventListener("click", function(){ closeCal(); });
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
    if (!(f.gap >= 8 && sel === f.next)){ var now = isDone(sel) && state.on[sel] === f.today; choose(f.next); if (now) goPrayer(true); else focusDay(); return; }   /* "Pray Day N now" goes to the prayer */
    if (!armR){ armR = setTimeout(function(){ armR = null; render(); }, 3500); render(); toast("Tap again to start from Day 1.", 3500); return; }
    clearTimeout(armR); armR = null;
    state.done = []; state.on = {}; state.start = null; state.ts = state.tf = false; state.tn = []; rmNewRound(false); save(state); sel = 1; render(); focusDay(); toast("Starting again from Day 1. Your intention is kept.");
  });
  /* two taps on the same button: the first arms it, the second clears (a tap on the other button arms that one instead) */
  function clearAll(r){
    if (!armT || armBtn !== r){ clearTimeout(armT); armBtn = r; render(); r.textContent = "Tap again to clear"; toast("Tap again to clear your progress.", 3500); armT = setTimeout(function(){ armT = null; armBtn = null; render(); }, 3500); return; }
    clearTimeout(armT); armT = null; armBtn = null;
    /* a finished round is kept as the date it ended, so the library can still show it was prayed ("prayed") */
    var f = facts(); if (f.count === 9){ state.prayed = (Array.isArray(state.prayed) ? state.prayed : []).concat([f.last || ""]); }   /* "": older progress kept no dates */
    state.done = []; state.on = {}; state.start = null; state.ts = state.tf = false; state.tn = []; rmNewRound(f.count === 9); save(state); sel = 1; render(); toast(f.count === 9 ? "A new round begins at Day 1. Your intention is kept." : "Progress cleared. Your intention is kept.");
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

  /* keep the screen on, on phones and tablets that allow it. Asked once, when the first prayer is on screen; the answer
     covers every novena on this device ("novenas-awake": "yes", "no", or "asked" when the question was passed by, which
     earns one more on a later visit) and can be changed in the text size panel. An iPhone allows it only after a tap on this
     visit, so a saved "yes" is tried again at each tap. After 10 minutes with no touch the phone locks as usual, so a page
     left open doesn't keep it lit all night. Home-screen apps on iPhones older than iOS 18.4 ignore it (WebKit bug 254545) */
  (function(){
    var WAKEKEY = "novenas-awake", IDLE = 600000, ask = $("wkAsk"), set = $("wkSet"), ios = /CPU (?:iPhone )?OS (\d+)_(\d+)/.exec(navigator.userAgent);
    var allowed = "wakeLock" in navigator && !!window.matchMedia && matchMedia("(hover:none) and (pointer:coarse)").matches;
    try{ if (document.featurePolicy) allowed = allowed && document.featurePolicy.allowsFeature("screen-wake-lock"); }catch(e){}
    if (!allowed || (navigator.standalone && ios && (+ios[1] < 18 || (+ios[1] === 18 && +ios[2] < 4)))) return;
    var answer = null, lock = null, busy = false, touched = Date.now(), over = false, before = null, shown = 0;
    function read(){ try{ answer = localStorage.getItem(WAKEKEY) || answer; }catch(e){} return answer; }
    function keep(v){ answer = v; try{ localStorage.setItem(WAKEKEY, v); }catch(e){} paint(); }
    function paint(){ set.setAttribute("aria-checked", String(read() === "yes")); }
    function on(told){
      if (answer !== "yes" || lock || busy || document.hidden) return;
      busy = true;
      navigator.wakeLock.request("screen").then(function(l){
        busy = false; lock = l; l.addEventListener("release", function(){ if (lock === l) lock = null; });
        if (answer !== "yes") off();   /* switched off while it was being asked for */
      }, function(){ busy = false; if (told) toast("Saved, but your phone isn\u2019t allowing it right now. Battery saver can cause that.", 5000); });
    }
    function off(){ if (lock){ lock.release(); lock = null; } }
    function active(){ touched = Date.now(); }
    function choose(yes){
      keep(yes ? "yes" : "no"); active(); hide();
      if (yes) on(true); else off();
    }
    function hide(){ over = true; ask.hidden = true; }
    [["wkYes", true], ["wkNo", false]].forEach(function(b){ $(b[0]).addEventListener("click", function(){
      toast(b[1] ? "Saved. Your screen will stay on." : "Okay. You can turn it on in settings, at the top.", 4500);
      choose(b[1]); try{ $("prayHead").focus({preventScroll: true}); }catch(e){}
    }); });
    set.addEventListener("click", function(e){ e.stopPropagation(); choose(read() !== "yes"); });
    /* the question comes and goes with the first prayer. Reading past it counts as passing it by; a quick skim doesn't */
    function look(){
      if (over) return;
      var first = $("step-1").getBoundingClientRect(), past = first.bottom <= innerHeight * .3;
      if (ask.hidden){
        before = read(); if (!canStore || before === "yes" || before === "no") over = true;
        else if (!past && first.top < innerHeight * .6){ ask.hidden = false; shown = Date.now(); }
      } else if (past || first.top > innerHeight * .9){
        ask.hidden = true;
        if (past && Date.now() - shown > 2500){ over = true; if (read() === before) keep(before === "asked" ? "no" : "asked"); }   /* not if answered in another tab */
      }
    }
    ["touchend", "click", "keydown"].forEach(function(t){ document.addEventListener(t, function(){ active(); on(); }, {passive: true}); });
    window.addEventListener("scroll", function(){ active(); look(); }, {passive: true});
    document.addEventListener("visibilitychange", function(){ if (!document.hidden){ paint(); if (answer === "yes" || answer === "no") hide(); active(); on(); } });
    setInterval(function(){ if (lock && Date.now() - touched > IDLE) off(); }, 30000);
    set.hidden = false; $("sizer").classList.add("haswake");
    [$("sizeBtn"), $("sizer")].forEach(function(el){ el.setAttribute("aria-label", "Text size, theme and screen"); }); $("sizeBtn").title = "Text size, theme and screen";
    paint(); on(); look();
  })();

  /* a daily reminder in the person's own calendar, until Day 9 (Chav, 2026-12-24). One event that repeats daily, titled
     with the novena (or not, if they untick it: calendars get shared) but no day number, so it stays right after a missed day. Google Calendar opens from a link; Apple, Outlook and others
     get a small file from /remind/ (netlify/functions/remind.mjs). state.rem keeps {t: "20:45", from: first date, until:
     last date, hide: 1 when the name is left out} once they tap Add (the calendar can't tell us whether they saved it). For this round, state.remNo is a
     "Not now" and state.remAsk the day the offer first showed: it rests after 2 days, still in the calendar sheet.
     Hidden in Messenger-type browsers, which can't open a calendar */
  var rm = $("rem"), rmUA = navigator.userAgent, rmOS = /iPhone|iPad|iPod/.test(rmUA) || (/Macintosh/.test(rmUA) && navigator.maxTouchPoints > 1) ? "ios" : /Android/i.test(rmUA) ? "android" : "pc";
  var rmApp = rmOS === "ios" && navigator.standalone === true, rmApple = rmOS === "ios" && !/FxiOS|EdgiOS|OPiOS/.test(rmUA);   /* rmApple: Safari, Chrome and the home-screen app. Google Calendar's iPhone app drops the daily repeat (Chav's phone, 2026-12-25) */
  var rmCan = !!rm.showModal && !!SLUG && !/FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|; wv\)/i.test(rmUA) && (rmOS !== "ios" || rmApp || /Safari\//.test(rmUA));   /* on an iPhone, only a real browser says "Safari/" */
  var rmPick = "same", rmSame = "20:00", rmRe = false, rmFrom = null, rmMark = null, rmLabel = "", rmBusy = false;   /* rmRe: a full new set, in place of an old one; rmMark: when a day was marked on this visit */
  function two(n){ return (n < 10 ? "0" : "") + n; }
  function clockTime(min){ return two(Math.floor(min / 60)) + ":" + two(min % 60); }
  function nowMin(){ var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function fmtTime(t){ try{ return new Date(2000, 0, 1, +t.slice(0, 2), +t.slice(3)).toLocaleTimeString(undefined, {hour: "numeric", minute: "2-digit"}); }catch(e){ return t; } }
  function rmKept(){ var r = state.rem; return r && /^\d\d:\d\d$/.test(r.t) && /^\d{4}-\d\d-\d\d$/.test(r.until) && r.from <= r.until ? r : null; }
  /* the start moved after they added it: the reminders begin on the wrong day, so they need a new set */
  function rmStale(f){ var r = rmKept(); return !!r && !!f.next && (f.future ? r.from !== f.plan[f.next] : r.from > f.plan[f.next] && r.from > addDays(f.today, 1)); }
  function rmShort(f){ var r = rmKept(); return r && f.next && !rmStale(f) && r.until < f.finish ? r : null; }   /* they missed days, so the reminders stop before Day 9 */
  /* the days a reminder at time t would cover: from the next day to pray, or only those past the last reminder; null when none are left */
  function rmDays(t){
    var f = facts(), r = rmRe ? null : rmShort(f); if (!f.next) return null;
    var first = f.plan[f.next]; if (r && r.until >= first) first = addDays(r.until, 1);
    if (first === f.today && t <= clockTime(nowMin())) first = addDays(first, 1);
    var n = daysBetween(first, f.finish) + 1;
    return n > 0 ? {first: first, last: f.finish, n: n, t: t} : null;
  }
  function rmTime(){ return rmPick === "same" ? rmSame : rmPick === "am" ? "07:00" : rmPick === "pm" ? "21:00" : $("rmTime").value || rmSame; }
  /* from render(): the offer, the "Reminder at …" line, the calendar's row and the planned novena's button. True when the offer shows */
  function paintRem(f, prayedToday, catchUp){
    var r = rmKept(), s = rmShort(f), old = rmStale(f), p = rmCan ? rmDays("23:59") : null, on = r && !s && !old && f.next && r.until >= f.today;
    var fresh = !state.remAsk || daysBetween(state.remAsk, f.today) < 2, offer = prayedToday && !catchUp && p && !state.remNo && (r ? s || old : fresh);
    if (offer && !r && !state.remAsk){ state.remAsk = f.today; save(state); }
    $("rmOffer").hidden = !offer;
    if (offer){
      $("rmOfferT").textContent = old ? "Your novena\u2019s dates have changed" : s ? "Your reminders " + (s.until < f.today ? "ended" : "end") + " on " + fmtShort(s.until) : p.n === 1 ? "Want a reminder for Day 9?" : "Want a reminder each day?";
      $("rmOfferS").textContent = old ? "Your reminders were set to begin on " + fmt(r.from) + ". You can add new ones for the days left." : s ? "Day 9 is now " + fmt(f.finish) + ". You can add the last " + (p.n === 1 ? "day" : p.n + " days") + "." : "Your own calendar can remind you until Day\u00a09. No account needed.";
    }
    var over = f.count === 9 && r && r.until > f.today;   /* finished early: only they can remove what is left */
    $("rmLine").hidden = !(over || prayedToday && on); $("rmAgain").hidden = !!over || !rmCan;
    $("rmLineT").textContent = over ? "Your calendar may still have reminders until " + fmtShort(r.until) + ". You can delete them there." : on ? "Reminder at " + fmtTime(r.t) + " until " + fmtShort(r.until) + "." : "";
    $("rmPlan").hidden = !(rmCan && f.future); $("rmPlanT").textContent = on ? "Reminder at " + fmtTime(r.t) + " until " + fmtShort(r.until) : "Add a reminder to my calendar";
    $("rmRow").hidden = !p;
    $("rmRowT").textContent = s && p ? "Add reminders for the last " + (p.n === 1 ? "day" : p.n + " days") : on ? "Reminder at " + fmtTime(r.t) + " until " + fmtShort(r.until) : p && p.n === 1 ? "Add a reminder for Day\u00a09" : "Add a daily reminder to my calendar";
    return !!offer;
  }
  function rmNewRound(finished){ delete state.remNo; delete state.remAsk; if (finished || !rmKept() || state.rem.until <= todayISO()) delete state.rem; }   /* started over: reminders still to come stay known. After Day 9 the page said to delete them */
  function rmTitle(){ return "\ud83d\udd6f\ufe0f " + ($("rmName").checked ? "Pray the " + NV.CAL.title : "Pray my novena"); }   /* the words here and in rmLinks match remind.mjs */
  function rmLinks(p){
    var end = new Date(p.first + "T" + p.t + ":00"), zone = ""; end.setMinutes(end.getMinutes() + 15);
    try{ zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; }catch(e){}
    /* Google Calendar shows bold and italics; the file has the same words as plain text, because Apple Calendar would show the tags */
    var notes = "\ud83d\udcd6 " + (rmApp ? "<b>Open Pray a Novena from your home screen</b> <i>(about 10 minutes)</i>" : "<b>Open today\u2019s prayer</b> <i>(about 10 minutes)</i><br>" + ($("rmName").checked ? SHARE.url : SHARE.url.replace(SLUG + "/", ""))) +   /* the home page lists it under "Continue praying" */
      ($("rmName").checked ? "<br><br>\ud83d\ude4f <i>With the prayers of " + NV.CAL.saints.replace(/&/g, "&amp;") + "</i>" : "") + "<br><br>\ud83e\udd0d <b>Missed a day?</b> Simply pick up where you left off.";
    return {google: "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(rmTitle()) +
        "&dates=" + p.first.replace(/-/g, "") + "T" + p.t.replace(":", "") + "00/" + end.getFullYear() + two(end.getMonth() + 1) + two(end.getDate()) + "T" + two(end.getHours()) + two(end.getMinutes()) + "00" +
        (zone ? "&ctz=" + encodeURIComponent(zone) : "") + (p.n > 1 ? "&recur=" + encodeURIComponent("RRULE:FREQ=DAILY;COUNT=" + p.n) : "") + "&crm=AVAILABLE&details=" + encodeURIComponent(notes),
      file: "/remind/" + SLUG + ".ics?start=" + p.first + "&time=" + p.t + "&days=" + p.n + ($("rmName").checked ? "" : "&name=0") + (rmApp ? "&app=1" : "")};
  }
  function rmLink(a, L, google){
    if (L) a.href = google ? L.google : L.file; else a.removeAttribute("href");
    if (L && google){ a.target = "_blank"; a.rel = "noopener"; } else { a.removeAttribute("target"); a.removeAttribute("rel"); }
  }
  function paintSheet(){
    var t = rmTime(), p = rmDays(t), f = facts(), s = !rmRe && rmShort(f), L = p && rmLinks(p), go = $("rmGo"), alt = $("rmAlt");
    function day(d){ return fmt(d).replace(/ /g, "\u00a0"); }
    var opts = {same: [rmLabel, fmtTime(rmSame)], am: ["Morning", fmtTime("07:00")], pm: ["Night", fmtTime("21:00")], own: ["Another time", rmPick === "own" ? fmtTime(t) : "Choose"]};
    [].forEach.call($("rmTimes").children, function(l){ var i = l.querySelector("input"), o = opts[i.value]; i.checked = i.value === rmPick; l.querySelector("small").textContent = o[0]; l.querySelector("b").textContent = o[1]; });
    $("rmOwn").hidden = rmPick !== "own";
    $("rmSum").textContent = !p ? "That time has passed for today. Choose a later one." : p.n > 1 ? p.n + " reminders at " + fmtTime(t) + ", from " + day(p.first) + " to " + day(p.last) + "." : "1 reminder, " + day(p.first) + " at " + fmtTime(t) + ".";
    $("rmTitle").textContent = rmTitle();
    $("rmRange").textContent = !p || p.n === 1 ? "For Day 9" : p.n === 9 ? "For all 9 days" : s ? "For the last " + p.n + " days" : p.first > f.plan[f.next] ? "For the " + p.n + " days after today" : "For the " + p.n + " days left";
    $("rmHead").textContent = p && p.n === 1 ? "Remind me" : "Remind me each day";
    $("rmGoT").textContent = rmApple ? "Add to calendar" : "Add to Google Calendar";
    alt.textContent = rmApple ? "I use Google Calendar" : rmOS === "ios" ? "I use Apple Calendar" : rmOS === "android" ? "I use another calendar" : "I use Apple or Outlook Calendar";
    rmLink(go, L, !rmApple); rmLink(alt, L, rmApple); alt.parentNode.hidden = !p;
    if (p) go.removeAttribute("aria-disabled"); else go.setAttribute("aria-disabled", "true");
    var all = s && p && s.until >= f.today ? daysBetween(f.plan[f.next], f.finish) + 1 : 0;   /* the first set may never have been saved, or was deleted */
    $("rmAll").hidden = all <= (p ? p.n : 9); $("rmAll").textContent = "My first reminders are gone. Add all " + all + " days";
    /* what to do first stands above the button; the rest is fine print */
    var note = (rmRe ? "If your old reminder is still in your calendar, delete it first, so you don\u2019t get two. " : "") +
      (p && !rmApple ? "Before you save in Google Calendar, check that it " + (p.n > 1 && rmOS !== "pc" ? "repeats daily until " + fmtShort(p.last) + " and " : "") + "has a notification." : "");
    $("rmNote").textContent = note; $("rmNote").hidden = !note;
    $("rmFine").textContent = (p && rmApple ? "In Google Calendar\u2019s app, you\u2019d set the " + (p.n > 1 ? "daily repeat and " : "") + "notification yourself. " : "") + "Your intention is never included.";
  }
  function rmMarked(){ return rmMark && rmMark.d === todayISO(); }
  function openRem(from, again){
    var f = facts(); rmRe = !!again || rmStale(f); rmFrom = from; rmPick = "same";
    /* a quarter hour: the one nearest to when they prayed, or the next one when today is still to pray */
    rmLabel = rmKept() ? "Same as before" : rmMarked() ? "Same as today" : "Around now";
    rmSame = rmKept() ? state.rem.t : f.next && f.plan[f.next] === f.today ? clockTime(Math.min(1439, (Math.floor(nowMin() / 15) + 1) * 15)) : clockTime(Math.min(1425, Math.round((rmMarked() ? rmMark.m : nowMin()) / 15) * 15));
    $("rmTime").value = rmSame; $("rmName").checked = rmKept() ? !state.rem.hide : !NV.CAL.private; paintSheet(); rm.showModal(); rm.scrollTop = 0; try{ $("rmHead").focus({preventScroll: true}); }catch(e){}
  }
  function closeRem(){
    function done(){
      rm.classList.remove("leaving"); if (rm.open) rm.close(); rmRe = false;
      var b = [rmFrom, $("rmAgain"), $("tPlan"), $("beginBtn")].filter(function(x){ return x && x.offsetParent; })[0]; if (b) b.focus({preventScroll: true});
    }
    if (!rm.open || rm.classList.contains("leaving")) return;
    if (reduce) done(); else { rm.classList.add("leaving"); setTimeout(done, 220); }
  }
  $("rmTimes").innerHTML = ["same", "am", "pm", "own"].map(function(v){ return '<label><input type="radio" name="rmt" value="' + v + '"><small></small><b></b></label>'; }).join("");
  $("rmTimes").addEventListener("change", function(e){ rmPick = e.target.value; paintSheet(); });
  $("rmTime").addEventListener("input", paintSheet);
  $("rmName").addEventListener("change", paintSheet);
  /* the link itself opens the calendar; the page only remembers what was asked for. The sheet closes a beat later, so
     nothing interrupts the phone opening its own calendar screen */
  [$("rmGo"), $("rmAlt")].forEach(function(a){ a.addEventListener("click", function(e){
    if (rmBusy) return e.preventDefault();   /* a second tap */
    var p = rmDays(rmTime()); paintSheet();   /* the clock may have moved on since it opened */
    if (!p) return e.preventDefault();
    if (navigator.onLine === false){ e.preventDefault(); $("rmSum").textContent = "You\u2019re offline. Please try again when you have signal."; return; }
    var from = !rmRe && rmShort(facts()) ? state.rem.from : p.first;   /* adding the last days keeps the first set's start */
    rmBusy = true; state.rem = {t: p.t, from: from, until: p.last}; if (!$("rmName").checked) state.rem.hide = 1; delete state.remNo; save(state);
    var file = /^\/remind\//.test(a.getAttribute("href")) && rmOS !== "ios";
    setTimeout(function(){ rmBusy = false; render(); closeRem(); if (file) toast("Now open the downloaded file to add it to your calendar.", 7000); }, 600);
  }); });
  $("rmAll").addEventListener("click", function(){ rmRe = true; paintSheet(); $("rmHead").focus({preventScroll: true}); });
  $("rmX").addEventListener("click", closeRem);
  rm.addEventListener("cancel", function(e){ e.preventDefault(); closeRem(); });
  rm.addEventListener("click", function(e){ if (e.target !== rm) return; var r = rm.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) closeRem(); });
  $("rmOpen").addEventListener("click", function(){ openRem(this); });
  $("rmPlan").addEventListener("click", function(){ openRem(this, !!rmKept()); });
  $("rmAgain").addEventListener("click", function(){ openRem(this, true); });
  $("rmLater").addEventListener("click", function(){ state.remNo = true; save(state); render(); toast("You can still add it: tap the calendar line at the top of the page.", 3600); $("markBtn").focus({preventScroll: true}); });
  $("rmRow").addEventListener("click", function(){ var again = !!rmKept() && !rmShort(facts()); closeCal(function(){ openRem($("tPlan"), again); }); });

  function prayerOver(){ return $("markBtn").getBoundingClientRect().top < innerHeight * .6; }   /* "Mark Day N" is well in view, so the last prayer is read, on a tall tablet too */

  /* phones: a quieter screen while praying. Reading down through the prayer slides the bars away (.quiet); a scroll up of
     a thumb's nudge, the end of the prayer, or focus in a bar (keyboard, screen reader) brings them back */
  (function(){
    var phone = matchMedia("(max-width:600px)"), bars = [document.querySelector(".bar"), document.querySelector(".days")];
    var parts = [].slice.call(document.querySelectorAll(".steps > .step")), line = $("where"), marks = line.querySelectorAll("i");
    var last = 0, turn = 0, tick = false, at = -1;
    function quiet(on){ root.classList.toggle("quiet", on); }
    function look(){
      tick = false;
      var y = Math.max(0, Math.min(window.scrollY, root.scrollHeight - innerHeight));   /* no bounce past the ends (iPhone) */
      if ((y > last) !== (last > turn)) turn = last;   /* where this run up or down began */
      last = y;
      if (!phone.matches || parts[0].getBoundingClientRect().top > 60 || prayerOver()) return quiet(false);
      var f = document.activeElement, held = $("sizer").classList.contains("open") || bars.some(function(b){ return b.contains(f); }) && f.matches(":focus-visible");   /* in use */
      if (y - turn > 12 && !held) quiet(true); else if (turn - y > 24) quiet(false);
      var k = 0; parts.forEach(function(p, i){ if (p.getBoundingClientRect().top < innerHeight * .4) k = i; });
      if (k === at) return;
      at = k;
      var name = parts[k].querySelector(".label").lastChild.textContent;
      line.firstChild.innerHTML = "<b>" + (k + 1) + " of 5</b> \u00b7 "; line.firstChild.appendChild(document.createTextNode(name));
      [].forEach.call(marks, function(m, i){ m.className = i <= k ? "on" : ""; });
    }
    window.addEventListener("scroll", function(){ if (!tick){ tick = true; requestAnimationFrame(look); } }, {passive: true});
    window.addEventListener("resize", look);
    bars.forEach(function(b){ b.addEventListener("focusin", function(){ quiet(false); }); });
    last = turn = Math.max(0, window.scrollY);
  })();

  /* the section bar (phones and tablets): out of the way while someone prays, marks the section on screen, and slides its
     current name into view */
  (function(){
    var nav = $("secnav"), row = nav.querySelector("ul"), ink = document.createElement("li"), prayer = $("prayer"), phone = matchMedia("(max-width:600px)");
    var items = [].slice.call(nav.querySelectorAll("a")).map(function(a){ return {a: a, el: $(a.getAttribute("href").slice(1))}; });
    var cur = null, last = Math.max(0, scrollY), turn = last, tick = false, hold = 0;
    ink.className = "ink"; ink.setAttribute("aria-hidden", "true"); row.appendChild(ink);
    function shown(){ return nav.offsetHeight > 0; }
    function keyed(el){ try{ return el.querySelector(":focus-visible"); }catch(e){ return null; } }   /* iPhones before iOS 15.4 don't know :focus-visible */
    function place(){
      ink.classList.toggle("on", !!cur); if (!cur) return;
      var pad = parseFloat(getComputedStyle(cur.a).paddingLeft);
      ink.style.setProperty("--x", cur.a.parentNode.offsetLeft + pad + "px"); ink.style.setProperty("--w", cur.a.offsetWidth - 2 * pad + "px");
    }
    function keep(slide){ row.scrollTo({left: cur ? cur.a.parentNode.offsetLeft - (row.clientWidth - cur.a.offsetWidth) / 2 : 0, behavior: slide && !reduce ? "smooth" : "auto"}); }
    function mark(t, slide){
      if (t === cur) return;
      if (cur) cur.a.removeAttribute("aria-current"); else ink.classList.remove("glide");
      cur = t; if (t) t.a.setAttribute("aria-current", "true");
      place(); ink.getBoundingClientRect(); ink.classList.add("glide"); keep(slide);
    }
    function find(){
      var t = null; items.forEach(function(i){ if (i.el.getBoundingClientRect().top <= Math.max(innerHeight * .3, 170)) t = i; });
      return t;
    }
    function look(){
      tick = false; if (!shown()) return;
      var y = Math.max(0, Math.min(scrollY, root.scrollHeight - innerHeight)), past = prayerOver();
      if ((y > last) !== (last > turn)) turn = last;
      last = y;
      if (hold){ clearTimeout(hold); hold = setTimeout(free, 140); return; }   /* a tapped jump is still moving */
      root.classList.toggle("praying", !past && !keyed(nav) && prayer.getBoundingClientRect().top <= parseFloat(getComputedStyle(nav).top) + nav.offsetHeight + 1);
      var held = $("sizer").classList.contains("open") || !!keyed(document.querySelector(".bar"));
      if (!phone.matches || !past) root.classList.remove("low");
      else if (y - turn > 12 && !held) root.classList.add("low"); else if (turn - y > 24) root.classList.remove("low");
      mark(find(), true);
    }
    function free(){ clearTimeout(hold); hold = 0; last = turn = Math.max(0, scrollY); look(); }
    nav.addEventListener("click", function(e){
      var a = e.target.closest("a"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      var t = items.filter(function(i){ return i.a === a; })[0], first = t === items[0], near = Math.abs(t.el.getBoundingClientRect().top) < innerHeight * 1.5;
      root.classList.remove("low"); mark(t, true);
      if (first) goPrayer(near);
      else { t.el.scrollIntoView({behavior: near && !reduce ? "smooth" : "auto"}); t.el.focus({preventScroll: true}); }
      clearTimeout(hold); hold = setTimeout(free, 200);
    });
    window.addEventListener("scroll", function(){ if (!tick){ tick = true; requestAnimationFrame(look); } }, {passive: true});
    document.querySelector(".bar").addEventListener("focusin", function(){ root.classList.remove("low"); });
    function refit(){ if (!shown()) return; ink.classList.remove("glide"); place(); keep(false); look(); }
    window.addEventListener("resize", refit);
    if ("ResizeObserver" in window) new ResizeObserver(refit).observe(row);
    if (document.fonts) document.fonts.ready.then(refit);
    look();
  })();

  /* desktop sidebar: mark the part of the prayer on screen (the last one whose top has passed under the bar) */
  var tocLinks = [].slice.call(document.querySelectorAll(".toc a")).map(function(a){
    var el = document.getElementById(a.getAttribute("href").slice(1)); if (el && el.tagName === "H2") el = el.parentNode; return {a: a, el: el}; });
  var tocTick = false;
  function paintToc(){
    tocTick = false; var cur = null;
    if (getComputedStyle(document.querySelector(".toc")).display === "none") return;
    tocLinks.forEach(function(t){ if (t.el && t.el.getBoundingClientRect().top <= 140) cur = t; });
    if (cur && cur.el.getBoundingClientRect().bottom < 100) cur = null;   /* past the last one listed (the print section) */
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
