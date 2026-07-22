/* ============================================================
   LUMICAS V2 — "LENS OS" engine
   Boot sequence (real preload progress) → scroll-scrubbed lens
   hero → particles, tilt, reveals, i18n, order → WhatsApp.
   Vanilla JS, no dependencies.
   ============================================================ */
(function () {
  "use strict";

  var doc = document;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var isMobile = window.matchMedia("(max-width: 760px)").matches;
  var finePointer = window.matchMedia("(pointer: fine)").matches;

  /* ---------- i18n ---------- */
  var I18N = window.LUMICAS_V2_I18N || {};
  var WA_NUMBER = "972535422650";
  var lang = (function () {
    try {
      var saved = localStorage.getItem("lumicas_v2_lang");
      if (saved && I18N[saved]) return saved;
    } catch (e) {}
    return "he";
  })();

  function t(key) {
    var d = I18N[lang] || {};
    return d[key] != null ? d[key] : (I18N.he && I18N.he[key]) || "";
  }

  function applyLang(next) {
    if (!I18N[next]) return;
    lang = next;
    try { localStorage.setItem("lumicas_v2_lang", next); } catch (e) {}
    var d = I18N[next];
    doc.documentElement.lang = next;
    doc.documentElement.dir = d.dir || "ltr";
    doc.title = d.meta_title || "LUMICAS";

    doc.querySelectorAll("[data-i18n]").forEach(function (el) {
      var v = d[el.getAttribute("data-i18n")];
      if (v != null) el.textContent = v;
    });
    doc.querySelectorAll("[data-i18n-content]").forEach(function (el) {
      var v = d[el.getAttribute("data-i18n-content")];
      if (v != null) el.setAttribute("content", v);
    });
    doc.querySelectorAll("[data-i18n-aria]").forEach(function (el) {
      var v = d[el.getAttribute("data-i18n-aria")];
      if (v != null) el.setAttribute("aria-label", v);
    });
    doc.querySelectorAll("#langSwitch button").forEach(function (b) {
      b.classList.toggle("is-on", b.getAttribute("data-lang") === next);
    });
    // direct WhatsApp link with localized pre-filled message
    var direct = doc.getElementById("waDirect");
    if (direct) direct.href = "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(d.wa_msg || "");
    // sound buttons keep their state label
    doc.querySelectorAll(".sound").forEach(function (btn) {
      var on = btn.classList.contains("is-on");
      var label = btn.querySelector(".s-label");
      if (label) label.textContent = on ? t("sound_on") : t("sound_off");
    });
  }

  doc.querySelectorAll("#langSwitch button").forEach(function (b) {
    b.addEventListener("click", function () { applyLang(b.getAttribute("data-lang")); });
  });
  applyLang(lang);

  /* ---------- frame preloader + boot ---------- */
  var FRAME_COUNT = 200;
  var frameStep = isMobile ? 2 : 1; // mobile: every 2nd frame (100 imgs ≈ 2.5MB)
  var frames = [];
  var framesLoaded = 0;
  var framesTotal = Math.ceil(FRAME_COUNT / frameStep);

  var boot = doc.getElementById("boot");
  var bootFill = doc.getElementById("bootFill");
  var bootPct = doc.getElementById("bootPct");
  var bootLines = doc.getElementById("bootLines");

  function framePath(i) {
    return "../frames/frame_" + String(i).padStart(4, "0") + ".jpg";
  }

  // typed boot lines (localized)
  (function typeBootLines() {
    var lines = (I18N[lang] && I18N[lang].boot_lines) || [];
    if (!bootLines) return;
    if (reduceMotion) {
      lines.forEach(function (txt) {
        var row = doc.createElement("div");
        row.className = "bl-row ok";
        row.textContent = txt;
        bootLines.appendChild(row);
      });
      return;
    }
    var li = 0;
    function nextLine() {
      if (li >= lines.length) return;
      var row = doc.createElement("div");
      row.className = "bl-row";
      bootLines.appendChild(row);
      var txt = lines[li], ci = 0;
      var iv = setInterval(function () {
        ci++;
        row.textContent = txt.slice(0, ci);
        if (ci >= txt.length) {
          clearInterval(iv);
          row.classList.add("ok");
          li++;
          setTimeout(nextLine, 130);
        }
      }, 14);
    }
    nextLine();
  })();

  var bootDone = false;
  function updateBoot() {
    var pct = Math.round((framesLoaded / framesTotal) * 100);
    if (bootFill) bootFill.style.width = pct + "%";
    if (bootPct) bootPct.textContent = pct + "%";
    if (pct >= 100 && !bootDone) {
      bootDone = true;
      if (boot) boot.classList.add("is-ready");
      setTimeout(function () {
        if (boot) boot.classList.add("is-done");
        doc.body.classList.add("is-booted");
        drawFrame(currentFrame, true);
      }, reduceMotion ? 100 : 850);
    }
  }

  for (var i = 1; i <= FRAME_COUNT; i += frameStep) {
    (function (idx) {
      var img = new Image();
      img.onload = img.onerror = function () {
        framesLoaded++;
        updateBoot();
      };
      img.src = framePath(idx);
      frames[idx] = img;
    })(i);
  }
  // safety: never trap the user on boot (slow network)
  setTimeout(function () {
    if (!bootDone) { framesLoaded = framesTotal; updateBoot(); }
  }, 12000);

  function nearestFrame(idx) {
    idx = Math.max(1, Math.min(FRAME_COUNT, idx));
    if (frames[idx] && frames[idx].complete && frames[idx].naturalWidth) return frames[idx];
    // walk out to the closest loaded neighbour
    for (var o = 1; o < FRAME_COUNT; o++) {
      var a = frames[idx - o], b = frames[idx + o];
      if (a && a.complete && a.naturalWidth) return a;
      if (b && b.complete && b.naturalWidth) return b;
    }
    return null;
  }

  /* ---------- lens canvas: cover-draw + scrub ---------- */
  var lens = doc.getElementById("lens");
  var lctx = lens ? lens.getContext("2d") : null;
  var currentFrame = 1;
  var hudFrame = doc.getElementById("hudFrame");
  var hudAz = doc.getElementById("hudAz");
  var hudBatt = doc.getElementById("hudBatt");

  function sizeLens() {
    if (!lens) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    lens.width = Math.round(lens.clientWidth * dpr);
    lens.height = Math.round(lens.clientHeight * dpr);
    drawFrame(currentFrame, true);
  }

  function drawFrame(idx, force) {
    if (!lctx) return;
    var img = nearestFrame(idx);
    if (!img) return;
    if (!force && idx === drawFrame._last) return;
    drawFrame._last = idx;
    var cw = lens.width, ch = lens.height;
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var s = Math.max(cw / iw, ch / ih);
    var dw = iw * s, dh = ih * s;
    lctx.clearRect(0, 0, cw, ch);
    lctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
  }

  /* ---------- scroll orchestration (single rAF) ---------- */
  var hero = doc.getElementById("hero");
  var heroCopy = doc.getElementById("heroCopy");
  var heroHint = doc.getElementById("heroHint");
  var railFill = doc.getElementById("railFill");
  var nav = doc.getElementById("nav");
  var ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var y = window.scrollY || 0;
      var vh = window.innerHeight;

      // nav state
      if (nav) nav.classList.toggle("is-solid", y > 40);

      // page progress rail
      var docH = doc.documentElement.scrollHeight - vh;
      if (railFill && docH > 0) railFill.style.transform = "scaleY(" + Math.min(1, y / docH) + ")";

      // hero scrub
      if (hero) {
        var span = hero.offsetHeight - vh;
        var p = span > 0 ? Math.max(0, Math.min(1, y / span)) : 1;
        var idx = 1 + Math.round(p * (FRAME_COUNT - 1));
        currentFrame = idx;
        drawFrame(idx);

        // HUD telemetry
        if (hudFrame) hudFrame.textContent = String(idx).padStart(4, "0");
        if (hudAz) {
          var az = (p * 138.6 - 12.4);
          hudAz.textContent = "AZ " + (az >= 0 ? "+" : "−") + Math.abs(az).toFixed(1) + "°";
        }
        if (hudBatt) hudBatt.textContent = Math.max(84, 98 - Math.round(p * 14)) + "%";

        // copy: fades/scales away as you scroll in
        if (heroCopy && !reduceMotion) {
          var fade = Math.max(0, 1 - p * 2.4);
          heroCopy.style.opacity = fade.toFixed(3);
          heroCopy.style.transform = "translateY(calc(-50% - " + (p * 90) + "px)) scale(" + (1 - p * 0.14) + ")";
          heroCopy.style.filter = p > 0.42 ? "blur(" + ((p - 0.42) * 14) + "px)" : "none";
        } else if (heroCopy) {
          heroCopy.style.opacity = p > 0.4 ? "0" : "1";
        }
        if (heroHint) heroHint.style.opacity = p > 0.04 ? "0" : "1";
      }
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", function () { sizeLens(); onScroll(); });
  sizeLens();
  onScroll();

  /* ---------- particles (depth starfield w/ mouse parallax) ---------- */
  (function particles() {
    var cv = doc.getElementById("stars");
    if (!cv || reduceMotion) return;
    var ctx = cv.getContext("2d");
    var W, H, pts = [];
    var COUNT = isMobile ? 46 : 110;
    var mx = 0, my = 0, tmx = 0, tmy = 0;

    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = cv.width = Math.round(innerWidth * dpr);
      H = cv.height = Math.round(innerHeight * dpr);
      cv.style.width = innerWidth + "px";
      cv.style.height = innerHeight + "px";
    }
    size();
    window.addEventListener("resize", size);

    for (var i = 0; i < COUNT; i++) {
      pts.push({
        x: Math.random(), y: Math.random(),
        z: 0.25 + Math.random() * 0.75,           // depth 0.25..1
        r: 0.4 + Math.random() * 1.4,
        tw: Math.random() * Math.PI * 2,
        hue: Math.random() < 0.82 ? "79,227,255" : "139,124,255",
      });
    }

    if (finePointer) {
      window.addEventListener("pointermove", function (e) {
        tmx = (e.clientX / innerWidth - 0.5) * 2;
        tmy = (e.clientY / innerHeight - 0.5) * 2;
      }, { passive: true });
    }

    var running = true;
    doc.addEventListener("visibilitychange", function () { running = !doc.hidden; });

    (function loop(ts) {
      requestAnimationFrame(loop);
      if (!running) return;
      mx += (tmx - mx) * 0.04;
      my += (tmy - my) * 0.04;
      ctx.clearRect(0, 0, W, H);
      var t = (ts || 0) / 1000;
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        p.y -= 0.00009 * p.z;           // slow upward drift
        if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
        var px = (p.x + mx * 0.018 * p.z) * W;
        var py = (p.y + my * 0.018 * p.z) * H;
        var a = 0.25 + 0.5 * Math.abs(Math.sin(t * 0.6 + p.tw)) * p.z;
        ctx.beginPath();
        ctx.arc(px, py, p.r * p.z * (W / 1600 + 0.6), 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + p.hue + "," + a.toFixed(3) + ")";
        ctx.fill();
      }
    })(0);
  })();

  /* ---------- custom reticle cursor + magnetic ---------- */
  (function cursor() {
    if (!finePointer || reduceMotion) return;
    var cur = doc.getElementById("cursor");
    if (!cur) return;
    doc.body.classList.add("has-cursor");
    var dot = cur.querySelector(".c-dot");
    var ring = cur.querySelector(".c-ring");
    var x = -100, y = -100, rx = -100, ry = -100;

    window.addEventListener("pointermove", function (e) { x = e.clientX; y = e.clientY; }, { passive: true });
    (function loop() {
      requestAnimationFrame(loop);
      rx += (x - rx) * 0.22;
      ry += (y - ry) * 0.22;
      dot.style.transform = "translate(" + x + "px," + y + "px) translate(-50%,-50%)";
      ring.style.transform = "translate(" + rx + "px," + ry + "px) translate(-50%,-50%)";
    })();

    doc.querySelectorAll("a, button, summary, .shot").forEach(function (el) {
      el.addEventListener("pointerenter", function () { cur.classList.add("is-hover"); });
      el.addEventListener("pointerleave", function () { cur.classList.remove("is-hover"); });
    });

    // magnetic CTA
    doc.querySelectorAll(".magnetic").forEach(function (el) {
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var dx = e.clientX - (r.left + r.width / 2);
        var dy = e.clientY - (r.top + r.height / 2);
        el.style.transform = "translate(" + dx * 0.12 + "px," + dy * 0.18 + "px)";
      });
      el.addEventListener("pointerleave", function () { el.style.transform = ""; });
    });
  })();

  /* ---------- 3D tilt on cards / media ---------- */
  (function tilt() {
    if (!finePointer || reduceMotion) return;
    doc.querySelectorAll(".tilt").forEach(function (el) {
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        el.style.setProperty("--ry", (px * 6).toFixed(2) + "deg");
        el.style.setProperty("--rx", (-py * 6).toFixed(2) + "deg");
      });
      el.addEventListener("pointerleave", function () {
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
      });
    });
  })();

  /* ---------- reveals + kinetic statement + count-ups ---------- */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      en.target.classList.add("is-in");
      io.unobserve(en.target);
      // count-up numbers
      en.target.querySelectorAll("[data-count]").forEach(function (n) {
        if (reduceMotion) return;
        var to = parseInt(n.getAttribute("data-count"), 10);
        if (!to) return;
        var t0 = null;
        function step(ts) {
          if (!t0) t0 = ts;
          var p = Math.min(1, (ts - t0) / 900);
          n.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    });
  }, { threshold: 0.25 });
  doc.querySelectorAll(".reveal, .st-row").forEach(function (el) { io.observe(el); });

  /* ---------- videos: autoplay in view + sound toggle ---------- */
  var vio = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      var v = en.target;
      if (en.isIntersecting) { v.play().catch(function () {}); }
      else { v.pause(); }
    });
  }, { threshold: 0.35 });
  doc.querySelectorAll(".media-glass video").forEach(function (v) { vio.observe(v); });

  doc.querySelectorAll(".sound").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var v = btn.closest(".media-glass").querySelector("video");
      var on = v.muted;              // will become on
      // mute all others first
      doc.querySelectorAll(".media-glass video").forEach(function (o) { o.muted = true; });
      doc.querySelectorAll(".sound").forEach(function (o) {
        o.classList.remove("is-on");
        var l = o.querySelector(".s-label"); if (l) l.textContent = t("sound_off");
      });
      v.muted = !on;
      btn.classList.toggle("is-on", on);
      var label = btn.querySelector(".s-label");
      if (label) label.textContent = on ? t("sound_on") : t("sound_off");
      if (on) v.play().catch(function () {});
    });
  });

  /* ---------- mobile nav ---------- */
  var navToggle = doc.getElementById("navToggle");
  var navPanel = doc.getElementById("navPanel");
  if (navToggle && navPanel) {
    navToggle.addEventListener("click", function () {
      var open = navPanel.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    navPanel.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        navPanel.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* ---------- order form → WhatsApp ---------- */
  var orderForm = doc.getElementById("orderForm");
  if (orderForm) {
    orderForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var first = doc.getElementById("ofFirst");
      var last = doc.getElementById("ofLast");
      var email = doc.getElementById("ofEmail");
      var phone = doc.getElementById("ofPhone");
      var err = doc.getElementById("ofErr");

      var okFirst = first.value.trim().length >= 2;
      var okLast = last.value.trim().length >= 2;
      var okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim());
      var okPhone = /^[\d\s+()-]{7,}$/.test(phone.value.trim());

      first.classList.toggle("is-bad", !okFirst);
      last.classList.toggle("is-bad", !okLast);
      email.classList.toggle("is-bad", !okEmail);
      phone.classList.toggle("is-bad", !okPhone);

      if (!(okFirst && okLast && okEmail && okPhone)) {
        if (err) { err.hidden = false; err.textContent = t("order_invalid"); }
        return;
      }
      if (err) err.hidden = true;

      var msg = t("wa_tpl")
        .replace("{first}", first.value.trim())
        .replace("{last}", last.value.trim())
        .replace("{email}", email.value.trim())
        .replace("{phone}", phone.value.trim());
      window.open("https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg), "_blank", "noopener");
    });
  }
})();
