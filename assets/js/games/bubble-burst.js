/* Bubble Burst — ZaadGames. Aim, bounce, and pop groups of three or more. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  // Logical resolution; the canvas scales to fit.
  var COLS = 10, W = 360, H = 540
  // On a phone held upright, the field matches the screen's shape.
  var portrait = Zaad.phoneAspect(114)
  if (portrait) H = Math.round(W / portrait)
  var R = W / (2 * COLS + 1)            // bubble radius
  var ROW_H = R * Math.sqrt(3)          // hex row spacing
  // A taller field starts with a few more rows, so the challenge stays the same.
  var EXTRA_ROWS = Math.max(0, Math.round(((H - 540) / ROW_H) * 0.5))
  var SHOOT_Y = H - 46, LOSE_Y = SHOOT_Y - R * 2.6
  var SPEED = 820, MISSES_PER_DROP = 6
  var COLORS = ["#f43f5e", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#14b8a6"]
  var best = Zaad.best("bubble-burst")

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[420px] flex-col gap-4">' +
    '  <div class="flex items-stretch gap-2">' +
         Zaad.stat("Score", "bb-score", "[&>span:last-child]:text-primary") + Zaad.stat("Level", "bb-level") + Zaad.bestStat("bb-best") +
    "  </div>" +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border">' +
    '    <canvas class="block w-full cursor-crosshair touch-none" style="aspect-ratio:' + W + "/" + H + '" role="img" aria-label="Bubble Burst game area"></canvas>' +
    '    <div class="overlay" id="bb-overlay"></div>' +
    "  </div>" +
    '  <p class="text-center text-xs text-muted-foreground">Aim with the mouse or your finger and release to shoot. Tap the small bubble (or press Space) to swap.</p>' +
    "</div>"

  var canvas = root.querySelector("canvas")
  var ctx = canvas.getContext("2d")
  var overlay = document.getElementById("bb-overlay")
  var status = "idle", grid, parity, current, next, shot, angle = -Math.PI / 2, aiming = false
  var score, level, misses, effects, raf = 0, prev = 0

  /* ---------- Grid helpers ---------- */
  function offset(r) { return (r + parity) % 2 === 1 }
  function rowLen(r) { return offset(r) ? COLS - 1 : COLS }
  function pos(r, c) { return { x: R + c * 2 * R + (offset(r) ? R : 0), y: R + r * ROW_H } }
  function get(r, c) { return grid[r] && c >= 0 && c < rowLen(r) ? grid[r][c] : null }
  function neighbors(r, c) {
    var o = offset(r) ? 1 : 0
    return [[r, c - 1], [r, c + 1], [r - 1, c - 1 + o], [r - 1, c + o], [r + 1, c - 1 + o], [r + 1, c + o]]
      .filter(function (n) { return n[0] >= 0 && n[1] >= 0 && n[1] < rowLen(n[0]) })
  }
  function colorsLeft() {
    var set = {}
    grid.forEach(function (row) { row.forEach(function (v) { if (v !== null) set[v] = true }) })
    return Object.keys(set).map(Number)
  }
  function randomColor() {
    var left = colorsLeft()
    if (!left.length) left = [0]
    return left[Math.floor(Math.random() * left.length)]
  }

  function makeRow(r, nColors) {
    var row = []
    for (var c = 0; c < rowLen(r); c++) row.push(Math.floor(Math.random() * nColors))
    return row
  }

  function setupLevel() {
    var rows = Math.min(9, 4 + level) + EXTRA_ROWS, nColors = Math.min(6, 3 + Math.floor((level + 1) / 2))
    parity = 0
    grid = []
    for (var r = 0; r < rows; r++) grid.push(makeRow(r, nColors))
    misses = 0
    current = randomColor()
    next = randomColor()
    shot = null
    hud()
  }

  function hud() {
    document.getElementById("bb-score").textContent = score
    document.getElementById("bb-level").textContent = level
    var b = best.get()
    document.getElementById("bb-best").textContent = b === null ? "—" : b
  }

  /* ---------- Drawing ---------- */
  function bubble(x, y, color, alpha, scale) {
    var rr = R * (scale || 1) - 0.8
    ctx.globalAlpha = alpha == null ? 1 : alpha
    var g = ctx.createRadialGradient(x - rr * 0.35, y - rr * 0.35, rr * 0.1, x, y, rr)
    g.addColorStop(0, "rgba(255,255,255,0.85)")
    g.addColorStop(0.25, COLORS[color])
    g.addColorStop(1, shade(COLORS[color]))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, rr, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  }
  function shade(hex) {
    var n = parseInt(hex.slice(1), 16)
    var r = (n >> 16) * 0.62, g = ((n >> 8) & 255) * 0.62, b = (n & 255) * 0.62
    return "rgb(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + ")"
  }

  // Simulates the shot path for the aiming guide (with wall bounces).
  function tracePath() {
    var x = W / 2, y = SHOOT_Y, dx = Math.cos(angle), dy = Math.sin(angle), pts = [], dist = 0
    for (var i = 0; i < 900; i++) {
      x += dx * 4; y += dy * 4; dist += 4
      if (x < R) { x = R; dx = -dx }
      if (x > W - R) { x = W - R; dx = -dx }
      if (y < R || hits(x, y)) break
      if (dist % 16 < 4) pts.push([x, y])
    }
    return pts
  }
  function hits(x, y) {
    var rGuess = Math.round((y - R) / ROW_H)
    for (var r = Math.max(0, rGuess - 1); r <= rGuess + 1 && r < grid.length; r++) {
      for (var c = 0; c < rowLen(r); c++) {
        if (grid[r][c] === null || grid[r][c] === undefined) continue
        var p = pos(r, c)
        if ((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) < (2 * R * 0.88) * (2 * R * 0.88)) return true
      }
    }
    return false
  }

  function draw() {
    var scale = canvas.width / W
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    var bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, "#1c1838")
    bg.addColorStop(1, "#0d0b1a")
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // Danger line
    ctx.strokeStyle = "rgba(244,63,94,0.35)"
    ctx.setLineDash([6, 6])
    ctx.beginPath(); ctx.moveTo(0, LOSE_Y); ctx.lineTo(W, LOSE_Y); ctx.stroke()
    ctx.setLineDash([])

    if (!grid) return
    for (var r = 0; r < grid.length; r++)
      for (var c = 0; c < rowLen(r); c++)
        if (grid[r][c] !== null && grid[r][c] !== undefined) { var p = pos(r, c); bubble(p.x, p.y, grid[r][c]) }

    effects.forEach(function (f) { bubble(f.x, f.y, f.color, f.alpha, f.scale) })

    if (status === "running") {
      if (!shot) {
        ctx.fillStyle = "rgba(255,255,255,0.55)"
        tracePath().forEach(function (pt, i) { ctx.globalAlpha = Math.max(0.15, 1 - i / 30); ctx.beginPath(); ctx.arc(pt[0], pt[1], 2.2, 0, Math.PI * 2); ctx.fill() })
        ctx.globalAlpha = 1
      }
      // Launcher
      ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 6; ctx.lineCap = "round"
      ctx.beginPath(); ctx.moveTo(W / 2, SHOOT_Y); ctx.lineTo(W / 2 + Math.cos(angle) * 34, SHOOT_Y + Math.sin(angle) * 34); ctx.stroke()
      ctx.lineWidth = 1
      if (shot) bubble(shot.x, shot.y, shot.color)
      else bubble(W / 2, SHOOT_Y, current)
      bubble(W / 2 + 54, SHOOT_Y + 14, next, 1, 0.7)
      ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.font = "10px sans-serif"; ctx.textAlign = "center"
      ctx.fillText("next", W / 2 + 54, SHOOT_Y + 38)
      ctx.fillText(MISSES_PER_DROP - misses + " until drop", 48, SHOOT_Y + 20)
    }
  }

  /* ---------- Game logic ---------- */
  function snap(x, y) {
    var rGuess = Math.max(0, Math.round((y - R) / ROW_H)), bestCell = null, bestD = Infinity
    for (var r = Math.max(0, rGuess - 1); r <= rGuess + 1; r++) {
      while (grid.length <= r) grid.push(Array(rowLen(grid.length)).fill(null))
      for (var c = 0; c < rowLen(r); c++) {
        if (grid[r][c] !== null && grid[r][c] !== undefined) continue
        var p = pos(r, c), d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y)
        if (d < bestD) { bestD = d; bestCell = [r, c] }
      }
    }
    return bestCell
  }

  function connected(r, c, sameColorOnly) {
    var color = grid[r][c], seen = {}, stack = [[r, c]], out = []
    seen[r + "," + c] = true
    while (stack.length) {
      var cur = stack.pop()
      out.push(cur)
      neighbors(cur[0], cur[1]).forEach(function (n) {
        var k = n[0] + "," + n[1], v = get(n[0], n[1])
        if (seen[k] || v === null || v === undefined) return
        if (sameColorOnly && v !== color) return
        seen[k] = true
        stack.push(n)
      })
    }
    return out
  }

  function land(r, c, color) {
    grid[r][c] = color
    var group = connected(r, c, true)
    var popped = 0
    if (group.length >= 3) {
      group.forEach(function (g) {
        var p = pos(g[0], g[1])
        effects.push({ x: p.x, y: p.y, color: grid[g[0]][g[1]], alpha: 1, scale: 1, kind: "pop" })
        grid[g[0]][g[1]] = null
      })
      popped = group.length
      score += popped * 10
      // Anything no longer attached to the ceiling falls.
      var anchored = {}
      for (var cc = 0; cc < rowLen(0); cc++) {
        if (grid[0][cc] === null || grid[0][cc] === undefined) continue
        connected(0, cc, false).forEach(function (g) { anchored[g[0] + "," + g[1]] = true })
      }
      var dropped = 0
      for (var rr = 0; rr < grid.length; rr++) for (var c2 = 0; c2 < rowLen(rr); c2++) {
        if (grid[rr][c2] === null || grid[rr][c2] === undefined || anchored[rr + "," + c2]) continue
        var p2 = pos(rr, c2)
        effects.push({ x: p2.x, y: p2.y, color: grid[rr][c2], alpha: 1, scale: 1, kind: "fall", vy: -60 - Math.random() * 80, vx: (Math.random() - 0.5) * 80 })
        grid[rr][c2] = null
        dropped++
      }
      score += dropped * 20 * Math.max(1, dropped >> 1)
      misses = 0
    } else {
      misses++
    }
    // Trim empty trailing rows
    while (grid.length && grid[grid.length - 1].every(function (v) { return v === null || v === undefined })) grid.pop()

    if (!colorsLeft().length) {
      score += 500 * level
      hud()
      status = "between"
      setTimeout(function () { showOverlay("Board cleared! ✨", "Level " + level + " complete · +" + 500 * level + " bonus", "Next level", "fa-forward", function () { level++; setupLevel(); start() }) }, 500)
      return
    }
    if (misses >= MISSES_PER_DROP) dropCeiling()
    if (lost()) return gameOver()
    current = next
    next = randomColor()
    // If the colour to shoot no longer exists, pick one that does.
    var left = colorsLeft()
    if (left.indexOf(current) === -1) current = randomColor()
    hud()
  }

  function dropCeiling() {
    misses = 0
    parity ^= 1 // keep existing rows' offsets as everything shifts down
    var nColors = Math.min(6, 3 + Math.floor((level + 1) / 2))
    grid.unshift([])
    grid[0] = makeRow(0, nColors)
  }

  function lost() {
    for (var r = grid.length - 1; r >= 0; r--) {
      if (grid[r].some(function (v) { return v !== null && v !== undefined }) && pos(r, 0).y + R > LOSE_Y) return true
    }
    return false
  }

  function fire() {
    if (status !== "running" || shot) return
    var a = Math.max(-Math.PI + 0.12, Math.min(-0.12, angle))
    shot = { x: W / 2, y: SHOOT_Y, vx: Math.cos(a) * SPEED, vy: Math.sin(a) * SPEED, color: current }
  }

  function swap() {
    if (status !== "running" || shot) return
    var t = current; current = next; next = t
  }

  function loop(now) {
    var dt = Math.min(0.033, (now - prev) / 1000)
    prev = now
    if (shot) {
      // Sub-steps so fast shots can't tunnel through bubbles.
      var steps = Math.ceil((SPEED * dt) / (R * 0.5))
      for (var i = 0; i < steps && shot; i++) {
        shot.x += (shot.vx * dt) / steps
        shot.y += (shot.vy * dt) / steps
        if (shot.x < R) { shot.x = R; shot.vx = Math.abs(shot.vx) }
        if (shot.x > W - R) { shot.x = W - R; shot.vx = -Math.abs(shot.vx) }
        if (shot.y <= R || hits(shot.x, shot.y)) {
          var cell = snap(shot.x, Math.max(R, shot.y))
          var s = shot
          shot = null
          if (cell) land(cell[0], cell[1], s.color)
        }
      }
    }
    effects.forEach(function (f) {
      if (f.kind === "pop") { f.scale += dt * 3; f.alpha -= dt * 4 }
      else { f.vy += 1200 * dt; f.y += f.vy * dt; f.x += f.vx * dt; if (f.y > H) f.alpha = 0 }
    })
    effects = effects.filter(function (f) { return f.alpha > 0 })
    draw()
    if (status === "running" || status === "between" || effects.length) raf = requestAnimationFrame(loop)
  }

  function start() {
    status = "running"
    overlay.classList.add("hidden")
    cancelAnimationFrame(raf)
    prev = performance.now()
    raf = requestAnimationFrame(loop)
  }

  function newGame() { score = 0; level = 1; effects = []; setupLevel(); start() }

  function gameOver() {
    status = "over"
    var record = best.submit(score)
    hud()
    setTimeout(function () {
      showOverlay("The bubbles reached the line", 'Final score <strong class="text-foreground">' + score + "</strong> · level " + level + (record && score > 0 ? " — new personal best! 🎉" : ""), "Play again", "fa-rotate-right", newGame)
    }, 400)
  }

  function showOverlay(title, text, label, icon, action) {
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">' + title + "</p>" +
      '<p class="text-sm text-muted-foreground">' + text + "</p>" +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid ' + icon + '"></i> ' + label + "</button></div>"
    overlay.querySelector("button").addEventListener("click", function () { if (document.activeElement) document.activeElement.blur(); action() })
    overlay.classList.remove("hidden")
  }

  /* ---------- Input ---------- */
  function aimAt(e) {
    var rect = canvas.getBoundingClientRect()
    var x = ((e.clientX - rect.left) / rect.width) * W, y = ((e.clientY - rect.top) / rect.height) * H
    angle = Math.atan2(Math.min(y, SHOOT_Y - 10) - SHOOT_Y, x - W / 2)
    angle = Math.max(-Math.PI + 0.12, Math.min(-0.12, angle))
  }
  function onNext(e) {
    var rect = canvas.getBoundingClientRect()
    var x = ((e.clientX - rect.left) / rect.width) * W, y = ((e.clientY - rect.top) / rect.height) * H
    return Math.hypot(x - (W / 2 + 54), y - (SHOOT_Y + 14)) < R * 1.3
  }
  canvas.addEventListener("pointerdown", function (e) {
    if (status !== "running") return
    e.preventDefault()
    if (onNext(e)) { swap(); return }
    canvas.setPointerCapture(e.pointerId)
    aiming = true
    aimAt(e)
  })
  canvas.addEventListener("pointermove", function (e) { if (status === "running" && (aiming || e.pointerType === "mouse")) aimAt(e) })
  canvas.addEventListener("pointerup", function (e) { if (!aiming) return; aiming = false; aimAt(e); fire() })
  canvas.addEventListener("pointercancel", function () { aiming = false })
  window.addEventListener("keydown", function (e) {
    if (status !== "running") return
    var tag = (document.activeElement && document.activeElement.tagName) || ""
    if (tag === "INPUT" || tag === "BUTTON" || tag === "TEXTAREA") return
    if (e.code === "ArrowLeft") { angle = Math.max(-Math.PI + 0.12, angle - 0.05); e.preventDefault() }
    else if (e.code === "ArrowRight") { angle = Math.min(-0.12, angle + 0.05); e.preventDefault() }
    else if (e.code === "ArrowUp" || e.code === "Enter") { fire(); e.preventDefault() }
    else if (e.code === "Space") { swap(); e.preventDefault() }
  })

  new ResizeObserver(function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientWidth * (H / W) * dpr)
    draw()
  }).observe(canvas)

  Zaad.fit(canvas.parentElement, W / H)
  score = 0; level = 1; effects = []
  setupLevel()
  draw()
  showOverlay("Bubble Burst", "Match three or more bubbles of the same colour to pop them", "Start", "fa-play", function () { newGame() })
})()
