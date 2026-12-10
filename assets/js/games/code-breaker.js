/* Code Breaker — ZaadGames. Deduce the hidden colour code from exact and partial matches. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  // Every colour also has its own symbol, so the game works without telling colours apart.
  var PEGS = [
    { c: "#f43f5e", i: "fa-heart", n: "red heart" },
    { c: "#f59e0b", i: "fa-star", n: "amber star" },
    { c: "#22c55e", i: "fa-leaf", n: "green leaf" },
    { c: "#3b82f6", i: "fa-droplet", n: "blue drop" },
    { c: "#a855f7", i: "fa-moon", n: "purple moon" },
    { c: "#14b8a6", i: "fa-diamond", n: "teal diamond" },
    { c: "#ec4899", i: "fa-fire", n: "pink flame" },
    { c: "#e5e7eb", i: "fa-snowflake", n: "white snowflake" },
  ]
  var LEVELS = {
    easy: { label: "Easy", colors: 6, slots: 4, repeats: false, tries: 10 },
    hard: { label: "Hard", colors: 6, slots: 4, repeats: true, tries: 8 },
    expert: { label: "Expert", colors: 8, slots: 5, repeats: true, tries: 10 },
  }

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[440px] flex-col gap-3">' +
    '  <div class="flex flex-wrap items-center gap-2">' +
    '    <div class="seg">' + Object.keys(LEVELS).map(function (k) { return '<button type="button" data-level="' + k + '" aria-pressed="false">' + LEVELS[k].label + "</button>" }).join("") + "</div>" +
    '    <div class="ml-auto flex gap-2">' + Zaad.bestStat("cb-best") + "</div>" +
    "  </div>" +
    '  <p id="cb-status" class="text-center text-sm text-muted-foreground" aria-live="polite"></p>' +
    '  <div class="relative">' +
    '    <div id="cb-rows" class="flex flex-col gap-1.5 rounded-2xl border border-border p-2.5" style="background:#14112a"></div>' +
    '    <div class="overlay hidden rounded-2xl" id="cb-overlay"></div>' +
    "  </div>" +
    '  <div id="cb-palette" class="grid gap-2"></div>' +
    '  <div class="grid grid-cols-2 gap-2">' +
    '    <button type="button" id="cb-del" class="btn btn-outline h-12"><i class="fa-solid fa-delete-left"></i> Delete</button>' +
    '    <button type="button" id="cb-check" class="btn btn-primary h-12"><i class="fa-solid fa-check"></i> Check</button>' +
    "  </div>" +
    "</div>"

  var rowsEl = document.getElementById("cb-rows"), paletteEl = document.getElementById("cb-palette")
  var overlay = document.getElementById("cb-overlay"), statusEl = document.getElementById("cb-status")
  var level = "easy", cfg, secret, guesses, current, over, best

  function peg(k, size) {
    var p = PEGS[k]
    return '<span style="display:grid;place-items:center;width:' + size + "px;height:" + size + "px;border-radius:999px;background:" + p.c +
      ';color:rgba(0,0,0,0.55);font-size:' + Math.round(size * 0.42) + 'px;box-shadow:inset 0 2px 0 rgba(255,255,255,0.35)"><i class="fa-solid ' + p.i + '"></i></span>'
  }
  function hole(size, active) {
    return '<span style="display:block;width:' + size + "px;height:" + size + "px;border-radius:999px;background:rgba(255,255,255,0.06);border:2px " + (active ? "solid rgba(167,139,250,0.8)" : "dashed rgba(167,139,250,0.25)") + '"></span>'
  }

  // Exact = right colour, right place. Partial = right colour, wrong place.
  function score(guess) {
    var exact = 0, partial = 0, a = {}, b = {}
    for (var i = 0; i < cfg.slots; i++) {
      if (guess[i] === secret[i]) exact++
      else { a[secret[i]] = (a[secret[i]] || 0) + 1; b[guess[i]] = (b[guess[i]] || 0) + 1 }
    }
    for (var k in b) partial += Math.min(b[k], a[k] || 0)
    return { exact: exact, partial: partial }
  }

  function feedback(f) {
    var dots = ""
    for (var i = 0; i < cfg.slots; i++) {
      var style = i < f.exact ? "background:#f472b6" : i < f.exact + f.partial ? "border:2px solid #e9e7ff" : "background:rgba(255,255,255,0.08)"
      dots += '<span style="display:block;width:11px;height:11px;border-radius:999px;' + style + '"></span>'
    }
    return '<span style="display:grid;grid-template-columns:repeat(' + Math.ceil(cfg.slots / 2) + ',11px);gap:4px" aria-label="' + f.exact + " exact, " + f.partial + ' partial">' + dots + "</span>"
  }

  function render() {
    var size = cfg.slots === 5 ? 34 : 38, html = ""
    for (var r = 0; r < cfg.tries; r++) {
      var g = guesses[r], cells = ""
      for (var i = 0; i < cfg.slots; i++) {
        if (g) cells += peg(g.code[i], size)
        else if (r === guesses.length && !over) cells += current[i] === undefined ? hole(size, i === current.length) : '<button type="button" data-slot="' + i + '" aria-label="Remove ' + PEGS[current[i]].n + '">' + peg(current[i], size) + "</button>"
        else cells += hole(size, false)
      }
      var live = r === guesses.length && !over
      html += '<div style="display:flex;align-items:center;gap:10px;padding:5px 8px;border-radius:12px;' + (live ? "background:rgba(167,139,250,0.12)" : "") + '">' +
        '<span style="width:18px;font:600 12px Geist Mono,monospace;color:rgba(233,231,255,0.45)">' + (r + 1) + "</span>" +
        '<span style="display:flex;gap:8px;flex:1">' + cells + "</span>" + (g ? feedback(g.f) : "") + "</div>"
    }
    rowsEl.innerHTML = html
    paletteEl.style.gridTemplateColumns = "repeat(" + (cfg.colors > 6 ? 4 : 6) + ",minmax(0,1fr))"
    paletteEl.innerHTML = PEGS.slice(0, cfg.colors).map(function (p, k) {
      var used = !cfg.repeats && current.indexOf(k) !== -1
      return '<button type="button" data-peg="' + k + '" class="btn btn-outline h-12" aria-label="' + p.n + '"' + (used || over ? " disabled" : "") + ">" + peg(k, 28) + "</button>"
    }).join("")
    document.getElementById("cb-check").disabled = over || current.length !== cfg.slots
    var b = best.get()
    document.getElementById("cb-best").textContent = b === null ? "—" : b + (b === 1 ? " try" : " tries")
    statusEl.textContent = over ? "" : "Guess " + (guesses.length + 1) + " of " + cfg.tries + " · " + cfg.slots + " pegs from " + cfg.colors + " colours" + (cfg.repeats ? ", repeats allowed" : ", no repeats")
  }

  function add(k) {
    if (over || current.length >= cfg.slots || k >= cfg.colors) return
    if (!cfg.repeats && current.indexOf(k) !== -1) return
    current.push(k)
    render()
  }

  function check() {
    if (over || current.length !== cfg.slots) return
    var f = score(current)
    guesses.push({ code: current.slice(), f: f })
    current = []
    if (f.exact === cfg.slots) return end(true)
    if (guesses.length >= cfg.tries) return end(false)
    render()
  }

  function end(won) {
    over = true
    var record = won && best.submit(guesses.length)
    render()
    var code = '<span style="display:flex;gap:6px;justify-content:center">' + secret.map(function (k) { return peg(k, 30) }).join("") + "</span>"
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">' + (won ? "Code cracked!" : "Out of guesses") + "</p>" +
      '<p class="max-w-xs text-sm text-muted-foreground">' + (won ? "You solved it in <strong class=\"text-foreground\">" + guesses.length + "</strong> " + (guesses.length === 1 ? "guess" : "guesses") + (record ? " — new personal best!" : ".") : "The code was:") + "</p>" + code +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid fa-rotate-right"></i> New code</button></div>'
    overlay.querySelector("button").addEventListener("click", newGame)
    setTimeout(function () { overlay.classList.remove("hidden") }, 350)
  }

  function newGame() {
    cfg = LEVELS[level]
    best = Zaad.best("code-breaker-" + level, true)
    var pool = []
    for (var k = 0; k < cfg.colors; k++) pool.push(k)
    secret = []
    for (var i = 0; i < cfg.slots; i++) {
      var j = Math.floor(Math.random() * pool.length)
      secret.push(pool[j])
      if (!cfg.repeats) pool.splice(j, 1)
    }
    guesses = []; current = []; over = false
    overlay.classList.add("hidden")
    render()
  }

  paletteEl.addEventListener("click", function (e) { var b = e.target.closest("[data-peg]"); if (b) add(Number(b.getAttribute("data-peg"))) })
  rowsEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-slot]")
    if (!b) return
    current.splice(Number(b.getAttribute("data-slot")), 1)
    render()
  })
  document.getElementById("cb-del").addEventListener("click", function () { current.pop(); render() })
  document.getElementById("cb-check").addEventListener("click", check)
  window.addEventListener("keydown", function (e) {
    var t = e.target
    if (over || e.ctrlKey || e.metaKey || (t && t.tagName === "INPUT")) return
    if (/^(Digit|Numpad)[1-8]$/.test(e.code)) { e.preventDefault(); add(Number(e.code.slice(-1)) - 1) }
    else if (e.code === "Backspace") { e.preventDefault(); current.pop(); render() }
    else if (e.code === "Enter" && !(t && t.tagName === "BUTTON")) { e.preventDefault(); check() }
  })
  root.querySelectorAll("[data-level]").forEach(function (b) {
    b.addEventListener("click", function () {
      level = b.getAttribute("data-level")
      root.querySelectorAll("[data-level]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)) })
      newGame()
    })
  })

  root.querySelector('[data-level="easy"]').setAttribute("aria-pressed", "true")
  newGame()
})()
