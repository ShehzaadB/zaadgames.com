/* Lane Dash — ZaadGames. Switch lanes to dodge the barriers; grab gems on the way. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  // A tall field by design; on a phone held upright it matches the screen exactly.
  var W = 360, H = 600
  var portrait = Zaad.phoneAspect(74)
  if (portrait) H = Math.round(W / portrait)
  var LANES = 3, LW = W / LANES, PY = H - 110, PR = 18
  var best = Zaad.best("lane-dash")

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[420px] flex-col gap-4">' +
    '  <div class="flex items-stretch gap-2">' +
         Zaad.stat("Score", "ld-score", "[&>span:last-child]:text-primary") + Zaad.stat("Gems", "ld-gems") + Zaad.bestStat("ld-best") +
    "  </div>" +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border select-none">' +
    '    <canvas class="block w-full touch-none" style="aspect-ratio:' + W + "/" + H + '" role="img" aria-label="Lane Dash game area"></canvas>' +
    '    <div class="overlay" id="ld-overlay"></div>' +
    "  </div>" +
    "</div>"

  var canvas = root.querySelector("canvas"), ctx = canvas.getContext("2d")
  var overlay = document.getElementById("ld-overlay")
  var status = "idle", raf = 0, prev = 0
  var lane, px, rows, gems, effects, speed, dist, nextRow, score, gemCount, passed, roadOff, crashAt

  function laneX(l) { return LW * l + LW / 2 }

  function reset() {
    lane = 1; px = laneX(1); rows = []; gems = []; effects = []
    speed = 250; dist = 0; nextRow = 260; score = 0; gemCount = 0; passed = 0; roadOff = 0
    hud()
  }

  // A row of barriers always leaves at least one lane open.
  function spawnRow() {
    var blocked = [false, false, false], n = Math.random() < Math.min(0.55, 0.15 + passed * 0.012) ? 2 : 1
    while (blocked.filter(Boolean).length < n) blocked[Math.floor(Math.random() * 3)] = true
    rows.push({ y: -30, blocked: blocked, scored: false })
    var open = [0, 1, 2].filter(function (l) { return !blocked[l] })
    if (Math.random() < 0.55) gems.push({ y: -30 - Math.max(90, speed * 0.25), lane: open[Math.floor(Math.random() * open.length)], t: Math.random() * 6 })
  }

  function move(dir) {
    if (status !== "running") return
    lane = Math.max(0, Math.min(LANES - 1, lane + dir))
  }

  function update(dt) {
    speed = Math.min(640, speed + dt * 9)
    var dy = speed * dt
    dist += dy; roadOff = (roadOff + dy) % 60
    px += (laneX(lane) - px) * Math.min(1, dt * 18)
    nextRow -= dy
    if (nextRow <= 0) { spawnRow(); nextRow = Math.max(speed * 0.55, 190) }
    var playerLane = Math.round((px - LW / 2) / LW)
    for (var i = rows.length - 1; i >= 0; i--) {
      var r = rows[i]
      r.y += dy
      // Collision: barrier band overlaps the player and the lane the player is in is blocked
      if (Math.abs(r.y - PY) < PR + 12 && r.blocked[playerLane] && Math.abs(px - laneX(playerLane)) < LW * 0.42) return crash()
      if (!r.scored && r.y > PY + PR + 12) { r.scored = true; passed++; score += 1; hud() }
      if (r.y > H + 40) rows.splice(i, 1)
    }
    for (var j = gems.length - 1; j >= 0; j--) {
      var g = gems[j]
      g.y += dy; g.t += dt * 4
      if (g.lane === playerLane && Math.abs(g.y - PY) < PR + 12) {
        gems.splice(j, 1); gemCount++; score += 5; hud()
        effects.push({ type: "text", x: laneX(g.lane), y: PY - 30, text: "+5", life: 0.6 })
        for (var k = 0; k < 8; k++) { var a = Math.random() * Math.PI * 2; effects.push({ type: "spark", x: laneX(g.lane), y: PY, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.4, color: "#67e8f9" }) }
        continue
      }
      if (g.y > H + 30) gems.splice(j, 1)
    }
  }

  function crash() {
    status = "over"
    crashAt = performance.now()
    for (var k = 0; k < 18; k++) { var a = Math.random() * Math.PI * 2, sp = 80 + Math.random() * 200; effects.push({ type: "spark", x: px, y: PY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.7, color: "#f472b6" }) }
    if (navigator.vibrate) try { navigator.vibrate(120) } catch (e) {}
    var record = score > 0 && best.submit(score)
    hud()
    setTimeout(function () {
      showOverlay("Crashed!", 'You scored <strong class="text-foreground">' + score + "</strong> (" + passed + " barriers, " + gemCount + " gems)" + (record ? " — new personal best!" : "."), "Run again", "fa-rotate-right", start)
    }, 700)
  }

  /* ---------- Drawing ---------- */
  function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h) }

  function draw() {
    var sc = canvas.width / W
    ctx.setTransform(sc, 0, 0, sc, 0, 0)
    var bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, "#0b0a14"); bg.addColorStop(1, "#1a1438")
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)
    // Lane markings scroll toward you
    ctx.fillStyle = "rgba(167,139,250,0.25)"
    for (var l = 1; l < LANES; l++) for (var y = -60 + roadOff; y < H; y += 60) ctx.fillRect(l * LW - 1.5, y, 3, 30)
    ctx.fillStyle = "rgba(167,139,250,0.5)"; ctx.fillRect(0, 0, 2, H); ctx.fillRect(W - 2, 0, 2, H)

    rows.forEach(function (r) {
      r.blocked.forEach(function (b, l) {
        if (!b) return
        ctx.globalAlpha = 0.25; ctx.fillStyle = "#f472b6"; rr(l * LW + 4, r.y - 16, LW - 8, 32, 10); ctx.fill()
        ctx.globalAlpha = 1; ctx.fillStyle = "#db2777"; rr(l * LW + 10, r.y - 11, LW - 20, 22, 8); ctx.fill()
        ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(l * LW + 16, r.y - 8, LW - 32, 3)
      })
    })
    gems.forEach(function (g) {
      var x = laneX(g.lane), s = 11 + Math.sin(g.t) * 1.5
      ctx.globalAlpha = 0.25; ctx.fillStyle = "#67e8f9"; ctx.beginPath(); ctx.arc(x, g.y, 20, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1
      ctx.fillStyle = "#22d3ee"
      ctx.beginPath(); ctx.moveTo(x, g.y - s); ctx.lineTo(x + s * 0.8, g.y); ctx.lineTo(x, g.y + s); ctx.lineTo(x - s * 0.8, g.y); ctx.closePath(); ctx.fill()
    })
    if (status !== "over" || performance.now() - crashAt < 120) {
      ctx.globalAlpha = 0.3; ctx.fillStyle = "#a78bfa"; ctx.beginPath(); ctx.arc(px, PY, PR + 12, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1
      var g2 = ctx.createRadialGradient(px - 5, PY - 6, 2, px, PY, PR)
      g2.addColorStop(0, "#ffffff"); g2.addColorStop(0.4, "#c4b5fd"); g2.addColorStop(1, "#7c3aed")
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(px, PY, PR, 0, Math.PI * 2); ctx.fill()
    }
    effects.forEach(function (e) {
      ctx.globalAlpha = Math.max(0, Math.min(1, e.life * 2))
      if (e.type === "spark") { ctx.fillStyle = e.color; ctx.fillRect(e.x - 2, e.y - 2, 4, 4) }
      else { ctx.fillStyle = "#e9e7ff"; ctx.font = "600 16px Geist, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(e.text, e.x, e.y - (0.6 - e.life) * 30) }
      ctx.globalAlpha = 1
    })
    if (status === "running" || status === "over") {
      ctx.font = "700 34px Geist, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"
      ctx.fillStyle = "rgba(245,243,255,0.9)"; ctx.fillText(String(score), W / 2, 44)
    }
  }

  function loop(now) {
    var dt = Math.min(0.033, (now - prev) / 1000)
    prev = now
    if (status === "running") update(dt)
    effects.forEach(function (e) { e.life -= dt; if (e.type === "spark") { e.x += e.vx * dt; e.y += e.vy * dt } })
    effects = effects.filter(function (e) { return e.life > 0 })
    draw()
    if (status === "running" || effects.length) raf = requestAnimationFrame(loop)
  }

  function hud() {
    document.getElementById("ld-score").textContent = score
    document.getElementById("ld-gems").textContent = gemCount
    var b = best.get()
    document.getElementById("ld-best").textContent = b === null ? "—" : b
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
    showOverlay("Paused", "Ready when you are.", "Resume", "fa-play", function () {
      status = "running"; overlay.classList.add("hidden"); prev = performance.now(); raf = requestAnimationFrame(loop)
    })
  }

  function showOverlay(title, text, label, icon, action) {
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">' + title + "</p>" +
      '<p class="max-w-xs text-sm text-muted-foreground">' + text + "</p>" +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid ' + icon + '"></i> ' + label + "</button></div>"
    overlay.querySelector("button").addEventListener("click", action)
    overlay.classList.remove("hidden")
  }

  /* ---------- Input: tap a side, swipe, or use the keys ---------- */
  var touch = null
  canvas.addEventListener("pointerdown", function (e) {
    if (status !== "running") return
    e.preventDefault()
    touch = { x: e.clientX, y: e.clientY, moved: false }
  })
  canvas.addEventListener("pointermove", function (e) {
    if (!touch || touch.moved) return
    var dx = e.clientX - touch.x
    if (Math.abs(dx) > 28) { touch.moved = true; move(dx > 0 ? 1 : -1) }
  })
  canvas.addEventListener("pointerup", function (e) {
    if (!touch) return
    if (!touch.moved) {
      var r = canvas.getBoundingClientRect()
      move(e.clientX - r.left < r.width / 2 ? -1 : 1)
    }
    touch = null
  })
  window.addEventListener("keydown", function (e) {
    if (status === "running" && (e.code === "ArrowLeft" || e.code === "KeyA")) { e.preventDefault(); if (!e.repeat) move(-1) }
    else if (status === "running" && (e.code === "ArrowRight" || e.code === "KeyD")) { e.preventDefault(); if (!e.repeat) move(1) }
    else if ((e.code === "Space" || e.code === "KeyP" || e.code === "Escape") && status === "running") { e.preventDefault(); pause() }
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
  showOverlay("Lane Dash", Zaad.phone ? "Tap the left or right side (or swipe) to switch lanes. Dodge the barriers and grab the gems." : "← → (or A / D) to switch lanes. Dodge the barriers and grab the gems.", "Start", "fa-play", start)
})()
