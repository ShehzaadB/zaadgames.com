/* Word Search — ZaadGames. Find hidden themed words by dragging across the grid. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var THEMES = {
    Animals: "ELEPHANT GIRAFFE TIGER ZEBRA MONKEY PANDA KOALA RABBIT TURTLE PARROT DOLPHIN PENGUIN OTTER CAMEL HORSE BEAVER FALCON LIZARD",
    Space: "PLANET GALAXY COMET ROCKET ORBIT METEOR NEBULA SATURN JUPITER MARS VENUS ASTEROID LUNAR SOLAR GRAVITY COSMOS CRATER ECLIPSE",
    Food: "PIZZA PASTA BURGER TACO SALAD BREAD CHEESE APPLE BANANA MANGO COOKIE WAFFLE NOODLE SUSHI CARROT TOMATO HONEY PEPPER",
    Sports: "SOCCER TENNIS HOCKEY GOLF RUGBY BOXING KARATE SKIING SURFING ROWING CYCLING ARCHERY FENCING DIVING BOWLING CRICKET SPRINT RELAY",
    Nature: "FOREST RIVER MOUNTAIN VALLEY MEADOW CANYON DESERT ISLAND FLOWER BREEZE STREAM GLACIER VOLCANO JUNGLE PRAIRIE LAGOON PEBBLE MOSS",
    Ocean: "CORAL SHARK WHALE OCTOPUS SQUID CRAB OYSTER SEAWEED TIDE WAVE ANCHOR HARBOR REEF SHELL STARFISH LOBSTER CURRENT SALMON",
    Music: "GUITAR PIANO VIOLIN DRUMS FLUTE TRUMPET MELODY RHYTHM CHORUS TEMPO HARMONY BASS CELLO OPERA BALLAD LYRICS CONCERT BANJO",
    Weather: "THUNDER RAINBOW STORM CLOUD SUNNY FROST SNOW BREEZE TORNADO HAIL DRIZZLE MIST FOGGY HUMID MONSOON BLIZZARD SLEET CYCLONE",
  }
  var LEVELS = {
    easy: { label: "Easy", size: 8, words: 6, dirs: [[0, 1], [1, 0]] },
    medium: { label: "Medium", size: 10, words: 8, dirs: [[0, 1], [1, 0], [1, 1], [-1, 1]] },
    hard: { label: "Hard", size: 12, words: 10, dirs: [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]] },
  }
  var COLORS = ["bg-rose-300", "bg-amber-300", "bg-lime-300", "bg-sky-300", "bg-violet-300", "bg-pink-300", "bg-emerald-300", "bg-orange-300", "bg-cyan-300", "bg-indigo-300"]
  var FILL = "AAAAABBCCDDDEEEEEEEFFGGHHHIIIIIJKLLLLMMNNNNNOOOOOPPQRRRRRSSSSSTTTTTTUUUVVWWXYYZ"
  var GRID_COLS = { 8: "grid-cols-8", 10: "grid-cols-10", 12: "grid-cols-12" }

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[820px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-center gap-2">' +
    '    <label class="flex items-center gap-2 text-sm font-medium"><span class="text-muted-foreground">Theme</span>' +
    '      <select id="ws-theme" class="input h-9 w-auto pr-8">' + Object.keys(THEMES).map(function (t) { return "<option>" + t + "</option>" }).join("") + "</select></label>" +
    '    <div class="seg">' + Object.keys(LEVELS).map(function (k) { return '<button type="button" data-level="' + k + '" aria-pressed="false">' + LEVELS[k].label + "</button>" }).join("") + "</div>" +
    '    <button type="button" id="ws-new" class="btn btn-primary ml-auto"><i class="fa-solid fa-plus"></i> New puzzle</button>' +
    "  </div>" +
    '  <div class="flex flex-col gap-4 md:flex-row md:items-start">' +
    '    <div class="relative mx-auto w-full max-w-[520px] md:mx-0 md:flex-1">' +
    '      <div id="ws-grid" class="grid aspect-square touch-none overflow-hidden rounded-xl border border-border bg-card font-mono font-semibold select-none" role="grid" aria-label="Word search grid"></div>' +
    '      <div id="ws-overlay" class="overlay hidden rounded-xl"></div>' +
    "    </div>" +
    '    <div class="flex w-full flex-col gap-3 md:w-60">' +
    '      <div class="grid grid-cols-3 gap-2">' + Zaad.stat("Found", "ws-found", "[&>span:last-child]:text-primary") + Zaad.stat("Time", "ws-time") + Zaad.bestStat("ws-best") + "</div>" +
    '      <ul id="ws-words" class="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl border border-border bg-background/60 p-3 text-sm font-medium md:grid-cols-1" aria-label="Words to find"></ul>' +
    '      <button type="button" id="ws-hint" class="btn btn-outline"><i class="fa-solid fa-lightbulb"></i> Hint</button>' +
    '      <p class="text-xs text-muted-foreground">Drag across letters — or tap the first and last letter of a word.</p>' +
    "    </div>" +
    "  </div>" +
    "</div>"

  var gridEl = document.getElementById("ws-grid")
  var overlay = document.getElementById("ws-overlay")
  var themeSel = document.getElementById("ws-theme")
  var level = "easy", best, size, letters, placed, found, cellColors, startAt, timer, done, hints
  var dragStart = null, dragEnd = null, dragging = false, tapStart = null

  function fmt(sec) { return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0") }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t } return a }

  function build() {
    var cfg = LEVELS[level]
    size = cfg.size
    var pool = shuffle(THEMES[themeSel.value].split(" ").filter(function (w) { return w.length <= size }))
    // Retry the whole layout if some word can't be placed.
    for (var attempt = 0; attempt < 50; attempt++) {
      letters = Array(size * size).fill("")
      placed = []
      for (var k = 0; k < pool.length && placed.length < cfg.words; k++) {
        var w = pool[k], ok = false
        for (var tries = 0; tries < 200 && !ok; tries++) {
          var d = cfg.dirs[Math.floor(Math.random() * cfg.dirs.length)]
          var r0 = Math.floor(Math.random() * size), c0 = Math.floor(Math.random() * size)
          var r1 = r0 + d[0] * (w.length - 1), c1 = c0 + d[1] * (w.length - 1)
          if (r1 < 0 || r1 >= size || c1 < 0 || c1 >= size) continue
          var cells = [], fits = true
          for (var i = 0; i < w.length; i++) {
            var idx = (r0 + d[0] * i) * size + c0 + d[1] * i
            if (letters[idx] && letters[idx] !== w[i]) { fits = false; break }
            cells.push(idx)
          }
          if (!fits) continue
          cells.forEach(function (idx, i) { letters[idx] = w[i] })
          placed.push({ word: w, cells: cells })
          ok = true
        }
      }
      if (placed.length === cfg.words) break
    }
    for (var n = 0; n < letters.length; n++) if (!letters[n]) letters[n] = FILL[Math.floor(Math.random() * FILL.length)]
    placed.sort(function (a, b) { return a.word < b.word ? -1 : 1 })
  }

  function cellsBetween(a, b) {
    var r0 = (a / size) | 0, c0 = a % size, r1 = (b / size) | 0, c1 = b % size
    var dr = r1 - r0, dc = c1 - c0
    var steps = Math.max(Math.abs(dr), Math.abs(dc))
    // Snap to the nearest straight line (horizontal, vertical or 45°).
    if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) {
      if (Math.abs(dr) > 2 * Math.abs(dc)) dc = 0
      else if (Math.abs(dc) > 2 * Math.abs(dr)) dr = 0
      else { var m = Math.min(Math.abs(dr), Math.abs(dc)); dr = Math.sign(dr) * m; dc = Math.sign(dc) * m }
      steps = Math.max(Math.abs(dr), Math.abs(dc))
    }
    var sr = Math.sign(dr), sc = Math.sign(dc), out = []
    for (var i = 0; i <= steps; i++) out.push((r0 + sr * i) * size + c0 + sc * i)
    return out
  }

  function render() {
    var sel = dragStart !== null && dragEnd !== null ? cellsBetween(dragStart, dragEnd) : tapStart !== null ? [tapStart] : []
    var fontSize = size <= 8 ? "text-[clamp(1rem,5vw,1.6rem)]" : size <= 10 ? "text-[clamp(0.85rem,4vw,1.35rem)]" : "text-[clamp(0.75rem,3.3vw,1.15rem)]"
    gridEl.className = "grid aspect-square touch-none overflow-hidden rounded-xl border border-border bg-card font-mono font-semibold select-none " + GRID_COLS[size] + " " + fontSize
    var html = ""
    for (var i = 0; i < letters.length; i++) {
      var cls = "grid place-items-center transition-colors"
      if (sel.indexOf(i) !== -1) cls += " bg-primary text-primary-foreground"
      else if (cellColors[i]) cls += " " + cellColors[i] + " text-neutral-900"
      html += '<div data-c="' + i + '" class="' + cls + '">' + letters[i] + "</div>"
    }
    gridEl.innerHTML = html
    document.getElementById("ws-words").innerHTML = placed.map(function (p, i) {
      var isFound = found.indexOf(p.word) !== -1
      return '<li class="flex items-center gap-2 ' + (isFound ? "text-muted-foreground line-through" : "") + '">' +
        '<span class="size-2.5 shrink-0 rounded-full ' + (isFound ? p.color : "bg-border") + '"></span>' + p.word + "</li>"
    }).join("")
    document.getElementById("ws-found").textContent = found.length + "/" + placed.length
    var b = best.get()
    document.getElementById("ws-best").textContent = b === null ? "—" : fmt(b)
  }

  function tick() { if (!done) document.getElementById("ws-time").textContent = fmt(Math.floor((Date.now() - startAt) / 1000)) }

  function trySelect(cells) {
    if (cells.length < 2) return false
    var str = cells.map(function (i) { return letters[i] }).join("")
    var rev = str.split("").reverse().join("")
    for (var k = 0; k < placed.length; k++) {
      var p = placed[k]
      if (found.indexOf(p.word) !== -1) continue
      // Forwards or backwards; if the word happens to appear twice, either copy counts.
      if (p.word === str || p.word === rev) {
        found.push(p.word)
        p.color = COLORS[(found.length - 1) % COLORS.length]
        cells.forEach(function (i) { cellColors[i] = p.color })
        if (found.length === placed.length) win()
        return true
      }
    }
    return false
  }

  function win() {
    done = true
    clearInterval(timer)
    var secs = Math.floor((Date.now() - startAt) / 1000)
    var record = hints === 0 && best.submit(secs)
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">All words found! 🎉</p>' +
      '<p class="text-sm text-muted-foreground">' + themeSel.value + " · " + LEVELS[level].label + " in " + fmt(secs) +
      (hints ? " · " + hints + " hint" + (hints > 1 ? "s" : "") : record ? " · new best time!" : "") + "</p>" +
      '<button type="button" data-again class="btn btn-primary btn-lg"><i class="fa-solid fa-plus"></i> New puzzle</button></div>'
    setTimeout(function () { overlay.classList.remove("hidden") }, 400)
  }

  function cellAt(e) {
    var el = document.elementFromPoint(e.clientX, e.clientY)
    el = el && el.closest ? el.closest("[data-c]") : null
    return el && gridEl.contains(el) ? Number(el.getAttribute("data-c")) : null
  }

  gridEl.addEventListener("pointerdown", function (e) {
    if (done) return
    var c = cellAt(e)
    if (c === null) return
    e.preventDefault()
    gridEl.setPointerCapture(e.pointerId)
    dragging = true
    dragStart = c; dragEnd = c
    render()
  })
  gridEl.addEventListener("pointermove", function (e) {
    if (!dragging) return
    var c = cellAt(e)
    if (c !== null && c !== dragEnd) { dragEnd = c; render() }
  })
  gridEl.addEventListener("pointerup", function () {
    if (!dragging) return
    dragging = false
    if (dragStart === dragEnd) {
      // Tap mode: first tap marks the start, second tap the end.
      if (tapStart === null) { tapStart = dragStart }
      else { var cells = cellsBetween(tapStart, dragStart); tapStart = null; trySelect(cells) }
    } else {
      tapStart = null
      trySelect(cellsBetween(dragStart, dragEnd))
    }
    dragStart = dragEnd = null
    render()
  })
  gridEl.addEventListener("pointercancel", function () { dragging = false; dragStart = dragEnd = null; render() })

  document.getElementById("ws-hint").addEventListener("click", function () {
    if (done) return
    var left = placed.filter(function (p) { return found.indexOf(p.word) === -1 })
    if (!left.length) return
    hints++
    var p = left[Math.floor(Math.random() * left.length)]
    var el = gridEl.querySelector('[data-c="' + p.cells[0] + '"]')
    if (el) {
      el.classList.add("ring-4", "ring-amber-400", "ring-inset")
      setTimeout(function () { el.classList.remove("ring-4", "ring-amber-400", "ring-inset") }, 1500)
    }
  })

  function newGame(l) {
    level = l || level
    best = Zaad.best("word-search-" + level, true)
    root.querySelectorAll("[data-level]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-level") === level)) })
    build()
    found = []; cellColors = {}; done = false; hints = 0; tapStart = null
    overlay.classList.add("hidden")
    startAt = Date.now()
    clearInterval(timer)
    timer = setInterval(tick, 500)
    tick()
    render()
  }

  root.querySelectorAll("[data-level]").forEach(function (b) { b.addEventListener("click", function () { newGame(b.getAttribute("data-level")) }) })
  themeSel.addEventListener("change", function () { newGame() })
  document.getElementById("ws-new").addEventListener("click", function () { newGame() })
  overlay.addEventListener("click", function (e) { if (e.target.closest("[data-again]")) newGame() })

  themeSel.value = Object.keys(THEMES)[Math.floor(Math.random() * Object.keys(THEMES).length)]
  newGame("easy")
})()
