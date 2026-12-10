/* Mancala — ZaadGames. Kalah rules: sow seeds, earn extra turns, capture across the board. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  // Pits 0–5 are yours, 6 is your store; 7–12 are the opponent's, 13 is theirs.
  var MODES = [["easy", "Easy", "fa-robot"], ["medium", "Medium", "fa-robot"], ["hard", "Hard", "fa-robot"], ["pvp", "2 Players", "fa-user-group"]]
  var DEPTH = { easy: 2, medium: 5, hard: 9 }
  var SEEDS = 4
  // The board stands upright on a phone held upright, with your store at the bottom.
  var VERTICAL = !!Zaad.phoneAspect(150)
  var BW = 700, BH = 280 // board laid out across; rotated when VERTICAL
  var W = VERTICAL ? BH : BW, H = VERTICAL ? BW : BH

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[720px] flex-col gap-4">' +
    '  <div class="seg grid grid-cols-4 [&>button]:px-2 [&>button]:text-xs sm:[&>button]:text-sm">' +
         MODES.map(function (m) { return '<button type="button" data-mode="' + m[0] + '" aria-pressed="false"><span class="hidden sm:inline"><i class="fa-solid ' + m[2] + '"></i></span> ' + m[1] + "</button>" }).join("") +
    "  </div>" +
    '  <div class="grid grid-cols-3 gap-2">' +
    '    <div class="stat"><span id="mc-al">You</span><span id="mc-a" style="color:#ec4899">0</span></div>' +
    '    <div class="stat"><span>Wins</span><span id="mc-w">0–0</span></div>' +
    '    <div class="stat"><span id="mc-bl">Computer</span><span id="mc-b" style="color:#0ea5e9">0</span></div>' +
    "  </div>" +
    '  <p id="mc-status" class="text-center font-medium" aria-live="polite"></p>' +
    '  <div class="relative mx-auto w-full overflow-hidden rounded-2xl border border-border"' + (VERTICAL ? "" : ' style="max-width:720px"') + ">" +
    '    <canvas class="block w-full touch-none" style="aspect-ratio:' + W + "/" + H + '" role="img" aria-label="Mancala board"></canvas>' +
    "  </div>" +
    '  <button type="button" id="mc-reset" class="btn btn-outline btn-lg self-center"><i class="fa-solid fa-rotate-right"></i> <span>Restart</span></button>' +
    "</div>"

  var canvas = root.querySelector("canvas"), ctx = canvas.getContext("2d")
  var statusEl = document.getElementById("mc-status"), resetBtn = document.getElementById("mc-reset")
  var mode = "medium", board, turn, over, tally, aiTimer, thinking, frames, frameAt, note, lastPit = -1, raf = 0

  /* ---------- Rules ---------- */
  function store(p) { return p === 0 ? 6 : 13 }
  function side(p) { return p === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12] }
  function legal(b, p) { return side(p).filter(function (i) { return b[i] > 0 }) }

  // Returns { b: new board, again: extra turn?, snaps: boards after each seed (for animation), note }
  function sow(b0, pit, p, wantSnaps) {
    var b = b0.slice(), seeds = b[pit], i = pit, snaps = [], note = ""
    b[pit] = 0
    if (wantSnaps) snaps.push({ b: b.slice(), at: pit })
    while (seeds > 0) {
      i = (i + 1) % 14
      if (i === store(1 - p)) continue // skip the opponent's store
      b[i]++
      seeds--
      if (wantSnaps) snaps.push({ b: b.slice(), at: i })
    }
    var again = i === store(p)
    // Last seed in your own empty pit: capture it and the seeds opposite.
    if (!again && side(p).indexOf(i) !== -1 && b[i] === 1 && b[12 - i] > 0) {
      var got = b[12 - i] + 1
      b[store(p)] += got
      b[i] = 0; b[12 - i] = 0
      note = "capture"
      if (wantSnaps) snaps.push({ b: b.slice(), at: store(p) })
    } else if (again) note = "again"
    // When one side is empty, each player banks what is left on their own side.
    if (!legal(b, 0).length || !legal(b, 1).length) {
      for (var k = 0; k < 6; k++) { b[6] += b[k]; b[k] = 0; b[13] += b[k + 7]; b[k + 7] = 0 }
      if (wantSnaps) snaps.push({ b: b.slice(), at: -1 })
    }
    return { b: b, again: again, snaps: snaps, note: note }
  }

  function ended(b) { return !legal(b, 0).length && !legal(b, 1).length }

  /* ---------- Computer player ---------- */
  function search(b, p, depth, alpha, beta) {
    if (ended(b)) return (b[store(p)] - b[store(1 - p)]) * 100
    if (depth === 0) return b[store(p)] - b[store(1 - p)]
    var ms = legal(b, p)
    for (var k = 0; k < ms.length; k++) {
      var r = sow(b, ms[k], p, false)
      // An extra turn keeps the same player to move.
      var v = r.again && !ended(r.b) ? search(r.b, p, depth - 1, alpha, beta) : -search(r.b, 1 - p, depth - 1, -beta, -alpha)
      if (v > alpha) alpha = v
      if (alpha >= beta) break
    }
    return alpha
  }

  function aiMove() {
    var ms = legal(board, 1)
    if (mode === "easy" && Math.random() < 0.35) return ms[Math.floor(Math.random() * ms.length)]
    var best = -Infinity, pick = ms[0]
    ms.forEach(function (m) {
      var r = sow(board, m, 1, false)
      var v = r.again && !ended(r.b) ? search(r.b, 1, DEPTH[mode] - 1, -Infinity, Infinity) : -search(r.b, 0, DEPTH[mode] - 1, -Infinity, Infinity)
      v += Math.random() * 0.01
      if (v > best) { best = v; pick = m }
    })
    return pick
  }

  /* ---------- Flow ---------- */
  function play(pit) {
    var r = sow(board, pit, turn, true)
    frames = r.snaps; frameAt = performance.now()
    var mover = turn
    animate(function () {
      board = r.b
      note = r.note === "again" ? (mode === "pvp" ? (mover === 0 ? "Pink" : "Blue") + " goes again!" : mover === 0 ? "Extra turn — go again!" : "The computer goes again.")
        : r.note === "capture" ? (mode === "pvp" || mover === 0 ? "Capture!" : "The computer captured.") : ""
      if (ended(board)) {
        over = true
        if (board[6] > board[13]) tally.a++
        else if (board[13] > board[6]) tally.b++
      } else if (!r.again) turn = 1 - turn
      render()
      if (!over && mode !== "pvp" && turn === 1) {
        thinking = true
        render()
        aiTimer = setTimeout(function () { thinking = false; play(aiMove()) }, 450)
      }
    })
  }

  function animate(done) {
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(function step(now) {
      var k = Math.floor((now - frameAt) / 120)
      if (k >= frames.length) { frames = null; draw(); return done() }
      draw(frames[k].b, frames[k].at)
      raf = requestAnimationFrame(step)
    })
  }

  function render() {
    var pvp = mode === "pvp"
    document.getElementById("mc-al").textContent = pvp ? "Pink" : "You"
    document.getElementById("mc-bl").textContent = pvp ? "Blue" : "Computer"
    document.getElementById("mc-a").textContent = board[6]
    document.getElementById("mc-b").textContent = board[13]
    document.getElementById("mc-w").textContent = tally.a + "–" + tally.b
    var msg
    if (over) {
      var a = board[6], b = board[13]
      msg = a === b ? "It's a draw, " + a + "–" + b + "." : pvp ? (a > b ? "Pink" : "Blue") + " wins " + Math.max(a, b) + "–" + Math.min(a, b) + "!" : a > b ? "You win " + a + "–" + b + "!" : "The computer wins " + b + "–" + a + "."
    } else if (thinking) msg = "Computer is thinking…"
    else msg = (note ? note + " " : "") + (pvp ? (turn === 0 ? "Pink" : "Blue") + " to move" : turn === 0 ? "Your move — tap one of your pits" : "")
    statusEl.textContent = msg
    resetBtn.className = "btn btn-lg self-center " + (over ? "btn-primary" : "btn-outline")
    resetBtn.querySelector("span").textContent = over ? "Play again" : "Restart"
    draw()
  }

  /* ---------- Drawing ---------- */
  // Position of each pit on the board laid out across (then rotated on phones).
  function across(i) {
    if (i === 6) return { x: 650, y: 140, store: true }
    if (i === 13) return { x: 50, y: 140, store: true }
    if (i < 6) return { x: 125 + i * 90, y: 205 }
    return { x: 125 + (12 - i) * 90, y: 75 }
  }
  function pos(i) {
    var p = across(i)
    return VERTICAL ? { x: BH - p.y, y: p.x, store: p.store } : p
  }

  function seedsIn(x, y, n, r, hue) {
    // Seeds are scattered deterministically so they don't jitter between frames.
    var shown = Math.min(n, 18)
    for (var k = 0; k < shown; k++) {
      var a = k * 2.399, d = Math.sqrt(k / Math.max(shown, 1)) * r
      ctx.fillStyle = "hsl(" + ((hue + k * 37) % 360) + ",70%,68%)"
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 5, 0, Math.PI * 2); ctx.fill()
    }
  }

  function draw(b, active) {
    b = b || board
    var sc = canvas.width / W
    ctx.setTransform(sc, 0, 0, sc, 0, 0)
    ctx.fillStyle = "#14112a"; ctx.fillRect(0, 0, W, H)
    var human = !over && !thinking && !frames && (mode === "pvp" || turn === 0)
    var mine = human ? legal(board, turn) : []
    for (var i = 0; i < 14; i++) {
      var p = pos(i), mineSide = i <= 6
      ctx.fillStyle = i === active ? "rgba(167,139,250,0.35)" : "#211b40"
      ctx.strokeStyle = mine.indexOf(i) !== -1 ? (turn === 0 ? "#f472b6" : "#38bdf8") : "rgba(167,139,250,0.25)"
      ctx.lineWidth = mine.indexOf(i) !== -1 ? 3 : 1.5
      ctx.beginPath()
      if (p.store) {
        var sw = VERTICAL ? 200 : 70, sh = VERTICAL ? 70 : 200
        if (ctx.roundRect) ctx.roundRect(p.x - sw / 2, p.y - sh / 2, sw, sh, 34); else ctx.rect(p.x - sw / 2, p.y - sh / 2, sw, sh)
      } else ctx.arc(p.x, p.y, 38, 0, Math.PI * 2)
      ctx.fill(); ctx.stroke(); ctx.lineWidth = 1
      seedsIn(p.x, p.y, b[i], p.store ? 24 : 22, mineSide ? 320 : 200)
      // Count label
      ctx.font = "700 " + (p.store ? 22 : 15) + "px Geist, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"
      var lx, ly
      if (p.store) { lx = VERTICAL ? p.x + 82 : p.x; ly = VERTICAL ? p.y : p.y + 80 }
      else if (VERTICAL) { lx = p.x + (i < 6 ? -54 : 54); ly = p.y }
      else { lx = p.x; ly = p.y + (i < 6 ? 52 : -52) }
      ctx.fillStyle = mineSide ? "#f9a8d4" : "#7dd3fc"
      ctx.fillText(String(b[i]), lx, ly)
    }
  }

  /* ---------- Input ---------- */
  canvas.addEventListener("click", function (e) {
    if (over || thinking || frames || (mode !== "pvp" && turn !== 0)) return
    var rc = canvas.getBoundingClientRect(), x = ((e.clientX - rc.left) / rc.width) * W, y = ((e.clientY - rc.top) / rc.height) * H
    legal(board, turn).forEach(function (i) {
      var p = pos(i)
      if (Math.hypot(x - p.x, y - p.y) < 44) play(i)
    })
  })

  function reset() {
    clearTimeout(aiTimer)
    cancelAnimationFrame(raf)
    board = []
    for (var i = 0; i < 14; i++) board.push(i === 6 || i === 13 ? 0 : SEEDS)
    turn = 0; over = false; thinking = false; frames = null; note = ""
    render()
  }
  function setMode(m) {
    mode = m
    tally = { a: 0, b: 0 }
    root.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === m)) })
    reset()
  }
  root.querySelectorAll("[data-mode]").forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")) }) })
  resetBtn.addEventListener("click", reset)

  new ResizeObserver(function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientWidth * (H / W) * dpr)
    if (board) draw(frames ? undefined : board)
  }).observe(canvas)
  Zaad.fit(canvas.parentElement, W / H)

  setMode("medium")
})()
