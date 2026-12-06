/* Reversi — ZaadGames. Outflank and flip; most discs when the board fills wins. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var N = 8, S = 50, W = N * S // logical canvas size
  var DARK = 1, LIGHT = 2
  var MODES = [["easy", "Easy", "fa-robot"], ["medium", "Medium", "fa-robot"], ["hard", "Hard", "fa-robot"], ["pvp", "2 Players", "fa-user-group"]]
  var DEPTH = { easy: 1, medium: 3, hard: 5 }
  var DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
  // Positional weights: corners are gold, the squares next to them are traps.
  var WEIGHTS = [
    100, -20, 10, 5, 5, 10, -20, 100,
    -20, -50, -2, -2, -2, -2, -50, -20,
    10, -2, 1, 1, 1, 1, -2, 10,
    5, -2, 1, 0, 0, 1, -2, 5,
    5, -2, 1, 0, 0, 1, -2, 5,
    10, -2, 1, 1, 1, 1, -2, 10,
    -20, -50, -2, -2, -2, -2, -50, -20,
    100, -20, 10, 5, 5, 10, -20, 100]

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[480px] flex-col gap-4">' +
    '  <div class="seg grid grid-cols-4 [&>button]:px-2 [&>button]:text-xs sm:[&>button]:text-sm">' +
         MODES.map(function (m) { return '<button type="button" data-mode="' + m[0] + '" aria-pressed="false"><span class="hidden sm:inline"><i class="fa-solid ' + m[2] + '"></i></span> ' + m[1] + "</button>" }).join("") +
    "  </div>" +
    '  <div class="grid grid-cols-3 gap-2">' +
    '    <div class="stat [&>span:last-child]:text-primary"><span id="rv-dl">You · Dark</span><span id="rv-d">2</span></div>' +
    '    <div class="stat"><span>Wins</span><span id="rv-w">0–0</span></div>' +
    '    <div class="stat"><span id="rv-ll">CPU · Light</span><span id="rv-l">2</span></div>' +
    "  </div>" +
    '  <p id="rv-status" class="text-center font-medium" aria-live="polite"></p>' +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border">' +
    '    <canvas class="block aspect-square w-full touch-none" role="img" aria-label="Reversi board"></canvas>' +
    "  </div>" +
    '  <button type="button" id="rv-reset" class="btn btn-outline btn-lg self-center"><i class="fa-solid fa-rotate-right"></i> <span>Restart</span></button>' +
    "</div>"

  var canvas = root.querySelector("canvas"), ctx = canvas.getContext("2d")
  var statusEl = document.getElementById("rv-status"), resetBtn = document.getElementById("rv-reset")
  var mode = "medium", board, turn, last, flips, over, tally, aiTimer, thinking, note, raf = 0

  /* ---------- Rules ---------- */
  function flipsFor(b, i, p) {
    if (b[i]) return []
    var r0 = Math.floor(i / N), c0 = i % N, o = 3 - p, out = []
    for (var d = 0; d < 8; d++) {
      var r = r0 + DIRS[d][0], c = c0 + DIRS[d][1], line = []
      while (r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === o) { line.push(r * N + c); r += DIRS[d][0]; c += DIRS[d][1] }
      if (line.length && r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === p) out = out.concat(line)
    }
    return out
  }

  function moves(b, p) {
    var out = []
    for (var i = 0; i < N * N; i++) if (!b[i] && flipsFor(b, i, p).length) out.push(i)
    return out
  }

  function count(b, p) { var n = 0; for (var i = 0; i < b.length; i++) if (b[i] === p) n++; return n }

  /* ---------- Computer player: alpha-beta search ---------- */
  // Squares next to each corner are only risky while that corner is still empty.
  var NEAR = { 0: [1, 8, 9], 7: [6, 15, 14], 56: [57, 48, 49], 63: [62, 55, 54] }
  function evaluate(b, p) {
    var o = 3 - p, s = 0, i, own = 0, opp = 0
    for (i = 0; i < 64; i++) { if (b[i] === p) { s += WEIGHTS[i]; own++ } else if (b[i] === o) { s -= WEIGHTS[i]; opp++ } }
    for (var c in NEAR) {
      if (!b[c]) continue
      NEAR[c].forEach(function (j) { var w = 8 - WEIGHTS[j]; if (b[j] === p) s += w; else if (b[j] === o) s -= w })
    }
    var mob = moves(b, p).length - moves(b, o).length
    // Late in the game, the disc count matters more than position.
    return s + 6 * mob + (own + opp > 52 ? 4 * (own - opp) : 0)
  }

  function search(b, p, depth, alpha, beta, passed) {
    var ms = moves(b, p)
    if (!ms.length) {
      if (passed) { var diff = count(b, p) - count(b, 3 - p); return diff * 1000 }
      return -search(b, 3 - p, depth, -beta, -alpha, true)
    }
    if (depth === 0) return evaluate(b, p)
    ms.sort(function (x, y) { return WEIGHTS[y] - WEIGHTS[x] })
    for (var k = 0; k < ms.length; k++) {
      var nb = b.slice(), f = flipsFor(b, ms[k], p)
      nb[ms[k]] = p
      for (var j = 0; j < f.length; j++) nb[f[j]] = p
      var v = -search(nb, 3 - p, depth - 1, -beta, -alpha, false)
      if (v > alpha) alpha = v
      if (alpha >= beta) break
    }
    return alpha
  }

  function aiMove() {
    var ms = moves(board, LIGHT)
    if (mode === "easy" && Math.random() < 0.5) return ms[Math.floor(Math.random() * ms.length)]
    var empties = 64 - count(board, DARK) - count(board, LIGHT)
    var depth = mode === "hard" && empties <= 10 ? empties : DEPTH[mode]
    var best = -Infinity, pick = ms[0], ties = 0
    ms.forEach(function (m) {
      var nb = board.slice(), f = flipsFor(board, m, LIGHT)
      nb[m] = LIGHT
      f.forEach(function (j) { nb[j] = LIGHT })
      // Scores are whole numbers, so this window still returns exact values for ties.
      var v = -search(nb, DARK, depth - 1, -Infinity, best === -Infinity ? Infinity : 1 - best, false)
      if (v > best) { best = v; pick = m; ties = 1 }
      else if (v === best && Math.random() < 1 / ++ties) pick = m // vary play between equal moves
    })
    return pick
  }

  /* ---------- Flow ---------- */
  function play(i) {
    var f = flipsFor(board, i, turn), now = performance.now()
    board[i] = turn
    f.forEach(function (j) { board[j] = turn; flips[j] = now })
    flips[i] = now - 1000
    last = i
    turn = 3 - turn
    note = ""
    if (!moves(board, turn).length) {
      if (!moves(board, 3 - turn).length) return finish()
      note = (mode === "pvp" ? (turn === DARK ? "Dark has" : "Light has") : turn === DARK ? "You have" : "The computer has") + " no moves — pass."
      turn = 3 - turn
    }
    render()
    animate()
    if (mode !== "pvp" && turn === LIGHT) {
      thinking = true
      render()
      aiTimer = setTimeout(function () { thinking = false; play(aiMove()) }, 420)
    }
  }

  function finish() {
    over = true
    var d = count(board, DARK), l = count(board, LIGHT)
    if (d > l) tally.d++
    else if (l > d) tally.l++
    render()
    animate()
  }

  function render() {
    var d = count(board, DARK), l = count(board, LIGHT), pvp = mode === "pvp"
    document.getElementById("rv-dl").textContent = pvp ? "Dark" : "You · Dark"
    document.getElementById("rv-ll").textContent = pvp ? "Light" : "CPU · Light"
    document.getElementById("rv-d").textContent = d
    document.getElementById("rv-l").textContent = l
    document.getElementById("rv-w").textContent = tally.d + "–" + tally.l
    var msg
    if (over) msg = d === l ? "It's a draw, " + d + "–" + l + "." : pvp ? (d > l ? "Dark" : "Light") + " wins " + Math.max(d, l) + "–" + Math.min(d, l) + "!" : d > l ? "You win " + d + "–" + l + "!" : "The computer wins " + l + "–" + d + "."
    else if (thinking) msg = "Computer is thinking…"
    else msg = pvp ? (turn === DARK ? "Dark" : "Light") + " to move" : "Your move"
    statusEl.textContent = (note && !over ? note + " " : "") + msg
    resetBtn.className = "btn btn-lg self-center " + (over ? "btn-primary" : "btn-outline")
    resetBtn.querySelector("span").textContent = over ? "Play again" : "Restart"
    draw()
  }

  /* ---------- Drawing ---------- */
  function disc(x, y, r, p, squash) {
    ctx.save()
    ctx.translate(x, y); ctx.scale(Math.max(0.06, squash), 1)
    ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2
    var g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r)
    if (p === DARK) { g.addColorStop(0, "#4c4370"); g.addColorStop(1, "#0f0d1a") }
    else { g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#c4b5fd") }
    ctx.fillStyle = g
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill()
    ctx.shadowColor = "transparent"
    ctx.strokeStyle = p === DARK ? "rgba(167,139,250,0.55)" : "rgba(255,255,255,0.9)"; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.arc(0, 0, r - 1, 0, Math.PI * 2); ctx.stroke()
    ctx.restore()
  }

  function draw() {
    var sc = canvas.width / W, now = performance.now()
    ctx.setTransform(sc, 0, 0, sc, 0, 0)
    var bg = ctx.createLinearGradient(0, 0, W, W)
    bg.addColorStop(0, "#221c45"); bg.addColorStop(1, "#15122b")
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, W)
    ctx.fillStyle = "rgba(167,139,250,0.22)"
    for (var k = 1; k < N; k++) { ctx.fillRect(k * S - 0.5, 0, 1, W); ctx.fillRect(0, k * S - 0.5, W, 1) }
    // Star points
    ctx.fillStyle = "rgba(167,139,250,0.45)"
    ;[[2, 2], [2, 6], [6, 2], [6, 6]].forEach(function (p) { ctx.beginPath(); ctx.arc(p[1] * S, p[0] * S, 3, 0, Math.PI * 2); ctx.fill() })

    var human = !over && !thinking && (mode === "pvp" || turn === DARK)
    var hints = human ? moves(board, turn) : []
    hints.forEach(function (i) {
      ctx.fillStyle = turn === DARK ? "rgba(167,139,250,0.55)" : "rgba(245,243,255,0.5)"
      ctx.beginPath(); ctx.arc((i % N) * S + S / 2, Math.floor(i / N) * S + S / 2, 5, 0, Math.PI * 2); ctx.fill()
    })

    var animating = false
    for (var i = 0; i < 64; i++) {
      if (!board[i]) continue
      var x = (i % N) * S + S / 2, y = Math.floor(i / N) * S + S / 2
      var t = flips[i] ? (now - flips[i]) / 300 : 1, p = board[i], squash = 1
      if (t < 1) { animating = true; squash = Math.abs(Math.cos(t * Math.PI)); if (t < 0.5) p = 3 - p }
      disc(x, y, S * 0.4, p, squash)
    }
    if (last !== null) {
      ctx.strokeStyle = "#f472b6"; ctx.lineWidth = 2
      ctx.beginPath(); ctx.arc((last % N) * S + S / 2, Math.floor(last / N) * S + S / 2, 4, 0, Math.PI * 2); ctx.stroke()
      ctx.lineWidth = 1
    }
    return animating
  }

  function animate() {
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(function step() { if (draw()) raf = requestAnimationFrame(step) })
  }

  /* ---------- Input ---------- */
  canvas.addEventListener("click", function (e) {
    if (over || thinking || (mode !== "pvp" && turn !== DARK)) return
    var r = canvas.getBoundingClientRect()
    var c = Math.floor(((e.clientX - r.left) / r.width) * N), row = Math.floor(((e.clientY - r.top) / r.height) * N)
    if (c < 0 || c >= N || row < 0 || row >= N) return
    var i = row * N + c
    if (flipsFor(board, i, turn).length) play(i)
  })

  function reset() {
    clearTimeout(aiTimer)
    board = Array(64).fill(0)
    board[27] = LIGHT; board[28] = DARK; board[35] = DARK; board[36] = LIGHT
    flips = {}; turn = DARK; last = null; over = false; thinking = false; note = ""
    render()
  }

  function setMode(m) {
    mode = m
    tally = { d: 0, l: 0 }
    root.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === m)) })
    reset()
  }
  root.querySelectorAll("[data-mode]").forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")) }) })
  resetBtn.addEventListener("click", reset)

  new ResizeObserver(function () {
    var dpr = window.devicePixelRatio || 1
    canvas.width = canvas.height = Math.round(canvas.clientWidth * dpr)
    draw()
  }).observe(canvas)

  setMode("medium")
})()
