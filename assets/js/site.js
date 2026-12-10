/* ZaadGames — shared site behaviour. Plain JavaScript, no dependencies. */
(function () {
  "use strict"

  var $ = function (sel, root) { return (root || document).querySelector(sel) }
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)) }

  /* ---------- Helpers shared with the games ---------- */
  // A phone (touch screen, small): games use full-screen, portrait-shaped layouts there.
  var PHONE = !!(window.matchMedia && matchMedia("(pointer: coarse)").matches) && Math.min(screen.width, screen.height) < 600

  window.Zaad = {
    phone: PHONE,

    /** On a phone held upright: the width / height shape a game's play area should use so
        that, in full-screen play, it fills the screen below `uiHeight` px of the game's own
        stats and buttons. Returns null on laptops, tablets and in landscape, where games
        keep their normal shape. */
    phoneAspect: function (uiHeight) {
      if (!PHONE || window.innerHeight < window.innerWidth) return null
      var w = window.innerWidth - 24, h = window.innerHeight - 76 - (uiHeight || 0)
      return Math.max(0.42, Math.min(0.8, w / h))
    },

    /** Keeps `el` at the given width / height `aspect` and, during full-screen play, makes it
        as large as fits on screen without scrolling. Returns a function that re-applies it. */
    fit: function (el, aspect) {
      el.style.aspectRatio = String(aspect)
      function apply() {
        var frame = document.getElementById("game-frame"), gameRoot = document.getElementById("game-root")
        el.style.width = ""; el.style.height = ""; el.style.marginLeft = ""; el.style.marginRight = ""
        if (!frame || !gameRoot || !frame.hasAttribute("data-immersive")) return
        var cs = getComputedStyle(frame)
        var avail = frame.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
        var other = gameRoot.offsetHeight - el.offsetHeight
        var maxW = el.parentElement ? el.parentElement.clientWidth : el.clientWidth
        var h = Math.max(160, Math.min(avail - other, maxW / aspect))
        el.style.height = h + "px"
        el.style.width = h * aspect + "px"
        el.style.marginLeft = el.style.marginRight = "auto"
      }
      window.addEventListener("resize", apply)
      apply()
      return apply
    },

    /** Best score saved in localStorage on this device only (see Privacy Policy). */
    best: function (key, lowerIsBetter) {
      var k = "zaadgames:best:" + key
      function get() {
        try {
          var v = localStorage.getItem(k)
          return v !== null && !isNaN(Number(v)) ? Number(v) : null
        } catch (e) { return null }
      }
      return {
        get: get,
        /** Returns true when `score` is a new personal best. */
        submit: function (score) {
          var prev = get()
          var record = prev === null || (lowerIsBetter ? score < prev : score > prev)
          if (record) { try { localStorage.setItem(k, String(score)) } catch (e) {} }
          return record
        },
      }
    },
    stat: function (label, id, extra) {
      return '<div class="stat ' + (extra || "") + '"><span>' + label + '</span><span id="' + id + '">0</span></div>'
    },
    bestStat: function (id) {
      return '<div class="stat stat-best"><span><i class="fa-solid fa-trophy"></i> Best</span><span id="' + id + '">—</span></div>'
    },
    toast: function (title, desc) {
      var region = $("#toast-region")
      if (!region) return
      var el = document.createElement("div")
      el.className = "toast"
      el.innerHTML = '<p class="font-medium"><i class="fa-solid fa-circle-check mr-1.5 text-emerald-500"></i></p>' +
        (desc ? '<p class="mt-1 text-muted-foreground"></p>' : "")
      el.firstChild.appendChild(document.createTextNode(title))
      if (desc) el.lastChild.textContent = desc
      region.appendChild(el)
      setTimeout(function () { el.remove() }, 4000)
    },
  }

  /* ---------- Theme ---------- */
  $$("[data-theme-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var dark = document.documentElement.classList.toggle("dark")
      try { localStorage.setItem("theme", dark ? "dark" : "light") } catch (e) {}
    })
  })

  /* ---------- Mobile menu ---------- */
  var menuBtn = $("[data-menu-toggle]")
  var menu = $("#mobile-menu")
  if (menuBtn && menu) {
    menuBtn.addEventListener("click", function () {
      var open = menu.classList.toggle("hidden") === false
      menuBtn.setAttribute("aria-expanded", String(open))
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu")
      menuBtn.querySelector("i").className = "fa-solid " + (open ? "fa-xmark" : "fa-bars")
    })
  }

  /* ---------- Google AdSense ----------
     Ad units stay hidden until the publisher ID (ca-pub-…) and each unit's
     numeric slot ID have been filled in. */
  var meta = $('meta[name="google-adsense-account"]')
  var adsReady = !!meta && /^ca-pub-\d{10,}$/.test(meta.content)
  $$(".ad-slot").forEach(function (slot) {
    var ins = $("ins.adsbygoogle", slot)
    if (!adsReady || !ins || !/^\d+$/.test(ins.getAttribute("data-ad-slot") || "")) {
      slot.remove()
      return
    }
    // Units inside hidden containers (e.g. desktop-only sidebar on mobile) would fail with width 0.
    if (!slot.offsetParent) return
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}) } catch (e) {}
  })
  $$(".in-feed").forEach(function (el) { if (!$(".ad-slot", el)) el.remove() })

  /* ---------- Full-screen play ----------
     The game frame covers the whole screen: a fixed layer over the page (this is
     all iPhone allows, as it has no fullscreen API for pages), plus real browser
     fullscreen where it exists. On phones the first tap in a game turns it on.
     Games opt out of the automatic part with data-fs on #game-root:
     "own" (the game has its own full-screen mode) or "manual" (button only). */
  var fsBtn = $("[data-fullscreen]")
  var frame = $("#game-frame")
  var gameRoot = $("#game-root")
  if (fsBtn && frame && gameRoot) {
    var immersive = false, optedOut = false
    var phone = PHONE

    var setImmersive = function (on) {
      if (on === immersive) return
      immersive = on
      if (on) frame.setAttribute("data-immersive", "")
      else frame.removeAttribute("data-immersive")
      frame.style.cssText = on
        ? "position:fixed;left:0;top:0;width:100%;height:100vh;height:100dvh;z-index:60;margin:0;border:0;border-radius:0;box-shadow:none;" +
          "background:var(--background);overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;" +
          "padding:calc(env(safe-area-inset-top, 0px) + 60px) 12px calc(env(safe-area-inset-bottom, 0px) + 16px)"
        : ""
      // Centre the game vertically, but let tall games scroll from the top.
      gameRoot.style.margin = on ? "auto 0" : ""
      gameRoot.style.paddingTop = on ? "0" : ""
      fsBtn.style.cssText = on
        ? "position:fixed;top:calc(env(safe-area-inset-top, 0px) + 10px);right:12px;z-index:61;width:44px;height:44px;border-radius:999px;background:var(--muted)"
        : ""
      fsBtn.querySelector("i").className = "fa-solid " + (on ? "fa-xmark" : "fa-expand")
      fsBtn.setAttribute("aria-label", on ? "Exit full screen" : "Play full screen")
      fsBtn.setAttribute("title", on ? "Exit full screen" : "Full screen")
      document.documentElement.style.overflow = on ? "hidden" : ""
      document.body.style.overflow = on ? "hidden" : ""
      if (on && frame.requestFullscreen && !document.fullscreenElement) {
        var req = frame.requestFullscreen({ navigationUI: "hide" })
        if (req && req.catch) req.catch(function () {})
      } else if (!on && document.fullscreenElement === frame && document.exitFullscreen) {
        var ex = document.exitFullscreen()
        if (ex && ex.catch) ex.catch(function () {})
      }
      if (!on) frame.scrollIntoView({ block: "start" })
      // Some games size themselves on window resize rather than watching their canvas.
      try { window.dispatchEvent(new Event("resize")) } catch (e) {}
    }

    fsBtn.addEventListener("click", function () {
      if (immersive) optedOut = true
      setImmersive(!immersive)
    })
    document.addEventListener("fullscreenchange", function () {
      // Leaving browser fullscreen (Esc, back gesture) leaves full-screen play too.
      if (!document.fullscreenElement && immersive) { optedOut = true; setImmersive(false) }
    })
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && immersive && !document.fullscreenElement) { optedOut = true; setImmersive(false) }
    })

    // Phones: the first tap inside the game goes full screen. The switch waits until the
    // tap has been handled, so the layout change can't redirect it to another spot.
    var auto = function () {
      var mode = gameRoot.getAttribute("data-fs")
      if (phone && !immersive && !optedOut && mode !== "own" && mode !== "manual") setImmersive(true)
    }
    gameRoot.addEventListener("click", function () { setTimeout(auto, 0) }, true)
    // Some games cancel the tap's click (swipe controls); catch those taps too.
    gameRoot.addEventListener("touchend", function () { setTimeout(auto, 80) }, true)
  }

  /* ---------- Search (shared matcher) ---------- */
  var GAMES = window.ZAAD_GAMES || []
  var BASE = document.body.getAttribute("data-root") || ""
  var BY_SLUG = {}
  GAMES.forEach(function (g) { BY_SLUG[g.slug] = g })

  function esc(str) {
    return String(str).replace(/[&<>"']/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] })
  }

  /** 0 = no match; higher = better. Every word typed must match somewhere. */
  function scoreGame(g, query) {
    var words = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return 1
    var title = g.title.toLowerCase()
    var hay = (g.title + " " + g.category + " " + g.tagline + " " + g.keywords).toLowerCase()
    var score = 0
    for (var i = 0; i < words.length; i++) {
      var w = words[i]
      if (title.indexOf(w) === 0) score += 10
      else if (title.indexOf(" " + w) !== -1 || title.indexOf("-" + w) !== -1) score += 6
      else if (title.indexOf(w) !== -1) score += 4
      else if (hay.indexOf(w) !== -1) score += 1
      else return 0
    }
    return score
  }

  /* ---------- Search dialog (header icon, Ctrl/Cmd+K or "/") ---------- */
  var dialog = $("#search-dialog")
  if (dialog && typeof dialog.showModal === "function") {
    var sInput = $("#search-input")
    var sList = $("#search-results")
    var results = [], active = 0

    var renderResults = function () {
      var q = sInput.value.trim()
      var browse = BASE + "games.html" + (q ? "?q=" + encodeURIComponent(q) : "")
      if (!results.length) {
        sList.innerHTML = '<li class="px-3 py-10 text-center text-sm text-muted-foreground">No games match “' + esc(q) + '”.<br>' +
          '<a class="mt-2 inline-block font-medium text-primary hover:underline" href="' + BASE + 'games.html">Browse all games</a></li>'
        sInput.removeAttribute("aria-activedescendant")
        return
      }
      sList.innerHTML = results.map(function (g, i) {
        return '<li role="option" id="sr-' + i + '" aria-selected="' + (i === active) + '">' +
          '<a href="' + BASE + "games/" + g.slug + '.html" class="flex items-center gap-3 rounded-xl px-3 py-2.5 ' + (i === active ? "bg-accent" : "hover:bg-muted") + '">' +
          '<span class="grid size-10 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-white ' + g.gradient + '"><i class="fa-solid ' + g.icon + '"></i></span>' +
          '<span class="min-w-0 flex-1"><span class="block font-medium">' + esc(g.title) + '</span><span class="block truncate text-sm text-muted-foreground">' + esc(g.tagline) + "</span></span>" +
          '<span class="badge badge-secondary">' + esc(g.category) + "</span></a></li>"
      }).join("") +
        '<li class="mt-1 border-t border-border px-3 pt-2 pb-1 text-xs text-muted-foreground"><a class="hover:text-foreground" href="' + browse + '">See all results on the games page <i class="fa-solid fa-arrow-right ml-1"></i></a></li>'
      sInput.setAttribute("aria-activedescendant", "sr-" + active)
    }

    var update = function () {
      var q = sInput.value.trim()
      results = GAMES.map(function (g) { return { g: g, s: scoreGame(g, q) } })
        .filter(function (x) { return x.s > 0 })
        .sort(function (a, b) { return b.s - a.s })
        .map(function (x) { return x.g })
      active = 0
      renderResults()
    }

    var openSearch = function () {
      if (dialog.open) return
      sInput.value = ""
      update()
      dialog.showModal()
      sInput.focus()
    }

    $$("[data-search-open]").forEach(function (el) {
      el.addEventListener("click", function (e) { e.preventDefault(); openSearch() })
    })
    sInput.addEventListener("input", update)
    sInput.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault()
        if (!results.length) return
        active = (active + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length
        renderResults()
        var el = $("#sr-" + active)
        if (el) el.scrollIntoView({ block: "nearest" })
      } else if (e.key === "Enter") {
        e.preventDefault()
        var q = sInput.value.trim()
        location.href = results.length ? BASE + "games/" + results[active].slug + ".html" : BASE + "games.html" + (q ? "?q=" + encodeURIComponent(q) : "")
      }
    })
    // A click on the dimmed backdrop closes the dialog.
    dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close() })

    document.addEventListener("keydown", function (e) {
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "")
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch() }
      else if (e.key === "/" && !typing && !dialog.open) {
        e.preventDefault()
        var pageSearch = $("#game-search")
        if (pageSearch) pageSearch.focus()
        else openSearch()
      }
    })
  }

  /* ---------- Games page: search + category filter (state kept in the URL) ---------- */
  var grid = $("#game-grid")
  if (grid) {
    var search = $("#game-search")
    var clearBtn = $("#search-clear")
    var chips = $$("[data-category]")
    var empty = $("#no-results")
    var params = new URLSearchParams(location.search)
    var state = { q: params.get("q") || "", category: params.get("category") || "" }

    var apply = function () {
      var shown = 0
      $$("[data-game]", grid).forEach(function (card) {
        var g = BY_SLUG[card.getAttribute("data-game")]
        var ok = !!g && (!state.category || g.category === state.category) && scoreGame(g, state.q) > 0
        card.classList.toggle("hidden", !ok)
        if (ok) shown++
      })
      var feed = $(".in-feed", grid)
      if (feed) feed.classList.toggle("hidden", shown <= 4)
      empty.classList.toggle("hidden", shown > 0)
      $("#no-results-text").textContent = state.q
        ? "No games match “" + state.q + "”" + (state.category ? " in " + state.category : "") + "."
        : "No games in this category yet."
      clearBtn.classList.toggle("hidden", !state.q)
      chips.forEach(function (c) { c.setAttribute("aria-pressed", String(c.getAttribute("data-category") === state.category)) })
      var sp = new URLSearchParams()
      if (state.q) sp.set("q", state.q)
      if (state.category) sp.set("category", state.category)
      var qs = sp.toString()
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""))
    }

    search.value = state.q
    search.addEventListener("input", function () { state.q = search.value; apply() })
    search.addEventListener("keydown", function (e) { if (e.key === "Escape") { search.value = ""; state.q = ""; apply() } })
    clearBtn.addEventListener("click", function () { search.value = ""; state.q = ""; apply(); search.focus() })
    chips.forEach(function (c) {
      c.addEventListener("click", function () { state.category = c.getAttribute("data-category"); apply() })
    })
    $("#clear-filters").addEventListener("click", function () { state = { q: "", category: "" }; search.value = ""; apply() })
    apply()
  }

  /* ---------- Contact form: opens the visitor's email app (no server needed) ---------- */
  var form = $("#contact-form")
  if (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault()
      var d = new FormData(form)
      var subject = "[" + d.get("topic") + "] message from " + d.get("name")
      var body = d.get("message") + "\n\n— " + d.get("name") + " (" + d.get("email") + ")"
      location.href = "mailto:" + form.getAttribute("data-email") + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body)
      Zaad.toast("Opening your email app…", "Just hit send to deliver your message.")
    })
  }
})()
