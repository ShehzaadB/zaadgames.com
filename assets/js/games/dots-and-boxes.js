/* Dots & Boxes — ZaadGames. Join the dots; complete a box to claim it and move again. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var COLS = 5, ROWS = 5, S = 64, PAD = 26
  var portrait = Zaad.phoneAspect(150)
  if (portrait) ROWS = Math.max(5, Math.min(8, Math.round(((COLS * S + 2 * PAD) / portrait - 2 * PAD) / S)))
  var W = COLS * S + 2 * PAD, H = ROWS * S + 2 * PAD
  var P = { 1: "#f472b6", 2: "#38bdf8" }
  var MODES = [["easy", "Easy", "fa-robot"], ["medium", "Medium", "fa-robot"], ["hard", "Hard", "fa-robot"], ["pvp", "2 Players", "fa-user-group"]]

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[480px] flex-col gap-4">' +
    '  <div class="seg grid grid-cols-4 [&>button]:px-2 [&>button]:text-xs sm:[&>button]:text-sm">' +
         MODES.map(function (m) { return '<button type="button" data-mode="' + m[0] + '" aria-pressed="false"><span class="hidden sm:inline"><i class="fa-solid ' + m[2] + '"></i></span> ' + m[1] + "</button>" }).join("") +
    "  </div>" +
    '  <div class="grid grid-cols-3 gap-2">' +
    '    <div class="stat"><span id="db-al">You</span><span id="db-a" style="color:#ec4899">0</span></div>' +
    '    <div class="stat"><span>Wins</span><span id="db-w">0–0</span></div>' +
    '    <div class="stat"><span id="db-bl">Computer</span><span id="db-b" style="color:#0ea5e9">0</span></div>' +
    "  </div>" +
    '  <p id="db-status" class="text-center font-medium" aria-live="polite"></p>' +
    '  <div class="relative w-full overflow-hidden rounded-2xl border border-border">' +
    '    <canvas class="block w-full touch-none" style="aspect-ratio:' + W + "/" + H + '" role="img" aria-label="Dots and Boxes board"></canvas>' +
    "  </div>" +
    '  <button type="button" id="db-reset" class="btn btn-outline btn-lg self-center"><i class="fa-solid fa-rotate-right"></i> <span>Restart</span></button>' +
    "</div>"

  var canvas = root.querySelector("canvas"), ctx = canvas.getContext("2d")
  var statusEl = document.getElementById("db-status"), resetBtn = document.getElementById("db-reset")
  var mode = "medium", lines, owner, turn, score, over, tally, aiTimer, thinking, hover = -1, last = -1

  /* ---------- Board model ----------
     Lines are numbered: first the horizontals (ROWS+1 rows of COLS), then the verticals
     (ROWS rows of COLS+1). lines[i] holds the player who drew it (0 = not drawn). */
  var NH = (ROWS + 1) * COLS, NV = ROWS * (COLS + 1), NL = NH + NV
  function hLine(r, c) { return r * COLS + c }
  function vLine(r, c) { return NH + r * (COLS + 1) + c }
  function boxLines(b) {
    var r = Math.floor(b / COLS), c = b % COLS
    return [hLine(r, c), hLine(r + 1, c), vLine(r, c), vLine(r, c + 1)]
  }
  function boxesOf(l) {
    var out = []
    if (l < NH) {
      var r = Math.floor(l / COLS), c = l % COLS
      if (r > 0) out.push((r - 1) * COLS + c)
      if (r < ROWS) out.push(r * COLS + c)
    } else {
      var k = l - NH, vr = Math.floor(k / (COLS + 1)), vc = k % (COLS + 1)
      if (vc > 0) out.push(vr * COLS + vc - 1)
      if (vc < COLS) out.push(vr * COLS + vc)
    }
    return out
  }
  function sides(L, b) { return boxLines(b).filter(function (l) { return L[l] }).length }
  function free(L) { var out = []; for (var i = 0; i < NL; i++) if (!L[i]) out.push(i); return out }
  // Boxes a line would complete
  function completes(L, l) { return boxesOf(l).filter(function (b) { return sides(L, b) === 3 }).length }
  // A safe line gives the opponent nothing: it doesn't make any box three-sided.
  function safe(L, l) { return completes(L, l) === 0 && boxesOf(l).every(function (b) { return sides(L, b) < 2 }) }

  /* ---------- Computer player ---------- */
  // How many boxes the opponent could take in a row after we draw line l.
  function giveaway(L, l) {
    var T = L.slice(), n = 0
    T[l] = 9
    for (;;) {
      var take = free(T).filter(function (x) { return completes(T, x) })
      if (!take.length) return n
      n += completes(T, take[0])
      T[take[0]] = 9
    }
  }

  function aiMove() {
    var f = free(lines)
    var take = f.filter(function (l) { return completes(lines, l) })
    var safeMoves = f.filter(function (l) { return safe(lines, l) })
    var pick = function (a) { return a[Math.floor(Math.random() * a.length)] }
    if (mode === "easy") {
      if (take.length && Math.random() < 0.6) return pick(take)
      if (safeMoves.length && Math.random() < 0.7) return pick(safeMoves)
      return pick(f)
    }
    // Hard: once the safe moves are gone and few lines remain, play the endgame perfectly.
    if (mode === "hard" && !safeMoves.length) {
      var exact = solve()
      if (exact >= 0) return exact
    }
    if (take.length) return take[0]
    if (safeMoves.length) return pick(safeMoves)
    // No safe move left: give away as little as possible.
    var bestN = Infinity, choice = []
    f.forEach(function (l) {
      var n = giveaway(lines, l)
      if (n < bestN) { bestN = n; choice = [l] } else if (n === bestN) choice.push(l)
    })
    return pick(choice)
  }

  // Exact endgame: with few lines left, try every order of play and remember each
  // position's value (boxes the player to move can still win, minus the opponent's).
  var SOLVE_LIMIT = 16
  function solve() {
    var f = free(lines)
    if (f.length > SOLVE_LIMIT) return -1
    var T = lines.slice(), memo = new Map(), full = (1 << f.length) - 1
    function gain(l) {
      var g = 0
      boxesOf(l).forEach(function (b) { if (sides(T, b) === 4) g++ })
      return g
    }
    function val(mask) {
      if (mask === full) return 0
      var m = memo.get(mask)
      if (m !== undefined) return m
      var best = -Infinity
      for (var i = 0; i < f.length; i++) {
        var bit = 1 << i
        if (mask & bit) continue
        T[f[i]] = 1
        var g = gain(f[i]), v = g ? g + val(mask | bit) : -val(mask | bit)
        T[f[i]] = 0
        if (v > best) best = v
      }
      memo.set(mask, best)
      return best
    }
    var bestV = -Infinity, pick = f[0]
    for (var i = 0; i < f.length; i++) {
      T[f[i]] = 1
      var g = gain(f[i]), v = g ? g + val(1 << i) : -val(1 << i)
      T[f[i]] = 0
      if (v > bestV) { bestV = v; pick = f[i] }
    }
    return pick
  }

  /* ---------- Flow ---------- */
  function draw_(l) {
    lines[l] = turn
    last = l
    var got = 0
    boxesOf(l).forEach(function (b) { if (!owner[b] && sides(lines, b) === 4) { owner[b] = turn; score[turn]++; got++ } })
    if (owner.every(Boolean)) {
      over = true
      if (score[1] > score[2]) tally[1]++
      else if (score[2] > score[1]) tally[2]++
    } else if (!got) turn = 3 - turn
    render()
    if (!over && mode !== "pvp" && turn === 2) {
      thinking = true
      render()
      aiTimer = setTimeout(function () { thinking = false; draw_(aiMove()) }, got ? 260 : 420)
    }
  }

  function render() {
    var pvp = mode === "pvp"
    document.getElementById("db-al").textContent = pvp ? "Pink" : "You"
    document.getElementById("db-bl").textContent = pvp ? "Blue" : "Computer"
    document.getElementById("db-a").textContent = score[1]
    document.getElementById("db-b").textContent = score[2]
    document.getElementById("db-w").textContent = tally[1] + "–" + tally[2]
    var name = function (p) { return pvp ? (p === 1 ? "Pink" : "Blue") : p === 1 ? "You" : "The computer" }
    var msg
    if (over) {
      var hi = Math.max(score[1], score[2]), lo = Math.min(score[1], score[2]), w = score[1] > score[2] ? 1 : 2
      msg = hi === lo ? "It's a draw, " + hi + "–" + lo + "."
        : pvp ? name(w) + " wins " + hi + "–" + lo + "!"
        : w === 1 ? "You win " + hi + "–" + lo + "!" : "The computer wins " + hi + "–" + lo + "."
    }
    else if (thinking) msg = "Computer is thinking…"
    else msg = pvp ? name(turn) + " to move" : "Your move — tap between two dots"
    statusEl.textContent = msg
    resetBtn.className = "btn btn-lg self-center " + (over ? "btn-primary" : "btn-outline")
    resetBtn.querySelector("span").textContent = over ? "Play again" : "Restart"
    draw()
  }

  /* ---------- Drawing ---------- */
  function ends(l) {
    if (l < NH) { var r = Math.floor(l / COLS), c = l % COLS; return [PAD + c * S, PAD + r * S, PAD + (c + 1) * S, PAD + r * S] }
    var k = l - NH, vr = Math.floor(k / (COLS + 1)), vc = k % (COLS + 1)
    return [PAD + vc * S, PAD + vr * S, PAD + vc * S, PAD + (vr + 1) * S]
  }

  function draw() {
    var sc = canvas.width / W
    ctx.setTransform(sc, 0, 0, sc, 0, 0)
    ctx.fillStyle = "#14112a"; ctx.fillRect(0, 0, W, H)
    owner.forEach(function (o, b) {
      if (!o) return
      var x = PAD + (b % COLS) * S, y = PAD + Math.floor(b / COLS) * S
      ctx.globalAlpha = 0.28; ctx.fillStyle = P[o]; ctx.fillRect(x + 4, y + 4, S - 8, S - 8); ctx.globalAlpha = 1
      ctx.fillStyle = P[o]; ctx.font = "700 20px Geist, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"
      ctx.fillText(mode === "pvp" ? (o === 1 ? "P" : "B") : o === 1 ? "You" : "CPU", x + S / 2, y + S / 2)
    })
    ctx.lineCap = "round"
    for (var l = 0; l < NL; l++) {
      var e = ends(l)
      if (lines[l]) { ctx.strokeStyle = P[lines[l]]; ctx.lineWidth = l === last ? 7 : 5 }
      else if (l === hover) { ctx.strokeStyle = "rgba(233,231,255,0.45)"; ctx.lineWidth = 5 }
      else { ctx.strokeStyle = "rgba(167,139,250,0.12)"; ctx.lineWidth = 3 }
      ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.lineTo(e[2], e[3]); ctx.stroke()
    }
    ctx.lineWidth = 1
    ctx.fillStyle = "#e9e7ff"
    for (var r = 0; r <= ROWS; r++) for (var c = 0; c <= COLS; c++) { ctx.beginPath(); ctx.arc(PAD + c * S, PAD + r * S, 5, 0, Math.PI * 2); ctx.fill() }
  }

  /* ---------- Input ---------- */
  function lineAt(e) {
    var rc = canvas.getBoundingClientRect(), x = ((e.clientX - rc.left) / rc.width) * W, y = ((e.clientY - rc.top) / rc.height) * H
    var bestL = -1, bestD = S * 0.42
    for (var l = 0; l < NL; l++) {
      if (lines[l]) continue
      var p = ends(l), mx = (p[0] + p[2]) / 2, my = (p[1] + p[3]) / 2
      var d = Math.hypot(x - mx, y - my) * 0.8
      if (d < bestD) { bestD = d; bestL = l }
    }
    return bestL
  }
  function humanTurn() { return !over && !thinking && (mode === "pvp" || turn === 1) }
  canvas.addEventListener("pointermove", function (e) { if (e.pointerType === "mouse") { var h = humanTurn() ? lineAt(e) : -1; if (h !== hover) { hover = h; draw() } } })
  canvas.addEventListener("pointerleave", function () { hover = -1; draw() })
  canvas.addEventListener("click", function (e) {
    if (!humanTurn()) return
    var l = lineAt(e)
    if (l >= 0) { hover = -1; draw_(l) }
  })

  function reset() {
    clearTimeout(aiTimer)
    lines = Array(NL).fill(0); owner = Array(ROWS * COLS).fill(0)
    turn = 1; score = { 1: 0, 2: 0 }; over = false; thinking = false; last = -1
    render()
  }
  function setMode(m) {
    mode = m
    tally = { 1: 0, 2: 0 }
    root.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === m)) })
    reset()
  }
  root.querySelectorAll("[data-mode]").forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")) }) })
  resetBtn.addEventListener("click", reset)

  new ResizeObserver(function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(canvas.clientWidth * dpr)
    canvas.height = Math.round(canvas.clientWidth * (H / W) * dpr)
    draw()
  }).observe(canvas)
  Zaad.fit(canvas.parentElement, W / H)

  setMode("medium")
})()
