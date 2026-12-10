/* Target Rush — ZaadGames. Hit shrinking targets before they vanish: a 30-second aim test. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var W = 480, H = 360, ROUND = 30, R = 28
  var portrait = Zaad.phoneAspect(74)
  if (portrait) H = Math.round(W / portrait)
  var COLORS = ["#a78bfa", "#38bdf8", "#34d399", "#f472b6"]
  var best = Zaad.best("target-rush")

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[720px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-stretch gap-2">' +
         Zaad.stat("Score", "tr-score", "[&>span:last-child]:text-primary") + Zaad.stat("Time", "tr-time") + Zaad.stat("Accuracy", "tr-acc") + Zaad.stat("Combo", "tr-combo") + Zaad.bestStat("tr-best") +
    "  </div>" +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border select-none">' +
    '    <canvas class="block w-full touch-none" style="cursor:crosshair;aspect-ratio:' + W + "/" + H + '" role="img" aria-label="Target Rush play area"></canvas>' +
    '    <div class="overlay" id="tr-overlay"></div>' +
    "  </div>" +
    "</div>"

  var canvas = root.querySelector("canvas"), ctx = canvas.getContext("2d")
  var overlay = document.getElementById("tr-overlay")
  var status = "idle", raf = 0, prev = 0
  var targets, effects, score, timeLeft, hits, clicks, missed, combo, maxCombo, spawnTimer, reactions

  /* ---------- Difficulty ramps over the round ---------- */
  function progress() { return 1 - timeLeft / ROUND }
  function lifeTime() { return 1.9 - progress() * 0.9 }          // seconds a target lasts
  function maxTargets() { return 1 + Math.floor(progress() * 3) } // 1 → 3 at once
  function gap() { return 0.55 - progress() * 0.3 }

  function spawn() {
    for (var tries = 0; tries < 20; tries++) {
      var x = R + 8 + Math.random() * (W - 2 * R - 16), y = R + 8 + Math.random() * (H - 2 * R - 16)
      var clear = targets.every(function (t) { return Math.hypot(t.x - x, t.y - y) > R * 2.6 })
      if (clear) {
        targets.push({ x: x, y: y, age: 0, life: lifeTime(), color: COLORS[Math.floor(Math.random() * COLORS.length)] })
        return
      }
    }
  }

  function radius(t) {
    var p = t.age / t.life
    var grow = Math.min(1, t.age / 0.12) // quick pop-in
    return R * grow * (1 - p * 0.65)
  }

  /* ---------- Input ---------- */
  function shoot(x, y) {
    clicks++
    var hit = -1
    for (var i = targets.length - 1; i >= 0; i--) {
      // A little forgiveness around the edge helps on touch screens.
      if (Math.hypot(targets[i].x - x, targets[i].y - y) <= radius(targets[i]) + 6) { hit = i; break }
    }
    if (hit < 0) {
      combo = 0
      effects.push({ type: "miss", x: x, y: y, life: 0.35 })
      hud()
      return
    }
    var t = targets.splice(hit, 1)[0], fresh = 1 - t.age / t.life
    hits++
    combo++
    maxCombo = Math.max(maxCombo, combo)
    reactions.push(t.age)
    var pts = Math.round(10 + fresh * 15) * (1 + Math.min(4, Math.floor(combo / 5)))
    score += pts
    effects.push({ type: "ring", x: t.x, y: t.y, r: radius(t), color: t.color, life: 0.35 })
    effects.push({ type: "text", x: t.x, y: t.y, text: "+" + pts, color: "#e9e7ff", life: 0.7 })
    for (var k = 0; k < 10; k++) {
      var a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 140
      effects.push({ type: "spark", x: t.x, y: t.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: t.color, life: 0.4 + Math.random() * 0.2 })
    }
    hud()
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (status !== "running") return
    e.preventDefault()
    var r = canvas.getBoundingClientRect()
    shoot(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H)
  })
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault() })

  /* ---------- Loop ---------- */
  function loop(now) {
    var dt = Math.min(0.05, (now - prev) / 1000)
    prev = now
    if (status === "running") {
      timeLeft = Math.max(0, timeLeft - dt)
      spawnTimer -= dt
      if (spawnTimer <= 0 && targets.length < maxTargets()) { spawn(); spawnTimer = gap() }
      for (var i = targets.length - 1; i >= 0; i--) {
        targets[i].age += dt
        if (targets[i].age >= targets[i].life) {
          effects.push({ type: "fade", x: targets[i].x, y: targets[i].y, life: 0.3 })
          targets.splice(i, 1)
          missed++
          combo = 0
          hud()
        }
      }
      document.getElementById("tr-time").textContent = timeLeft.toFixed(1)
      if (timeLeft <= 0) return end()
    }
    effects.forEach(function (e) {
      e.life -= dt
      if (e.type === "spark") { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= 0.92; e.vy *= 0.92 }
    })
    effects = effects.filter(function (e) { return e.life > 0 })
    draw()
    if (status === "running" || effects.length) raf = requestAnimationFrame(loop)
  }

  /* ---------- Drawing ---------- */
  function draw() {
    var s = canvas.width / W
    ctx.setTransform(s, 0, 0, s, 0, 0)
    var bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, "#14112a"); bg.addColorStop(1, "#0b0a14")
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = "rgba(255,255,255,0.035)"; ctx.lineWidth = 1
    for (var gx = 0; gx <= W; gx += 24) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke() }
    for (var gy = 0; gy <= H; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke() }

    // Round progress bar
    if (status === "running" || status === "paused") {
      ctx.fillStyle = "rgba(167,139,250,0.6)"; ctx.fillRect(0, 0, W * (timeLeft / ROUND), 3)
    }

    targets.forEach(function (t) {
      var r = radius(t)
      // Soft halo instead of shadowBlur, which is slow on phones
      ctx.globalAlpha = 0.25; ctx.fillStyle = t.color
      ctx.beginPath(); ctx.arc(t.x, t.y, r + 8, 0, Math.PI * 2); ctx.fill()
      ctx.globalAlpha = 1
      ctx.fillStyle = "rgba(20,17,42,0.95)"; ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = t.color; ctx.lineWidth = 3
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke()
      ctx.lineWidth = 2; ctx.globalAlpha = 0.7
      ctx.beginPath(); ctx.arc(t.x, t.y, r * 0.55, 0, Math.PI * 2); ctx.stroke()
      ctx.globalAlpha = 1
      ctx.fillStyle = t.color; ctx.beginPath(); ctx.arc(t.x, t.y, Math.max(2, r * 0.18), 0, Math.PI * 2); ctx.fill()
      // Remaining life arc
      ctx.strokeStyle = "rgba(233,231,255,0.5)"; ctx.lineWidth = 2
      ctx.beginPath(); ctx.arc(t.x, t.y, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - t.age / t.life)); ctx.stroke()
      ctx.lineWidth = 1
    })

    effects.forEach(function (e) {
      if (e.type === "spark") {
        ctx.globalAlpha = Math.max(0, e.life * 2); ctx.fillStyle = e.color; ctx.fillRect(e.x - 1.5, e.y - 1.5, 3, 3)
      } else if (e.type === "ring") {
        var p = 1 - e.life / 0.35
        ctx.globalAlpha = 1 - p; ctx.strokeStyle = e.color; ctx.lineWidth = 2
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + p * 30, 0, Math.PI * 2); ctx.stroke()
      } else if (e.type === "miss") {
        ctx.globalAlpha = e.life / 0.35; ctx.strokeStyle = "#f43f5e"; ctx.lineWidth = 2
        ctx.beginPath(); ctx.moveTo(e.x - 6, e.y - 6); ctx.lineTo(e.x + 6, e.y + 6); ctx.moveTo(e.x + 6, e.y - 6); ctx.lineTo(e.x - 6, e.y + 6); ctx.stroke()
      } else if (e.type === "fade") {
        ctx.globalAlpha = e.life / 0.3; ctx.strokeStyle = "rgba(244,63,94,0.7)"; ctx.lineWidth = 2
        ctx.beginPath(); ctx.arc(e.x, e.y, 8 + (0.3 - e.life) * 30, 0, Math.PI * 2); ctx.stroke()
      } else if (e.type === "text") {
        ctx.globalAlpha = Math.min(1, e.life * 2)
        ctx.font = "600 15px Geist, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"
        ctx.fillStyle = e.color; ctx.fillText(e.text, e.x, e.y - 20 - (0.7 - e.life) * 24)
      }
      ctx.globalAlpha = 1; ctx.lineWidth = 1
    })
  }

  /* ---------- HUD & flow ---------- */
  function accuracy() { return clicks ? Math.round((hits / clicks) * 100) : 100 }

  function hud() {
    document.getElementById("tr-score").textContent = score
    document.getElementById("tr-time").textContent = timeLeft.toFixed(1)
    document.getElementById("tr-acc").textContent = accuracy() + "%"
    document.getElementById("tr-combo").textContent = combo >= 5 ? combo + " ×" + (1 + Math.min(4, Math.floor(combo / 5))) : combo
    var b = best.get()
    document.getElementById("tr-best").textContent = b === null ? "—" : b
  }

  function reset() {
    targets = []; effects = []; score = 0; timeLeft = ROUND; hits = 0; clicks = 0; missed = 0; combo = 0; maxCombo = 0; spawnTimer = 0.3; reactions = []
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

  function end() {
    status = "over"
    targets = []
    draw()
    var record = score > 0 && best.submit(score)
    hud()
    var avg = reactions.length ? Math.round((reactions.reduce(function (a, b) { return a + b }, 0) / reactions.length) * 1000) : 0
    showOverlay("Time!", '<strong class="text-foreground">' + score + "</strong> points" + (record ? " — new personal best!" : "") +
      "<br>" + hits + " hits · " + accuracy() + "% accuracy · best combo " + maxCombo + (avg ? " · " + avg + " ms average" : ""), "Play again", "fa-rotate-right", start)
  }

  function pause() {
    if (status !== "running") return
    status = "paused"
    showOverlay("Paused", "The clock is stopped.", "Resume", "fa-play", function () {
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

  window.addEventListener("keydown", function (e) {
    if ((e.code === "Space" || e.code === "KeyP" || e.code === "Escape") && status === "running") { e.preventDefault(); pause() }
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
  showOverlay("Target Rush", ROUND + " seconds. Hit each target before it shrinks away — faster hits score more, and every 5 in a row raises your multiplier. Missed shots break the combo.", "Start", "fa-play", start)
})()
