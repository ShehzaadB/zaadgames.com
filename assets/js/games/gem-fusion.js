/* Gem Fusion — ZaadGames. Slide the board; matching gems fuse into the next tier. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var N = 4
  // Tier 1 → 11. Reaching the Crown (tier 11) wins; you can keep playing after.
  var TIERS = [
    null,
    { icon: "fa-circle", name: "Pebble", cls: "bg-slate-200 text-slate-500" },
    { icon: "fa-droplet", name: "Droplet", cls: "bg-sky-200 text-sky-600" },
    { icon: "fa-leaf", name: "Leaf", cls: "bg-emerald-300 text-emerald-800" },
    { icon: "fa-fire", name: "Ember", cls: "bg-orange-400 text-white" },
    { icon: "fa-bolt", name: "Spark", cls: "bg-yellow-400 text-yellow-900" },
    { icon: "fa-snowflake", name: "Frost", cls: "bg-cyan-500 text-white" },
    { icon: "fa-moon", name: "Moon", cls: "bg-indigo-500 text-white" },
    { icon: "fa-sun", name: "Sun", cls: "bg-amber-500 text-white" },
    { icon: "fa-star", name: "Star", cls: "bg-pink-500 text-white" },
    { icon: "fa-gem", name: "Gem", cls: "bg-violet-600 text-white" },
    { icon: "fa-crown", name: "Crown", cls: "bg-gradient-to-br from-amber-300 to-yellow-500 text-amber-900 ring-2 ring-amber-200" },
  ]
  var KEYS = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" }
  var best = Zaad.best("gem-fusion")

  var legend = TIERS.slice(1).map(function (t, i) {
    return '<span class="grid size-7 shrink-0 place-items-center rounded-md text-xs ' + t.cls + '" title="Tier ' + (i + 1) + ": " + t.name + '"><i class="fa-solid ' + t.icon + '"></i></span>'
  }).join('<i class="fa-solid fa-angle-right text-[10px] text-muted-foreground"></i>')

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[460px] flex-col gap-4">' +
    '  <div class="flex items-stretch gap-2">' +
         Zaad.stat("Score", "gf-score", "[&>span:last-child]:text-primary") + Zaad.stat("Top tier", "gf-top") + Zaad.bestStat("gf-best") +
    '    <button type="button" id="gf-new" class="btn btn-outline btn-icon ml-auto self-center" aria-label="New game" title="New game"><i class="fa-solid fa-rotate-right"></i></button>' +
    "  </div>" +
    '  <div id="gf-board" class="relative aspect-square w-full touch-none rounded-2xl bg-muted p-1.5 select-none" aria-label="Gem Fusion board" role="img">' +
    '    <div class="absolute inset-1.5 grid grid-cols-4 grid-rows-4">' + Array(16).join("x").split("x").map(function () { return '<div class="p-1.5"><div class="size-full rounded-xl bg-background/70"></div></div>' }).join("") + "</div>" +
    '    <div id="gf-tiles" class="absolute inset-1.5"></div>' +
    '    <div id="gf-overlay" class="overlay hidden rounded-2xl"></div>' +
    "  </div>" +
    '  <div class="flex flex-wrap items-center justify-center gap-1" aria-label="Fusion order">' + legend + "</div>" +
    "</div>"

  var tilesEl = document.getElementById("gf-tiles")
  var overlay = document.getElementById("gf-overlay")
  var grid, tiles, nextId, score, won, over, keepGoing

  function empty() {
    var out = []
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) if (!grid[r][c]) out.push([r, c])
    return out
  }

  function spawn() {
    var cells = empty()
    if (!cells.length) return
    var cell = cells[Math.floor(Math.random() * cells.length)]
    var t = { id: nextId++, tier: Math.random() < 0.9 ? 1 : 2, r: cell[0], c: cell[1], isNew: true }
    grid[cell[0]][cell[1]] = t
    tiles.push(t)
  }

  function canMove() {
    if (empty().length) return true
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var t = grid[r][c].tier
      if ((c < N - 1 && grid[r][c + 1].tier === t) || (r < N - 1 && grid[r + 1][c].tier === t)) return true
    }
    return false
  }

  function move(dir) {
    if (over || (won && !keepGoing)) return
    var moved = false, gained = 0
    var vertical = dir === "up" || dir === "down"
    var reverse = dir === "right" || dir === "down"
    tiles.forEach(function (t) { t.isNew = false; t.merged = false })
    var removed = []

    for (var line = 0; line < N; line++) {
      var cells = []
      for (var i = 0; i < N; i++) {
        var k = reverse ? N - 1 - i : i
        cells.push(vertical ? [k, line] : [line, k])
      }
      var items = cells.map(function (p) { return grid[p[0]][p[1]] }).filter(Boolean)
      var out = []
      for (var j = 0; j < items.length; j++) {
        var a = items[j], b = items[j + 1]
        if (b && a.tier === b.tier && a.tier < TIERS.length - 1) {
          a.tier += 1
          a.merged = true
          gained += a.tier * a.tier * 5
          b.mergeInto = a
          removed.push(b)
          out.push(a)
          j++
        } else out.push(a)
      }
      cells.forEach(function (p, idx) {
        var t = out[idx] || null
        if (grid[p[0]][p[1]] !== t) moved = true
        grid[p[0]][p[1]] = t
        if (t) { if (t.r !== p[0] || t.c !== p[1]) moved = true; t.r = p[0]; t.c = p[1] }
      })
      removed.forEach(function (t) { if (t.mergeInto) { t.r = t.mergeInto.r; t.c = t.mergeInto.c } })
    }
    if (!moved && !removed.length) return

    score += gained
    // Animate the absorbed tiles sliding into place, then drop them.
    render()
    setTimeout(function () {
      tiles = tiles.filter(function (t) { return removed.indexOf(t) === -1 })
      spawn()
      render()
      var top = Math.max.apply(null, tiles.map(function (t) { return t.tier }))
      if (top === TIERS.length - 1 && !won) {
        won = true
        best.submit(score)
        showOverlay("Crown forged! 👑", "You reached the top tier with " + score + " points.", true)
      } else if (!canMove()) {
        over = true
        var record = best.submit(score)
        showOverlay("No moves left", "Final score <strong class=\"text-foreground\">" + score + "</strong>" + (record && score > 0 ? " — new personal best! 🎉" : ""), false)
      }
      hud()
    }, 110)
  }

  // Keyed rendering: each tile keeps its element so moves animate as slides.
  var els = {}
  function render() {
    var seen = {}
    tiles.forEach(function (t) {
      seen[t.id] = true
      var el = els[t.id]
      var tier = TIERS[t.tier]
      if (!el) {
        el = document.createElement("div")
        el.className = "absolute top-0 left-0 size-1/4 p-1.5 transition-transform duration-100 ease-out"
        el.innerHTML = '<div class="grid size-full place-items-center rounded-xl text-[clamp(1.25rem,7vw,2.25rem)] shadow-sm"><i></i></div>'
        tilesEl.appendChild(el)
        els[t.id] = el
      }
      el.style.transform = "translate(" + t.c * 100 + "%," + t.r * 100 + "%)"
      el.style.zIndex = t.mergeInto ? 1 : 2
      var face = el.firstChild
      face.className = "grid size-full place-items-center rounded-xl text-[clamp(1.25rem,7vw,2.25rem)] shadow-sm " + tier.cls + (t.isNew ? " pop" : "") + (t.merged ? " fuse" : "")
      face.setAttribute("aria-label", tier.name)
      face.firstChild.className = "fa-solid " + tier.icon
    })
    Object.keys(els).forEach(function (id) {
      if (!seen[id]) { els[id].remove(); delete els[id] }
    })
    hud()
  }

  function hud() {
    document.getElementById("gf-score").textContent = score
    var top = tiles.length ? Math.max.apply(null, tiles.map(function (t) { return t.tier })) : 1
    document.getElementById("gf-top").innerHTML = '<i class="fa-solid ' + TIERS[top].icon + ' text-base"></i> ' + top
    var b = best.get()
    document.getElementById("gf-best").textContent = b === null ? "—" : b
  }

  function showOverlay(title, text, canContinue) {
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3">' +
      '<p class="font-heading text-2xl font-bold">' + title + "</p>" +
      '<p class="text-sm text-muted-foreground">' + text + "</p>" +
      '<div class="flex gap-2">' +
      (canContinue ? '<button type="button" data-continue class="btn btn-outline btn-lg">Keep going</button>' : "") +
      '<button type="button" data-restart class="btn btn-primary btn-lg"><i class="fa-solid fa-rotate-right"></i> New game</button>' +
      "</div></div>"
    overlay.classList.remove("hidden")
  }

  overlay.addEventListener("click", function (e) {
    if (e.target.closest("[data-restart]")) newGame()
    if (e.target.closest("[data-continue]")) { keepGoing = true; overlay.classList.add("hidden") }
  })

  function newGame() {
    grid = [[null, null, null, null], [null, null, null, null], [null, null, null, null], [null, null, null, null]]
    tiles = []; nextId = 1; score = 0; won = false; over = false; keepGoing = false
    Object.keys(els).forEach(function (id) { els[id].remove(); delete els[id] })
    overlay.classList.add("hidden")
    spawn(); spawn()
    render()
  }

  document.getElementById("gf-new").addEventListener("click", newGame)

  window.addEventListener("keydown", function (e) {
    var dir = KEYS[e.code]
    if (!dir) return
    var tag = (document.activeElement && document.activeElement.tagName) || ""
    if (tag === "INPUT" || tag === "TEXTAREA") return
    e.preventDefault()
    move(dir)
  })

  var touch = null
  var board = document.getElementById("gf-board")
  board.addEventListener("touchstart", function (e) { touch = { x: e.touches[0].clientX, y: e.touches[0].clientY } }, { passive: true })
  board.addEventListener("touchend", function (e) {
    if (!touch) return
    var dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y
    touch = null
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"))
  })

  newGame()
})()
