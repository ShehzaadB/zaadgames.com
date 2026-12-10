/* Mine Grid — ZaadGames. Uncover every safe square; numbers count the hidden mines next door. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var S = 40 // logical cell size
  var LEVELS = {
    easy: { label: "Easy", cols: 9, rows: 9, mines: 10 },
    medium: { label: "Medium", cols: 12, rows: 12, mines: 24 },
    hard: { label: "Hard", cols: 14, rows: 14, mines: 40 },
  }
  var NUM_COLORS = ["", "#7dd3fc", "#6ee7b7", "#fda4af", "#c4b5fd", "#fcd34d", "#5eead4", "#f9a8d4", "#e5e7eb"]
  var portrait = Zaad.phoneAspect(150)

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[520px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-center gap-2">' +
    '    <div class="seg">' + Object.keys(LEVELS).map(function (k) { return '<button type="button" data-level="' + k + '" aria-pressed="false">' + LEVELS[k].label + "</button>" }).join("") + "</div>" +
    '    <div class="seg ml-auto" role="group" aria-label="Tap action">' +
    '      <button type="button" data-tool="dig" aria-pressed="true"><i class="fa-solid fa-hand-pointer"></i> Dig</button>' +
    '      <button type="button" data-tool="flag" aria-pressed="false"><i class="fa-solid fa-flag"></i> Flag</button>' +
    "    </div>" +
    "  </div>" +
    '  <div class="flex flex-wrap items-stretch gap-2">' +
         Zaad.stat("Mines left", "mg-left", "[&>span:last-child]:text-primary") + Zaad.stat("Time", "mg-time") + Zaad.bestStat("mg-best") +
    '    <button type="button" id="mg-new" class="btn btn-outline ml-auto self-center"><i class="fa-solid fa-rotate-right"></i> New</button>' +
    "  </div>" +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border select-none">' +
    '    <canvas class="block w-full touch-none" role="img" aria-label="Mine Grid board"></canvas>' +
    '    <div class="overlay hidden" id="mg-overlay"></div>' +
    "  </div>" +
    '  <p class="text-center text-xs text-muted-foreground">' + (Zaad.phone ? "Tap to dig · long-press (or switch to Flag) to place a flag" : "Click to dig · right-click to flag · arrows + Space / F also work") + "</p>" +
    "</div>"

  var canvas = root.querySelector("canvas"), ctx = canvas.getContext("2d")
  var wrap = canvas.parentElement, overlay = document.getElementById("mg-overlay")
  var level = "easy", tool = "dig", best, cols, rows, mines, cells, started, over, won, startAt, timer, cursor, boom, refit

  /* ---------- Board ---------- */
  function idx(c, r) { return r * cols + c }
  function neighbours(i) {
    var c = i % cols, r = Math.floor(i / cols), out = []
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue
      var nc = c + dc, nr = r + dr
      if (nc >= 0 && nc < cols && nr >= 0 && nr < rows) out.push(idx(nc, nr))
    }
    return out
  }

  function setup() {
    var L = LEVELS[level]
    cols = L.cols; rows = L.rows; mines = L.mines
    if (portrait) {
      // A taller board on phones held upright, with the same density of mines.
      rows = Math.max(L.rows, Math.round(cols / portrait))
      mines = Math.round(L.mines * (rows / L.rows))
    }
    cells = []
    for (var i = 0; i < cols * rows; i++) cells.push({ mine: false, open: false, flag: false, n: 0 })
    started = false; over = false; won = false; boom = -1; cursor = idx(Math.floor(cols / 2), Math.floor(rows / 2))
    clearInterval(timer)
    best = Zaad.best("mine-grid-" + level + (portrait ? "-tall" : ""), true)
    canvas.style.aspectRatio = cols + "/" + rows
    if (refit) window.removeEventListener("resize", refit)
    refit = Zaad.fit(wrap, cols / rows)
    overlay.classList.add("hidden")
    resize()
    hud()
  }

  // Mines are placed on the first dig, never on or next to that square.
  function plant(safe) {
    var banned = neighbours(safe).concat([safe]), pool = []
    for (var i = 0; i < cells.length; i++) if (banned.indexOf(i) === -1) pool.push(i)
    for (var k = 0; k < mines && pool.length; k++) {
      var j = Math.floor(Math.random() * pool.length)
      cells[pool[j]].mine = true
      pool.splice(j, 1)
    }
    cells.forEach(function (cell, i) { cell.n = neighbours(i).filter(function (j) { return cells[j].mine }).length })
    started = true
    startAt = performance.now()
    timer = setInterval(hud, 250)
  }

  function open(i) {
    var stack = [i]
    while (stack.length) {
      var j = stack.pop(), cell = cells[j]
      if (cell.open || cell.flag) continue
      cell.open = true
      if (cell.mine) return false
      if (cell.n === 0) neighbours(j).forEach(function (k) { if (!cells[k].open) stack.push(k) })
    }
    return true
  }

  function dig(i) {
    if (over) return
    var cell = cells[i]
    if (!started) plant(i)
    if (cell.flag) return
    var ok
    if (cell.open) {
      // Chord: a number with all its flags placed opens the rest of its neighbours.
      var nb = neighbours(i), flags = nb.filter(function (j) { return cells[j].flag }).length
      if (!cell.n || flags !== cell.n) return
      ok = true
      nb.forEach(function (j) { if (!cells[j].open && !cells[j].flag && !open(j)) { ok = false; boom = j } })
    } else {
      ok = open(i)
      if (!ok) boom = i
    }
    if (!ok) return lose()
    if (cells.every(function (c) { return c.mine || c.open })) win()
    draw(); hud()
  }

  function flag(i) {
    if (over || cells[i].open) return
    cells[i].flag = !cells[i].flag
    if (navigator.vibrate && Zaad.phone) try { navigator.vibrate(15) } catch (e) {}
    draw(); hud()
  }

  function elapsed() { return started ? (performance.now() - startAt) / 1000 : 0 }

  function lose() {
    over = true
    clearInterval(timer)
    cells.forEach(function (c) { if (c.mine) c.open = true })
    draw(); hud()
    setTimeout(function () { showOverlay("Boom!", "You hit a mine. Every game starts with a fresh board, so have another go.") }, 600)
  }

  function win() {
    over = true; won = true
    clearInterval(timer)
    var t = Math.round(elapsed() * 10) / 10
    var record = best.submit(t)
    cells.forEach(function (c) { if (c.mine) c.flag = true })
    hud()
    setTimeout(function () { showOverlay("Board cleared!", LEVELS[level].label + ' in <strong class="text-foreground">' + t.toFixed(1) + "s</strong>" + (record ? " — new personal best!" : ".")) }, 300)
  }

  function showOverlay(title, text) {
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">' + title + "</p>" +
      '<p class="max-w-xs text-sm text-muted-foreground">' + text + "</p>" +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid fa-rotate-right"></i> Play again</button></div>'
    overlay.querySelector("button").addEventListener("click", setup)
    overlay.classList.remove("hidden")
  }

  function hud() {
    var flags = cells.filter(function (c) { return c.flag }).length
    document.getElementById("mg-left").textContent = mines - flags
    document.getElementById("mg-time").textContent = elapsed().toFixed(0) + "s"
    var b = best.get()
    document.getElementById("mg-best").textContent = b === null ? "—" : b.toFixed(1) + "s"
  }

  /* ---------- Drawing ---------- */
  function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h) }

  function draw() {
    var W = cols * S, H = rows * S, sc = canvas.width / W
    ctx.setTransform(sc, 0, 0, sc, 0, 0)
    ctx.fillStyle = "#0b0a14"; ctx.fillRect(0, 0, W, H)
    ctx.textAlign = "center"; ctx.textBaseline = "middle"
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i], x = (i % cols) * S, y = Math.floor(i / cols) * S
      if (c.open) {
        ctx.fillStyle = i === boom ? "#9f1239" : "#15122b"
        ctx.fillRect(x + 1, y + 1, S - 2, S - 2)
        if (c.mine) {
          ctx.fillStyle = "#f43f5e"; ctx.beginPath(); ctx.arc(x + S / 2, y + S / 2, S * 0.22, 0, Math.PI * 2); ctx.fill()
          ctx.fillStyle = "#fecdd3"; ctx.beginPath(); ctx.arc(x + S / 2 - 3, y + S / 2 - 3, 3, 0, Math.PI * 2); ctx.fill()
        } else if (c.n) {
          ctx.font = "700 20px Geist, system-ui, sans-serif"
          ctx.fillStyle = NUM_COLORS[c.n]; ctx.fillText(String(c.n), x + S / 2, y + S / 2 + 1)
        }
      } else {
        ctx.fillStyle = "#2e2758"; rr(x + 2, y + 2, S - 4, S - 4, 6); ctx.fill()
        ctx.fillStyle = "rgba(167,139,250,0.18)"; rr(x + 2, y + 2, S - 4, 6, 3); ctx.fill()
        if (c.flag) {
          ctx.fillStyle = "#f472b6"
          ctx.beginPath(); ctx.moveTo(x + 15, y + 10); ctx.lineTo(x + 28, y + 16); ctx.lineTo(x + 15, y + 22); ctx.closePath(); ctx.fill()
          ctx.fillStyle = "#e9e7ff"; ctx.fillRect(x + 14, y + 10, 2, 20)
          if (over && !won && !c.mine) { ctx.strokeStyle = "#f43f5e"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 8, y + 8); ctx.lineTo(x + S - 8, y + S - 8); ctx.stroke(); ctx.lineWidth = 1 }
        }
      }
    }
    if (!Zaad.phone && !over) {
      ctx.strokeStyle = "rgba(244,114,182,0.8)"; ctx.lineWidth = 2
      rr((cursor % cols) * S + 2, Math.floor(cursor / cols) * S + 2, S - 4, S - 4, 6); ctx.stroke(); ctx.lineWidth = 1
    }
  }

  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientWidth * (rows / cols) * dpr)
    draw()
  }
  new ResizeObserver(resize).observe(canvas)

  /* ---------- Input ---------- */
  function cellAt(e) {
    var r = canvas.getBoundingClientRect()
    var c = Math.floor(((e.clientX - r.left) / r.width) * cols), row = Math.floor(((e.clientY - r.top) / r.height) * rows)
    return c >= 0 && c < cols && row >= 0 && row < rows ? idx(c, row) : -1
  }
  var press = null
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault() })
  canvas.addEventListener("pointerdown", function (e) {
    var i = cellAt(e)
    if (i < 0 || over) return
    e.preventDefault()
    if (e.button === 2) { flag(i); return }
    // Long-press flags on touch screens
    press = { i: i, x: e.clientX, y: e.clientY, done: false, t: setTimeout(function () { if (press) { press.done = true; flag(i) } }, 420) }
  })
  canvas.addEventListener("pointermove", function (e) {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) { clearTimeout(press.t); press = null }
  })
  canvas.addEventListener("pointerup", function () {
    if (!press) return
    clearTimeout(press.t)
    var p = press
    press = null
    if (p.done) return
    cursor = p.i
    if (tool === "flag") flag(p.i)
    else dig(p.i)
  })
  canvas.addEventListener("pointercancel", function () { if (press) { clearTimeout(press.t); press = null } })

  window.addEventListener("keydown", function (e) {
    var t = e.target
    if (over || e.ctrlKey || e.metaKey || (t && t.tagName === "INPUT")) return
    var onButton = t && t.tagName === "BUTTON"
    var c = cursor % cols, r = Math.floor(cursor / cols), moved = true
    if (e.code === "ArrowLeft") c = Math.max(0, c - 1)
    else if (e.code === "ArrowRight") c = Math.min(cols - 1, c + 1)
    else if (e.code === "ArrowUp") r = Math.max(0, r - 1)
    else if (e.code === "ArrowDown") r = Math.min(rows - 1, r + 1)
    else moved = false
    if (moved) { e.preventDefault(); cursor = idx(c, r); draw(); return }
    if ((e.code === "Space" || e.code === "Enter") && !onButton) { e.preventDefault(); dig(cursor) }
    else if (e.code === "KeyF") { e.preventDefault(); flag(cursor) }
  })

  root.querySelectorAll("[data-level]").forEach(function (b) {
    b.addEventListener("click", function () {
      level = b.getAttribute("data-level")
      root.querySelectorAll("[data-level]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)) })
      setup()
    })
  })
  root.querySelectorAll("[data-tool]").forEach(function (b) {
    b.addEventListener("click", function () {
      tool = b.getAttribute("data-tool")
      root.querySelectorAll("[data-tool]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)) })
    })
  })
  document.getElementById("mg-new").addEventListener("click", setup)

  root.querySelector('[data-level="easy"]').setAttribute("aria-pressed", "true")
  setup()
})()
