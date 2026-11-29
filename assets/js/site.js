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

  /* ---------- Games page: search + category filter (state kept in the URL) ---------- */
  var grid = $("#game-grid")
  if (grid) {
    var search = $("#game-search")
    var chips = $$("[data-category]")
    var empty = $("#no-results")
    var params = new URLSearchParams(location.search)
    var state = { q: params.get("q") || "", category: params.get("category") || "" }

    var apply = function () {
      var q = state.q.trim().toLowerCase()
      var shown = 0
      $$("[data-game]", grid).forEach(function (card) {
        var ok = (!state.category || card.getAttribute("data-cat") === state.category) &&
          (!q || card.getAttribute("data-text").indexOf(q) !== -1)
        card.classList.toggle("hidden", !ok)
        if (ok) shown++
      })
      var feed = $(".in-feed", grid)
      if (feed) feed.classList.toggle("hidden", shown <= 4)
      empty.classList.toggle("hidden", shown > 0)
      chips.forEach(function (c) { c.setAttribute("aria-pressed", String(c.getAttribute("data-category") === state.category)) })
      var sp = new URLSearchParams()
      if (state.q) sp.set("q", state.q)
      if (state.category) sp.set("category", state.category)
      var qs = sp.toString()
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""))
    }

    search.value = state.q
    search.addEventListener("input", function () { state.q = search.value; apply() })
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
