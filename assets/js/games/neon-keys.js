/* Neon Keys — ZaadGames. Tap the glowing tiles in order, never the empty lane. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return
  root.setAttribute("data-fs", "own") // has its own full-screen mode

  // Logical width is fixed; the logical height follows the canvas's shape so the
  // board fills a phone screen in full-screen play. Four rows are always visible.
  var W = 320, H = 480, LANES = 4, LW = W / LANES, RH = H / 4
  var CLASSIC_TILES = 50
  var KEYS = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 }
  var KEY_LABELS = ["D", "F", "J", "K"]
  var COLORS = ["#a78bfa", "#818cf8", "#38bdf8", "#f472b6"]
  var MODES = { classic: "Classic", endless: "Endless" }
  var bests = { classic: Zaad.best("neon-keys-classic", true), endless: Zaad.best("neon-keys-endless") }
  var coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches
  // Floating buttons shown only in full-screen play, clear of the phone's notch.
  var CHROME = "display:none;position:absolute;z-index:5;top:12px;top:calc(env(safe-area-inset-top, 0px) + 10px);width:44px;height:44px;border-radius:999px;color:#e9e7ff;background:rgba(20,17,42,0.7);border:1px solid rgba(167,139,250,0.35);"

  // A public-domain melody (Beethoven, "Ode to Joy"); each tile plays the next note.
  var MELODY = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62,
    64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 62, 60, 60,
    62, 62, 64, 60, 62, 64, 65, 64, 60, 62, 64, 65, 64, 62, 60, 62, 55,
    64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 62, 60, 60]

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[420px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-center gap-2">' +
    '    <div class="seg">' + Object.keys(MODES).map(function (k) { return '<button type="button" data-mode="' + k + '" aria-pressed="false">' + MODES[k] + "</button>" }).join("") + "</div>" +
    '    <button type="button" id="nk-sound" class="btn btn-ghost btn-icon ml-auto" aria-label="Mute sound" title="Sound"><i class="fa-solid fa-volume-high"></i></button>' +
    '    <button type="button" id="nk-full" class="btn btn-ghost btn-icon" aria-label="Play full screen" title="Full screen"><i class="fa-solid fa-expand"></i></button>' +
    "  </div>" +
    '  <div class="flex flex-wrap items-stretch gap-2">' +
         Zaad.stat("Tiles", "nk-score", "[&>span:last-child]:text-primary") +
    '    <div class="stat"><span id="nk-mlabel">Time</span><span id="nk-meta">0.00</span></div>' +
         Zaad.bestStat("nk-best") +
    "  </div>" +
    '  <div id="nk-stage" class="relative mx-auto w-full overflow-hidden rounded-2xl border border-border select-none">' +
    '    <canvas class="block touch-none" role="img" aria-label="Neon Keys game area"></canvas>' +
    '    <button type="button" id="nk-exit" class="btn btn-icon" aria-label="Exit full screen" style="' + CHROME + 'left:12px"><i class="fa-solid fa-xmark"></i></button>' +
    '    <button type="button" id="nk-pause" class="btn btn-icon" aria-label="Pause" style="' + CHROME + 'right:12px"><i class="fa-solid fa-pause"></i></button>' +
    '    <div class="overlay" id="nk-overlay"></div>' +
    "  </div>" +
    "</div>"

  var canvas = root.querySelector("canvas")
  var ctx = canvas.getContext("2d")
  var overlay = document.getElementById("nk-overlay")
  var soundBtn = document.getElementById("nk-sound")
  var stage = document.getElementById("nk-stage")
  var fullBtn = document.getElementById("nk-full"), exitBtn = document.getElementById("nk-exit"), pauseBtn = document.getElementById("nk-pause")
  var immersive = false, bgGrad = null

  var mode = "classic", status = "idle", raf = 0, prev = 0
  var rows, next, scroll, target, elapsed, speed, effects, failCell, failAt, noteIdx, muted = false

  /* ---------- Rows ---------- */
  // Row i sits in the slot (i - scroll / RH) above the bottom one; the bottom slot starts empty.
  function rowBottom(i) { return H - RH * (i + 1) + scroll }

  function addRow() {
    var n = rows.length, lane
    do { lane = Math.floor(Math.random() * LANES) }
    while (n >= 2 && lane === rows[n - 1].lane && lane === rows[n - 2].lane)
    rows.push({ lane: lane, hit: 0, color: COLORS[Math.floor(Math.random() * COLORS.length)] })
  }

  function fillRows() {
    var want = mode === "classic" ? CLASSIC_TILES : next + 8
    while (rows.length < want) addRow()
  }

  function endlessSpeed() { return Math.min(7.5, 2.2 + next * 0.04) } // rows per second

  /* ---------- Audio ---------- */
  var actx = null
  function audio() {
    if (muted) return null
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      actx = new AC()
    }
    if (actx.state === "suspended") actx.resume()
    return actx
  }

  // Mobile browsers only allow sound after a tap, so warm the audio up on Start.
  function unlockAudio() {
    var a = audio()
    if (!a) return
    var b = a.createBuffer(1, 1, 22050), src = a.createBufferSource()
    src.buffer = b; src.connect(a.destination); src.start(0)
  }

  function tone(freq, type, vol, dur, at) {
    var a = audio()
    if (!a) return
    var t = a.currentTime + (at || 0)
    var o = a.createOscillator(), g = a.createGain()
    o.type = type; o.frequency.value = freq
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g); g.connect(a.destination)
    o.start(t); o.stop(t + dur + 0.05)
  }

  function playNote() {
    var midi = MELODY[noteIdx % MELODY.length]
    noteIdx++
    var f = 440 * Math.pow(2, (midi - 69) / 12)
    tone(f, "triangle", 0.28, 0.9)
    tone(f * 2, "sine", 0.06, 0.5)
  }

  function playFail() {
    tone(98, "sawtooth", 0.12, 0.5)
    tone(104, "sawtooth", 0.1, 0.5)
  }

  function playWin() {
    [72, 76, 79, 84].forEach(function (m, k) { tone(440 * Math.pow(2, (m - 69) / 12), "triangle", 0.22, 0.7, k * 0.09) })
  }

  /* ---------- Input ---------- */
  function press(lane, x, y) {
    if (status === "ready") { status = "running"; prev = performance.now() }
    if (status !== "running") return
    var row = rows[next]
    if (!row || rowBottom(next) <= 0) return // next tile not on screen yet
    if (lane === row.lane) {
      row.hit = 1
      playNote()
      var cx = lane * LW + LW / 2, cy = rowBottom(next) - RH / 2
      effects.push({ type: "ring", x: x == null ? cx : x, y: y == null ? cy : y, color: row.color, life: 0.35 })
      for (var k = 0; k < 6; k++) {
        var a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 90
        effects.push({ type: "spark", x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: row.color, life: 0.4 + Math.random() * 0.2 })
      }
      next++
      if (mode === "classic") {
        target = Math.min(next, CLASSIC_TILES - 1) * RH
        if (next >= CLASSIC_TILES) return finish()
      } else {
        fillRows()
      }
      hud()
    } else {
      // Pressed an empty cell in the row that was due.
      fail(lane, next)
    }
  }

  function fail(lane, rowIdx) {
    status = "over"
    failCell = { lane: lane, row: rowIdx }
    failAt = performance.now()
    playFail()
    if (navigator.vibrate) try { navigator.vibrate(120) } catch (e) {}
    // Bring the cell into full view so the mistake is obvious.
    target = rowIdx * RH
    var b = bests[mode], score = mode === "classic" ? null : next
    var record = score !== null && score > 0 && b.submit(score)
    hud()
    setTimeout(function () {
      var msg = mode === "classic"
        ? 'You cleared <strong class="text-foreground">' + next + "</strong> of " + CLASSIC_TILES + " tiles."
        : 'You played <strong class="text-foreground">' + next + "</strong> tile" + (next === 1 ? "" : "s") + (record ? " — new personal best!" : ".")
      endScreen(lane === rows[rowIdx].lane ? "Too slow" : coarse ? "Missed!" : "Wrong key", msg)
    }, 900)
  }

  function finish() {
    status = "over"
    var t = Math.round(elapsed * 100) / 100
    var record = bests.classic.submit(t)
    playWin()
    hud()
    setTimeout(function () {
      endScreen("Cleared!", "All " + CLASSIC_TILES + ' tiles in <strong class="text-foreground">' + t.toFixed(2) + "s</strong>" + (record ? " — new personal best!" : "."))
    }, 700)
  }

  /* ---------- Loop ---------- */
  function loop(now) {
    var real = Math.max(0, (now - prev) / 1000), dt = Math.min(0.05, real)
    prev = now
    if (status === "running") {
      elapsed += real // wall-clock, so a slow device can't slow the timer
      if (mode === "endless") {
        speed = endlessSpeed()
        scroll += speed * RH * dt
        target = scroll
        // The due tile slid off the bottom untouched.
        if (rows[next] && rowBottom(next) - RH * 0.35 > H) fail(rows[next].lane, next)
      }
    }
    if (mode === "classic" || status !== "running") scroll += (target - scroll) * Math.min(1, dt * 20)
    rows.forEach(function (r) { if (r.hit) r.hit = Math.min(2, r.hit + dt * 4) })
    effects.forEach(function (e) {
      e.life -= dt
      if (e.type === "spark") { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= 0.94; e.vy *= 0.94 }
    })
    effects = effects.filter(function (e) { return e.life > 0 })
    if (status === "running" && mode === "classic") setMeta()
    if (status === "running" && mode === "endless" && Math.floor(elapsed * 4) !== Math.floor((elapsed - real) * 4)) setMeta()
    draw()
    raf = requestAnimationFrame(loop)
  }

  /* ---------- Drawing ---------- */
  function rr(x, y, w, h, r) {
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r)
    else ctx.rect(x, y, w, h)
  }

  function draw() {
    var s = canvas.width / W
    ctx.setTransform(s, 0, 0, s, 0, 0)
    if (!bgGrad) {
      bgGrad = ctx.createLinearGradient(0, 0, 0, H)
      bgGrad.addColorStop(0, "#14112a"); bgGrad.addColorStop(1, "#0b0a14")
    }
    ctx.fillStyle = bgGrad; ctx.fillRect(0, 0, W, H)

    // Lane dividers and row lines that scroll with the board
    ctx.fillStyle = "rgba(167,139,250,0.14)"
    for (var l = 1; l < LANES; l++) ctx.fillRect(l * LW - 0.5, 0, 1, H)
    ctx.fillStyle = "rgba(255,255,255,0.04)"
    var off = ((scroll % RH) + RH) % RH
    for (var y = off; y <= H; y += RH) ctx.fillRect(0, y - 0.5, W, 1)

    // Key hints on the bottom strip (keyboard players)
    if (!coarse) {
      ctx.font = "600 13px Geist Mono, ui-monospace, monospace"
      ctx.textAlign = "center"; ctx.textBaseline = "middle"
      for (var k = 0; k < LANES; k++) {
        ctx.fillStyle = "rgba(233,231,255,0.22)"
        ctx.fillText(KEY_LABELS[k], k * LW + LW / 2, H - 16)
      }
    }

    // Finish line (classic)
    if (mode === "classic") {
      var fy = rowBottom(CLASSIC_TILES - 1) - RH
      if (fy > -40 && fy < H) {
        ctx.fillStyle = "rgba(52,211,153,0.12)"; ctx.fillRect(0, fy - 40, W, 40)
        ctx.fillStyle = "rgba(52,211,153,0.8)"; ctx.fillRect(0, fy - 2, W, 2)
        ctx.font = "600 14px Geist, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"
        ctx.fillStyle = "#6ee7b7"; ctx.fillText("FINISH", W / 2, fy - 20)
      }
    }

    // Tiles
    for (var i = 0; i < rows.length; i++) {
      var bottom = rowBottom(i), top = bottom - RH
      if (bottom < 0) break
      if (top > H) continue
      drawTile(rows[i], i, rows[i].lane * LW, top)
    }

    // Wrong cell flash
    if (failCell) {
      var fb = rowBottom(failCell.row), ft = fb - RH, blink = Math.floor((performance.now() - failAt) / 140) % 2 === 0
      ctx.fillStyle = blink ? "rgba(244,63,94,0.75)" : "rgba(244,63,94,0.3)"
      rr(failCell.lane * LW + 3, ft + 3, LW - 6, RH - 6, 10); ctx.fill()
    }

    effects.forEach(function (e) {
      if (e.type === "spark") {
        ctx.globalAlpha = Math.max(0, e.life * 2)
        ctx.fillStyle = e.color; ctx.fillRect(e.x - 1.5, e.y - 1.5, 3, 3)
      } else if (e.type === "ring") {
        var p = 1 - e.life / 0.35
        ctx.globalAlpha = Math.max(0, 1 - p)
        ctx.strokeStyle = e.color; ctx.lineWidth = 2
        ctx.beginPath(); ctx.arc(e.x, e.y, 10 + p * 46, 0, Math.PI * 2); ctx.stroke()
        ctx.lineWidth = 1
      }
      ctx.globalAlpha = 1
    })

    // Big score at the top, like an app
    if (status !== "idle") {
      ctx.textAlign = "center"; ctx.textBaseline = "middle"
      ctx.font = "700 40px Geist, system-ui, sans-serif"
      ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillText(String(next), W / 2 + 1, 52)
      ctx.fillStyle = "#f5f3ff"; ctx.fillText(String(next), W / 2, 50)
      ctx.font = "600 13px Geist Mono, ui-monospace, monospace"
      ctx.fillStyle = "rgba(233,231,255,0.7)"
      ctx.fillText(mode === "classic" ? elapsed.toFixed(2) + "s" : (status === "running" ? speed : endlessSpeed()).toFixed(1) + " tiles/s", W / 2, 80)
    }
  }

  function drawTile(row, i, x, y) {
    var pad = 3, w = LW - pad * 2, h = RH - pad * 2
    if (row.hit) {
      // Played tiles fade to a soft imprint
      ctx.globalAlpha = 0.5 - (row.hit - 1) * 0.32
      ctx.fillStyle = row.color
      rr(x + pad, y + pad, w, h, 10); ctx.fill()
      ctx.globalAlpha = 1
      return
    }
    var due = i === next && status !== "over"
    // Cheap glow (canvas shadowBlur is slow on phones): a soft halo behind the tile
    ctx.globalAlpha = due ? 0.35 : 0.14
    ctx.fillStyle = row.color
    rr(x + pad - 2, y + pad - 2, w + 4, h + 4, 12); ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = due ? "#4a3b94" : "#2e2758"
    rr(x + pad, y + pad, w, h, 10); ctx.fill()
    ctx.globalAlpha = due ? 0.35 : 0.2
    ctx.fillStyle = row.color
    rr(x + pad, y + pad + h * 0.55, w, h * 0.45, 10); ctx.fill()
    ctx.globalAlpha = 1
    ctx.strokeStyle = row.color; ctx.globalAlpha = due ? 1 : 0.55; ctx.lineWidth = due ? 2 : 1.5
    rr(x + pad, y + pad, w, h, 10); ctx.stroke()
    ctx.globalAlpha = 1; ctx.lineWidth = 1
    // Bright bar along the bottom edge
    ctx.fillStyle = row.color
    rr(x + pad + 10, y + RH - pad - 9, w - 20, 3, 2); ctx.fill()
    if (i === 0 && status === "ready") {
      ctx.font = "600 15px Geist, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"
      ctx.fillStyle = "#f5f3ff"; ctx.fillText("TAP", x + LW / 2, y + RH / 2 - 8)
      ctx.font = "500 11px Geist, system-ui, sans-serif"; ctx.fillStyle = "rgba(233,231,255,0.7)"
      ctx.fillText(coarse ? "to start" : "or press " + KEY_LABELS[row.lane], x + LW / 2, y + RH / 2 + 12)
    }
  }

  /* ---------- HUD & flow ---------- */
  function setMeta() {
    document.getElementById("nk-meta").textContent = mode === "classic" ? elapsed.toFixed(2) : (status === "running" ? speed : 0).toFixed(1) + "/s"
  }

  function hud() {
    document.getElementById("nk-score").textContent = next
    document.getElementById("nk-mlabel").textContent = mode === "classic" ? "Time" : "Speed"
    setMeta()
    var b = bests[mode].get()
    document.getElementById("nk-best").textContent = b === null ? "—" : mode === "classic" ? b.toFixed(2) + "s" : b
  }

  function reset() {
    rows = []; next = 0; scroll = 0; target = 0; elapsed = 0; speed = 0; effects = []; failCell = null; noteIdx = 0
    fillRows()
    hud()
  }

  // Board is armed: the clock starts on the first correct tap.
  function ready() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur()
    reset()
    status = "ready"
    overlay.classList.add("hidden")
  }

  function pause() {
    if (status !== "running") return
    status = "paused"
    showPaused()
  }

  function showPaused() {
    showOverlay("Paused", "Take a breath — the board waits for you.", "Resume", "fa-play", function () {
      overlay.classList.add("hidden")
      // Resume in "ready" so the clock restarts with the next tap, not before.
      status = "ready"
    }, exitAction().concat([["Restart", "fa-rotate-right", begin, false]]))
  }

  // actions: [[label, icon, fn, primary]]; withModes adds the Classic/Endless switch.
  function showOverlay(title, text, label, icon, action, extra, withModes) {
    var actions = [[label, icon, action, true]].concat(extra || [])
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">' + title + "</p>" +
      '<p class="max-w-xs text-sm text-muted-foreground">' + text + "</p>" +
      (withModes ? '<div class="seg">' + Object.keys(MODES).map(function (k) { return '<button type="button" data-omode="' + k + '" aria-pressed="' + (k === mode) + '">' + MODES[k] + "</button>" }).join("") + "</div>" : "") +
      actions.map(function (a, k) { return '<button type="button" data-act="' + k + '" class="btn ' + (a[3] ? "btn-primary btn-lg" : "btn-outline") + '"><i class="fa-solid ' + a[1] + '"></i> ' + a[0] + "</button>" }).join("") +
      "</div>"
    actions.forEach(function (a, k) { overlay.querySelector('[data-act="' + k + '"]').addEventListener("click", a[2]) })
    overlay.querySelectorAll("[data-omode]").forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-omode")) }) })
    overlay.classList.remove("hidden")
  }

  function exitAction() { return immersive ? [["Exit full screen", "fa-compress", exitImmersive, false]] : [] }

  function endScreen(title, msg) {
    showOverlay(title, msg, "Try again", "fa-rotate-right", begin, exitAction(), true)
  }

  // Start (or restart) a run; phones jump into full-screen play.
  function begin() {
    unlockAudio()
    if (coarse && !immersive) enterImmersive()
    ready()
  }

  function intro() {
    var how = mode === "classic"
      ? "Tap the " + CLASSIC_TILES + " glowing tiles in order as fast as you can. Hit an empty lane and it's over."
      : "Tiles keep falling, faster and faster. Tap each one before it slips past the bottom."
    showOverlay("Neon Keys", how + (coarse ? "" : " Keys: D F J K."), "Start", "fa-play", begin, exitAction(), true)
  }

  /* ---------- Full-screen play ---------- */
  // A fixed layer that covers the page works everywhere (including iPhone, which has no
  // fullscreen API for pages); where the browser supports real fullscreen we use it too.
  function layout() {
    if (immersive) {
      stage.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100vh;height:100dvh;z-index:60;margin:0;max-width:none;border:0;border-radius:0;background:#0b0a14;display:flex;justify-content:center;align-items:stretch;overscroll-behavior:none;touch-action:none;-webkit-touch-callout:none"
      canvas.style.cssText = "height:100%;width:100%;max-width:75vh;max-width:75dvh"
    } else {
      stage.style.cssText = "max-width:420px;max-width:min(420px,max(260px,calc((100svh - 260px) * 0.6667)));-webkit-touch-callout:none"
      canvas.style.cssText = "width:100%;aspect-ratio:2/3"
    }
    exitBtn.style.display = pauseBtn.style.display = immersive ? "grid" : "none"
    exitBtn.style.placeItems = pauseBtn.style.placeItems = "center"
    document.documentElement.style.overflow = immersive ? "hidden" : ""
    document.body.style.overflow = immersive ? "hidden" : ""
    fullBtn.querySelector("i").className = "fa-solid " + (immersive ? "fa-compress" : "fa-expand")
  }

  function enterImmersive() {
    if (immersive) return
    immersive = true
    layout()
    if (stage.requestFullscreen && !document.fullscreenElement) {
      var pr = stage.requestFullscreen({ navigationUI: "hide" })
      if (pr && pr.then) pr.then(function () {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock("portrait").catch(function () {})
      }).catch(function () {})
    }
    if (status === "idle" || status === "over") intro()
  }

  function exitImmersive() {
    if (!immersive) return
    if (status === "running") pause()
    immersive = false
    layout()
    if (document.fullscreenElement === stage && document.exitFullscreen) document.exitFullscreen().catch(function () {})
    if (status === "over" || status === "idle") intro()
    else if (status === "paused") showPaused()
    if (stage.scrollIntoView) stage.scrollIntoView({ block: "center" })
  }

  document.addEventListener("fullscreenchange", function () {
    // Leaving browser fullscreen (Esc, back gesture) also leaves full-screen play.
    if (!document.fullscreenElement && immersive) exitImmersive()
  })

  function setMode(m) {
    mode = m
    root.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === m)) })
    reset()
    status = "idle"
    intro()
  }

  root.querySelectorAll("[data-mode]").forEach(function (b) {
    b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")) })
  })

  soundBtn.addEventListener("click", function () {
    muted = !muted
    soundBtn.querySelector("i").className = "fa-solid " + (muted ? "fa-volume-xmark" : "fa-volume-high")
    soundBtn.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound")
  })

  fullBtn.addEventListener("click", function () { if (immersive) exitImmersive(); else enterImmersive() })
  exitBtn.addEventListener("click", exitImmersive)
  pauseBtn.addEventListener("click", pause)

  canvas.addEventListener("pointerdown", function (e) {
    if (status !== "ready" && status !== "running") return
    e.preventDefault()
    var r = canvas.getBoundingClientRect()
    var x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H
    press(Math.max(0, Math.min(LANES - 1, Math.floor(x / LW))), x, y)
  })
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault() })

  window.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    var t = e.target
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return
    if (e.code in KEYS) {
      if (status !== "ready" && status !== "running") return
      e.preventDefault()
      if (!e.repeat) press(KEYS[e.code])
    } else if ((e.code === "Space" || e.code === "KeyP" || e.code === "Escape") && status === "running") {
      e.preventDefault()
      pause()
    } else if (e.code === "Escape" && immersive && !document.fullscreenElement) {
      exitImmersive()
    }
  })
  document.addEventListener("visibilitychange", function () { if (document.hidden) pause() })

  new ResizeObserver(function () {
    var cw = canvas.clientWidth, ch = canvas.clientHeight
    if (!cw || !ch) return
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    var newH = Math.max(360, W * (ch / cw)), k = newH / H
    // Keep the board where it was when the shape changes (e.g. entering full screen).
    if (rows) { scroll *= k; target *= k; effects = [] }
    H = newH; RH = H / 4; bgGrad = null
    canvas.width = Math.round(cw * dpr)
    canvas.height = Math.round(ch * dpr)
    draw()
  }).observe(canvas)

  layout()
  setMode("classic")
  prev = performance.now()
  raf = requestAnimationFrame(loop)
})()
