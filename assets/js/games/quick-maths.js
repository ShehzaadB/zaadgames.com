/* Quick Maths — ZaadGames. Answer as many sums as you can in 60 seconds. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var ROUND = 60, PENALTY = 2
  var best = Zaad.best("quick-maths")
  var keyH = Zaad.phone ? "height:min(64px,8.5vh)" : "height:56px"

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[420px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-stretch gap-2">' +
         Zaad.stat("Score", "qm-score", "[&>span:last-child]:text-primary") + Zaad.stat("Time", "qm-time") + Zaad.stat("Streak", "qm-streak") + Zaad.bestStat("qm-best") +
    "  </div>" +
    '  <div class="relative">' +
    '    <div id="qm-card" class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-border p-6 text-center" style="background:#14112a;color:#f5f3ff;min-height:180px;transition:background-color 120ms">' +
    '      <p id="qm-level" class="text-xs tracking-widest uppercase" style="color:rgba(233,231,255,0.55)"></p>' +
    '      <p id="qm-q" class="font-heading font-bold" style="font-size:44px;line-height:1.1"></p>' +
    '      <p id="qm-a" class="font-mono font-semibold" style="font-size:36px;min-height:44px;color:#c4b5fd"></p>' +
    "    </div>" +
    '    <div class="overlay rounded-2xl" id="qm-overlay"></div>' +
    "  </div>" +
    '  <div id="qm-pad" class="grid grid-cols-3 gap-2">' +
         [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button type="button" data-k="' + n + '" class="btn btn-outline font-mono text-2xl font-semibold" style="' + keyH + '">' + n + "</button>" }).join("") +
    '    <button type="button" data-k="del" class="btn btn-outline text-xl" style="' + keyH + '" aria-label="Delete"><i class="fa-solid fa-delete-left"></i></button>' +
    '    <button type="button" data-k="0" class="btn btn-outline font-mono text-2xl font-semibold" style="' + keyH + '">0</button>' +
    '    <button type="button" data-k="skip" class="btn btn-outline text-sm" style="' + keyH + '">Skip</button>' +
    "  </div>" +
    "</div>"

  var card = document.getElementById("qm-card"), qEl = document.getElementById("qm-q"), aEl = document.getElementById("qm-a")
  var overlay = document.getElementById("qm-overlay")
  var status = "idle", q, entry, score, streak, bestStreak, wrong, endAt, timer, flashT

  function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)) }
  function level() { return Math.min(6, 1 + Math.floor(score / 5)) }

  // Questions get harder every five correct answers. Answers are never negative.
  function make() {
    var L = level(), a, b, op
    var pick = function (ops) { return ops[Math.floor(Math.random() * ops.length)] }
    if (L === 1) { op = "+"; a = rnd(1, 9); b = rnd(1, 9) }
    else if (L === 2) { op = pick(["+", "−"]); a = rnd(2, 20); b = rnd(1, 20) }
    else if (L === 3) { op = "×"; a = rnd(2, 9); b = rnd(2, 9) }
    else if (L === 4) { op = pick(["+", "−", "×", "÷"]); a = rnd(10, 50); b = rnd(2, 40) }
    else if (L === 5) { op = pick(["+", "−", "×", "÷"]); a = rnd(20, 99); b = rnd(11, 99) }
    else { op = pick(["+", "−", "×", "÷"]); a = rnd(50, 199); b = rnd(20, 150) }
    if (op === "−" && b > a) { var t = a; a = b; b = t }
    if (op === "×") { if (L >= 4) { a = rnd(2, L >= 6 ? 19 : 12); b = rnd(2, L >= 5 ? 12 : 10) } }
    if (op === "÷") { b = rnd(2, L >= 5 ? 12 : 9); var c = rnd(2, L >= 6 ? 15 : 10); a = b * c }
    var ans = op === "+" ? a + b : op === "−" ? a - b : op === "×" ? a * b : a / b
    return { text: a + " " + op + " " + b, ans: String(ans) }
  }

  function next() {
    q = make()
    entry = ""
    render()
  }

  function render() {
    qEl.textContent = q ? q.text + " =" : ""
    aEl.textContent = entry || (status === "running" ? "?" : "")
    document.getElementById("qm-level").textContent = status === "running" ? "Level " + level() : ""
    document.getElementById("qm-score").textContent = score || 0
    document.getElementById("qm-streak").textContent = streak || 0
    var left = status === "running" ? Math.max(0, (endAt - performance.now()) / 1000) : status === "over" ? 0 : ROUND
    document.getElementById("qm-time").textContent = Math.ceil(left) + "s"
    var b = best.get()
    document.getElementById("qm-best").textContent = b === null ? "—" : b
  }

  function flash(color) {
    card.style.backgroundColor = color
    clearTimeout(flashT)
    flashT = setTimeout(function () { card.style.backgroundColor = "#14112a" }, 160)
  }

  function press(k) {
    if (status !== "running") return
    if (k === "del") { entry = entry.slice(0, -1); return render() }
    if (k === "skip") { streak = 0; return next() }
    if (entry.length >= 4) return
    entry += k
    // Checked as soon as the answer has enough digits.
    if (entry.length === q.ans.length) {
      if (entry === q.ans) {
        score++; streak++; bestStreak = Math.max(bestStreak, streak)
        flash("#14532d")
        return next()
      }
      wrong++; streak = 0
      endAt -= PENALTY * 1000
      flash("#7f1d1d")
      entry = ""
    }
    render()
  }

  function tick() {
    if (performance.now() >= endAt) return end()
    render()
  }

  function start() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur()
    score = 0; streak = 0; bestStreak = 0; wrong = 0
    status = "running"
    endAt = performance.now() + ROUND * 1000
    overlay.classList.add("hidden")
    clearInterval(timer)
    timer = setInterval(tick, 200)
    next()
  }

  function end() {
    status = "over"
    clearInterval(timer)
    var record = score > 0 && best.submit(score)
    q = null
    render()
    showOverlay("Time's up!", '<strong class="text-foreground">' + score + "</strong> correct" + (record ? " — new personal best!" : "") + "<br>Best streak " + bestStreak + " · " + wrong + " wrong", "Play again")
  }

  function showOverlay(title, text, label) {
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">' + title + "</p>" +
      '<p class="max-w-xs text-sm text-muted-foreground">' + text + "</p>" +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid fa-play"></i> ' + label + "</button></div>"
    overlay.querySelector("button").addEventListener("click", start)
    overlay.classList.remove("hidden")
  }

  document.getElementById("qm-pad").addEventListener("pointerdown", function (e) {
    var b = e.target.closest("[data-k]")
    if (!b) return
    e.preventDefault()
    press(b.getAttribute("data-k"))
  })
  window.addEventListener("keydown", function (e) {
    if (status !== "running" || e.ctrlKey || e.metaKey) return
    if (/^(Digit|Numpad)[0-9]$/.test(e.code)) { e.preventDefault(); press(e.code.slice(-1)) }
    else if (e.code === "Backspace") { e.preventDefault(); press("del") }
    else if (e.code === "Tab") { e.preventDefault(); press("skip") }
  })
  // Leaving the tab pauses the clock.
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden || status !== "running") return
    var remaining = endAt - performance.now()
    status = "paused"
    clearInterval(timer)
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">Paused</p>' +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid fa-play"></i> Resume</button></div>'
    overlay.querySelector("button").addEventListener("click", function () {
      status = "running"
      endAt = performance.now() + remaining
      overlay.classList.add("hidden")
      timer = setInterval(tick, 200)
      render()
    })
    overlay.classList.remove("hidden")
  })

  render()
  showOverlay("Quick Maths", ROUND + " seconds. Answer as many as you can — sums get harder as you go. Wrong answers cost " + PENALTY + " seconds.", "Start")
})()
