/* The painting viewer (dialog.viewer, markup from viewer_dialog() in tools/build.py): the whole picture, and a closer
   look at it (Chav, Dec 12 2026). Used by the day pictures on novena pages and the paintings on About.
   - Pinch, or double-tap (double-click), to zoom in on that spot; drag to look around; double-tap again to see it whole.
   - The + and − buttons zoom in small steps (1.5x each: 1.5, 2.25, 3x; the pictures are about 900px, so 3x is as far as they stay clear) for anyone who can't pinch (computers, keyboards,
     screen readers), like a map; ctrl + wheel and a trackpad pinch zoom too; arrow keys move around a zoomed
     picture, + and - step, 0 resets.
   - Only the picture takes these gestures (touch-action), so the rest of the site keeps the phone's own pinch-zoom.
   - A small "Pinch or double-tap to zoom" hint shows when the viewer opens, fades after a few seconds, and rests
     for good once this device has zoomed once (novenas-zoomed). Every opening starts at the whole picture. */
(function(){
  var MAX = 3, STEP = 1.5, TAP = 2.25, KEY = "novenas-zoomed";
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  function seen(){ try{ return localStorage.getItem(KEY) === "1"; }catch(e){ return true; } }

  [].forEach.call(document.querySelectorAll("dialog.viewer"), function(dlg){
    var stage = dlg.querySelector(".vstage"), img = stage && stage.querySelector("img"),
        zin = dlg.querySelector(".vin"), zout = dlg.querySelector(".vout"), hint = dlg.querySelector(".vhint");
    if (!img) return;
    var s = 1, tx = 0, ty = 0, pts = {}, g = null, tap = null, lastType = "", hintT = null;
    if (hint) hint.textContent = coarse ? "Pinch or double-tap to zoom" : "Double-click or use + to zoom";

    function clamp(){
      var mx = Math.max(0, (s * img.offsetWidth - stage.clientWidth) / 2),
          my = Math.max(0, (s * img.offsetHeight - stage.clientHeight) / 2);
      tx = Math.min(mx, Math.max(-mx, tx)); ty = Math.min(my, Math.max(-my, ty));
    }
    function paint(anim){
      img.style.transition = anim && !still ? "transform .25s ease" : "none";
      img.style.transform = s > 1 ? "translate(" + tx + "px," + ty + "px) scale(" + s + ")" : "";
      stage.classList.toggle("zoomed", s > 1);
      if (zin){
        var f = document.activeElement;
        zin.disabled = s >= MAX; zout.disabled = s <= 1;
        if (f === zin && zin.disabled) zout.focus();   /* never leave focus on a button that just switched off */
        if (f === zout && zout.disabled) zin.focus();
      }
    }
    function hideHint(){ if (hint){ hint.classList.remove("on"); clearTimeout(hintT); } }
    /* zoom to ns, keeping the point (px, py) on screen where it is */
    function zoomAt(ns, px, py, anim){
      ns = Math.min(MAX, Math.max(1, ns));
      var r = stage.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var qx = (px - cx - tx) / s, qy = (py - cy - ty) / s;
      s = ns < 1.02 ? 1 : ns;
      tx = px - cx - qx * s; ty = py - cy - qy * s;
      if (s === 1) tx = ty = 0;
      clamp(); paint(anim);
      if (s > 1){ hideHint(); try{ localStorage.setItem(KEY, "1"); }catch(e){} }
    }
    function centre(){ var r = stage.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
    function toggle(px, py){ if (s > 1) zoomAt(1, px, py, true); else zoomAt(TAP, px, py, true); }
    /* the buttons and keys walk one ladder, so in and out stop at the same sizes, even after a pinch */
    var LADDER = [1, 1.5, 2.25, MAX];
    function step(k){
      var c = centre(), to = k > 1 ? LADDER.filter(function(v){ return v > s + 0.01; })[0] : LADDER.filter(function(v){ return v < s - 0.01; }).pop();
      zoomAt(to === undefined ? s : to, c[0], c[1], true);
    }
    function reset(){ s = 1; tx = ty = 0; pts = {}; g = null; tap = null; stage.classList.remove("dragging"); paint(false); }
    function two(){ var k = Object.keys(pts); return [pts[k[0]], pts[k[1]]]; }
    function gap(a){ return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; }
    function mid(a){ return {x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2}; }
    function startPan(x, y){ g = {pan: true, x: x, y: y, tx: tx, ty: ty}; stage.classList.add("dragging"); }

    stage.addEventListener("pointerdown", function(e){
      if (e.target.closest(".vzoom")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      lastType = e.pointerType;
      pts[e.pointerId] = {x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY};
      var n = Object.keys(pts).length;
      if (n === 2){ var a = two(), m = mid(a); g = {pinch: true, d: gap(a), s: s, mx: m.x, my: m.y}; stage.classList.remove("dragging"); }
      else if (n === 1 && s > 1){ startPan(e.clientX, e.clientY); }
      if (n <= 2 && (s > 1 || n === 2)){ try{ stage.setPointerCapture(e.pointerId); }catch(err){} }
      if (e.pointerType === "mouse" && s > 1) e.preventDefault();
    });
    stage.addEventListener("pointermove", function(e){
      var p = pts[e.pointerId]; if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      if (g && g.pinch && Object.keys(pts).length >= 2){
        var a = two(), m = mid(a);
        zoomAt(g.s * gap(a) / g.d, m.x, m.y, false);
        tx += m.x - g.mx; ty += m.y - g.my; g.mx = m.x; g.my = m.y;
        clamp(); paint(false);
      } else if (g && g.pan){
        tx = g.tx + (e.clientX - g.x); ty = g.ty + (e.clientY - g.y);
        clamp(); paint(false);
      }
    });
    function lift(e){
      var p = pts[e.pointerId]; if (!p) return;
      delete pts[e.pointerId];
      var left = Object.keys(pts), moved = Math.hypot(p.x - p.x0, p.y - p.y0) > 10;
      if (g && g.pinch){
        g = null;
        if (left.length === 1 && s > 1){ var q = pts[left[0]]; startPan(q.x, q.y); }
        tap = null; return;
      }
      if (!left.length){ g = null; stage.classList.remove("dragging"); }
      /* double-tap: two quick taps close together (touch and pen; a mouse uses dblclick below) */
      if (e.type === "pointerup" && e.pointerType !== "mouse" && !moved){
        var now = Date.now();
        if (tap && now - tap.t < 320 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 32){ tap = null; toggle(e.clientX, e.clientY); }
        else tap = {t: now, x: e.clientX, y: e.clientY};
      }
    }
    stage.addEventListener("pointerup", lift);
    stage.addEventListener("pointercancel", lift);
    stage.addEventListener("dblclick", function(e){ if (lastType === "mouse") toggle(e.clientX, e.clientY); });
    stage.addEventListener("wheel", function(e){
      if (!e.ctrlKey) return;   /* ctrl + wheel, or a trackpad pinch; a plain wheel still scrolls the caption */
      e.preventDefault();
      zoomAt(s * Math.exp(-e.deltaY / 120), e.clientX, e.clientY, false);
    }, {passive: false});
    img.addEventListener("dragstart", function(e){ e.preventDefault(); });
    if (zin){ zin.addEventListener("click", function(){ step(STEP); }); zout.addEventListener("click", function(){ step(1 / STEP); }); }
    dlg.addEventListener("keydown", function(e){
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      var c = centre(), k = e.key, d = 48;
      if (k === "+" || k === "="){ step(STEP); }
      else if (k === "-" || k === "_"){ step(1 / STEP); }
      else if (k === "0"){ zoomAt(1, c[0], c[1], true); }
      else if (s > 1 && /^Arrow/.test(k)){
        if (k === "ArrowLeft") tx += d; else if (k === "ArrowRight") tx -= d; else if (k === "ArrowUp") ty += d; else ty -= d;
        clamp(); paint(true);
      } else return;
      e.preventDefault();
    });
    window.addEventListener("resize", function(){ if (s > 1){ clamp(); paint(false); } });

    /* each opening starts whole; the hint shows until this device has zoomed once */
    new MutationObserver(function(){
      reset(); hideHint();
      if (dlg.open && hint && !seen()){
        hint.classList.add("on");
        hintT = setTimeout(hideHint, 3500);
      }
    }).observe(dlg, {attributes: true, attributeFilter: ["open"]});
  });
})();
