/* The painting viewer (dialog.viewer, markup from viewer_dialog() in tools/build.py): a lightbox over the whole screen
   (Chav, Dec 19 2026, option C of A full screen / B large modal / C lightbox), first built Dec 12 2026. Used by the day
   pictures on novena pages and the paintings on About.
   - The picture is sized to all the room it has (up to 1.5x its own pixels, so big screens don't blur it); the words sit
     under it on tall screens and beside it on wide ones (VIEWER_CSS).
   - Double-tap (double-click) zooms until the picture fills the screen with no bands (a wide painting on an upright phone
     fills its height), then drag to look around; double-tap again to see it whole. Pinch zooms too.
   - The + and − buttons walk a ladder (1.5, 2.25, 3, 4x and the fill size, at most 4x or 1.5x the fill size; Chav asked for a bit more than 3x on Dec 19 2026. The pictures are about 900px, so the deepest steps are soft)
     for anyone who can't pinch (computers, keyboards, screen readers); scrolling the mouse wheel up or down zooms in or
     out at the pointer (Chav, Dec 19 2026), as do ctrl + wheel and a trackpad pinch; drag to move around; arrow keys move around, + and - step, 0 resets.
   - One tap on the picture hides the words and buttons (and brings them back). One tap or click on the dark around the
     picture closes it, as does swiping the whole picture down, the X, Esc and the phone's Back button.
   - Only the viewer takes these gestures (touch-action), so the rest of the site keeps the phone's own pinch-zoom.
   - A small "Pinch or double-tap to zoom" hint shows when the viewer opens, fades after a few seconds, and rests
     for good once this device has zoomed once (novenas-zoomed). Every opening starts at the whole picture. */
