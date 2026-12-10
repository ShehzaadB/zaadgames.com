/* Brick Smash — ZaadGames */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  // Logical resolution; the canvas is scaled to fit its container. On a phone held
  // upright the field is taller, with room under the paddle for your thumb.
  var W = 480, H = 360, ROWS = 5, COLS = 8, BRICK_H = 16, GAP = 6, TOP = 40
  var portrait = Zaad.phoneAspect(74)
  if (portrait) H = Math.round(W / portrait)
  var THUMB = portrait ? 70 : 0
  if (portrait) TOP = 40 + Math.round((H - 360) * 0.15)
  var PADDLE_W = 80, PADDLE_H = 10, BALL_R = 6, PADDLE_Y = H - 24 - THUMB
  // A taller field means a longer trip, so the ball moves a little faster to keep the pace.
  var SPEED = 300 * Math.min(1.35, Math.sqrt(H / 360)), MAX_SPEED = 560 * Math.min(1.35, Math.sqrt(H / 360))
  var COLORS = ["#f43f5e", "#f97316", "#eab308", "#22c55e", "#3b82f6"]
  var best = Zaad.best("brick-smash")

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[720px] flex-col gap-4">' +
    '  <div class="flex items-stretch gap-2">' +
         Zaad.stat("Score", "bs-score", "[&>span:last-child]:text-primary") +
    '    <div class="stat"><span>Lives</span><span id="bs-lives" class="flex gap-1 text-rose-500"></span></div>' +
         Zaad.bestStat("bs-best") +
    '  </div>' +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border">' +
    '    <canvas class="block w-full touch-none" style="aspect-ratio:' + W + "/" + H + '" role="img" aria-label="Brick Smash game board"></canvas>' +
    '    <div class="overlay" id="bs-overlay"></div>' +
    '    <p id="bs-hint" class="pointer-events-none absolute inset-x-0 bottom-14 hidden text-center text-sm font-medium text-white/80">Click, tap or press Space to launch</p>' +
    '  </div>' +
    '</div>'

  var canvas = root.querySelector("canvas")
  var ctx = canvas.getContext("2d")
  var overlay = document.getElementById("bs-overlay")
  var hint = document.getElementById("bs-hint")
  var status = "idle" // idle | serve | running | won | over
  var g, raf = 0, prev = 0
  var keys = { left: false, right: false }

  function buildBricks() {
    var bw = (W - GAP * (COLS + 1)) / COLS, out = []
    for (var r = 0; r < ROWS; r++)
      for (var c = 0; c < COLS; c++)
        out.push({ x: GAP + c * (bw + GAP), y: TOP + r * (BRICK_H + GAP), w: bw, alive: true, row: r })
    return out
  }

  function newState() {
    g = { paddle: W / 2 - PADDLE_W / 2, ball: { x: W / 2, y: H - 40, vx: 0, vy: 0 }, bricks: buildBricks(), score: 0, lives: 3 }
    placeBall()
    hud()
  }

  function placeBall() { g.ball = { x: g.paddle + PADDLE_W / 2, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: 0 } }

  function hud() {
    document.getElementById("bs-score").textContent = g.score
    var hearts = ""
    for (var i = 0; i < 3; i++) hearts += '<i class="fa-solid fa-heart' + (i < g.lives ? "" : " opacity-20") + '"></i>'
    document.getElementById("bs-lives").innerHTML = hearts
    var b = best.get()
    document.getElementById("bs-best").textContent = b === null ? "—" : b
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r)
    else ctx.rect(x, y, w, h)
    ctx.fill()
  }

  function draw() {
    var scale = canvas.width / W
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    var bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, "#14112a")
    bg.addColorStop(1, "#0b0a14")
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)
    g.bricks.forEach(function (b) {
      if (!b.alive) return
      ctx.fillStyle = COLORS[b.row]
      rr(b.x, b.y, b.w, BRICK_H, 4)
      ctx.fillStyle = "rgba(255,255,255,0.18)"
      ctx.fillRect(b.x + 3, b.y + 2, b.w - 6, 3)
    })
    if (THUMB) {
      ctx.fillStyle = "rgba(167,139,250,0.06)"; ctx.fillRect(0, H - THUMB, W, THUMB)
      ctx.fillStyle = "rgba(233,231,255,0.35)"; ctx.font = "500 14px Geist, system-ui, sans-serif"
      ctx.textAlign = "center"; ctx.textBaseline = "middle"
      ctx.fillText("slide here", W / 2, H - THUMB / 2)
    }
    ctx.fillStyle = "#e9e7ff"
    ctx.shadowColor = "#a78bfa"
    ctx.shadowBlur = 12
    rr(g.paddle, PADDLE_Y, PADDLE_W, PADDLE_H, 5)
    ctx.fillStyle = "#ffffff"
    ctx.beginPath()
    ctx.arc(g.ball.x, g.ball.y, BALL_R, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0
  }

  function launch() {
    var angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.8
    g.ball.vx = Math.cos(angle) * SPEED
    g.ball.vy = Math.sin(angle) * SPEED
    setStatus("running")
  }

  function finish(won) {
    var record = best.submit(g.score)
    hud()
    showOverlay(won ? "You cleared the wall! 🏆" : "Game over",
      'Final score <strong class="text-foreground">' + g.score + "</strong>" + (record && g.score > 0 ? " — new personal best!" : ""),
      "Play again", "fa-rotate-right")
    setStatus(won ? "won" : "over")
  }

  function loop(now) {
    var dt = Math.min(0.033, (now - prev) / 1000)
    prev = now
    if (keys.left) g.paddle -= 420 * dt
    if (keys.right) g.paddle += 420 * dt
    g.paddle = Math.max(0, Math.min(W - PADDLE_W, g.paddle))

    if (status === "serve") {
      placeBall()
    } else {
      var b = g.ball
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx) }
      if (b.x > W - BALL_R) { b.x = W - BALL_R; b.vx = -Math.abs(b.vx) }
      if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy) }

      // Paddle: bounce angle depends on where the ball lands
      if (b.vy > 0 && b.y + BALL_R >= PADDLE_Y && b.y + BALL_R <= PADDLE_Y + PADDLE_H + 6 &&
          b.x >= g.paddle - BALL_R && b.x <= g.paddle + PADDLE_W + BALL_R) {
        var hit = (b.x - (g.paddle + PADDLE_W / 2)) / (PADDLE_W / 2)
        var v = Math.min(MAX_SPEED, Math.hypot(b.vx, b.vy) * 1.02)
        var a = hit * (Math.PI / 3)
        b.vx = Math.sin(a) * v
        b.vy = -Math.cos(a) * v
        b.y = PADDLE_Y - BALL_R
      }

      for (var i = 0; i < g.bricks.length; i++) {
        var br = g.bricks[i]
        if (!br.alive) continue
        if (b.x + BALL_R > br.x && b.x - BALL_R < br.x + br.w && b.y + BALL_R > br.y && b.y - BALL_R < br.y + BRICK_H) {
          br.alive = false
          var ox = Math.min(b.x + BALL_R - br.x, br.x + br.w - (b.x - BALL_R))
          var oy = Math.min(b.y + BALL_R - br.y, br.y + BRICK_H - (b.y - BALL_R))
          if (ox < oy) b.vx = -b.vx
          else b.vy = -b.vy
          g.score += (ROWS - br.row) * 10
          hud()
          break
        }
      }

      if (g.bricks.every(function (x) { return !x.alive })) { draw(); return finish(true) }

      if (b.y > H + BALL_R) {
        g.lives -= 1
        hud()
        if (g.lives <= 0) { draw(); return finish(false) }
        placeBall()
        setStatus("serve")
        return
      }
    }
    draw()
    raf = requestAnimationFrame(loop)
  }

  function setStatus(next) {
    status = next
    cancelAnimationFrame(raf)
    var playing = status === "serve" || status === "running"
    overlay.classList.toggle("hidden", playing)
    hint.classList.toggle("hidden", status !== "serve")
    if (playing) {
      prev = performance.now()
      raf = requestAnimationFrame(loop)
    }
  }

  function showOverlay(title, text, label, iconCls) {
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3">' +
      '<p class="font-heading text-2xl font-bold">' + title + "</p>" +
      '<p class="text-sm text-muted-foreground">' + text + "</p>" +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid ' + iconCls + '"></i> ' + label + "</button></div>"
    overlay.querySelector("button").addEventListener("click", function () { newState(); draw(); setStatus("serve") })
  }

  function movePaddle(e) {
    var rect = canvas.getBoundingClientRect()
    var x = ((e.clientX - rect.left) / rect.width) * W
    g.paddle = Math.max(0, Math.min(W - PADDLE_W, x - PADDLE_W / 2))
  }
  canvas.addEventListener("pointermove", movePaddle)
  canvas.addEventListener("pointerdown", function (e) { movePaddle(e); if (status === "serve") launch() })

  function onKey(e, down) {
    if (status !== "serve" && status !== "running") return
    if (e.code === "ArrowLeft" || e.code === "KeyA") { keys.left = down; e.preventDefault() }
    if (e.code === "ArrowRight" || e.code === "KeyD") { keys.right = down; e.preventDefault() }
    if (down && e.code === "Space") { e.preventDefault(); if (status === "serve") launch() }
  }
  window.addEventListener("keydown", function (e) { onKey(e, true) })
  window.addEventListener("keyup", function (e) { onKey(e, false) })

  new ResizeObserver(function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientWidth * (H / W) * dpr)
    draw()
  }).observe(canvas)

  Zaad.fit(canvas.parentElement, W / H)
  newState()
  draw()
  showOverlay("Brick Smash", "Mouse, touch, or ← → keys", "Start", "fa-play")
})()
