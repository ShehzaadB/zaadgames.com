/* ZaadGames — shared site behaviour. Plain JavaScript, no dependencies. */
(function () {
  "use strict"

  var $ = function (sel, root) { return (root || document).querySelector(sel) }
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)) }

  /* ---------- Helpers shared with the games ---------- */
  window.Zaad = {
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

  /* ---------- Fullscreen game frame ---------- */
  var fsBtn = $("[data-fullscreen]")
  var frame = $("#game-frame")
  if (fsBtn && frame && frame.requestFullscreen) {
    fsBtn.addEventListener("click", function () {
      if (document.fullscreenElement) document.exitFullscreen()
      else frame.requestFullscreen()
    })
    document.addEventListener("fullscreenchange", function () {
      var on = document.fullscreenElement === frame
      fsBtn.querySelector("i").className = "fa-solid " + (on ? "fa-compress" : "fa-expand")
      fsBtn.setAttribute("aria-label", on ? "Exit fullscreen" : "Fullscreen")
    })
  } else if (fsBtn) {
    fsBtn.remove()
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
