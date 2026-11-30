/* Snack Bounce — ZaadGames. Bounce falling snacks across the kitchen into the basket. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  // Logical resolution; the canvas scales to fit.
  var W = 480, H = 360, FLOOR = 318, BAND_Y = 296
  var HOPS = [118, 208, 298, 388]          // where snacks land on the trampoline
  var BASKET_X = 448, BASKET_Y = 270
  var WINDOW = { x: 46, y: 92 }            // where the baker tosses from
  var PAD_HALF = 36, PAD_MIN = 70, PAD_MAX = 420, PAD_SPEED = 430
  // Font Awesome glyphs (solid) drawn straight onto the canvas.
  var SNACKS = [
    { ch: "", color: "#c2410c" }, // cookie
    { ch: "", color: "#dc2626" }, // apple
    { ch: "", color: "#f59e0b" }, // pizza slice
    { ch: "", color: "#ec4899" }, // ice cream
    { ch: "", color: "#eab308" }, // cheese
    { ch: "", color: "#b45309" }, // bread
    { ch: "", color: "#ea580c" }, // carrot
    { ch: "", color: "#facc15" }, // lemon
    { ch: "", color: "#92400e" }, // drumstick
    { ch: "", color: "#e11d48" }, // candy cane
  ]
  var GOLD = { ch: "", color: "#fbbf24", gold: true } // bonus star
  var FA = '"Font Awesome 6 Free"'
  var best = Zaad.best("snack-bounce")

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[720px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-stretch gap-2">' +
         Zaad.stat("Score", "sb-score", "[&>span:last-child]:text-primary") + Zaad.stat("Level", "sb-level") +
    '    <div class="stat"><span>Lives</span><span id="sb-lives" class="flex gap-1 text-rose-500"></span></div>' +
         Zaad.bestStat("sb-best") +
    "  </div>" +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border">' +
    '    <canvas class="block aspect-[4/3] w-full touch-none" role="img" aria-label="Snack Bounce game area"></canvas>' +
    '    <div class="overlay" id="sb-overlay"></div>' +
    "  </div>" +
    '  <div class="grid grid-cols-2 gap-3 sm:hidden">' +
    '    <button type="button" id="sb-left" class="btn btn-outline h-14 text-xl" aria-label="Move left"><i class="fa-solid fa-arrow-left"></i></button>' +
    '    <button type="button" id="sb-right" class="btn btn-outline h-14 text-xl" aria-label="Move right"><i class="fa-solid fa-arrow-right"></i></button>' +
    "  </div>" +
    "</div>"

  var canvas = root.querySelector("canvas")
  var ctx = canvas.getContext("2d")
  var overlay = document.getElementById("sb-overlay")
  var status = "idle", raf = 0, prev = 0
  var padX, items, effects, score, lives, level, caught, spawnTimer, tossAnim, keys = { left: false, right: false }, pointerX = null

  /* ---------- Difficulty ---------- */
  function hopTime() { return Math.max(0.52, 1.08 - (level - 1) * 0.06) }
  function spawnGap() { return Math.max(0.95, 2.7 - (level - 1) * 0.18) }
  function maxItems() { return Math.min(5, 1 + Math.ceil(level / 2)) }

  /* ---------- Items: each one follows a chain of parabolic hops ---------- */
  function spawn() {
    var kind = Math.random() < 0.08 ? GOLD : SNACKS[Math.floor(Math.random() * SNACKS.length)]
    var d = hopTime()
    items.push({ kind: kind, hop: 0, t: 0, x: WINDOW.x, y: WINDOW.y, spin: Math.random() * 6, d: d, dur: d * 1.05 })
    tossAnim = 0.35
  }

  // Upcoming trampoline landings for one snack: [{ t: seconds from now, x }]
  function landings(hop, t, dur, d) {
    var out = [], time = (1 - t) * dur
    for (var h = hop; h < HOPS.length; h++) { out.push({ t: time, x: HOPS[h] }); time += d }
    return out
  }

  // Only toss a new snack if a perfect player could still reach every landing in time.
  function fairToSpawn() {
    var d = hopTime(), all = landings(0, 0, d * 1.05, d)
    items.forEach(function (it) { if (it.hop < HOPS.length) all = all.concat(landings(it.hop, it.t, it.dur, it.d)) })
    all.sort(function (a, b) { return a.t - b.t })
    for (var i = 1; i < all.length; i++) {
      var travel = Math.max(0, Math.abs(all[i].x - all[i - 1].x) - 60) // the catch zone gives some slack
      if (all[i].t - all[i - 1].t < travel / PAD_SPEED) return false
    }
    return true
  }

  function hopPath(it) {
    // hop 0: window → first landing; hops 1..3: landing → landing; hop 4: last landing → basket
    var x0 = it.hop === 0 ? WINDOW.x : HOPS[it.hop - 1]
    var y0 = it.hop === 0 ? WINDOW.y : BAND_Y
    var x1 = it.hop < HOPS.length ? HOPS[it.hop] : BASKET_X
    var y1 = it.hop < HOPS.length ? BAND_Y : BASKET_Y
    var h = it.hop === 0 ? 40 : 120
    return { x0: x0, y0: y0, x1: x1, y1: y1, h: h }
  }

  function updateItems(dt) {
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i], p = hopPath(it)
      it.t += dt / it.dur
      it.spin += dt * 5
      var t = Math.min(1, it.t)
      it.x = p.x0 + (p.x1 - p.x0) * t
      it.y = p.y0 + (p.y1 - p.y0) * t - p.h * 4 * t * (1 - t)
      if (it.t < 1) continue
      if (it.hop >= HOPS.length) {
        // Landed in the basket
        items.splice(i, 1)
        var pts = it.kind.gold ? 50 : 10
        score += pts
        caught++
        pop(BASKET_X, BASKET_Y - 10, "+" + pts, it.kind.gold ? "#f59e0b" : "#16a34a")
        if (it.kind.gold && lives < 3) { lives++; pop(BASKET_X, BASKET_Y - 34, "+1 ♥", "#e11d48") }
        if (caught % 10 === 0) { level++; pop(W / 2, 120, "Level " + level + "!", "#7c3aed", 1.6) }
        hud()
        continue
      }
      if (Math.abs(padX - it.x) <= PAD_HALF + 6) {
        // Bounced!
        it.hop++
        it.t = 0
        it.dur = it.d
        score += 1
        effects.push({ type: "boing", x: it.x, y: BAND_Y + 4, life: 0.25 })
        hud()
      } else {
        // Missed: splat on the floor
        items.splice(i, 1)
        lives--
        effects.push({ type: "splat", x: it.x, y: FLOOR, color: it.kind.color, life: 1.2 })
        hud()
        if (lives <= 0) return gameOver()
      }
    }
  }

  function pop(x, y, text, color, scale) { effects.push({ type: "text", x: x, y: y, text: text, color: color, life: 0.9, scale: scale || 1 }) }

  /* ---------- Drawing ---------- */
  function draw() {
    var s = canvas.width / W
    ctx.setTransform(s, 0, 0, s, 0, 0)
    // Kitchen wall + checkered floor
    var wall = ctx.createLinearGradient(0, 0, 0, FLOOR)
    wall.addColorStop(0, "#fdf2e9"); wall.addColorStop(1, "#fde7d4")
    ctx.fillStyle = wall; ctx.fillRect(0, 0, W, FLOOR)
    ctx.fillStyle = "rgba(234,88,12,0.07)"
    for (var sx = 0; sx < W; sx += 40) ctx.fillRect(sx, 0, 20, FLOOR)
    for (var fx = 0; fx < W; fx += 24) {
      ctx.fillStyle = (fx / 24) % 2 ? "#d6b28a" : "#c89b6d"
      ctx.fillRect(fx, FLOOR, 24, H - FLOOR)
    }
    ctx.fillStyle = "rgba(0,0,0,0.12)"; ctx.fillRect(0, FLOOR, W, 3)

    // Landing guides
    HOPS.forEach(function (x) {
      ctx.fillStyle = "rgba(124,58,237,0.12)"
      ctx.beginPath(); ctx.ellipse(x, FLOOR + 10, 22, 5, 0, 0, Math.PI * 2); ctx.fill()
    })

    drawWindow()
    drawBasket()

    // Splats under everything else
    effects.forEach(function (e) {
      if (e.type !== "splat") return
      ctx.globalAlpha = Math.min(1, e.life)
      ctx.fillStyle = e.color
      for (var k = 0; k < 7; k++) {
        var a = (k / 7) * Math.PI * 2
        ctx.beginPath(); ctx.ellipse(e.x + Math.cos(a) * 12, e.y + 6 + Math.sin(a) * 3, 6, 3, 0, 0, Math.PI * 2); ctx.fill()
      }
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 6, 12, 4, 0, 0, Math.PI * 2); ctx.fill()
      ctx.globalAlpha = 1
    })

    drawPlayer()

    // Snacks
    ctx.textAlign = "center"; ctx.textBaseline = "middle"
    items.forEach(function (it) {
      ctx.save()
      ctx.translate(it.x, it.y)
      ctx.rotate(it.spin)
      ctx.font = "900 26px " + FA
      if (it.kind.gold) { ctx.shadowColor = "#fde68a"; ctx.shadowBlur = 14 }
      ctx.lineWidth = 4; ctx.strokeStyle = "rgba(255,255,255,0.9)"
      ctx.strokeText(it.kind.ch, 0, 0)
      ctx.fillStyle = it.kind.color
      ctx.fillText(it.kind.ch, 0, 0)
      ctx.restore()
      // Shadow on the floor shows where it will land next
      ctx.fillStyle = "rgba(0,0,0," + (0.08 + 0.12 * (it.y / FLOOR)) + ")"
      ctx.beginPath(); ctx.ellipse(it.x, FLOOR + 8, 9, 3, 0, 0, Math.PI * 2); ctx.fill()
    })

    // Floating text & bounce rings
    effects.forEach(function (e) {
      if (e.type === "text") {
        ctx.globalAlpha = Math.min(1, e.life * 1.5)
        ctx.font = "bold " + Math.round(18 * e.scale) + "px Geist, system-ui, sans-serif"
        ctx.lineWidth = 4; ctx.strokeStyle = "white"; ctx.strokeText(e.text, e.x, e.y - (0.9 - e.life) * 30)
        ctx.fillStyle = e.color; ctx.fillText(e.text, e.x, e.y - (0.9 - e.life) * 30)
        ctx.globalAlpha = 1
      } else if (e.type === "boing") {
        ctx.globalAlpha = e.life * 4
        ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 2
        ctx.beginPath(); ctx.ellipse(e.x, e.y, 30 * (1.3 - e.life * 2), 6, 0, 0, Math.PI * 2); ctx.stroke()
        ctx.globalAlpha = 1
      }
    })
  }

  function drawWindow() {
    var x = 6, y = 40, w = 80, h = 74
    ctx.fillStyle = "#7dd3fc"; ctx.fillRect(x, y, w, h)
    ctx.fillStyle = "#bae6fd"; ctx.fillRect(x, y, w, h * 0.45)
    // The baker: a round bear in a chef's hat, leaning out to toss
    var lean = tossAnim > 0 ? Math.sin((0.35 - tossAnim) / 0.35 * Math.PI) * 8 : 0
    var bx = x + 40 + lean, by = y + 50
    ctx.fillStyle = "#a16207"
    ctx.beginPath(); ctx.arc(bx - 14, by - 14, 7, 0, Math.PI * 2); ctx.arc(bx + 14, by - 14, 7, 0, Math.PI * 2); ctx.fill() // ears
    ctx.beginPath(); ctx.arc(bx, by, 18, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = "#fde68a"; ctx.beginPath(); ctx.ellipse(bx, by + 6, 9, 7, 0, 0, Math.PI * 2); ctx.fill() // muzzle
    ctx.fillStyle = "#1f1b2e"
    ctx.beginPath(); ctx.arc(bx - 6, by - 4, 2.2, 0, Math.PI * 2); ctx.arc(bx + 6, by - 4, 2.2, 0, Math.PI * 2); ctx.arc(bx, by + 3, 2.4, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = "white" // chef hat
    ctx.beginPath(); ctx.arc(bx - 8, by - 26, 8, 0, Math.PI * 2); ctx.arc(bx + 8, by - 26, 8, 0, Math.PI * 2); ctx.arc(bx, by - 31, 9, 0, Math.PI * 2); ctx.fill()
    ctx.fillRect(bx - 12, by - 24, 24, 8)
    // Frame + sill
    ctx.strokeStyle = "#9a3412"; ctx.lineWidth = 5; ctx.strokeRect(x, y, w, h)
    ctx.fillStyle = "#c2410c"; ctx.fillRect(x - 4, y + h, w + 8, 8)
    ctx.lineWidth = 1
  }

  function drawBasket() {
    var x = BASKET_X, y = BASKET_Y
    ctx.strokeStyle = "#92400e"; ctx.lineWidth = 4
    ctx.beginPath(); ctx.arc(x, y + 2, 26, Math.PI, 0); ctx.stroke() // handle
    ctx.fillStyle = "#d97706"
    ctx.beginPath(); ctx.moveTo(x - 30, y); ctx.lineTo(x + 30, y); ctx.lineTo(x + 24, FLOOR); ctx.lineTo(x - 24, FLOOR); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = "rgba(120,53,15,0.5)"; ctx.lineWidth = 2
    for (var k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x - 29 + k * 1.5, y + 10 + k * 11); ctx.lineTo(x + 29 - k * 1.5, y + 10 + k * 11); ctx.stroke() }
    ctx.fillStyle = "#b45309"; ctx.fillRect(x - 32, y - 4, 64, 7)
    ctx.lineWidth = 1
  }

  function drawPlayer() {
    var x = padX
    // Trampoline legs + springy band
    ctx.strokeStyle = "#475569"; ctx.lineWidth = 4; ctx.lineCap = "round"
    ctx.beginPath(); ctx.moveTo(x - PAD_HALF + 4, BAND_Y + 2); ctx.lineTo(x - PAD_HALF + 10, FLOOR + 2); ctx.moveTo(x + PAD_HALF - 4, BAND_Y + 2); ctx.lineTo(x + PAD_HALF - 10, FLOOR + 2); ctx.stroke()
    var sag = effects.some(function (e) { return e.type === "boing" && Math.abs(e.x - x) < PAD_HALF + 8 }) ? 6 : 0
    ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 5
    ctx.beginPath(); ctx.moveTo(x - PAD_HALF, BAND_Y); ctx.quadraticCurveTo(x, BAND_Y + sag * 2, x + PAD_HALF, BAND_Y); ctx.stroke()
    ctx.fillStyle = "#334155"
    ctx.beginPath(); ctx.arc(x - PAD_HALF + 10, FLOOR + 4, 4, 0, Math.PI * 2); ctx.arc(x + PAD_HALF - 10, FLOOR + 4, 4, 0, Math.PI * 2); ctx.fill()
    ctx.lineWidth = 1; ctx.lineCap = "butt"
    // The courier: a little hedgehog peeking over the band
    var hx = x, hy = BAND_Y + 12
    ctx.fillStyle = "#78350f"
    for (var k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(hx + k * 5 - 4, hy - 2); ctx.lineTo(hx + k * 5, hy - 14 + Math.abs(k)); ctx.lineTo(hx + k * 5 + 4, hy - 2); ctx.fill() }
    ctx.fillStyle = "#fcd9b6"; ctx.beginPath(); ctx.ellipse(hx, hy + 2, 15, 10, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = "#1f1b2e"
    ctx.beginPath(); ctx.arc(hx - 5, hy, 1.8, 0, Math.PI * 2); ctx.arc(hx + 5, hy, 1.8, 0, Math.PI * 2); ctx.arc(hx, hy + 5, 2, 0, Math.PI * 2); ctx.fill()
  }

  /* ---------- Loop ---------- */
  function loop(now) {
    var dt = Math.min(0.033, (now - prev) / 1000)
    prev = now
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
        else spawnTimer = 0.08 // wait for a fair moment
      }
      if (tossAnim > 0) tossAnim -= dt
      updateItems(dt)
    }
    effects.forEach(function (e) { e.life -= dt })
    effects = effects.filter(function (e) { return e.life > 0 })
    draw()
    if (status === "running" || effects.length) raf = requestAnimationFrame(loop)
  }

  function hud() {
    document.getElementById("sb-score").textContent = score
    document.getElementById("sb-level").textContent = level
    var h = ""
    for (var i = 0; i < 3; i++) h += '<i class="fa-solid fa-heart' + (i < lives ? "" : " opacity-20") + '"></i>'
    document.getElementById("sb-lives").innerHTML = h
    var b = best.get()
    document.getElementById("sb-best").textContent = b === null ? "—" : b
  }

  function reset() {
    padX = HOPS[0]; items = []; effects = []; score = 0; lives = 3; level = 1; caught = 0; spawnTimer = 0.6; tossAnim = 0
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
    showOverlay("Paused", "Take a breather.", "Resume", "fa-play", function () {
      status = "running"; overlay.classList.add("hidden"); prev = performance.now(); raf = requestAnimationFrame(loop)
    })
  }

  function gameOver() {
    status = "over"
    var record = best.submit(score)
    hud()
    setTimeout(function () {
      showOverlay("Out of lives!", 'You delivered <strong class="text-foreground">' + caught + "</strong> snack" + (caught === 1 ? "" : "s") + " for " + score + " points" + (record && score > 0 ? " — new personal best! 🎉" : "") + ".", "Play again", "fa-rotate-right", start)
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
  ;[["sb-left", "left"], ["sb-right", "right"]].forEach(function (pair) {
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
    var dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientWidth * (H / W) * dpr)
    draw()
  }).observe(canvas)

  reset()
  // Make sure the icon font is ready before the first frame draws snacks.
  ;(document.fonts && document.fonts.load ? document.fonts.load("900 26px " + FA) : Promise.resolve()).then(draw, draw)
  draw()
  showOverlay("Snack Bounce", "The baker tosses snacks out the window. Bounce each one across the kitchen with your trampoline and into the basket!", "Start", "fa-play", start)
})()
