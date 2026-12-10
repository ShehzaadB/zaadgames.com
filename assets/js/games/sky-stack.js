/* Sky Stack — ZaadGames. Drop sliding blocks; only the overlapping part stays. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  // Logical resolution; the canvas scales to fit.
  var W = 360, H = 540, BLOCK_H = 26, START_W = 200, PERFECT = 5
  // On a phone held upright, match the screen's shape so the tower fills it.
  var portrait = Zaad.phoneAspect(74)
  if (portrait) H = Math.round(W / portrait)
  // How many blocks show before the camera starts rising with the tower.
  var CAM_LEVELS = Math.max(10, Math.round((H - 280) / BLOCK_H))
  var best = Zaad.best("sky-stack")

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[420px] flex-col gap-4">' +
    '  <div class="flex items-stretch gap-2">' +
         Zaad.stat("Height", "ss-score", "[&>span:last-child]:text-primary") + Zaad.stat("Combo", "ss-combo") + Zaad.bestStat("ss-best") +
    "  </div>" +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border">' +
    '    <canvas class="block w-full cursor-pointer touch-none" style="aspect-ratio:' + W + "/" + H + '" role="img" aria-label="Sky Stack game area"></canvas>' +
    '    <div class="overlay" id="ss-overlay"></div>' +
    '    <p id="ss-perfect" class="pointer-events-none absolute inset-x-0 top-6 text-center font-heading text-xl font-bold text-white opacity-0 transition-opacity duration-300 [text-shadow:0_2px_8px_rgba(0,0,0,0.4)]">Perfect!</p>' +
    "  </div>" +
    "</div>"

  var canvas = root.querySelector("canvas")
  var ctx = canvas.getContext("2d")
  var overlay = document.getElementById("ss-overlay")
  var perfectEl = document.getElementById("ss-perfect")
  var status = "idle", stack, current, debris, camera, cameraTarget, combo, raf = 0, prev = 0, perfectTimer

  function hue(i) { return (250 + i * 9) % 360 }

  function hud() {
    document.getElementById("ss-score").textContent = stack ? stack.length - 1 : 0
    document.getElementById("ss-combo").textContent = combo ? "×" + combo : "—"
    var b = best.get()
    document.getElementById("ss-best").textContent = b === null ? "—" : b
  }

  function nextBlock() {
    var top = stack[stack.length - 1], level = stack.length
    var fromLeft = level % 2 === 0
    current = {
      x: fromLeft ? -top.w : W, w: top.w, level: level,
      dir: fromLeft ? 1 : -1,
      speed: Math.min(330, 130 + level * 7),
    }
  }

  function reset() {
    stack = [{ x: (W - START_W) / 2, w: START_W, level: 0 }]
    debris = []; camera = 0; cameraTarget = 0; combo = 0
    nextBlock()
    hud()
  }

  function yFor(level) { return H - 80 - level * BLOCK_H + camera }

  function drop() {
    if (status !== "running") return
    var top = stack[stack.length - 1], c = current
    var left = Math.max(c.x, top.x), right = Math.min(c.x + c.w, top.x + top.w)
    var overlap = right - left
    if (overlap <= 0) {
      debris.push({ x: c.x, y: yFor(c.level), w: c.w, vy: 0, level: c.level })
      return gameOver()
    }
    if (Math.abs(c.x - top.x) <= PERFECT) {
      // Perfect drop: snap into place and, on a streak, grow back a little.
      combo++
      var grow = combo >= 3 ? Math.min(10, START_W - top.w) : 0
      stack.push({ x: top.x - grow / 2, w: top.w + grow, level: c.level })
      flashPerfect()
    } else {
      combo = 0
      stack.push({ x: left, w: overlap, level: c.level })
      var cutX = c.x < top.x ? c.x : right
      debris.push({ x: cutX, y: yFor(c.level), w: c.w - overlap, vy: 0, level: c.level })
    }
    if (stack.length > CAM_LEVELS) cameraTarget = (stack.length - CAM_LEVELS) * BLOCK_H
    nextBlock()
    hud()
  }

  function flashPerfect() {
    perfectEl.textContent = combo > 1 ? "Perfect ×" + combo : "Perfect!"
    perfectEl.style.opacity = "1"
    clearTimeout(perfectTimer)
    perfectTimer = setTimeout(function () { perfectEl.style.opacity = "0" }, 600)
  }

  function block(x, y, w, level, alpha) {
    var h = hue(level)
    ctx.globalAlpha = alpha == null ? 1 : alpha
    ctx.fillStyle = "hsl(" + h + ", 70%, 58%)"
    ctx.fillRect(x, y, w, BLOCK_H)
    ctx.fillStyle = "hsl(" + h + ", 80%, 72%)"
    ctx.fillRect(x, y, w, 4)
    ctx.fillStyle = "hsl(" + h + ", 60%, 45%)"
    ctx.fillRect(x, y + BLOCK_H - 3, w, 3)
    ctx.globalAlpha = 1
  }

  function draw() {
    var scale = canvas.width / W
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    var level = stack ? stack.length : 0
    var sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, "hsl(" + ((230 + level * 4) % 360) + ", 45%, 18%)")
    sky.addColorStop(1, "hsl(" + ((260 + level * 4) % 360) + ", 40%, 8%)")
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)
    // Stars drift down as the tower grows
    ctx.fillStyle = "rgba(255,255,255,0.5)"
    for (var s = 0; s < 40; s++) {
      var sx = (s * 97) % W, sy = ((s * 53 + camera * 0.3) % H)
      ctx.fillRect(sx, sy, 1.5, 1.5)
    }
    if (!stack) return
    stack.forEach(function (b) {
      var y = yFor(b.level)
      if (y < H + BLOCK_H) block(b.x, y, b.w, b.level)
    })
    debris.forEach(function (d) { block(d.x, d.y, d.w, d.level, 0.85) })
    if (status === "running" && current) block(current.x, yFor(current.level), current.w, current.level)
  }

  function loop(now) {
    var dt = Math.min(0.033, (now - prev) / 1000)
    prev = now
    if (status === "running") {
      current.x += current.dir * current.speed * dt
      if (current.x + current.w > W + 40 && current.dir > 0) current.dir = -1
      if (current.x < -40 && current.dir < 0) current.dir = 1
    }
    camera += (cameraTarget - camera) * Math.min(1, dt * 6)
    debris.forEach(function (d) { d.vy += 900 * dt; d.y += d.vy * dt })
    debris = debris.filter(function (d) { return d.y < H + 60 })
    draw()
    if (status === "running" || debris.length) raf = requestAnimationFrame(loop)
  }

  function start() {
    // Drop focus from the Start button so Space goes to the game, not the button.
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur()
    reset()
    status = "running"
    overlay.classList.add("hidden")
    cancelAnimationFrame(raf)
    prev = performance.now()
    raf = requestAnimationFrame(loop)
  }

  function gameOver() {
    status = "over"
    var height = stack.length - 1
    var record = best.submit(height)
    hud()
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3">' +
      '<p class="font-heading text-2xl font-bold">Tower complete</p>' +
      '<p class="text-muted-foreground">You stacked <strong class="text-foreground">' + height + "</strong> block" + (height === 1 ? "" : "s") + (record && height > 0 ? " — new personal best! 🎉" : "") + "</p>" +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid fa-rotate-right"></i> Play again</button></div>'
    overlay.querySelector("button").addEventListener("click", start)
    setTimeout(function () { overlay.classList.remove("hidden") }, 500)
  }

  canvas.addEventListener("pointerdown", function (e) { e.preventDefault(); drop() })
  window.addEventListener("keydown", function (e) {
    if (e.code !== "Space" && e.code !== "Enter") return
    var tag = (document.activeElement && document.activeElement.tagName) || ""
    if (status !== "running" || tag === "BUTTON" || tag === "INPUT") return
    e.preventDefault()
    drop()
  })

  new ResizeObserver(function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientWidth * (H / W) * dpr)
    draw()
  }).observe(canvas)

  Zaad.fit(canvas.parentElement, W / H)
  reset()
  draw()
  overlay.innerHTML =
    '<div class="flex flex-col items-center gap-3">' +
    '<p class="font-heading text-2xl font-bold">Sky Stack</p>' +
    '<p class="text-sm text-muted-foreground">Tap, click or press Space to drop each block</p>' +
    '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid fa-play"></i> Start</button></div>'
  overlay.querySelector("button").addEventListener("click", start)
})()
