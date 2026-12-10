/* Neon Snake — ZaadGames */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  // 20 columns; on a phone held upright the board gains rows to fill the screen.
  var COLS = 20, ROWS = 20
  var portrait = Zaad.phoneAspect(74)
  if (portrait) ROWS = Math.max(20, Math.min(36, Math.round(COLS / portrait)))
  var DIRS = {
    ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
    ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  }
  var best = Zaad.best("neon-snake")

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[520px] flex-col gap-4">' +
    '  <div class="flex items-stretch gap-2">' +
         Zaad.stat("Score", "sn-score", "[&>span:last-child]:text-primary") + Zaad.stat("Length", "sn-len") + Zaad.bestStat("sn-best") +
    '    <button type="button" id="sn-pause" class="btn btn-outline btn-icon ml-auto self-center" aria-label="Pause" disabled><i class="fa-solid fa-pause"></i></button>' +
    '  </div>' +
    '  <div id="sn-board" class="relative aspect-square w-full touch-none overflow-hidden rounded-2xl border border-border">' +
    '    <canvas class="block size-full" role="img" aria-label="Neon Snake game board"></canvas>' +
    '    <div class="overlay" id="sn-overlay"></div>' +
    '  </div>' +
    '</div>'

  var canvas = root.querySelector("canvas")
  var ctx = canvas.getContext("2d")
  var overlay = document.getElementById("sn-overlay")
  var pauseBtn = document.getElementById("sn-pause")
  var elScore = document.getElementById("sn-score")
  var elLen = document.getElementById("sn-len")
  var elBest = document.getElementById("sn-best")

  var status = "idle" // idle | running | paused | over
  var s, raf = 0, last = 0, acc = 0

  function randomFood(snake) {
    for (;;) {
      var p = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) }
      if (!snake.some(function (q) { return q.x === p.x && q.y === p.y })) return p
    }
  }

  function reset() {
    var mid = Math.floor(ROWS / 2)
    var snake = [{ x: 9, y: mid }, { x: 8, y: mid }, { x: 7, y: mid }]
    s = { snake: snake, dir: { x: 1, y: 0 }, queue: [], food: randomFood(snake), score: 0 }
    hud()
  }

  function hud() {
    elScore.textContent = s.score
    elLen.textContent = s.snake.length
    var b = best.get()
    elBest.textContent = b === null ? "—" : b
  }

  function draw() {
    var cell = canvas.width / COLS, w = canvas.width, h = cell * ROWS
    ctx.fillStyle = "#0b0a14"
    ctx.fillRect(0, 0, w, canvas.height)
    ctx.fillStyle = "rgba(255,255,255,0.04)"
    for (var i = 1; i < COLS; i++) ctx.fillRect(Math.round(i * cell), 0, 1, h)
    for (var j = 1; j < ROWS; j++) ctx.fillRect(0, Math.round(j * cell), w, 1)
    // Glows are drawn as soft halos: canvas shadowBlur is too slow on phones.
    var fx = (s.food.x + 0.5) * cell, fy = (s.food.y + 0.5) * cell
    ctx.fillStyle = "rgba(244,114,182,0.22)"
    ctx.beginPath(); ctx.arc(fx, fy, cell * 0.7, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = "#f472b6"
    ctx.beginPath(); ctx.arc(fx, fy, cell * 0.32, 0, Math.PI * 2); ctx.fill()

    var pad = cell * 0.1, head = s.snake[0]
    ctx.fillStyle = "rgba(52,211,153,0.2)"
    ctx.beginPath(); ctx.arc((head.x + 0.5) * cell, (head.y + 0.5) * cell, cell * 0.85, 0, Math.PI * 2); ctx.fill()
    s.snake.forEach(function (p, i) {
      var t = 1 - i / (s.snake.length + 4)
      ctx.fillStyle = "rgba(52, 211, 153, " + (0.35 + t * 0.65) + ")"
      ctx.beginPath()
      if (ctx.roundRect) ctx.roundRect(p.x * cell + pad, p.y * cell + pad, cell - pad * 2, cell - pad * 2, cell * 0.25)
      else ctx.rect(p.x * cell + pad, p.y * cell + pad, cell - pad * 2, cell - pad * 2)
      ctx.fill()
    })
  }

  function turn(d) {
    var lastDir = s.queue[s.queue.length - 1] || s.dir
    if (lastDir.x + d.x === 0 && lastDir.y + d.y === 0) return // no reversing
    if (lastDir.x === d.x && lastDir.y === d.y) return
    if (s.queue.length < 3) s.queue.push(d)
  }

  function step() {
    if (s.queue.length) s.dir = s.queue.shift()
    var head = { x: s.snake[0].x + s.dir.x, y: s.snake[0].y + s.dir.y }
    var hitWall = head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS
    var eats = head.x === s.food.x && head.y === s.food.y
    var body = eats ? s.snake : s.snake.slice(0, -1)
    var hitSelf = body.some(function (p) { return p.x === head.x && p.y === head.y })
    if (hitWall || hitSelf) return false
    s.snake = [head].concat(body)
    if (eats) {
      s.score += 10
      s.food = randomFood(s.snake)
      hud()
    }
    return true
  }

  function loop(now) {
    acc += now - last
    last = now
    var speed = Math.max(60, 140 - s.snake.length * 2.5)
    while (acc >= speed) {
      acc -= speed
      if (!step()) { draw(); return gameOver() }
    }
    draw()
    raf = requestAnimationFrame(loop)
  }

  function setStatus(next) {
    status = next
    cancelAnimationFrame(raf)
    pauseBtn.disabled = !(status === "running" || status === "paused")
    pauseBtn.innerHTML = '<i class="fa-solid ' + (status === "running" ? "fa-pause" : "fa-play") + '"></i>'
    pauseBtn.setAttribute("aria-label", status === "running" ? "Pause" : "Resume")
    if (status === "running") {
      overlay.classList.add("hidden")
      last = performance.now()
      acc = 0
      raf = requestAnimationFrame(loop)
    } else {
      overlay.classList.remove("hidden")
    }
  }

  function showOverlay(title, text, label, iconCls, action) {
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3">' +
      '<p class="font-heading text-2xl font-bold">' + title + "</p>" +
      (text ? '<p class="text-muted-foreground">' + text + "</p>" : "") +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid ' + iconCls + '"></i> ' + label + "</button></div>"
    overlay.querySelector("button").addEventListener("click", action)
  }

  function start() { reset(); setStatus("running") }
  function pause() { setStatus("paused"); showOverlay("Paused", "", "Resume", "fa-play", resume) }
  function resume() { setStatus("running") }

  function gameOver() {
    var record = best.submit(s.score)
    hud()
    showOverlay("Game over", "You scored <strong class=\"text-foreground\">" + s.score + "</strong>" + (record && s.score > 0 ? " — new personal best! 🎉" : ""), "Play again", "fa-rotate-right", start)
    setStatus("over")
  }

  pauseBtn.addEventListener("click", function () { status === "running" ? pause() : resume() })

  window.addEventListener("keydown", function (e) {
    if (e.code === "Space" && (status === "running" || status === "paused")) {
      e.preventDefault()
      status === "running" ? pause() : resume()
      return
    }
    var d = DIRS[e.code]
    if (d && status === "running") {
      e.preventDefault()
      turn({ x: d[0], y: d[1] })
    }
  })

  // Pause automatically when the tab is hidden
  document.addEventListener("visibilitychange", function () { if (document.hidden && status === "running") pause() })

  var touch = null
  var board = document.getElementById("sn-board")
  board.addEventListener("touchstart", function (e) { touch = { x: e.touches[0].clientX, y: e.touches[0].clientY } }, { passive: true })
  board.addEventListener("touchend", function (e) {
    if (!touch || status !== "running") return
    var dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y
    touch = null
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return
    turn(Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) })
  })

  new ResizeObserver(function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientWidth * (ROWS / COLS) * dpr)
    draw()
  }).observe(canvas)
  Zaad.fit(board, COLS / ROWS)

  reset()
  draw()
  showOverlay("Neon Snake", "Arrow keys / WASD or swipe to steer", "Start", "fa-play", start)
})()