(function(){
  var STEP_KEY = "novenas-zoomed", TAPMS = 300;
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  function seen(){ try{ return localStorage.getItem(STEP_KEY) === "1"; }catch(e){ return true; } }

  [].forEach.call(document.querySelectorAll("dialog.viewer"), function(dlg){
    var box = dlg.querySelector(".vbox"), stage = dlg.querySelector(".vstage"), img = stage && stage.querySelector("img"),
        zin = dlg.querySelector(".vin"), zout = dlg.querySelector(".vout"), hint = dlg.querySelector(".vhint");
    if (!img || !box) return;
    var s = 1, tx = 0, ty = 0, pts = {}, g = null, multi = false, tap = null, tapT = null, lastType = "", hintT = null,
        MAX = 3, FILL = 2.25, LADDER = [1, 1.5, 2.25, 3];
    if (hint) hint.textContent = coarse ? "Pinch or double-tap to zoom" : "Scroll or double-click to zoom";

    /* size the whole picture to the stage, and work out the zoom that fills the stage (double-tap goes there) */
    function fit(){
      var nw = img.naturalWidth, nh = img.naturalHeight;
      if (!nw || !nh || !dlg.open) return;
      var cs = getComputedStyle(stage), sw = stage.clientWidth, sh = stage.clientHeight,
          k = Math.min((sw - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) / nw,
                       (sh - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / nh, 1.5);
      var w = Math.max(1, Math.round(nw * k)), h = Math.max(1, Math.round(nh * k));
      img.style.width = w + "px"; img.style.height = h + "px";
      var cover = Math.max(sw / w, sh / h);
      FILL = cover > 1.3 ? cover : 2.25;
      MAX = Math.max(4, cover * 1.5);
      LADDER = [1, 1.5, 2.25, 3, 4, cover, MAX].filter(function(v){ return v <= MAX + 0.01; }).sort(function(a, b){ return a - b; })
        .filter(function(v, i, a){ return i === 0 || v - a[i - 1] > 0.2; });
      LADDER[LADDER.length - 1] = MAX;   /* so + always has somewhere to go until the end */
      if (s > MAX) s = MAX;
      clamp(); paint(false);
    }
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
        zin.disabled = s >= MAX - 0.01; zout.disabled = s <= 1;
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
      if (s > 1){ hideHint(); try{ localStorage.setItem(STEP_KEY, "1"); }catch(e){} }
    }
    function centre(){ var r = stage.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
    function toggle(px, py){ if (s > 1) zoomAt(1, px, py, true); else zoomAt(FILL, px, py, true); }
    /* the buttons and keys walk one ladder, so in and out stop at the same sizes, even after a pinch */
    function step(up){
      var c = centre(), to = up ? LADDER.filter(function(v){ return v > s + 0.01; })[0] : LADDER.filter(function(v){ return v < s - 0.01; }).pop();
      zoomAt(to === undefined ? s : to, c[0], c[1], true);
    }
    function onPicture(x, y){ var r = img.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }
    function drag(dy){ dlg.style.setProperty("--d", Math.min(1, Math.abs(dy) / 400)); }
    function reset(){
      s = 1; tx = ty = 0; pts = {}; g = null; multi = false; tap = null; clearTimeout(tapT);
      stage.classList.remove("dragging"); box.classList.remove("bare"); img.style.translate = ""; drag(0); paint(false);
    }
    function two(){ var k = Object.keys(pts); return [pts[k[0]], pts[k[1]]]; }
    function gap(a){ return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; }
    function mid(a){ return {x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2}; }
    function startPan(x, y){ g = {pan: true, x: x, y: y, tx: tx, ty: ty}; stage.classList.add("dragging"); }
    /* one tap: on the picture, hide or show the words; on the dark around it, close (not while zoomed: then it's all picture) */
    function single(x, y){
      if (s === 1 && !onPicture(x, y)){ dlg.close(); return; }
      var w0 = img.offsetWidth;
      box.classList.toggle("bare");
      fit();
      if (s > 1 && img.offsetWidth){ s = Math.min(MAX, Math.max(1, s * w0 / img.offsetWidth)); clamp(); paint(false); }   /* the same view, not a jump */
    }

    stage.addEventListener("pointerdown", function(e){
      if (e.target.closest(".vzoom")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      lastType = e.pointerType; clearTimeout(tapT);   /* a new touch cancels a waiting single tap (a double-tap still counts) */
      pts[e.pointerId] = {x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY};
      var n = Object.keys(pts).length;
      if (n === 2){ multi = true; var a = two(), m = mid(a); g = {pinch: true, d: gap(a), s: s, mx: m.x, my: m.y}; stage.classList.remove("dragging"); img.style.translate = ""; drag(0); }
      else if (n === 1 && s > 1){ startPan(e.clientX, e.clientY); }
      else if (n === 1 && e.pointerType !== "mouse"){ g = {maybe: true}; }   /* a swipe down, or a tap */
      try{ stage.setPointerCapture(e.pointerId); }catch(err){}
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
      } else if (g && g.maybe){
        var dx = e.clientX - p.x0, dy = e.clientY - p.y0;
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.2) g = {swipe: true, y0: p.y0};
      }
      if (g && g.swipe){
        img.style.transition = "none"; img.style.translate = "0 " + (e.clientY - g.y0) + "px"; drag(e.clientY - g.y0);
      }
    });
    function lift(e){
      var p = pts[e.pointerId]; if (!p) return;
      delete pts[e.pointerId];
      var left = Object.keys(pts), moved = Math.hypot(p.x - p.x0, p.y - p.y0) > 10;
      if (g && g.swipe){
        var dy = p.y - g.y0; g = null;
        if (Math.abs(dy) > 90 && e.type === "pointerup"){ dlg.close(); return; }
        img.style.transition = still ? "none" : "translate .2s ease"; img.style.translate = ""; drag(0);
        return;
      }
      if (g && g.pinch){
        g = null;
        if (left.length === 1 && s > 1){ var q = pts[left[0]]; startPan(q.x, q.y); }
        tap = null; return;
      }
      if (!left.length){ g = null; stage.classList.remove("dragging"); }
      if (multi){ if (!left.length) multi = false; tap = null; return; }   /* the last finger of a pinch is not a tap */
      if (e.type !== "pointerup" || moved) return;
      if (e.pointerType === "mouse"){   /* a click on the dark closes; a double-click zooms (below) */
        if (s === 1 && !onPicture(e.clientX, e.clientY)) dlg.close();
        return;
      }
      /* touch and pen: a second quick tap close by is a double-tap; otherwise it's a single tap, a moment later */
      var now = Date.now(), x = e.clientX, y = e.clientY;
      clearTimeout(tapT);
      if (tap && now - tap.t < 320 && Math.hypot(x - tap.x, y - tap.y) < 32){ tap = null; toggle(x, y); }
      else { tap = {t: now, x: x, y: y}; tapT = setTimeout(function(){ tap = null; single(x, y); }, TAPMS); }
    }
    stage.addEventListener("pointerup", lift);
    stage.addEventListener("pointercancel", lift);
    stage.addEventListener("dblclick", function(e){ if (lastType === "mouse") toggle(e.clientX, e.clientY); });
    stage.addEventListener("wheel", function(e){
      e.preventDefault();
      var dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);   /* lines or pages (Firefox) to pixels */
      /* ctrl + wheel and a trackpad pinch send small steps, so they move faster; one mouse-wheel notch (~100px) is about 1.3x */
      zoomAt(s * Math.exp(-dy / (e.ctrlKey ? 120 : 380)), e.clientX, e.clientY, false);
    }, {passive: false});
    img.addEventListener("dragstart", function(e){ e.preventDefault(); });
    img.addEventListener("load", fit);
    if (zin){ zin.addEventListener("click", function(){ step(true); }); zout.addEventListener("click", function(){ step(false); }); }
    dlg.addEventListener("keydown", function(e){
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      var c = centre(), k = e.key, d = 48;
      if (k === "+" || k === "="){ step(true); }
      else if (k === "-" || k === "_"){ step(false); }
      else if (k === "0"){ zoomAt(1, c[0], c[1], true); }
      else if (s > 1 && /^Arrow/.test(k)){
        if (k === "ArrowLeft") tx += d; else if (k === "ArrowRight") tx -= d; else if (k === "ArrowUp") ty += d; else ty -= d;
        clamp(); paint(true);
      } else return;
      e.preventDefault();
    });
    window.addEventListener("resize", function(){ if (dlg.open) fit(); });

    /* the phone's Back button closes the viewer, not the page: one history entry while it is open */
    /* (read from history.state, never from flags, so a quick close and reopen can't step back off the page) */
    function mine(){ return !!(history.state && history.state.viewer); }
    window.addEventListener("popstate", function(){ if (dlg.open && !mine()) dlg.close(); });
    dlg.addEventListener("close", function(){
      document.documentElement.classList.remove("viewing");
      if (mine()){ try{ history.back(); }catch(e){} }
    });

    /* each opening starts whole; the hint shows until this device has zoomed once */
    new MutationObserver(function(){
      reset(); hideHint();
      if (!dlg.open) return;
      document.documentElement.classList.add("viewing");
      if (!mine()){ try{ history.pushState({viewer: 1}, ""); }catch(e){} }
      if (img.complete && img.naturalWidth) fit(); else { img.style.width = img.style.height = ""; }
      if (hint && !seen()){
        hint.classList.add("on");
        hintT = setTimeout(hideHint, 3500);
      }
    }).observe(dlg, {attributes: true, attributeFilter: ["open"]});
  });
})();
