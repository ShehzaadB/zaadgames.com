/* Star Patrol — ZaadGames. Steer your ship, auto-fire, and hold off the waves. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var W = 360, H = 600
  var portrait = Zaad.phoneAspect(74)
  if (portrait) H = Math.round(W / portrait)
  var SHIP_Y = H - 90, SHIP_R = 16, LIVES = 3
  var best = Zaad.best("star-patrol")
  var TYPES = {
    drifter: { hp: 1, r: 14, pts: 10, color: "#38bdf8" },
    diver: { hp: 1, r: 12, pts: 20, color: "#f472b6" },
    gunner: { hp: 3, r: 18, pts: 40, color: "#fbbf24" },
  }

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[420px] flex-col gap-4">' +
    '  <div class="flex items-stretch gap-2">' +
         Zaad.stat("Score", "sp-score", "[&>span:last-child]:text-primary") +
    '    <div class="stat"><span>Lives</span><span id="sp-lives" class="flex gap-1 text-rose-500"></span></div>' +
         Zaad.bestStat("sp-best") +
    "  </div>" +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border select-none">' +
    '    <canvas class="block w-full touch-none" style="aspect-ratio:' + W + "/" + H + '" role="img" aria-label="Star Patrol game area"></canvas>' +
    '    <div class="overlay" id="sp-overlay"></div>' +
    "  </div>" +
    "</div>"

  var canvas = root.querySelector("canvas"), ctx = canvas.getContext("2d")
  var overlay = document.getElementById("sp-overlay")
  var status = "idle", raf = 0, prev = 0
  var ship, target, keys = { l: false, r: false }, shots, foes, bolts, drops, effects, stars, score, lives, wave, waveLeft, spawnT, fireT, inv, power, elapsed

  stars = []
  for (var s = 0; s < 70; s++) stars.push({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.9 })

  function reset() {
    ship = W / 2; target = null; shots = []; foes = []; bolts = []; drops = []; effects = []
    score = 0; lives = LIVES; wave = 1; waveLeft = 8; spawnT = 0.8; fireT = 0; inv = 0; power = 0; elapsed = 0
    hud()
  }

  /* ---------- Waves ---------- */
  function spawn() {
    var r = Math.random(), type = wave >= 3 && r < 0.18 ? "gunner" : wave >= 2 && r < 0.5 ? "diver" : "drifter"
    var T = TYPES[type]
    foes.push({ type: type, x: 30 + Math.random() * (W - 60), y: -24, hp: T.hp + (wave >= 6 && type === "drifter" ? 1 : 0), t: Math.random() * 6, fire: 1 + Math.random() * 1.5, stopY: 90 + Math.random() * (H * 0.3), hitT: 0 })
    waveLeft--
  }

  function update(dt) {
    elapsed += dt
    // Ship follows your finger/mouse, or the keys
    if (keys.l || keys.r) { ship += ((keys.r ? 1 : 0) - (keys.l ? 1 : 0)) * 320 * dt; target = null }
    else if (target !== null) ship += (target - ship) * Math.min(1, dt * 14)
    ship = Math.max(SHIP_R, Math.min(W - SHIP_R, ship))
    inv = Math.max(0, inv - dt); power = Math.max(0, power - dt)

    fireT -= dt
    if (fireT <= 0) {
      fireT = 0.2
      if (power > 0) { shots.push({ x: ship - 9, y: SHIP_Y - 14 }); shots.push({ x: ship + 9, y: SHIP_Y - 14 }) }
      else shots.push({ x: ship, y: SHIP_Y - 18 })
    }
    shots.forEach(function (b) { b.y -= 560 * dt })
    shots = shots.filter(function (b) { return b.y > -10 })

    // Spawning: a wave of foes, a short pause, then a bigger, faster wave.
    spawnT -= dt
    if (waveLeft > 0 && spawnT <= 0) { spawn(); spawnT = Math.max(0.28, 0.9 - wave * 0.06) }
    if (waveLeft <= 0 && !foes.length) {
      wave++; waveLeft = 8 + wave * 2; spawnT = 1.6
      effects.push({ type: "text", x: W / 2, y: H * 0.4, text: "Wave " + wave, life: 1.4, size: 26 })
    }

    var speedUp = 1 + (wave - 1) * 0.08
    for (var i = foes.length - 1; i >= 0; i--) {
      var f = foes[i], T = TYPES[f.type]
      f.t += dt; f.hitT = Math.max(0, f.hitT - dt)
      if (f.type === "drifter") { f.y += 70 * speedUp * dt; f.x += Math.sin(f.t * 2) * 60 * dt }
      else if (f.type === "diver") { f.y += 120 * speedUp * dt; f.x += Math.max(-1, Math.min(1, (ship - f.x) / 60)) * 90 * dt }
      else {
        if (f.y < f.stopY) f.y += 80 * dt
        else { f.x += Math.sin(f.t) * 50 * dt; f.y += 8 * dt }
        f.fire -= dt
        if (f.fire <= 0 && f.y > 0) { f.fire = Math.max(0.9, 2.2 - wave * 0.1); var a = Math.atan2(SHIP_Y - f.y, ship - f.x); bolts.push({ x: f.x, y: f.y + 10, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190 }) }
      }
      f.x = Math.max(T.r, Math.min(W - T.r, f.x))
      // Hit by your shots
      for (var k = shots.length - 1; k >= 0; k--) {
        if (Math.hypot(shots[k].x - f.x, shots[k].y - f.y) < T.r + 4) {
          shots.splice(k, 1); f.hp--; f.hitT = 0.08
          if (f.hp <= 0) break
        }
      }
      if (f.hp <= 0) {
        foes.splice(i, 1); score += T.pts; hud()
        burst(f.x, f.y, T.color, 12)
        effects.push({ type: "text", x: f.x, y: f.y, text: "+" + T.pts, life: 0.6, size: 14 })
        if (Math.random() < (f.type === "gunner" ? 0.35 : 0.06)) drops.push({ x: f.x, y: f.y, kind: Math.random() < 0.7 ? "double" : "life" })
        continue
      }
      if (Math.hypot(f.x - ship, f.y - SHIP_Y) < T.r + SHIP_R - 4) { foes.splice(i, 1); burst(f.x, f.y, T.color, 12); hurt(); if (status !== "running") return; continue }
      if (f.y > H + 30) foes.splice(i, 1)
    }

    for (var j = bolts.length - 1; j >= 0; j--) {
      var b = bolts[j]
      b.x += b.vx * dt; b.y += b.vy * dt
      if (Math.hypot(b.x - ship, b.y - SHIP_Y) < SHIP_R - 2) { bolts.splice(j, 1); hurt(); if (status !== "running") return; continue }
      if (b.y > H + 10 || b.x < -10 || b.x > W + 10) bolts.splice(j, 1)
    }
    for (var d = drops.length - 1; d >= 0; d--) {
      var p = drops[d]
      p.y += 110 * dt
      if (Math.hypot(p.x - ship, p.y - SHIP_Y) < SHIP_R + 12) {
        drops.splice(d, 1)
        if (p.kind === "double") { power = 9; effects.push({ type: "text", x: ship, y: SHIP_Y - 40, text: "Double shot!", life: 0.9, size: 15 }) }
        else { lives = Math.min(LIVES + 2, lives + 1); hud(); effects.push({ type: "text", x: ship, y: SHIP_Y - 40, text: "+1 life", life: 0.9, size: 15 }) }
        continue
      }
      if (p.y > H + 20) drops.splice(d, 1)
    }
  }

  function burst(x, y, color, n) {
    for (var k = 0; k < n; k++) { var a = Math.random() * Math.PI * 2, sp = 50 + Math.random() * 160; effects.push({ type: "spark", x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5, color: color }) }
  }

  function hurt() {
    if (inv > 0) return
    lives--
    inv = 1.6
    burst(ship, SHIP_Y, "#e9e7ff", 16)
    if (navigator.vibrate) try { navigator.vibrate(80) } catch (e) {}
    hud()
    if (lives <= 0) end()
  }

  function end() {
    status = "over"
    var record = score > 0 && best.submit(score)
    hud()
    setTimeout(function () {
      showOverlay("Game over", 'You scored <strong class="text-foreground">' + score + "</strong> and reached wave " + wave + (record ? " — new personal best!" : "."), "Play again", "fa-rotate-right", start)
    }, 800)
  }

  /* ---------- Drawing ---------- */
  function draw(dt) {
    var sc = canvas.width / W
    ctx.setTransform(sc, 0, 0, sc, 0, 0)
    ctx.fillStyle = "#07060f"; ctx.fillRect(0, 0, W, H)
    stars.forEach(function (st) {
      if (dt) { st.y += st.z * 60 * dt; if (st.y > H) { st.y = 0; st.x = Math.random() * W } }
      ctx.fillStyle = "rgba(233,231,255," + st.z * 0.6 + ")"; ctx.fillRect(st.x, st.y, st.z * 2, st.z * 2)
    })
    ctx.fillStyle = "#c4b5fd"
    shots.forEach(function (b) { ctx.fillRect(b.x - 1.5, b.y - 7, 3, 12) })
    ctx.fillStyle = "#fb7185"
    bolts.forEach(function (b) { ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill() })
    foes.forEach(function (f) {
      var T = TYPES[f.type], c = f.hitT > 0 ? "#ffffff" : T.color
      ctx.globalAlpha = 0.22; ctx.fillStyle = T.color; ctx.beginPath(); ctx.arc(f.x, f.y, T.r + 7, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1
      ctx.fillStyle = c
      ctx.beginPath()
      if (f.type === "diver") { ctx.moveTo(f.x, f.y + T.r); ctx.lineTo(f.x + T.r, f.y - T.r * 0.7); ctx.lineTo(f.x - T.r, f.y - T.r * 0.7) }
      else if (f.type === "gunner") { for (var k = 0; k < 6; k++) { var a = k * Math.PI / 3 + f.t * 0.5; ctx.lineTo(f.x + Math.cos(a) * T.r, f.y + Math.sin(a) * T.r) } }
      else { ctx.arc(f.x, f.y, T.r, 0, Math.PI * 2) }
      ctx.closePath(); ctx.fill()
      ctx.fillStyle = "rgba(7,6,15,0.7)"; ctx.beginPath(); ctx.arc(f.x, f.y, T.r * 0.35, 0, Math.PI * 2); ctx.fill()
    })
    drops.forEach(function (p) {
      ctx.fillStyle = p.kind === "double" ? "#a78bfa" : "#fb7185"
      ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = "#fff"; ctx.font = "700 12px Geist, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"
      ctx.fillText(p.kind === "double" ? "×2" : "+1", p.x, p.y + 0.5)
    })
    if (status !== "over" && (inv <= 0 || Math.floor(inv * 10) % 2 === 0)) {
      ctx.globalAlpha = 0.25; ctx.fillStyle = power > 0 ? "#a78bfa" : "#67e8f9"; ctx.beginPath(); ctx.arc(ship, SHIP_Y, SHIP_R + 10, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1
      ctx.fillStyle = "#e9e7ff"
      ctx.beginPath(); ctx.moveTo(ship, SHIP_Y - 20); ctx.lineTo(ship + 15, SHIP_Y + 14); ctx.lineTo(ship, SHIP_Y + 7); ctx.lineTo(ship - 15, SHIP_Y + 14); ctx.closePath(); ctx.fill()
      ctx.fillStyle = "#67e8f9"; ctx.fillRect(ship - 2, SHIP_Y - 6, 4, 8)
    }
    effects.forEach(function (e) {
      ctx.globalAlpha = Math.max(0, Math.min(1, e.life * 2))
      if (e.type === "spark") { ctx.fillStyle = e.color; ctx.fillRect(e.x - 1.5, e.y - 1.5, 3, 3) }
      else { ctx.fillStyle = "#f5f3ff"; ctx.font = "700 " + e.size + "px Geist, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(e.text, e.x, e.y - (1 - e.life) * 20) }
      ctx.globalAlpha = 1
    })
    if (status === "running" || status === "over") {
      ctx.font = "700 30px Geist, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"
      ctx.fillStyle = "rgba(245,243,255,0.9)"; ctx.fillText(String(score), W / 2, 40)
      ctx.font = "600 12px Geist Mono, ui-monospace, monospace"; ctx.fillStyle = "rgba(233,231,255,0.6)"; ctx.fillText("WAVE " + wave, W / 2, 66)
    }
  }

  function loop(now) {
    var dt = Math.min(0.033, (now - prev) / 1000)
    prev = now
    if (status === "running") update(dt)
    effects.forEach(function (e) { e.life -= dt; if (e.type === "spark") { e.x += e.vx * dt; e.y += e.vy * dt } })
    effects = effects.filter(function (e) { return e.life > 0 })
    draw(dt)
    if (status === "running" || effects.length) raf = requestAnimationFrame(loop)
  }

  function hud() {
    document.getElementById("sp-score").textContent = score
    var h = ""
    for (var i = 0; i < Math.max(LIVES, lives); i++) h += '<i class="fa-solid fa-heart' + (i < lives ? "" : " opacity-20") + '"></i>'
    document.getElementById("sp-lives").innerHTML = h
    var b = best.get()
    document.getElementById("sp-best").textContent = b === null ? "—" : b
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

  /* ---------- Input ---------- */
  function toX(e) { var r = canvas.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * W }
  canvas.addEventListener("pointerdown", function (e) { if (status === "running") { e.preventDefault(); target = toX(e) } })
  canvas.addEventListener("pointermove", function (e) { if (status === "running" && (e.pointerType === "mouse" || e.buttons)) target = toX(e) })
  window.addEventListener("keydown", function (e) {
    if (status === "running" && (e.code === "ArrowLeft" || e.code === "KeyA")) { e.preventDefault(); keys.l = true }
    else if (status === "running" && (e.code === "ArrowRight" || e.code === "KeyD")) { e.preventDefault(); keys.r = true }
    else if ((e.code === "Space" || e.code === "KeyP" || e.code === "Escape") && status === "running") { e.preventDefault(); pause() }
  })
  window.addEventListener("keyup", function (e) {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.l = false
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.r = false
  })
  document.addEventListener("visibilitychange", function () { if (document.hidden) pause() })

  new ResizeObserver(function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientWidth * (H / W) * dpr)
    draw(0)
  }).observe(canvas)
  Zaad.fit(canvas.parentElement, W / H)

  reset()
  draw(0)
  showOverlay("Star Patrol", Zaad.phone ? "Drag anywhere to steer — your ship fires on its own. Catch ×2 for double shot and +1 for an extra life." : "Move the mouse or use ← → to steer — your ship fires on its own. Catch ×2 for double shot and +1 for an extra life.", "Start", "fa-play", start)
})()
