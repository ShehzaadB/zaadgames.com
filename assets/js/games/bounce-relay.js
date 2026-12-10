/* Bounce Relay — ZaadGames. Bounce launched orbs, hop by hop, into the receiver. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  // Logical resolution; the canvas scales to fit. On a phone held upright the field is
  // taller: everything on the ground stays at the bottom and the orbs arc higher.
  var W = 480, H = 360
  var portrait = Zaad.phoneAspect(146)
  if (portrait) H = Math.round(W / portrait)
  var EXTRA = H - 360
  var FLOOR = H - 38, PAD_Y = H - 60
  var HOPS = [150, 232, 314]               // landing spots on the paddle line (3 bounces)
  var GOAL = { x: 404, y: H - 98 }         // receiver ring
  var EMIT = { x: 52, y: 96 + EXTRA * 0.45 } // emitter port
  var ARC_FIRST = 46 + EXTRA * 0.2, ARC = 104 + EXTRA * 0.45
  var PAD_HALF = 42, CATCH = 10, PAD_MIN = 96, PAD_MAX = 368, PAD_SPEED = 500
  var COLORS = ["#a78bfa", "#38bdf8", "#34d399", "#fbbf24", "#f472b6"]
  var best = Zaad.best("bounce-relay")

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[720px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-stretch gap-2">' +
         Zaad.stat("Score", "br-score", "[&>span:last-child]:text-primary") + Zaad.stat("Level", "br-level") +
    '    <div class="stat"><span>Lives</span><span id="br-lives" class="flex gap-1 text-rose-500"></span></div>' +
         Zaad.bestStat("br-best") +
    "  </div>" +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border">' +
    '    <canvas class="block w-full touch-none" style="aspect-ratio:' + W + "/" + H + '" role="img" aria-label="Bounce Relay game area"></canvas>' +
    '    <div class="overlay" id="br-overlay"></div>' +
    "  </div>" +
    '  <div class="grid grid-cols-2 gap-3 sm:hidden">' +
    '    <button type="button" id="br-left" class="btn btn-outline h-14 text-xl" aria-label="Move left"><i class="fa-solid fa-arrow-left"></i></button>' +
    '    <button type="button" id="br-right" class="btn btn-outline h-14 text-xl" aria-label="Move right"><i class="fa-solid fa-arrow-right"></i></button>' +
    "  </div>" +
    "</div>"

  var canvas = root.querySelector("canvas")
  var ctx = canvas.getContext("2d")
  var overlay = document.getElementById("br-overlay")
  var status = "idle", raf = 0, prev = 0, clock = 0
  var padX, items, effects, score, lives, level, delivered, spawnTimer, emitPulse, goalPulse, padFlash
  var keys = { left: false, right: false }, pointerX = null

  /* ---------- Difficulty ---------- */
  function hopTime() { return Math.max(0.6, 1.15 - (level - 1) * 0.05) }
  function spawnGap() { return Math.max(1.0, 2.4 - (level - 1) * 0.15) }
  function maxItems() { return Math.min(4, 1 + Math.ceil(level / 2)) }

  /* ---------- Orbs follow a chain of parabolic hops ---------- */
  // hop 0: emitter → first spot · hops 1..2: spot → spot · hop 3: last spot → receiver
  function hopPath(it) {
    var last = it.hop >= HOPS.length
    return {
      x0: it.hop === 0 ? EMIT.x : HOPS[it.hop - 1], y0: it.hop === 0 ? EMIT.y : PAD_Y,
      x1: last ? GOAL.x : HOPS[it.hop], y1: last ? GOAL.y : PAD_Y,
      h: it.hop === 0 ? ARC_FIRST : ARC,
    }
  }

  function landings(hop, t, dur, d) {
    var out = [], time = (1 - t) * dur
    for (var h = hop; h < HOPS.length; h++) { out.push({ t: time, x: HOPS[h] }); time += d }
    return out
  }

  // Only launch when a perfect player could still reach every upcoming landing.
  function fairToSpawn() {
    var d = hopTime(), all = landings(0, 0, d * 1.05, d)
    items.forEach(function (it) { if (it.hop < HOPS.length) all = all.concat(landings(it.hop, it.t, it.dur, it.d)) })
    all.sort(function (a, b) { return a.t - b.t })
    for (var i = 1; i < all.length; i++) {
      var travel = Math.max(0, Math.abs(all[i].x - all[i - 1].x) - (PAD_HALF + CATCH))
      if (all[i].t - all[i - 1].t < travel / PAD_SPEED) return false
    }
    return true
  }

  function spawn() {
    var gold = Math.random() < 0.08, d = hopTime()
    items.push({ gold: gold, color: gold ? "#facc15" : COLORS[Math.floor(Math.random() * COLORS.length)], hop: 0, t: 0, x: EMIT.x, y: EMIT.y, d: d, dur: d * 1.05, trail: [] })
    emitPulse = 1
  }

  function updateItems(dt) {
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i], p = hopPath(it)
      it.t += dt / it.dur
      var t = Math.min(1, it.t)
      it.x = p.x0 + (p.x1 - p.x0) * t
      it.y = p.y0 + (p.y1 - p.y0) * t - p.h * 4 * t * (1 - t)
      it.trail.push([it.x, it.y])
      if (it.trail.length > 10) it.trail.shift()
      if (it.t < 1) continue

      if (it.hop >= HOPS.length) {
        items.splice(i, 1)
        var pts = it.gold ? 50 : 10
        score += pts
        delivered++
        goalPulse = 1
        floatText(GOAL.x, GOAL.y - 34, "+" + pts, it.gold ? "#facc15" : "#e9e7ff")
        if (it.gold && lives < 3) { lives++; floatText(GOAL.x, GOAL.y - 54, "+1 life", "#f472b6") }
        if (delivered % 10 === 0) { level++; floatText(W / 2, 130 + EXTRA * 0.4, "Level " + level, "#a78bfa", 1.5) }
        hud()
      } else if (Math.abs(padX - it.x) <= PAD_HALF + CATCH) {
        it.hop++
        it.t = 0
        it.dur = it.d
        score += 1
        padFlash = 1
        effects.push({ type: "ring", x: it.x, y: PAD_Y, color: it.color, life: 0.3 })
        hud()
      } else {
        items.splice(i, 1)
        lives--
        shatter(it.x, FLOOR - 4, it.color)
        hud()
        if (lives <= 0) return gameOver()
      }
    }
  }

  function shatter(x, y, color) {
    for (var k = 0; k < 14; k++) {
      var a = Math.PI + Math.random() * Math.PI, sp = 60 + Math.random() * 140
      effects.push({ type: "spark", x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: color, life: 0.6 + Math.random() * 0.3 })
    }
    effects.push({ type: "flash", x: x, y: y, color: "#f43f5e", life: 0.35 })
  }

  function floatText(x, y, text, color, scale) { effects.push({ type: "text", x: x, y: y, text: text, color: color, life: 0.9, scale: scale || 1 }) }

  /* ---------- Drawing ---------- */
  function glowCircle(x, y, r, color, alpha) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color); g.addColorStop(1, "rgba(0,0,0,0)")
    ctx.globalAlpha = alpha == null ? 1 : alpha
    ctx.fillStyle = g
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    ctx.globalAlpha = 1
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r)
    else ctx.rect(x, y, w, h)
  }

  function draw() {
    var s = canvas.width / W
    ctx.setTransform(s, 0, 0, s, 0, 0)
    var bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, "#14112a"); bg.addColorStop(1, "#0b0a14")
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)

    // Subtle grid
    ctx.strokeStyle = "rgba(255,255,255,0.035)"; ctx.lineWidth = 1
    for (var gx = 0; gx <= W; gx += 24) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke() }
    for (var gy = 0; gy <= H; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke() }

    // Floor line + landing markers
    ctx.fillStyle = "rgba(167,139,250,0.18)"; ctx.fillRect(0, FLOOR, W, 1.5)
    HOPS.forEach(function (x) {
      glowCircle(x, FLOOR, 26, "rgba(167,139,250,0.35)", 0.8)
      ctx.fillStyle = "rgba(233,231,255,0.55)"; ctx.fillRect(x - 10, FLOOR - 1, 20, 3)
    })

    drawEmitter()
    drawGoal()

    // Orbs with trails
    items.forEach(function (it) {
      it.trail.forEach(function (pt, k) { glowCircle(pt[0], pt[1], 4 + k * 0.5, it.color, (k / it.trail.length) * 0.25) })
      glowCircle(it.x, it.y, it.gold ? 26 : 20, it.color, 0.45)
      var g = ctx.createRadialGradient(it.x - 3, it.y - 3, 1, it.x, it.y, 9)
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.35, it.color); g.addColorStop(1, it.color)
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(it.x, it.y, 9, 0, Math.PI * 2); ctx.fill()
      if (it.gold) { ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(it.x, it.y, 13, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1 }
      // Landing indicator on the floor
      ctx.fillStyle = "rgba(233,231,255," + (0.08 + 0.22 * (it.y / FLOOR)) + ")"
      ctx.beginPath(); ctx.ellipse(it.x, FLOOR + 6, 8, 2.5, 0, 0, Math.PI * 2); ctx.fill()
    })

    drawPaddle()

    effects.forEach(function (e) {
      if (e.type === "spark") {
        ctx.globalAlpha = Math.max(0, e.life)
        ctx.fillStyle = e.color; ctx.fillRect(e.x - 1.5, e.y - 1.5, 3, 3)
        ctx.globalAlpha = 1
      } else if (e.type === "flash") {
        glowCircle(e.x, e.y, 40 * (1.2 - e.life), e.color, e.life * 2)
      } else if (e.type === "ring") {
        ctx.globalAlpha = e.life * 3
        ctx.strokeStyle = e.color; ctx.lineWidth = 2
        ctx.beginPath(); ctx.ellipse(e.x, e.y, 18 + (0.3 - e.life) * 120, 4 + (0.3 - e.life) * 14, 0, 0, Math.PI * 2); ctx.stroke()
        ctx.globalAlpha = 1; ctx.lineWidth = 1
      } else if (e.type === "text") {
        ctx.globalAlpha = Math.min(1, e.life * 1.6)
        ctx.font = "600 " + Math.round(16 * e.scale) + "px Geist, system-ui, sans-serif"
        ctx.textAlign = "center"; ctx.textBaseline = "middle"
        ctx.fillStyle = e.color; ctx.fillText(e.text, e.x, e.y - (0.9 - e.life) * 26)
        ctx.globalAlpha = 1
      }
    })
  }

  function drawEmitter() {
    var x = 18, y = EMIT.y - 40, w = 44, h = 80
    glowCircle(EMIT.x, EMIT.y, 34 + emitPulse * 16, "rgba(167,139,250,0.55)", 0.5 + emitPulse * 0.5)
    var g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, "#2e2752"); g.addColorStop(1, "#1c1838")
    ctx.fillStyle = g; rr(x, y, w, h, 10); ctx.fill()
    ctx.strokeStyle = "rgba(167,139,250,0.5)"; ctx.lineWidth = 1.5; rr(x, y, w, h, 10); ctx.stroke()
    // Port
    ctx.fillStyle = "#0b0a14"; ctx.beginPath(); ctx.arc(EMIT.x - 6, EMIT.y, 10, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = "#a78bfa"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(EMIT.x - 6, EMIT.y, 10, 0, Math.PI * 2); ctx.stroke()
    // Status lights
    for (var k = 0; k < 3; k++) {
      ctx.fillStyle = k < lives ? "#34d399" : "rgba(255,255,255,0.12)"
      ctx.beginPath(); ctx.arc(x + 12 + k * 10, y + h - 12, 2.5, 0, Math.PI * 2); ctx.fill()
    }
    ctx.lineWidth = 1
    // Support column
    ctx.fillStyle = "rgba(167,139,250,0.12)"; ctx.fillRect(x + w / 2 - 3, y + h, 6, FLOOR - y - h)
  }

  function drawGoal() {
    var x = GOAL.x, y = GOAL.y
    glowCircle(x, y, 44 + goalPulse * 20, "rgba(56,189,248,0.5)", 0.45 + goalPulse * 0.55)
    ctx.strokeStyle = "rgba(56,189,248,0.9)"; ctx.lineWidth = 3
    ctx.beginPath(); ctx.ellipse(x, y, 24, 9, 0, 0, Math.PI * 2); ctx.stroke()
    ctx.strokeStyle = "rgba(233,231,255,0.35)"; ctx.lineWidth = 1
    ctx.beginPath(); ctx.ellipse(x, y, 30 + goalPulse * 8, 12 + goalPulse * 3, 0, 0, Math.PI * 2); ctx.stroke()
    // Pedestal
    var g = ctx.createLinearGradient(x, y + 8, x, FLOOR)
    g.addColorStop(0, "rgba(56,189,248,0.35)"); g.addColorStop(1, "rgba(56,189,248,0.04)")
    ctx.fillStyle = g
    ctx.beginPath(); ctx.moveTo(x - 20, y + 8); ctx.lineTo(x + 20, y + 8); ctx.lineTo(x + 28, FLOOR); ctx.lineTo(x - 28, FLOOR); ctx.closePath(); ctx.fill()
    ctx.lineWidth = 1
  }

  function drawPaddle() {
    var x = padX, w = PAD_HALF * 2
    glowCircle(x, PAD_Y + 2, PAD_HALF + 18, "rgba(167,139,250,0.5)", 0.35 + padFlash * 0.5)
    // Struts
    ctx.strokeStyle = "rgba(167,139,250,0.35)"; ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(x - PAD_HALF + 10, PAD_Y + 6); ctx.lineTo(x - PAD_HALF + 16, FLOOR); ctx.moveTo(x + PAD_HALF - 10, PAD_Y + 6); ctx.lineTo(x + PAD_HALF - 16, FLOOR); ctx.stroke()
    ctx.lineWidth = 1
    // Bar
    var g = ctx.createLinearGradient(x, PAD_Y - 4, x, PAD_Y + 6)
    g.addColorStop(0, "#f5f3ff"); g.addColorStop(1, "#a78bfa")
    ctx.fillStyle = g
    ctx.shadowColor = "#a78bfa"; ctx.shadowBlur = 12 + padFlash * 10
    rr(x - PAD_HALF, PAD_Y - 4 + padFlash * 2, w, 8, 4); ctx.fill()
    ctx.shadowBlur = 0
  }

  /* ---------- Loop ---------- */
  function loop(now) {
    var dt = Math.min(0.033, (now - prev) / 1000)
    prev = now
    clock += dt
    if (status === "running") {
      var dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
      if (dir) { padX += dir * PAD_SPEED * dt; pointerX = null }
      else if (pointerX !== null) {
        var d = pointerX - padX
        padX += Math.sign(d) * Math.min(Math.abs(d), PAD_SPEED * 1.6 * dt)
      }
      padX = Math.max(PAD_MIN, Math.min(PAD_MAX, padX))
      spawnTimer -= dt
      if (spawnTimer <= 0 && items.length < maxItems()) {
        if (fairToSpawn()) { spawn(); spawnTimer = spawnGap() * (0.8 + Math.random() * 0.4) }
        else spawnTimer = 0.08
      }
      updateItems(dt)
    }
    emitPulse = Math.max(0, emitPulse - dt * 3)
    goalPulse = Math.max(0, goalPulse - dt * 2.5)
    padFlash = Math.max(0, padFlash - dt * 5)
    effects.forEach(function (e) {
      e.life -= dt
      if (e.type === "spark") { e.vy += 400 * dt; e.x += e.vx * dt; e.y = Math.min(FLOOR, e.y + e.vy * dt) }
    })
    effects = effects.filter(function (e) { return e.life > 0 })
    draw()
    if (status === "running" || effects.length) raf = requestAnimationFrame(loop)
  }

  function hud() {
    document.getElementById("br-score").textContent = score
    document.getElementById("br-level").textContent = level
    var h = ""
    for (var i = 0; i < 3; i++) h += '<i class="fa-solid fa-heart' + (i < lives ? "" : " opacity-20") + '"></i>'
    document.getElementById("br-lives").innerHTML = h
    var b = best.get()
    document.getElementById("br-best").textContent = b === null ? "—" : b
  }

  function reset() {
    padX = HOPS[0]; items = []; effects = []; score = 0; lives = 3; level = 1; delivered = 0
    spawnTimer = 0.6; emitPulse = 0; goalPulse = 0; padFlash = 0
    hud()
  }

  function start() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur()
    reset()
    status = "running"
    overlay.classList.add("hidden")
    cancelAnimationFrame(raf)
    prev = performance.now()
    raf = requestAnimationFrame(loop)
  }

  function pause() {
    if (status !== "running") return
    status = "paused"
    showOverlay("Paused", "Press resume when you're ready.", "Resume", "fa-play", function () {
      status = "running"; overlay.classList.add("hidden"); prev = performance.now(); raf = requestAnimationFrame(loop)
    })
  }

  function gameOver() {
    status = "over"
    var record = best.submit(score)
    hud()
    setTimeout(function () {
      showOverlay("Out of lives", 'You relayed <strong class="text-foreground">' + delivered + "</strong> orb" + (delivered === 1 ? "" : "s") + " for " + score + " points" + (record && score > 0 ? " — new personal best!" : "") + ".", "Play again", "fa-rotate-right", start)
    }, 700)
  }

  function showOverlay(title, text, label, icon, action) {
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">' + title + "</p>" +
      '<p class="max-w-xs text-sm text-muted-foreground">' + text + "</p>" +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid ' + icon + '"></i> ' + label + "</button></div>"
    overlay.querySelector("button").addEventListener("click", action)
    overlay.classList.remove("hidden")
  }

  /* ---------- Input ---------- */
  function setKey(e, down) {
    if (e.code === "ArrowLeft" || e.code === "KeyA" || e.code === "Numpad4" || e.code === "Digit4") { keys.left = down; if (status === "running") e.preventDefault() }
    else if (e.code === "ArrowRight" || e.code === "KeyD" || e.code === "Numpad6" || e.code === "Digit6") { keys.right = down; if (status === "running") e.preventDefault() }
    else if (down && (e.code === "Space" || e.code === "KeyP") && status === "running") { e.preventDefault(); pause() }
  }
  window.addEventListener("keydown", function (e) { setKey(e, true) })
  window.addEventListener("keyup", function (e) { setKey(e, false) })
  function toLogicalX(e) { var r = canvas.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * W }
  canvas.addEventListener("pointermove", function (e) { if (status === "running") pointerX = toLogicalX(e) })
  canvas.addEventListener("pointerdown", function (e) { if (status === "running") { e.preventDefault(); pointerX = toLogicalX(e) } })
  ;[["br-left", "left"], ["br-right", "right"]].forEach(function (pair) {
    var btn = document.getElementById(pair[0])
    var on = function (e) { e.preventDefault(); keys[pair[1]] = true }
    var off = function () { keys[pair[1]] = false }
    btn.addEventListener("pointerdown", on)
    btn.addEventListener("pointerup", off)
    btn.addEventListener("pointerleave", off)
    btn.addEventListener("pointercancel", off)
  })
  document.addEventListener("visibilitychange", function () { if (document.hidden) pause() })

  new ResizeObserver(function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientWidth * (H / W) * dpr)
    draw()
  }).observe(canvas)

  Zaad.fit(canvas.parentElement, W / H)
  reset()
  draw()
  showOverlay("Bounce Relay", "Orbs launch from the emitter. Slide your paddle under each one to bounce it three times into the receiver.", "Start", "fa-play", start)
})()
