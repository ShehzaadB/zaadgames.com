/* Drop Four — ZaadGames. Drop discs into the columns; line up four to win. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var COLS = 7, ROWS = 6, S = 60, TOP = 60, W = COLS * S, H = TOP + ROWS * S
  var YOU = 1, CPU = 2
  var COLOR = { 1: ["#f9a8d4", "#db2777"], 2: ["#fde68a", "#d97706"] }
  var MODES = [["easy", "Easy", "fa-robot"], ["medium", "Medium", "fa-robot"], ["hard", "Hard", "fa-robot"], ["pvp", "2 Players", "fa-user-group"]]
  var DEPTH = { easy: 2, medium: 4, hard: 7 }
  var ORDER = [3, 2, 4, 1, 5, 0, 6]

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[480px] flex-col gap-4">' +
    '  <div class="seg grid grid-cols-4 [&>button]:px-2 [&>button]:text-xs sm:[&>button]:text-sm">' +
         MODES.map(function (m) { return '<button type="button" data-mode="' + m[0] + '" aria-pressed="false"><span class="hidden sm:inline"><i class="fa-solid ' + m[2] + '"></i></span> ' + m[1] + "</button>" }).join("") +
    "  </div>" +
    '  <div class="grid grid-cols-3 gap-2">' +
    '    <div class="stat"><span id="df-al">You</span><span id="df-a" style="color:#ec4899">0</span></div>' +
    '    <div class="stat"><span>Draws</span><span id="df-d">0</span></div>' +
    '    <div class="stat"><span id="df-bl">Computer</span><span id="df-b" style="color:#f59e0b">0</span></div>' +
    "  </div>" +
    '  <p id="df-status" class="text-center font-medium" aria-live="polite"></p>' +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border">' +
    '    <canvas class="block w-full touch-none" style="aspect-ratio:' + W + "/" + H + '" role="img" aria-label="Drop Four board"></canvas>' +
    "  </div>" +
    '  <button type="button" id="df-reset" class="btn btn-outline btn-lg self-center"><i class="fa-solid fa-rotate-right"></i> <span>Restart</span></button>' +
    "</div>"

  var canvas = root.querySelector("canvas"), ctx = canvas.getContext("2d")
  var statusEl = document.getElementById("df-status"), resetBtn = document.getElementById("df-reset")
  var mode = "medium", board, turn, hover = null, drop, winLine, over, tally, aiTimer, thinking, raf = 0

  /* ---------- Rules ---------- */
  // board[c][r], r = 0 is the bottom row
  function freeRow(b, c) { for (var r = 0; r < ROWS; r++) if (!b[c][r]) return r; return -1 }
  function at(b, c, r) { return c >= 0 && c < COLS && r >= 0 && r < ROWS ? b[c][r] : -1 }

  function lineThrough(b, c, r) {
    var p = b[c][r], dirs = [[1, 0], [0, 1], [1, 1], [1, -1]]
    for (var d = 0; d < 4; d++) {
      var cells = [[c, r]], dc = dirs[d][0], dr = dirs[d][1], k
      for (k = 1; at(b, c + dc * k, r + dr * k) === p; k++) cells.push([c + dc * k, r + dr * k])
      for (k = 1; at(b, c - dc * k, r - dr * k) === p; k++) cells.push([c - dc * k, r - dr * k])
      if (cells.length >= 4) return cells
    }
    return null
  }

  function full(b) { for (var c = 0; c < COLS; c++) if (!b[c][ROWS - 1]) return false; return true }

  /* ---------- Computer player: alpha-beta search ---------- */
  function windowScore(a, b2, c, d, p) {
    var mine = 0, theirs = 0, cells = [a, b2, c, d]
    for (var i = 0; i < 4; i++) { if (cells[i] === p) mine++; else if (cells[i]) theirs++ }
    if (mine && theirs) return 0
    if (mine === 3) return 5
    if (mine === 2) return 2
    if (theirs === 3) return -6
    if (theirs === 2) return -2
    return 0
  }

  function evaluate(b, p) {
    var s = 0, c, r
    for (r = 0; r < ROWS; r++) s += (b[3][r] === p ? 3 : b[3][r] ? -3 : 0)
    for (c = 0; c < COLS; c++) for (r = 0; r < ROWS; r++) {
      if (c + 3 < COLS) s += windowScore(b[c][r], b[c + 1][r], b[c + 2][r], b[c + 3][r], p)
      if (r + 3 < ROWS) s += windowScore(b[c][r], b[c][r + 1], b[c][r + 2], b[c][r + 3], p)
      if (c + 3 < COLS && r + 3 < ROWS) s += windowScore(b[c][r], b[c + 1][r + 1], b[c + 2][r + 2], b[c + 3][r + 3], p)
      if (c + 3 < COLS && r - 3 >= 0) s += windowScore(b[c][r], b[c + 1][r - 1], b[c + 2][r - 2], b[c + 3][r - 3], p)
    }
    return s
  }

  function search(b, p, depth, alpha, beta) {
    if (full(b)) return 0
    if (depth === 0) return evaluate(b, p)
    for (var k = 0; k < COLS; k++) {
      var c = ORDER[k], r = freeRow(b, c)
      if (r < 0) continue
      b[c][r] = p
      var v = lineThrough(b, c, r) ? 10000 + depth : -search(b, 3 - p, depth - 1, -beta, -alpha)
      b[c][r] = 0
      if (v > alpha) alpha = v
      if (alpha >= beta) break
    }
    return alpha
  }

  function aiMove() {
    var legal = ORDER.filter(function (c) { return freeRow(board, c) >= 0 })
    if (mode === "easy" && Math.random() < 0.3) return legal[Math.floor(Math.random() * legal.length)]
    var b = board.map(function (col) { return col.slice() }), best = -Infinity, pick = legal[0]
    legal.forEach(function (c) {
      var r = freeRow(b, c)
      b[c][r] = CPU
      var v = lineThrough(b, c, r) ? 100000 : -search(b, YOU, DEPTH[mode] - 1, -Infinity, -best)
      b[c][r] = 0
      if (v > best) { best = v; pick = c }
    })
    return pick
  }

  /* ---------- Flow ---------- */
  function canHumanMove() { return !over && !drop && !thinking && (mode === "pvp" || turn === YOU) }

  function play(c) {
    var r = freeRow(board, c)
    if (r < 0) return
    drop = { c: c, r: r, p: turn, y: TOP - S / 2, v: 0 }
    loop()
  }

  function landed() {
    var d = drop
    board[d.c][d.r] = d.p
    drop = null
    var line = lineThrough(board, d.c, d.r)
    if (line) { winLine = line; over = true; tally[d.p]++ }
    else if (full(board)) { over = true; tally.draw++ }
    else turn = 3 - turn
    render()
    if (!over && mode !== "pvp" && turn === CPU) {
      thinking = true
      render()
      aiTimer = setTimeout(function () { thinking = false; play(aiMove()) }, 350)
    }
  }

  function loop() {
    cancelAnimationFrame(raf)
    var prev = performance.now()
    raf = requestAnimationFrame(function step(now) {
      var dt = Math.min(0.033, (now - prev) / 1000)
      prev = now
      if (drop) {
        var targetY = TOP + (ROWS - 1 - drop.r) * S + S / 2
        drop.v += 2600 * dt
        drop.y += drop.v * dt
        if (drop.y >= targetY) { drop.y = targetY; landed() }
      }
      draw()
      if (drop) raf = requestAnimationFrame(step)
    })
  }

  function render() {
    var pvp = mode === "pvp"
    document.getElementById("df-al").textContent = pvp ? "Pink" : "You"
    document.getElementById("df-bl").textContent = pvp ? "Gold" : "Computer"
    document.getElementById("df-a").textContent = tally[YOU]
    document.getElementById("df-b").textContent = tally[CPU]
    document.getElementById("df-d").textContent = tally.draw
    var name = function (p) { return pvp ? (p === YOU ? "Pink" : "Gold") : p === YOU ? "You" : "The computer" }
    statusEl.textContent = winLine
      ? (pvp ? name(board[winLine[0][0]][winLine[0][1]]) + " wins!" : board[winLine[0][0]][winLine[0][1]] === YOU ? "You win! Four in a row." : "The computer wins.")
      : over ? "Board full — it's a draw."
      : thinking ? "Computer is thinking…"
      : pvp ? name(turn) + " to move" : "Your move — pick a column"
    resetBtn.className = "btn btn-lg self-center " + (over ? "btn-primary" : "btn-outline")
    resetBtn.querySelector("span").textContent = over ? "Play again" : "Restart"
    draw()
  }

  /* ---------- Drawing ---------- */
  function piece(x, y, p, alpha) {
    var r = S * 0.4, g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r)
    g.addColorStop(0, COLOR[p][0]); g.addColorStop(1, COLOR[p][1])
    ctx.globalAlpha = alpha == null ? 1 : alpha
    ctx.shadowColor = COLOR[p][1]; ctx.shadowBlur = 10
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    ctx.shadowBlur = 0
    ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.stroke()
    ctx.globalAlpha = 1; ctx.lineWidth = 1
  }

  function draw() {
    var sc = canvas.width / W
    ctx.setTransform(sc, 0, 0, sc, 0, 0)
    var bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, "#14112a"); bg.addColorStop(1, "#0b0a14")
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)

    // Preview disc above the hovered column
    if (hover !== null && canHumanMove() && freeRow(board, hover) >= 0) {
      ctx.fillStyle = "rgba(167,139,250,0.08)"; ctx.fillRect(hover * S, TOP, S, ROWS * S)
      piece(hover * S + S / 2, TOP / 2, turn, 0.85)
    }

    if (drop) piece(drop.c * S + S / 2, drop.y, drop.p)

    // Board frame with holes
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, TOP, W, ROWS * S)
    for (var c = 0; c < COLS; c++) for (var r = 0; r < ROWS; r++) {
      var x = c * S + S / 2, y = TOP + (ROWS - 1 - r) * S + S / 2
      ctx.moveTo(x + S * 0.42, y); ctx.arc(x, y, S * 0.42, 0, Math.PI * 2, true)
    }
    var fg = ctx.createLinearGradient(0, TOP, 0, H)
    fg.addColorStop(0, "#2e2752"); fg.addColorStop(1, "#1c1838")
    ctx.fillStyle = fg; ctx.fill("evenodd")
    ctx.restore()

    for (c = 0; c < COLS; c++) for (r = 0; r < ROWS; r++) {
      var px = c * S + S / 2, py = TOP + (ROWS - 1 - r) * S + S / 2
      ctx.strokeStyle = "rgba(167,139,250,0.35)"
      ctx.beginPath(); ctx.arc(px, py, S * 0.42, 0, Math.PI * 2); ctx.stroke()
      if (board[c][r]) piece(px, py, board[c][r])
    }

    if (winLine) {
      ctx.strokeStyle = "#f5f3ff"; ctx.lineWidth = 3
      winLine.forEach(function (cell) {
        ctx.beginPath(); ctx.arc(cell[0] * S + S / 2, TOP + (ROWS - 1 - cell[1]) * S + S / 2, S * 0.44, 0, Math.PI * 2); ctx.stroke()
      })
      ctx.lineWidth = 1
    }
  }

  /* ---------- Input ---------- */
  function colAt(e) {
    var r = canvas.getBoundingClientRect()
    return Math.max(0, Math.min(COLS - 1, Math.floor(((e.clientX - r.left) / r.width) * COLS)))
  }
  canvas.addEventListener("pointermove", function (e) { if (e.pointerType === "mouse") { hover = colAt(e); draw() } })
  canvas.addEventListener("pointerleave", function () { hover = null; draw() })
  canvas.addEventListener("click", function (e) {
    if (!canHumanMove()) return
    var c = colAt(e)
    hover = c
    play(c)
  })
  window.addEventListener("keydown", function (e) {
    var t = e.target
    if (e.ctrlKey || e.metaKey || e.altKey || (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA"))) return
    if (!canHumanMove()) return
    if (/^Digit[1-7]$/.test(e.code)) { e.preventDefault(); hover = Number(e.code.slice(5)) - 1; play(hover) }
    else if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
      e.preventDefault()
      hover = Math.max(0, Math.min(COLS - 1, (hover === null ? 3 : hover) + (e.code === "ArrowLeft" ? -1 : 1)))
      draw()
    } else if ((e.code === "ArrowDown" || e.code === "Enter" || e.code === "Space") && hover !== null && t === document.body) { e.preventDefault(); play(hover) }
  })

  function reset() {
    clearTimeout(aiTimer)
    cancelAnimationFrame(raf)
    board = []
    for (var c = 0; c < COLS; c++) board.push(Array(ROWS).fill(0))
    turn = YOU; drop = null; winLine = null; over = false; thinking = false
    render()
  }

  function setMode(m) {
    mode = m
    tally = { 1: 0, 2: 0, draw: 0 }
    root.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === m)) })
    reset()
  }
  root.querySelectorAll("[data-mode]").forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")) }) })
  resetBtn.addEventListener("click", reset)

  new ResizeObserver(function () {
    var dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientWidth * (H / W) * dpr)
    draw()
  }).observe(canvas)

  setMode("medium")
})()
