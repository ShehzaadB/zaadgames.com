/* Memory Flip — ZaadGames */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var ICONS = [
    ["fa-rocket", "text-sky-500"], ["fa-ghost", "text-violet-500"], ["fa-dragon", "text-emerald-500"],
    ["fa-crown", "text-amber-500"], ["fa-heart", "text-rose-500"], ["fa-gem", "text-cyan-500"],
    ["fa-moon", "text-indigo-500"], ["fa-leaf", "text-lime-600"], ["fa-anchor", "text-blue-600"],
    ["fa-feather", "text-orange-500"], ["fa-bell", "text-yellow-500"], ["fa-star", "text-pink-500"],
  ]
  var LEVELS = {
    easy: { label: "Easy", pairs: 6, cols: "grid-cols-4" },
    medium: { label: "Medium", pairs: 8, cols: "grid-cols-4" },
    hard: { label: "Hard", pairs: 12, cols: "grid-cols-4 sm:grid-cols-6" },
  }

  var levelBtns = Object.keys(LEVELS).map(function (k) {
    return '<button type="button" data-level="' + k + '" aria-pressed="false">' + LEVELS[k].label + "</button>"
  }).join("")

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[640px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-center gap-2">' +
         Zaad.stat("Moves", "mf-moves", "[&>span:last-child]:text-primary") + Zaad.stat("Pairs", "mf-pairs") + Zaad.bestStat("mf-best") +
    '    <div class="seg ml-auto">' + levelBtns + "</div>" +
    "  </div>" +
    '  <div id="mf-grid" class="grid gap-2.5 sm:gap-3"></div>' +
    '  <div id="mf-win" class="hidden flex-col items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">' +
    '    <p id="mf-win-title" class="font-heading text-xl font-bold"></p><p id="mf-win-sub" class="text-sm text-muted-foreground"></p>' +
    '    <button type="button" class="btn btn-primary btn-lg" data-restart><i class="fa-solid fa-rotate-right"></i> Play again</button>' +
    "  </div>" +
    '  <button type="button" id="mf-shuffle" class="btn btn-outline self-center" data-restart><i class="fa-solid fa-rotate-right"></i> Shuffle &amp; restart</button>' +
    "</div>"

  var gridEl = document.getElementById("mf-grid")
  var winEl = document.getElementById("mf-win")
  var shuffleBtn = document.getElementById("mf-shuffle")
  var level = "easy", best, cards, open, moves, matched, busy

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1))
      var t = a[i]; a[i] = a[j]; a[j] = t
    }
    return a
  }

  function hud() {
    document.getElementById("mf-moves").textContent = moves
    document.getElementById("mf-pairs").textContent = matched + "/" + LEVELS[level].pairs
    var b = best.get()
    document.getElementById("mf-best").textContent = b === null ? "—" : b
  }

  function newGame(l) {
    level = l
    best = Zaad.best("memory-flip-" + level, true)
    root.querySelectorAll("[data-level]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-level") === level)) })
    var picks = []
    for (var i = 0; i < LEVELS[level].pairs; i++) picks.push(i, i)
    cards = shuffle(picks).map(function (pair) { return { pair: pair, open: false, matched: false } })
    open = []; moves = 0; matched = 0; busy = false
    gridEl.className = "grid gap-2.5 sm:gap-3 " + LEVELS[level].cols
    gridEl.innerHTML = cards.map(function (c, i) {
      var ic = ICONS[c.pair]
      return '<button type="button" class="flip aspect-square cursor-pointer" data-i="' + i + '" aria-label="Card ' + (i + 1) + ', hidden">' +
        '<div class="flip-inner">' +
        '<div class="flip-face bg-gradient-to-br from-fuchsia-500 to-indigo-600 text-white/70 shadow-sm hover:brightness-110"><i class="fa-solid fa-question text-xl"></i></div>' +
        '<div class="flip-face flip-back border-2 border-border bg-card"><i class="fa-solid ' + ic[0] + " " + ic[1] + ' text-2xl sm:text-3xl"></i></div>' +
        "</div></button>"
    }).join("")
    winEl.classList.add("hidden")
    winEl.classList.remove("flex")
    shuffleBtn.classList.remove("hidden")
    hud()
  }

  function setOpen(i, on) {
    cards[i].open = on
    var el = gridEl.children[i]
    el.classList.toggle("is-open", on)
    el.setAttribute("aria-label", "Card " + (i + 1) + (on ? ", revealed" : ", hidden"))
  }

  gridEl.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-i]")
    if (!btn || busy) return
    var i = Number(btn.getAttribute("data-i"))
    var c = cards[i]
    if (c.open || c.matched) return
    setOpen(i, true)
    open.push(i)
    if (open.length < 2) return

    moves++
    busy = true
    var a = open[0], b = open[1]
    open = []
    if (cards[a].pair === cards[b].pair) {
      setTimeout(function () {
        [a, b].forEach(function (k) {
          cards[k].matched = true
          var back = gridEl.children[k].querySelector(".flip-back")
          back.classList.remove("border-border")
          back.classList.add("border-emerald-400/70", "bg-emerald-500/5")
        })
        matched++
        busy = false
        hud()
        if (matched === LEVELS[level].pairs) win()
      }, 350)
    } else {
      setTimeout(function () { setOpen(a, false); setOpen(b, false); busy = false }, 800)
    }
    hud()
  })

  function win() {
    var record = best.submit(moves)
    hud()
    document.getElementById("mf-win-title").textContent = "Board cleared in " + moves + " moves!"
    document.getElementById("mf-win-sub").textContent = record ? "That's a new personal best 🎉" : ""
    winEl.classList.remove("hidden")
    winEl.classList.add("flex")
    shuffleBtn.classList.add("hidden")
  }

  root.querySelectorAll("[data-level]").forEach(function (b) {
    b.addEventListener("click", function () { newGame(b.getAttribute("data-level")) })
  })
  root.querySelectorAll("[data-restart]").forEach(function (b) {
    b.addEventListener("click", function () { newGame(level) })
  })

  newGame("easy")
})()
