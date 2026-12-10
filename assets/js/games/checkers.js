/* Checkers — ZaadGames. English draughts: forced captures, multi-jumps, kings. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var N = 8, S = 50, W = N * S
  var YOU = 1, CPU = -1 // piece sign; kings are ±2
  var MODES = [["easy", "Easy", "fa-robot"], ["medium", "Medium", "fa-robot"], ["hard", "Hard", "fa-robot"], ["pvp", "2 Players", "fa-user-group"]]
  var DEPTH = { easy: 2, medium: 5, hard: 7 }
  var DRAW_PLIES = 80 // 40 moves each with no capture and no man moved

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[480px] flex-col gap-4">' +
    '  <div class="seg grid grid-cols-4 [&>button]:px-2 [&>button]:text-xs sm:[&>button]:text-sm">' +
         MODES.map(function (m) { return '<button type="button" data-mode="' + m[0] + '" aria-pressed="false"><span class="hidden sm:inline"><i class="fa-solid ' + m[2] + '"></i></span> ' + m[1] + "</button>" }).join("") +
    "  </div>" +
    '  <div class="grid grid-cols-3 gap-2">' +
    '    <div class="stat"><span id="ck-al">You · Pink</span><span id="ck-a" style="color:#ec4899">12</span></div>' +
    '    <div class="stat"><span>Wins</span><span id="ck-w">0–0</span></div>' +
    '    <div class="stat"><span id="ck-bl">CPU · Cream</span><span id="ck-b">12</span></div>' +
    "  </div>" +
    '  <p id="ck-status" class="text-center font-medium" aria-live="polite"></p>' +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border">' +
    '    <canvas class="block aspect-square w-full touch-none" role="img" aria-label="Checkers board"></canvas>' +
    "  </div>" +
    '  <button type="button" id="ck-reset" class="btn btn-outline btn-lg self-center"><i class="fa-solid fa-rotate-right"></i> <span>Restart</span></button>' +
    "</div>"

  var canvas = root.querySelector("canvas"), ctx = canvas.getContext("2d")
  var statusEl = document.getElementById("ck-status"), resetBtn = document.getElementById("ck-reset")
  var mode = "medium", board, turn, selected, legal, quiet, over, winner, tally, aiTimer, thinking, anim, lastMove, raf = 0

  /* ---------- Rules ---------- */
  function dark(i) { return ((i >> 3) + (i & 7)) % 2 === 1 }
  function owner(v) { return v > 0 ? YOU : v < 0 ? CPU : 0 }
  function dirsFor(v) {
    var k = Math.abs(v) === 2
    if (k) return [[-1, -1], [-1, 1], [1, -1], [1, 1]]
    return v > 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]] // You move up the board, the computer down
  }
  function lastRow(v, r) { return (v === 1 && r === 0) || (v === -1 && r === N - 1) }

  function jumps(b, from, v, path, caps, out) {
    var r = from >> 3, c = from & 7, found = false
    dirsFor(v).forEach(function (d) {
      var mr = r + d[0], mc = c + d[1], lr = r + 2 * d[0], lc = c + 2 * d[1]
      if (lr < 0 || lr >= N || lc < 0 || lc >= N) return
      var mid = mr * 8 + mc, land = lr * 8 + lc
      if (owner(b[mid]) !== -owner(v) || b[land] || caps.indexOf(mid) !== -1) return
      found = true
      var nb = b.slice()
      nb[from] = 0; nb[land] = v
      var p2 = path.concat([land]), c2 = caps.concat([mid])
      // Reaching the far row as a man crowns it and ends the move.
      if (Math.abs(v) === 1 && lastRow(v, lr)) out.push({ path: p2, caps: c2 })
      else jumps(nb, land, v, p2, c2, out)
    })
    if (!found && caps.length) out.push({ path: path, caps: caps })
  }

  function movesFor(b, side) {
    var caps = [], steps = []
    for (var i = 0; i < 64; i++) {
      var v = b[i]
      if (owner(v) !== side) continue
      var js = []
      jumps(b, i, v, [i], [], js)
      js.forEach(function (m) { caps.push(m) })
      if (caps.length) continue
      dirsFor(v).forEach(function (d) {
        var r = (i >> 3) + d[0], c = (i & 7) + d[1]
        if (r >= 0 && r < N && c >= 0 && c < N && !b[r * 8 + c]) steps.push({ path: [i, r * 8 + c], caps: [] })
      })
    }
    return caps.length ? caps : steps // captures are compulsory
  }

  function apply(b, m) {
    var nb = b.slice(), from = m.path[0], to = m.path[m.path.length - 1], v = nb[from]
    nb[from] = 0
    m.caps.forEach(function (i) { nb[i] = 0 })
    if (Math.abs(v) === 1 && lastRow(v, to >> 3)) v *= 2
    nb[to] = v
    return nb
  }

  function count(b, side) { var n = 0; for (var i = 0; i < 64; i++) if (owner(b[i]) === side) n++; return n }

  /* ---------- Computer player ---------- */
  function evaluate(b, side) {
    var s = 0
    for (var i = 0; i < 64; i++) {
      var v = b[i]
      if (!v) continue
      var r = i >> 3, c = i & 7, val
      if (Math.abs(v) === 2) val = 165 + (c > 1 && c < 6 && r > 1 && r < 6 ? 6 : 0)
      else val = 100 + (v > 0 ? 7 - r : r) * 4 + ((v > 0 && r === 7) || (v < 0 && r === 0) ? 8 : 0) // advance; keep the back row
      s += owner(v) === side ? val : -val
    }
    return s
  }

  function search(b, side, depth, alpha, beta, ply) {
    var ms = movesFor(b, side)
    if (!ms.length) return -100000 + ply // no moves: this side loses
    if (depth <= 0 && !ms[0].caps.length) return evaluate(b, side)
    if (depth <= -6) return evaluate(b, side) // capture chains are followed a little further
    ms.sort(function (x, y) { return y.caps.length - x.caps.length })
    for (var k = 0; k < ms.length; k++) {
      var v = -search(apply(b, ms[k]), -side, depth - 1, -beta, -alpha, ply + 1)
      if (v > alpha) alpha = v
      if (alpha >= beta) break
    }
    return alpha
  }

  function aiMove() {
    var ms = movesFor(board, CPU)
    if (ms.length === 1) return ms[0]
    if (mode === "easy" && Math.random() < 0.4) return ms[Math.floor(Math.random() * ms.length)]
    var best = -Infinity, pick = ms[0], ties = 0
    ms.forEach(function (m) {
      var v = -search(apply(board, m), YOU, DEPTH[mode] - 1, -Infinity, best === -Infinity ? Infinity : 1 - best, 1)
      if (v > best) { best = v; pick = m; ties = 1 }
      else if (v === best && Math.random() < 1 / ++ties) pick = m
    })
    return pick
  }

  /* ---------- Flow ---------- */
  function play(m) {
    var v = board[m.path[0]]
    anim = { v: v, path: m.path, start: performance.now(), move: m }
    selected = -1
    loop()
  }

  function finishMove(m) {
    var man = Math.abs(board[m.path[0]]) === 1
    board = apply(board, m)
    lastMove = m
    quiet = m.caps.length || man ? 0 : quiet + 1
    turn = -turn
    legal = movesFor(board, turn)
    if (!legal.length) { over = true; winner = -turn; tally[winner === YOU ? "a" : "b"]++ }
    else if (quiet >= DRAW_PLIES) { over = true; winner = 0 }
    render()
    if (!over && mode !== "pvp" && turn === CPU) {
      thinking = true
      render()
      aiTimer = setTimeout(function () { thinking = false; play(aiMove()) }, 380)
    }
  }

  function loop() {
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(function step(now) {
      if (anim) {
        var segs = anim.path.length - 1, t = (now - anim.start) / (170 * segs)
        if (t >= 1) { var m = anim.move; anim = null; finishMove(m) }
      }
      draw()
      if (anim) raf = requestAnimationFrame(step)
    })
  }

  function render() {
    var pvp = mode === "pvp"
    document.getElementById("ck-al").textContent = pvp ? "Pink" : "You · Pink"
    document.getElementById("ck-bl").textContent = pvp ? "Cream" : "CPU · Cream"
    document.getElementById("ck-a").textContent = count(board, YOU)
    document.getElementById("ck-b").textContent = count(board, CPU)
    document.getElementById("ck-w").textContent = tally.a + "–" + tally.b
    var name = function (s) { return pvp ? (s === YOU ? "Pink" : "Cream") : s === YOU ? "You" : "The computer" }
    var msg
    if (over) msg = winner === 0 ? "Draw — 40 moves each with no capture." : pvp ? name(winner) + " wins!" : winner === YOU ? "You win!" : "The computer wins."
    else if (thinking) msg = "Computer is thinking…"
    else msg = (pvp ? name(turn) + " to move" : "Your move") + (legal.length && legal[0].caps.length ? " — you must capture" : "")
    statusEl.textContent = msg
    resetBtn.className = "btn btn-lg self-center " + (over ? "btn-primary" : "btn-outline")
    resetBtn.querySelector("span").textContent = over ? "Play again" : "Restart"
    draw()
  }

  /* ---------- Drawing ---------- */
  function center(i) { return [(i & 7) * S + S / 2, (i >> 3) * S + S / 2] }

  function piece(x, y, v) {
    var r = S * 0.38, you = v > 0
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
    if (you) { g.addColorStop(0, "#fbcfe8"); g.addColorStop(1, "#db2777") }
    else { g.addColorStop(0, "#fffbeb"); g.addColorStop(1, "#d6c7a1") }
    ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.beginPath(); ctx.arc(x, y + 2.5, r, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = you ? "rgba(255,255,255,0.45)" : "rgba(120,100,60,0.45)"; ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(x, y, r * 0.66, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1
    if (Math.abs(v) === 2) {
      // Crown
      ctx.fillStyle = you ? "#fff1f2" : "#92400e"
      ctx.beginPath()
      ctx.moveTo(x - 9, y + 5); ctx.lineTo(x - 10, y - 5); ctx.lineTo(x - 4, y); ctx.lineTo(x, y - 8)
      ctx.lineTo(x + 4, y); ctx.lineTo(x + 10, y - 5); ctx.lineTo(x + 9, y + 5); ctx.closePath(); ctx.fill()
    }
  }

  function draw() {
    var sc = canvas.width / W
    ctx.setTransform(sc, 0, 0, sc, 0, 0)
    for (var i = 0; i < 64; i++) {
      ctx.fillStyle = dark(i) ? "#1a1633" : "#2f2a52"
      ctx.fillRect((i & 7) * S, (i >> 3) * S, S, S)
    }
    if (lastMove) lastMove.path.forEach(function (i) { ctx.fillStyle = "rgba(244,114,182,0.12)"; ctx.fillRect((i & 7) * S, (i >> 3) * S, S, S) })

    var human = !over && !thinking && !anim && (mode === "pvp" || turn === YOU)
    if (human) {
      // Pieces that can move (only capturing pieces, when a capture is available)
      var movable = {}
      legal.forEach(function (m) { movable[m.path[0]] = true })
      Object.keys(movable).forEach(function (k) {
        var p = center(Number(k))
        ctx.strokeStyle = Number(k) === selected ? "#f5f3ff" : "rgba(167,139,250,0.7)"; ctx.lineWidth = Number(k) === selected ? 3 : 2
        ctx.beginPath(); ctx.arc(p[0], p[1], S * 0.45, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1
      })
      if (selected >= 0) legal.forEach(function (m) {
        if (m.path[0] !== selected) return
        var p = center(m.path[m.path.length - 1])
        ctx.fillStyle = "rgba(167,139,250,0.55)"; ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, Math.PI * 2); ctx.fill()
      })
    }
    for (i = 0; i < 64; i++) {
      if (!board[i] || (anim && i === anim.path[0])) continue
      if (anim && anim.move.caps.indexOf(i) !== -1) {
        var segs = anim.path.length - 1, done = ((performance.now() - anim.start) / 170) // segments finished
        if (anim.move.caps.indexOf(i) < done) continue
      }
      var c = center(i)
      piece(c[0], c[1], board[i])
    }
    if (anim) {
      var n = anim.path.length - 1, t = Math.min(0.999, (performance.now() - anim.start) / (170 * n)) * n
      var k = Math.floor(t), f = t - k, a = center(anim.path[k]), b = center(anim.path[k + 1])
      piece(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * (anim.move.caps.length ? 10 : 0), anim.v)
    }
  }

  /* ---------- Input ---------- */
  canvas.addEventListener("click", function (e) {
    if (over || thinking || anim || (mode !== "pvp" && turn !== YOU)) return
    var r = canvas.getBoundingClientRect()
    var c = Math.floor(((e.clientX - r.left) / r.width) * N), row = Math.floor(((e.clientY - r.top) / r.height) * N)
    if (c < 0 || c >= N || row < 0 || row >= N) return
    var i = row * 8 + c
    if (owner(board[i]) === turn) {
      selected = legal.some(function (m) { return m.path[0] === i }) ? i : -1
      return draw()
    }
    if (selected < 0) return
    var m = legal.filter(function (m) { return m.path[0] === selected && m.path[m.path.length - 1] === i })
    if (m.length) play(m[0])
  })

  function reset() {
    clearTimeout(aiTimer)
    cancelAnimationFrame(raf)
    board = Array(64).fill(0)
    for (var i = 0; i < 64; i++) {
      if (!dark(i)) continue
      if (i >> 3 < 3) board[i] = CPU
      else if (i >> 3 > 4) board[i] = YOU
    }
    turn = YOU; selected = -1; quiet = 0; over = false; winner = 0; thinking = false; anim = null; lastMove = null
    legal = movesFor(board, turn)
    render()
  }

  function setMode(m) {
    mode = m
    tally = { a: 0, b: 0 }
    root.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === m)) })
    reset()
  }
  root.querySelectorAll("[data-mode]").forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")) }) })
  resetBtn.addEventListener("click", reset)

  new ResizeObserver(function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = canvas.height = Math.round(canvas.clientWidth * dpr)
    draw()
  }).observe(canvas)

  setMode("medium")
})()
