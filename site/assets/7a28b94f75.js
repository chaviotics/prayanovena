(function(){
  var root = document.documentElement, MODEKEY = "novenas-mode", SCALEKEY = "novenas-scale";
  var mem = {};
  function get(k){ try{ return localStorage.getItem(k); }catch(e){ return mem[k] || null; } }
  function set(k, v){ mem[k] = v; try{ localStorage.setItem(k, v); }catch(e){} }
  function isDark(){ try{ return getComputedStyle(root).colorScheme.indexOf("dark") >= 0; }catch(e){ return false; } }
  /* text size, shared with every page */
  var SCALES = [1, 1.15, 1.35, 1.5], steps = [].slice.call(document.querySelectorAll("#sizer .sz-step")), dots = [].slice.call(document.querySelectorAll("#sizer .sz-dots i")),
      sizer = document.getElementById("sizer"), sizeBtn = document.getElementById("sizeBtn");
  function level(){ var i = SCALES.indexOf(parseFloat(get(SCALEKEY))); return i < 0 ? 0 : i; }
  function paintScale(){
    var i = level();
    root.style.setProperty("--scale", SCALES[i]);
    steps.forEach(function(b){ var j = i + +b.getAttribute("data-step"); b.setAttribute("aria-disabled", String(j < 0 || j >= SCALES.length)); });
    dots.forEach(function(d, k){ d.className = k <= i ? "on" : ""; });
    document.getElementById("szSize").setAttribute("aria-label", "Text size, " + (i + 1) + " of " + SCALES.length);
  }
  function closeSizer(){ sizer.classList.remove("open"); sizeBtn.setAttribute("aria-expanded", "false"); }
  sizeBtn.addEventListener("click", function(e){ e.stopPropagation(); sizeBtn.setAttribute("aria-expanded", String(sizer.classList.toggle("open"))); });
  steps.forEach(function(b){ b.addEventListener("click", function(e){
    e.stopPropagation(); var i = level() + +b.getAttribute("data-step"); if (i < 0 || i >= SCALES.length) return;
    set(SCALEKEY, SCALES[i]); paintScale(); document.getElementById("szSay").textContent = "Text size " + (i + 1) + " of " + SCALES.length;
  }); });
  document.addEventListener("click", closeSizer);
  document.addEventListener("focusin", function(e){ if (e.target !== sizeBtn && !sizer.contains(e.target)) closeSizer(); });
  document.addEventListener("keydown", function(e){ if (e.key === "Escape" && sizer.classList.contains("open")){ closeSizer(); sizeBtn.focus(); } });
  paintScale();
  /* light or dark, shared with every page */
  function paint(){
    var m = get(MODEKEY); if (m) root.setAttribute("data-mode", m); else root.removeAttribute("data-mode");
    var d = isDark();
    [].forEach.call(document.querySelectorAll(".sz-mode"), function(b){ b.setAttribute("aria-pressed", String((b.getAttribute("data-mode") === "dark") === d)); });
    [].forEach.call(document.querySelectorAll('meta[name="theme-color"]'), function(m){ m.setAttribute("content", d ? "#0E1524" : "#FFFDF9"); });
  }
  [].forEach.call(document.querySelectorAll(".sz-mode"), function(b){ b.addEventListener("click", function(e){
    e.stopPropagation(); set(MODEKEY, b.getAttribute("data-mode")); paint();
  }); });
  if (window.matchMedia){ var mq = matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", paint); }
  paint();
})();
