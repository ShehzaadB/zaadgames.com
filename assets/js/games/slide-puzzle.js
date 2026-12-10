/* Slide Puzzle — ZaadGames. Slide the numbered tiles back into order. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var SIZES = { 3: "3 × 3", 4: "4 × 4", 5: "5 × 5" }

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[480px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-center gap-2">' +
    '    <div class="seg">' + Object.keys(SIZES).map(function (k) { return '<button type="button" data-size="' + k + '" aria-pressed="false">' + SIZES[k] + "</button>" }).join("") + "</div>" +
    '    <button type="button" id="sp-new" class="btn btn-outline ml-auto"><i class="fa-solid fa-shuffle"></i> Shuffle</button>' +
    "  </div>" +
    '  <div class="flex flex-wrap items-stretch gap-2">' +
         Zaad.stat("Moves", "sp-moves", "[&>span:last-child]:text-primary") + Zaad.stat("Time", "sp-time") + Zaad.bestStat("sp-best") +
    "  </div>" +
    '  <div class="relative">' +
    '    <div id="sp-board" class="relative aspect-square w-full touch-none overflow-hidden rounded-2xl border border-border select-none" style="background:#14112a" role="grid" aria-label="Slide puzzle"></div>' +
    '    <div class="overlay hidden rounded-2xl" id="sp-overlay"></div>' +
    "  </div>" +
    '  <p class="text-center text-xs text-muted-foreground">Tap a tile in the same row or column as the gap to slide it' + (Zaad.phone ? "" : " · or use the arrow keys") + ".</p>" +
    "</div>"

  var boardEl = document.getElementById("sp-board"), overlay = document.getElementById("sp-overlay")
  var n = 4, tiles, els, moves, started, startAt, timer, solved, best

  function blank() { return tiles.indexOf(0) }

  function place(el, pos) {
    el.style.left = ((pos % n) * 100) / n + "%"
    el.style.top = (Math.floor(pos / n) * 100) / n + "%"
  }

  function build() {
    boardEl.innerHTML = ""
    els = {}
    for (var v = 1; v < n * n; v++) {
      var el = document.createElement("button")
      el.type = "button"
      el.setAttribute("data-v", v)
      el.setAttribute("aria-label", "Tile " + v)
      el.style.cssText = "position:absolute;width:" + 100 / n + "%;height:" + 100 / n + "%;padding:4px;transition:left 110ms ease-out,top 110ms ease-out;-webkit-tap-highlight-color:transparent"
      el.innerHTML = '<span style="display:grid;place-items:center;width:100%;height:100%;border-radius:12px;font-weight:700;font-size:' + (n === 3 ? 34 : n === 4 ? 26 : 20) + 'px;color:#f5f3ff;background:linear-gradient(160deg,#5b47b8,#2e2758);box-shadow:inset 0 2px 0 rgba(255,255,255,0.15),0 2px 6px rgba(0,0,0,0.35);font-family:Geist,system-ui,sans-serif"></span>'
      el.firstChild.textContent = v
      boardEl.appendChild(el)
      els[v] = el
    }
  }

  function render() {
    tiles.forEach(function (v, pos) {
      if (!v) return
      place(els[v], pos)
      els[v].firstChild.style.background = v === pos + 1 ? "linear-gradient(160deg,#7c6ad6,#4a3b94)" : "linear-gradient(160deg,#5b47b8,#2e2758)"
    })
    document.getElementById("sp-moves").textContent = moves
    document.getElementById("sp-time").textContent = (started ? (performance.now() - startAt) / 1000 : 0).toFixed(0) + "s"
    var b = best.get()
    document.getElementById("sp-best").textContent = b === null ? "—" : b.toFixed(1) + "s"
  }

  // Shuffle by making random legal moves from the solved state, so every puzzle is solvable.
  function shuffle() {
    tiles = []
    for (var i = 1; i < n * n; i++) tiles.push(i)
    tiles.push(0)
    var prevBlank = -1, steps = n * n * 25
    for (var k = 0; k < steps || isSolved(); k++) {
      var b = blank(), opts = neighbours(b).filter(function (p) { return p !== prevBlank })
      var p = opts[Math.floor(Math.random() * opts.length)]
      tiles[b] = tiles[p]; tiles[p] = 0
      prevBlank = b
    }
  }

  function neighbours(pos) {
    var c = pos % n, r = Math.floor(pos / n), out = []
    if (c > 0) out.push(pos - 1)
    if (c < n - 1) out.push(pos + 1)
    if (r > 0) out.push(pos - n)
    if (r < n - 1) out.push(pos + n)
    return out
  }

  function isSolved() {
    for (var i = 0; i < n * n - 1; i++) if (tiles[i] !== i + 1) return false
    return true
  }

  // Slide the tile at pos (and any tiles between it and the gap) toward the gap.
  function slide(pos) {
    if (solved) return
    var b = blank(), pc = pos % n, pr = Math.floor(pos / n), bc = b % n, br = Math.floor(b / n)
    if (pos === b || (pc !== bc && pr !== br)) return
    var step = pc === bc ? (pr < br ? -n : n) : (pc < bc ? -1 : 1)
    if (!started) { started = true; startAt = performance.now(); timer = setInterval(render, 250) }
    while (b !== pos) {
      var next = b + step
      tiles[b] = tiles[next]; tiles[next] = 0
      b = next
      moves++
    }
    render()
    if (isSolved()) win()
  }

  function win() {
    solved = true
    clearInterval(timer)
    var t = Math.round(((performance.now() - startAt) / 1000) * 10) / 10
    var record = best.submit(t)
    render()
    setTimeout(function () {
      overlay.innerHTML =
        '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">Solved!</p>' +
        '<p class="max-w-xs text-sm text-muted-foreground">' + SIZES[n] + ' in <strong class="text-foreground">' + t.toFixed(1) + "s</strong> and " + moves + " moves" + (record ? " — new personal best!" : ".") + "</p>" +
        '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid fa-shuffle"></i> Play again</button></div>'
      overlay.querySelector("button").addEventListener("click", newGame)
      overlay.classList.remove("hidden")
    }, 250)
  }

  function newGame() {
    clearInterval(timer)
    best = Zaad.best("slide-puzzle-" + n, true)
    moves = 0; started = false; solved = false
    overlay.classList.add("hidden")
    build()
    shuffle()
    render()
  }

  boardEl.addEventListener("pointerdown", function (e) {
    var el = e.target.closest("[data-v]")
    if (!el) return
    e.preventDefault()
    slide(tiles.indexOf(Number(el.getAttribute("data-v"))))
  })
  window.addEventListener("keydown", function (e) {
    var t = e.target
    if (solved || (t && t.tagName === "INPUT")) return
    // The arrow says which way a tile moves into the gap.
    var b = blank(), c = b % n, r = Math.floor(b / n), pos = -1
    if (e.code === "ArrowLeft" && c < n - 1) pos = b + 1
    else if (e.code === "ArrowRight" && c > 0) pos = b - 1
    else if (e.code === "ArrowUp" && r < n - 1) pos = b + n
    else if (e.code === "ArrowDown" && r > 0) pos = b - n
    if (pos < 0) return
    e.preventDefault()
    slide(pos)
  })
  root.querySelectorAll("[data-size]").forEach(function (b) {
    b.addEventListener("click", function () {
      n = Number(b.getAttribute("data-size"))
      root.querySelectorAll("[data-size]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)) })
      newGame()
    })
  })
  document.getElementById("sp-new").addEventListener("click", newGame)

  root.querySelector('[data-size="4"]').setAttribute("aria-pressed", "true")
  newGame()
})()
