/* ============================================================
   LUMICAS — "POSTER" engine
   Quiet loader (real preload %) → scroll-scrubbed + DRAG-TO-SPIN
   hero with idle breathing → reveals, count-ups, i18n,
   order → WhatsApp. Vanilla, no deps.
   ============================================================ */
(function () {
  "use strict";

  var doc = document;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var isMobile = window.matchMedia("(max-width: 760px)").matches;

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
    var direct = doc.getElementById("waDirect");
    if (direct) direct.href = "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(d.wa_msg || "");
    doc.querySelectorAll(".sound").forEach(function (btn) {
      var on = btn.classList.contains("is-on");
      var label = btn.querySelector(".s-label");
      if (label) label.textContent = on ? t("sound_on") : t("sound_off");
    });
    updateFig();
  }

  doc.querySelectorAll("#langSwitch button").forEach(function (b) {
    b.addEventListener("click", function () { applyLang(b.getAttribute("data-lang")); });
  });

  /* ---------- frame preloader + loader ---------- */
  var FRAME_COUNT = 200;
  var frameStep = isMobile ? 2 : 1;
  var frames = [];
  var framesLoaded = 0;
  var framesTotal = Math.ceil(FRAME_COUNT / frameStep);

  var loader = doc.getElementById("loader");
  var ldFill = doc.getElementById("ldFill");
  var ldPct = doc.getElementById("ldPct");

  function framePath(i) {
    return "frames/frame_" + String(i).padStart(4, "0") + ".jpg";
  }

  var loadDone = false;
  function updateLoader() {
    var pct = Math.round((framesLoaded / framesTotal) * 100);
    if (ldFill) ldFill.style.width = pct + "%";
    if (ldPct) ldPct.textContent = pct;
    if (pct >= 100 && !loadDone) {
      loadDone = true;
      setTimeout(function () {
        if (loader) loader.classList.add("is-done");
        doc.body.classList.add("is-booted");
        requestDraw(true);
        // ad deep-links (.../#order): land on the target after layout settles
        if (location.hash) {
          var target = doc.querySelector(location.hash);
          if (target) setTimeout(function () { target.scrollIntoView(); }, 150);
        }
      }, reduceMotion ? 100 : 500);
    }
  }

  for (var i = 1; i <= FRAME_COUNT; i += frameStep) {
    (function (idx) {
      var img = new Image();
      img.onload = img.onerror = function () {
        framesLoaded++;
        updateLoader();
      };
      img.src = framePath(idx);
      frames[idx] = img;
    })(i);
  }
  // never trap the visitor on the loader
  setTimeout(function () {
    if (!loadDone) { framesLoaded = framesTotal; updateLoader(); }
  }, 12000);

  function nearestFrame(idx) {
    idx = Math.max(1, Math.min(FRAME_COUNT, idx));
    if (frames[idx] && frames[idx].complete && frames[idx].naturalWidth) return frames[idx];
    for (var o = 1; o < FRAME_COUNT; o++) {
      var a = frames[idx - o], b = frames[idx + o];
      if (a && a.complete && a.naturalWidth) return a;
      if (b && b.complete && b.naturalWidth) return b;
    }
    return null;
  }

  /* ---------- lens canvas + frame compositor ----------
     final frame = scroll base + drag spin offset + idle breath.
     Everything funnels through requestDraw() so scroll, drag and
     breathing never fight over the canvas. */
  var lens = doc.getElementById("lens");
  var lctx = lens ? lens.getContext("2d") : null;
  var figCap = doc.getElementById("figCap");

  var scrollBase = 1;      // from scroll position
  var spinOffset = 0;      // from horizontal drag
  var breathOffset = 0;    // idle sine
  var shownFrame = 1;

  function clampFrame(n) { return Math.max(1, Math.min(FRAME_COUNT, Math.round(n))); }

  function sizeLens() {
    if (!lens) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    lens.width = Math.round(lens.clientWidth * dpr);
    lens.height = Math.round(lens.clientHeight * dpr);
    requestDraw(true);
  }

  function draw(idx, force) {
    if (!lctx) return;
    var img = nearestFrame(idx);
    if (!img) return;
    if (!force && idx === draw._last) return;
    draw._last = idx;
    var cw = lens.width, ch = lens.height;
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var s = Math.max(cw / iw, ch / ih);
    var dw = iw * s, dh = ih * s;
    lctx.clearRect(0, 0, cw, ch);
    lctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
  }

  var drawQueued = false;
  function requestDraw(force) {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(function () {
      drawQueued = false;
      var next = clampFrame(scrollBase + spinOffset + breathOffset);
      if (force || next !== shownFrame) {
        shownFrame = next;
        draw(next, force);
        updateFig();
      }
    });
  }

  function updateFig() {
    if (!figCap) return;
    var base = t("fig_scroll");
    figCap.textContent = base.replace(/001\/200/, String(shownFrame).padStart(3, "0") + "/200");
  }

  /* ---------- scroll orchestration ---------- */
  var hero = doc.getElementById("hero");
  // ATELIER markup uses #heroCopy; POSTER used #heroPoster — support both
  var heroPoster = doc.getElementById("heroPoster") || doc.getElementById("heroCopy");
  var heroFig = doc.getElementById("heroFig");
  var nav = doc.getElementById("nav");
  var ticking = false;

  function onScroll() {
    markActivity();
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var y = window.scrollY || 0;
      var vh = window.innerHeight;

      if (nav) nav.classList.toggle("is-solid", y > 40);

      if (hero) {
        var span = hero.offsetHeight - vh;
        var p = span > 0 ? Math.max(0, Math.min(1, y / span)) : 1;
        scrollBase = 1 + p * (FRAME_COUNT - 1);
        requestDraw();

        if (heroPoster && !reduceMotion) {
          var fade = Math.max(0, 1 - p * 2.2);
          heroPoster.style.opacity = fade.toFixed(3);
          if (heroPoster.id === "heroCopy") {
            heroPoster.style.transform = "translateY(calc(-50% - " + (p * 70) + "px))";
          }
        } else if (heroPoster) {
          heroPoster.style.opacity = p > 0.45 ? "0" : "1";
        }
        if (heroFig) heroFig.style.opacity = p > 0.94 ? "0" : "1";
      }
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", function () { sizeLens(); onScroll(); });

  /* ---------- drag-to-spin (Car Showroom pattern) ---------- */
  (function dragSpin() {
    var sticky = hero ? hero.querySelector(".hero-sticky") : null;
    if (!sticky || !lens) return;
    var dragging = false, lastX = 0, moved = 0;
    var SENS = (isMobile ? 0.35 : 0.22); // px → frames

    sticky.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      dragging = true; lastX = e.clientX; moved = 0;
      sticky.classList.add("is-grabbing");
      markActivity();
    });
    window.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var dx = e.clientX - lastX;
      lastX = e.clientX;
      moved += Math.abs(dx);
      // RTL: dragging toward the hand should feel the same
      var dir = doc.documentElement.dir === "rtl" ? -1 : 1;
      spinOffset += dx * SENS * dir;
      // keep the composite inside range so scroll still has room
      var total = scrollBase + spinOffset;
      if (total < 1) spinOffset = 1 - scrollBase;
      if (total > FRAME_COUNT) spinOffset = FRAME_COUNT - scrollBase;
      markActivity();
      requestDraw();
    }, { passive: true });
    window.addEventListener("pointerup", function () {
      if (!dragging) return;
      dragging = false;
      sticky.classList.remove("is-grabbing");
    });
    // prevent vertical page-scroll hijack only for clearly horizontal touch drags
    sticky.addEventListener("touchmove", function (e) {
      if (dragging && moved > 12) e.preventDefault();
    }, { passive: false });
  })();

  /* ---------- idle breathing ---------- */
  var lastActivity = Date.now();
  function markActivity() {
    lastActivity = Date.now();
    if (breathOffset !== 0) { breathOffset = 0; requestDraw(); }
  }
  if (!reduceMotion) {
    (function breathe(ts) {
      requestAnimationFrame(breathe);
      if (doc.hidden || !loadDone) return;
      if (Date.now() - lastActivity < 2500) return;
      if (!hero) return;
      var r = hero.getBoundingClientRect();
      if (r.bottom < window.innerHeight * 0.3) return; // hero off-screen
      breathOffset = Math.sin((ts || 0) / 900) * 1.6;
      requestDraw();
    })(0);
  }

  /* ---------- reveals + count-ups ---------- */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      en.target.classList.add("is-in");
      io.unobserve(en.target);
      en.target.querySelectorAll("[data-count]").forEach(function (n) {
        if (reduceMotion) return;
        var to = parseInt(n.getAttribute("data-count"), 10);
        if (!to) return;
        var t0 = null;
        function step(ts) {
          if (!t0) t0 = ts;
          var p = Math.min(1, (ts - t0) / 1000);
          n.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    });
  }, { threshold: 0.2 });
  doc.querySelectorAll(".reveal, .m-row").forEach(function (el) { io.observe(el); });

  /* ---------- videos: autoplay in view + sound ---------- */
  var vio = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      var v = en.target;
      if (en.isIntersecting) { v.play().catch(function () {}); }
      else { v.pause(); }
    });
  }, { threshold: 0.35 });
  doc.querySelectorAll(".plate video").forEach(function (v) { vio.observe(v); });

  doc.querySelectorAll(".sound").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var v = btn.closest(".plate").querySelector("video");
      var turnOn = v.muted;
      doc.querySelectorAll(".plate video").forEach(function (o) { o.muted = true; });
      doc.querySelectorAll(".sound").forEach(function (o) {
        o.classList.remove("is-on");
        var l = o.querySelector(".s-label"); if (l) l.textContent = t("sound_off");
      });
      v.muted = !turnOn;
      btn.classList.toggle("is-on", turnOn);
      var label = btn.querySelector(".s-label");
      if (label) label.textContent = turnOn ? t("sound_on") : t("sound_off");
      if (turnOn) v.play().catch(function () {});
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

  /* ---------- init ---------- */
  applyLang(lang);
  sizeLens();
  onScroll();
})();
