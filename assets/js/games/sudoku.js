/* Sudoku — ZaadGames. Generated puzzles, each with exactly one solution. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var LEVELS = {
    easy: { label: "Easy", holes: 38 },
    medium: { label: "Medium", holes: 47 },
    hard: { label: "Hard", holes: 54 },
  }

  /* ---------- Generator / solver ---------- */
  function shuffled(a) {
    a = a.slice()
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t }
    return a
  }
  function canPlace(g, i, n) {
    var r = (i / 9) | 0, c = i % 9, br = r - (r % 3), bc = c - (c % 3)
    for (var k = 0; k < 9; k++) {
      if (g[r * 9 + k] === n || g[k * 9 + c] === n) return false
      if (g[(br + ((k / 3) | 0)) * 9 + bc + (k % 3)] === n) return false
    }
    return true
  }
  function fill(g) {
    var i = g.indexOf(0)
    if (i === -1) return true
    var nums = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9])
    for (var k = 0; k < 9; k++) {
      if (canPlace(g, i, nums[k])) { g[i] = nums[k]; if (fill(g)) return true; g[i] = 0 }
    }
    return false
  }
  // Counts solutions, stopping at `limit` (2 is enough to prove non-uniqueness).
  function countSolutions(g, limit) {
    var bestI = -1, bestOpts = null
    for (var i = 0; i < 81; i++) {
      if (g[i]) continue
      var opts = []
      for (var n = 1; n <= 9; n++) if (canPlace(g, i, n)) opts.push(n)
      if (!opts.length) return 0
      if (!bestOpts || opts.length < bestOpts.length) { bestI = i; bestOpts = opts; if (opts.length === 1) break }
    }
    if (bestI === -1) return 1
    var total = 0
    for (var k = 0; k < bestOpts.length && total < limit; k++) {
      g[bestI] = bestOpts[k]
      total += countSolutions(g, limit - total)
    }
    g[bestI] = 0
    return total
  }
  function generate(holes) {
    var solution = Array(81).fill(0)
    fill(solution)
    var puzzle = solution.slice(), removed = 0
    var order = shuffled(Array.from({ length: 81 }, function (_, i) { return i }))
    for (var k = 0; k < order.length && removed < holes; k++) {
      var i = order[k], keep = puzzle[i]
      puzzle[i] = 0
      if (countSolutions(puzzle.slice(), 2) !== 1) puzzle[i] = keep
      else removed++
    }
    return { puzzle: puzzle, solution: solution }
  }

  /* ---------- UI ---------- */
  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[480px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-center gap-2">' +
         Zaad.stat("Time", "sd-time", "[&>span:last-child]:text-primary") + Zaad.stat("Mistakes", "sd-mist") + Zaad.bestStat("sd-best") +
    '    <div class="seg ml-auto">' + Object.keys(LEVELS).map(function (k) { return '<button type="button" data-level="' + k + '" aria-pressed="false">' + LEVELS[k].label + "</button>" }).join("") + "</div>" +
    "  </div>" +
    '  <div class="relative">' +
    '    <div id="sd-grid" class="grid aspect-square grid-cols-9 grid-rows-9 overflow-hidden rounded-xl border-2 border-foreground/70 bg-card select-none" role="grid" aria-label="Sudoku grid"></div>' +
    '    <div id="sd-overlay" class="overlay hidden rounded-xl"></div>' +
    "  </div>" +
    '  <div class="grid grid-cols-9 gap-1.5" id="sd-pad">' +
         [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button type="button" data-num="' + n + '" class="btn btn-outline h-12 px-0 font-mono text-lg font-semibold">' + n + "</button>" }).join("") +
    "  </div>" +
    '  <div class="grid grid-cols-3 gap-2">' +
    '    <button type="button" id="sd-erase" class="btn btn-outline"><i class="fa-solid fa-eraser"></i> Erase</button>' +
    '    <button type="button" id="sd-hint" class="btn btn-outline"><i class="fa-solid fa-lightbulb"></i> Hint</button>' +
    '    <button type="button" id="sd-new" class="btn btn-primary"><i class="fa-solid fa-plus"></i> New</button>' +
    "  </div>" +
    "</div>"

  var gridEl = document.getElementById("sd-grid")
  var overlay = document.getElementById("sd-overlay")
  var level = "easy", best, puzzle, solution, board, selected, mistakes, wrong, startAt, timer, done, hints

  function fmt(sec) { return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0") }

  function render() {
    var selVal = selected >= 0 ? board[selected] : 0
    var sr = selected >= 0 ? (selected / 9) | 0 : -1, sc = selected >= 0 ? selected % 9 : -1
    var html = ""
    for (var i = 0; i < 81; i++) {
      var r = (i / 9) | 0, c = i % 9, v = board[i], given = puzzle[i] !== 0
      var related = selected >= 0 && (r === sr || c === sc || (((r / 3) | 0) === ((sr / 3) | 0) && ((c / 3) | 0) === ((sc / 3) | 0)))
      var cls = "grid place-items-center font-mono text-[clamp(1rem,4.8vw,1.6rem)] outline-none transition-colors"
      cls += c % 3 === 2 && c < 8 ? " border-r-2 border-r-foreground/70" : c < 8 ? " border-r border-r-border" : ""
      cls += r % 3 === 2 && r < 8 ? " border-b-2 border-b-foreground/70" : r < 8 ? " border-b border-b-border" : ""
      if (i === selected) cls += " bg-primary/30"
      else if (v && v === selVal) cls += " bg-primary/15"
      else if (related) cls += " bg-muted"
      cls += given ? " font-semibold text-foreground" : wrong[i] ? " text-rose-500" : " text-primary"
      html += '<button type="button" data-i="' + i + '" class="' + cls + '" aria-label="Row ' + (r + 1) + " column " + (c + 1) + (v ? ", " + v : ", empty") + (given ? ", given" : "") + '">' + (v || "") + "</button>"
    }
    gridEl.innerHTML = html
    document.getElementById("sd-mist").textContent = mistakes
    var b = best.get()
    document.getElementById("sd-best").textContent = b === null ? "—" : fmt(b)
    // Dim number buttons once all nine of that digit are correctly placed.
    root.querySelectorAll("[data-num]").forEach(function (btn) {
      var n = Number(btn.getAttribute("data-num")), count = 0
      for (var k = 0; k < 81; k++) if (board[k] === n && !wrong[k]) count++
      btn.disabled = count >= 9
    })
  }

  function tick() {
    if (!done) document.getElementById("sd-time").textContent = fmt(Math.floor((Date.now() - startAt) / 1000))
  }

  function enter(n) {
    if (done || selected < 0 || puzzle[selected]) return
    board[selected] = n
    wrong[selected] = n !== 0 && n !== solution[selected]
    if (wrong[selected]) mistakes++
    render()
    checkWin()
  }

  function checkWin() {
    for (var i = 0; i < 81; i++) if (board[i] !== solution[i]) return
    done = true
    clearInterval(timer)
    var secs = Math.floor((Date.now() - startAt) / 1000)
    var record = hints === 0 && best.submit(secs)
    render()
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3">' +
      '<p class="font-heading text-2xl font-bold">Solved! 🎉</p>' +
      '<p class="text-sm text-muted-foreground">' + LEVELS[level].label + " in " + fmt(secs) + " · " + mistakes + " mistake" + (mistakes === 1 ? "" : "s") +
      (hints ? " · " + hints + " hint" + (hints === 1 ? "" : "s") + " (best times need 0 hints)" : record ? " · new best time!" : "") + "</p>" +
      '<button type="button" data-again class="btn btn-primary btn-lg"><i class="fa-solid fa-plus"></i> New puzzle</button></div>'
    overlay.classList.remove("hidden")
  }

  function newGame(l) {
    level = l
    best = Zaad.best("sudoku-" + level, true)
    root.querySelectorAll("[data-level]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-level") === level)) })
    var g = generate(LEVELS[level].holes)
    puzzle = g.puzzle; solution = g.solution; board = puzzle.slice()
    wrong = Array(81).fill(false); selected = -1; mistakes = 0; done = false; hints = 0
    overlay.classList.add("hidden")
    startAt = Date.now()
    clearInterval(timer)
    timer = setInterval(tick, 500)
    tick()
    render()
  }

  gridEl.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-i]")
    if (!btn) return
    selected = Number(btn.getAttribute("data-i"))
    render()
    gridEl.querySelector('[data-i="' + selected + '"]').focus({ preventScroll: true })
  })
  document.getElementById("sd-pad").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-num]")
    if (btn) enter(Number(btn.getAttribute("data-num")))
  })
  document.getElementById("sd-erase").addEventListener("click", function () { enter(0) })
  document.getElementById("sd-hint").addEventListener("click", function () {
    if (done) return
    var target = selected >= 0 && board[selected] !== solution[selected] ? selected : -1
    if (target < 0) {
      var open = []
      for (var i = 0; i < 81; i++) if (board[i] !== solution[i]) open.push(i)
      if (!open.length) return
      target = open[Math.floor(Math.random() * open.length)]
    }
    hints++
    selected = target
    board[target] = solution[target]
    wrong[target] = false
    render()
    checkWin()
  })
  document.getElementById("sd-new").addEventListener("click", function () { newGame(level) })
  overlay.addEventListener("click", function (e) { if (e.target.closest("[data-again]")) newGame(level) })
  root.querySelectorAll("[data-level]").forEach(function (b) {
    b.addEventListener("click", function () { newGame(b.getAttribute("data-level")) })
  })

  window.addEventListener("keydown", function (e) {
    if (done) return
    var tag = (document.activeElement && document.activeElement.tagName) || ""
    if (tag === "INPUT" || tag === "TEXTAREA") return
    if (/^Digit[1-9]$|^Numpad[1-9]$/.test(e.code)) { e.preventDefault(); return enter(Number(e.code.slice(-1))) }
    if (e.code === "Backspace" || e.code === "Delete" || e.code === "Digit0") { e.preventDefault(); return enter(0) }
    var moves = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }
    if (moves[e.code] !== undefined && selected >= 0) {
      e.preventDefault()
      var next = selected + moves[e.code]
      if (e.code === "ArrowLeft" && selected % 9 === 0) next = selected
      if (e.code === "ArrowRight" && selected % 9 === 8) next = selected
      if (next >= 0 && next < 81) { selected = next; render(); gridEl.querySelector('[data-i="' + selected + '"]').focus({ preventScroll: true }) }
    }
  })

  newGame("easy")
})()
