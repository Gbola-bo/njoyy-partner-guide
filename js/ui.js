/* nJoyy UI behaviours. Progressive: the page reads fine without JS. */
(function () {
  "use strict";
  var root = document.documentElement;
  var STORE = "nj-theme";
  var live = document.querySelector("[data-nj-live]");
  function announce(msg) { if (live) { live.textContent = ""; setTimeout(function () { live.textContent = msg; }, 30); } }

  /* ---------- ThemeToggle (liquid-glass switch: click, drag the knob, or arrow keys) ---------- */
  var toggles = document.querySelectorAll("[data-nj-theme-toggle]");
  function isDark() { return root.getAttribute("data-theme") === "dark"; }
  function syncToggles() {
    var dark = isDark();
    toggles.forEach(function (t) {
      t.setAttribute("aria-checked", String(dark));
      if (!t.hasAttribute("data-dragging")) t.setAttribute("data-pos", dark ? "dark" : "light");
    });
  }
  function setTheme(t, persist) {
    root.setAttribute("data-theme", t);
    if (persist) { try { localStorage.setItem(STORE, t); } catch (e) {} }
    syncToggles();
  }
  toggles.forEach(function (t) {
    var pressed = false, moved = false, progress = null, startX = 0, skipClick = false;
    // progress: null = follow the theme; 0…1 = where the reader is dragging the knob
    function setProgress(p) {
      progress = p;
      if (p === null) { t.style.removeProperty("--p"); t.removeAttribute("data-dragging"); }
      else { t.style.setProperty("--p", String(p)); t.setAttribute("data-dragging", ""); }
      t.setAttribute("data-pos", (p === null ? isDark() : p >= 0.5) ? "dark" : "light");
    }
    t.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      pressed = true; moved = false; startX = e.clientX;
      try { t.setPointerCapture(e.pointerId); } catch (err) {}
      t.setAttribute("data-pressed", "");
    });
    t.addEventListener("pointermove", function (e) {
      if (!pressed) return;
      if (!moved && Math.abs(e.clientX - startX) < 3) return;   // a click, not a drag
      moved = true;
      var r = t.getBoundingClientRect();
      setProgress(Math.min(1, Math.max(0, (e.clientX - r.left - 26) / Math.max(r.width - 52, 1))));
    });
    function release(commit) {
      if (!pressed) return;
      pressed = false;
      t.removeAttribute("data-pressed");
      if (!moved) return;                                         // the click handler toggles
      var dark = progress !== null && progress >= 0.5;
      skipClick = commit;
      setProgress(null);
      if (commit) setTheme(dark ? "dark" : "light", true);
    }
    t.addEventListener("pointerup", function () { release(true); });
    t.addEventListener("pointercancel", function () { release(false); });
    t.addEventListener("click", function () {
      if (skipClick) { skipClick = false; return; }
      setTheme(isDark() ? "light" : "dark", true);
    });
    t.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        setTheme(e.key === "ArrowRight" ? "dark" : "light", true);
      }
    });
  });
  var mq = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
  if (mq && mq.addEventListener) {
    mq.addEventListener("change", function (e) {
      var stored = null; try { stored = localStorage.getItem(STORE); } catch (err) {}
      if (!stored) setTheme(e.matches ? "dark" : "light", false);
    });
  }
  syncToggles();

  /* ---------- Reveal: animated open/close for every <details> with a .nj-reveal body ----------
     Driven by the Web Animations API, not CSS transitions: a closed <details> has no rendered style
     for a transition to start from, so browsers snap it open. setOpen(d, open, animate) is the only
     place a dropdown opens or closes. .is-collapsed (CSS) turns the chevron back as closing starts;
     .is-revealing clips the body while it moves. */
  function cssVal(name) { return getComputedStyle(root).getPropertyValue(name).trim(); }
  function cssMs(name) {
    var v = cssVal(name), n = parseFloat(v) || 0;
    return /ms$/.test(v) ? n : n * 1000;
  }
  function staggerRows(d) {
    var list = d.querySelector("[data-nj-stagger]");
    if (!list) return [];
    var rows = [];
    Array.prototype.forEach.call(list.children, function (c) {
      if (c.tagName === "UL") Array.prototype.push.apply(rows, c.children); else rows.push(c);
    });
    return rows;
  }
  // Rows rise 16px and fade in, `step` ms apart (up to 8); closing fades them out together.
  // Shared by the Reveal and the mobile drawer.
  function staggerIn(rows, open, dur, ease, step) {
    var hidden = { opacity: 0, transform: "translateY(16px)" }, shown = { opacity: 1, transform: "none" };
    return Array.prototype.map.call(rows, function (r, i) {
      return r.animate(open ? [hidden, shown] : [shown, hidden], {
        duration: dur, easing: ease, fill: "both", delay: open ? Math.min(i, 8) * step : 0
      });
    });
  }
  // What the reader asked for, even mid-animation (so a quick second click reverses it).
  function isShown(d) { return d._njWant !== undefined ? d._njWant : d.open; }
  function stopReveal(d) {
    (d._njAnims || []).forEach(function (a) { a.cancel(); });
    d._njAnims = null;
  }
  function setOpen(d, open, animate) {
    var body = d.querySelector(":scope > .nj-reveal");
    var dur = cssMs("--nj-reveal-dur");
    var motion = !!(body && animate && dur && body.animate);
    if (motion && open === isShown(d)) return;
    // Mid-animation, start from where the body is now (a share of its full height), not from the end.
    var from = open ? 0 : 1;
    if (motion && d._njAnims) {
      var full = body.firstElementChild ? body.firstElementChild.scrollHeight : 0;
      if (full) from = Math.min(1, body.getBoundingClientRect().height / full);
    }
    stopReveal(d);
    d._njWant = open;
    if (!motion) {
      d.classList.remove("is-collapsed", "is-revealing");
      d.open = open;
      return;
    }
    var ease = cssVal("--nj-reveal-ease") || "ease";
    var step = cssMs("--nj-reveal-step");
    d.classList.toggle("is-collapsed", !open);
    d.classList.add("is-revealing");
    d.open = true;
    var to = open ? 1 : 0;
    var anims = [body.animate(
      [{ gridTemplateRows: from + "fr", opacity: from }, { gridTemplateRows: to + "fr", opacity: to }],
      { duration: dur * Math.max(Math.abs(to - from), 0.35), easing: ease, fill: "both" })];
    Array.prototype.push.apply(anims, staggerIn(staggerRows(d), open, dur, ease, step));
    d._njAnims = anims;
    Promise.all(anims.map(function (a) { return a.finished; })).then(function () {
      if (d._njAnims !== anims) return;              // a newer open/close took over
      if (!open) d.open = false;
      d.classList.remove("is-collapsed", "is-revealing");
      stopReveal(d);
    }, function () {});                                // cancelled: the newer call cleans up
  }

  // The browser can open a <details> by itself (find in page): keep the intended state in step.
  document.addEventListener("toggle", function (e) {
    var d = e.target;
    if (d.tagName === "DETAILS" && !d.classList.contains("is-revealing")) d._njWant = d.open;
  }, true);
  // Summary click (mouse, Enter, Space): run the Reveal instead of the native snap.
  document.addEventListener("click", function (e) {
    var s = e.target.closest("summary");
    var d = s && s.parentElement;
    if (!d || d.tagName !== "DETAILS" || s !== d.querySelector(":scope > summary")) return;
    if (!d.querySelector(":scope > .nj-reveal")) return;
    e.preventDefault();
    setOpen(d, !isShown(d), true);
  });

  /* ---------- Copy (CodeBlock + CodeChip) ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy") ? res() : rej(); } catch (e) { rej(e); }
      document.body.removeChild(ta);
    });
  }
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-nj-copy]");
    if (!btn) return;
    var text = btn.getAttribute("data-nj-copy");
    if (!text) {
      var block = btn.closest(".nj-codeblock");
      var code = block && block.querySelector("pre code");
      text = code ? code.textContent : "";
    }
    var label = btn.querySelector("[data-nj-copy-label]");
    copyText(text).then(function () {
      btn.setAttribute("data-copied", "");
      if (label) label.textContent = "Copied";
      announce("Copied to clipboard");
      setTimeout(function () { btn.removeAttribute("data-copied"); if (label) label.textContent = "Copy"; }, 1600);
    }, function () { announce("Copy failed"); });
  });

  /* ---------- Sidebar: nav, search, router (or scrollspy), drawer ---------- */
  var main = document.querySelector(".nj-main");
  var sidebar = document.querySelector(".nj-sidebar");
  var routerRoot = document.querySelector("[data-nj-router]");
  var items = Array.prototype.slice.call(document.querySelectorAll(".nj-navitem[href^='#']"));
  var groups = Array.prototype.slice.call(document.querySelectorAll(".nj-nav details.nj-navgroup"));
  var targets = items.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
  var scroller = function () { return main && getComputedStyle(main).overflowY === "auto" ? main : null; };

  // Search: matches nav labels and the full text of each topic.
  var search = document.querySelector("[data-nj-search]");
  var empty = document.querySelector("[data-nj-search-empty]");
  var index = items.map(function (a, i) {
    var t = targets[i];
    if (t && t.id === "overview") t = null;   // Home only lists other topics; match it by its label
    return (a.textContent + " " + (t ? t.textContent : "")).toLowerCase().replace(/\s+/g, " ");
  });
  var searching = false;
  function runSearch() {
    var words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    searching = words.length > 0;
    var shown = 0;
    items.forEach(function (a, i) {
      var ok = words.every(function (w) { return index[i].indexOf(w) !== -1; });
      a.hidden = !ok; if (ok) shown++;
    });
    // accordion groups: show those with hits, open them while searching
    groups.forEach(function (g) {
      var any = g.querySelector(".nj-navitem:not([hidden])");
      g.hidden = !any;
      if (searching) setOpen(g, !!any, true);
    });
    // flat labels (library page)
    document.querySelectorAll(".nj-navlabel").forEach(function (g) {
      var el = g.nextElementSibling, any = false;
      while (el && !el.classList.contains("nj-navlabel")) { if (el.classList.contains("nj-navitem") && !el.hidden) any = true; el = el.nextElementSibling; }
      g.hidden = !any;
    });
    if (!searching) syncGroups();
    if (empty) empty.hidden = shown !== 0;
    if (searching) announce(shown + (shown === 1 ? " topic matches" : " topics match"));
  }
  if (search) {
    search.addEventListener("input", runSearch);
    search.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { search.value = ""; runSearch(); }
      if (e.key === "Enter") {
        var first = items.filter(function (a) { return !a.hidden; })[0];
        if (first) { e.preventDefault(); first.click(); }
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      if (/INPUT|TEXTAREA|SELECT/.test(tag) || document.activeElement.isContentEditable) return;
      e.preventDefault(); openDrawer(false); search.focus();
    });
  }

  var current = -1;
  function setActive(i) {
    if (i === current) return;
    current = i;
    items.forEach(function (a, j) {
      if (j === i) { a.setAttribute("aria-current", routerRoot ? "page" : "true"); } else { a.removeAttribute("aria-current"); }
    });
    syncGroups();
    var a = items[i];
    if (a && sidebar && !sidebar.matches(":hover")) {
      var sr = sidebar.getBoundingClientRect(), ar = a.getBoundingClientRect();
      if (ar.top < sr.top + 80 || ar.bottom > sr.bottom - 40) sidebar.scrollTop += ar.top - sr.top - sr.height / 2;
    }
  }
  // Only the group holding the current topic stays open (unless the reader opened others, or is searching).
  var animateGroups = false;   // no motion on first paint; after that, the old group folds as the new one opens
  function syncGroups() {
    var a = items[current];
    var mine = a && a.closest("details.nj-navgroup");
    groups.forEach(function (g) {
      g.classList.toggle("is-current", g === mine);
      if (!searching) setOpen(g, g === mine, animateGroups);
    });
  }

  if (routerRoot) {
    /* Router: one topic per view. Any #hash inside a topic opens that topic. */
    var pages = Array.prototype.slice.call(routerRoot.querySelectorAll(".nj-page"));
    var baseTitle = document.title;
    var shown = null;
    var route = function (initial) {
      var id = decodeURIComponent(location.hash.slice(1)) || "overview";
      var el = document.getElementById(id);
      var page = el && (el.classList.contains("nj-page") ? el : el.closest(".nj-page"));
      if (!page) {
        if (shown) return;              // e.g. #content (skip link): stay where we are
        page = document.getElementById("overview"); el = page;
      }
      if (page !== shown) {
        pages.forEach(function (p) { p.classList.toggle("is-current", p === page); });
        shown = page;
        var h = page.querySelector("h1, h2");
        var name = h ? h.childNodes[0].textContent.trim() : "";
        document.title = page.id === "overview" ? baseTitle : name + " · " + baseTitle;
        if (!initial) {
          announce(name);
          if (h) h.focus({ preventScroll: true });
        }
      }
      var d = el.closest("details"); if (d) setOpen(d, true, false);   // at once: it must be in place to scroll to
      if (el !== page) { el.scrollIntoView(); }
      else { var sc = scroller(); if (sc) sc.scrollTop = 0; else window.scrollTo(0, 0); }
      var idx = -1;
      items.forEach(function (a, j) { if (a.getAttribute("href") === "#" + page.id) idx = j; });
      current = -2; setActive(idx);
    };
    window.addEventListener("hashchange", function () { route(false); });
    route(true);
    animateGroups = true;
    // The browser jumps to the #anchor itself on load; for a whole topic, start at its top instead.
    // Chrome can do its fragment jump after "load", so reset again on the next frames.
    window.addEventListener("load", function () {
      var el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (!el || !el.classList.contains("nj-page")) return;
      var top = function () { var sc = scroller(); if (sc) sc.scrollTop = 0; window.scrollTo(0, 0); };
      top(); requestAnimationFrame(function () { top(); setTimeout(top, 60); });
    });
  } else {
    /* Scrollspy (long single-scroll pages such as the component library) */
    var ticking = false;
    var spy = function () {
      ticking = false;
      var sc = scroller();
      var top = sc ? sc.getBoundingClientRect().top : 0;
      var line = top + 120, idx = 0;
      for (var i = 0; i < targets.length; i++) {
        if (targets[i] && targets[i].getBoundingClientRect().top <= line) idx = i;
      }
      var atEnd = sc ? sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4
                     : window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
      if (atEnd) idx = targets.length - 1;
      setActive(idx);
    };
    var onScroll = function () { if (!ticking) { ticking = true; requestAnimationFrame(spy); } };
    if (main) main.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    spy();
    animateGroups = true;
  }

  // Drawer (mobile)
  var menuBtn = document.querySelector("[data-nj-menu]");
  var scrim = document.querySelector("[data-nj-scrim]");
  var mqDrawer = window.matchMedia("(max-width: 959px)");
  // Without JS the scrim stays hidden; with JS, CSS fades it (.is-open) on the Reveal timing.
  if (scrim) scrim.hidden = false;
  var drawerAnims = null;
  function openDrawer(open) {
    if (!sidebar || !mqDrawer.matches) return;
    var was = sidebar.classList.contains("is-open");
    sidebar.classList.toggle("is-open", open);
    if (scrim) scrim.classList.toggle("is-open", open);
    if (menuBtn) menuBtn.setAttribute("aria-expanded", String(open));
    // The drawer slides in on the Reveal timing (CSS); its rows stagger in like a dropdown's.
    (drawerAnims || []).forEach(function (a) { a.cancel(); });
    drawerAnims = null;
    var dur = cssMs("--nj-reveal-dur");
    if (open && !was && dur && sidebar.animate) {
      var rows = [];   // the sidebar's blocks, with the nav split into its groups
      Array.prototype.forEach.call(sidebar.children, function (c) {
        if (c.classList.contains("nj-nav")) Array.prototype.push.apply(rows, c.children); else rows.push(c);
      });
      var anims = drawerAnims = staggerIn(rows, true, dur, cssVal("--nj-reveal-ease") || "ease", cssMs("--nj-reveal-step"));
      Promise.all(anims.map(function (a) { return a.finished; })).then(function () {
        if (drawerAnims !== anims) return;
        anims.forEach(function (a) { a.cancel(); });   // drop the fill so rows keep their own styles
        drawerAnims = null;
      }, function () {});
    }
    if (open) { var f = sidebar.querySelector("input, a"); if (f) f.focus({ preventScroll: true }); }
  }
  if (menuBtn) menuBtn.addEventListener("click", function () { openDrawer(!sidebar.classList.contains("is-open")); });
  if (scrim) scrim.addEventListener("click", function () { openDrawer(false); if (menuBtn) menuBtn.focus(); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && sidebar && sidebar.classList.contains("is-open")) { openDrawer(false); if (menuBtn) menuBtn.focus(); }
  });
  items.forEach(function (a) { a.addEventListener("click", function () { openDrawer(false); }); });

  // Open a sample/changelog <details> if the URL hash points inside it.
  function revealHash() {
    var id = location.hash.slice(1); if (!id) return;
    var el = document.getElementById(id);
    var d = el && el.closest("details"); if (d) setOpen(d, true, false);
  }
  if (!routerRoot) { window.addEventListener("hashchange", revealHash); revealHash(); }
})();
