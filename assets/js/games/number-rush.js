/* Number Rush — ZaadGames. Find and tap the numbers in order, as fast as you can. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var SIZES = { 4: "4 × 4", 5: "5 × 5", 6: "6 × 6" }, PENALTY = 1

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[480px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-center gap-2">' +
    '    <div class="seg">' + Object.keys(SIZES).map(function (k) { return '<button type="button" data-size="' + k + '" aria-pressed="false">' + SIZES[k] + "</button>" }).join("") + "</div>" +
    '    <button type="button" id="nr-new" class="btn btn-outline ml-auto"><i class="fa-solid fa-shuffle"></i> New grid</button>' +
    "  </div>" +
    '  <div class="flex flex-wrap items-stretch gap-2">' +
         Zaad.stat("Find", "nr-next", "[&>span:last-child]:text-primary") + Zaad.stat("Time", "nr-time") + Zaad.stat("Misses", "nr-miss") + Zaad.bestStat("nr-best") +
    "  </div>" +
    '  <div class="relative">' +
    '    <div id="nr-grid" class="grid aspect-square w-full gap-1.5 rounded-2xl border border-border p-2 select-none" style="background:#14112a"></div>' +
    '    <div class="overlay hidden rounded-2xl" id="nr-overlay"></div>' +
    "  </div>" +
    '  <p class="text-center text-xs text-muted-foreground">The clock starts when you tap 1. A wrong tap adds ' + PENALTY + " second.</p>" +
    "</div>"

  var gridEl = document.getElementById("nr-grid"), overlay = document.getElementById("nr-overlay")
  var n = 5, nextN, started, startAt, misses, timer, done, best

  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t } return a }

  function elapsed() { return started ? (performance.now() - startAt) / 1000 + misses * PENALTY : 0 }

  function hud() {
    document.getElementById("nr-next").textContent = done ? "✓" : nextN
    document.getElementById("nr-time").textContent = elapsed().toFixed(1) + "s"
    document.getElementById("nr-miss").textContent = misses
    var b = best.get()
    document.getElementById("nr-best").textContent = b === null ? "—" : b.toFixed(1) + "s"
  }

  function newGame() {
    clearInterval(timer)
    best = Zaad.best("number-rush-" + n, true)
    nextN = 1; started = false; misses = 0; done = false
    overlay.classList.add("hidden")
    var nums = []
    for (var i = 1; i <= n * n; i++) nums.push(i)
    shuffle(nums)
    gridEl.style.gridTemplateColumns = "repeat(" + n + ",minmax(0,1fr))"
    var fs = n === 4 ? 30 : n === 5 ? 26 : 21
    gridEl.innerHTML = nums.map(function (v) {
      return '<button type="button" data-v="' + v + '" style="border-radius:10px;font:700 ' + fs + 'px Geist,system-ui,sans-serif;color:#f5f3ff;background:linear-gradient(160deg,#3b2f73,#241d4a);box-shadow:inset 0 2px 0 rgba(255,255,255,0.12);transition:background 120ms,opacity 160ms,transform 80ms;-webkit-tap-highlight-color:transparent;touch-action:manipulation">' + v + "</button>"
    }).join("")
    hud()
  }

  function tap(btn) {
    if (done) return
    var v = Number(btn.getAttribute("data-v"))
    if (v === nextN) {
      if (!started) { started = true; startAt = performance.now(); timer = setInterval(hud, 100) }
      btn.style.opacity = "0.25"
      btn.style.background = "linear-gradient(160deg,#5b47b8,#4a3b94)"
      nextN++
      if (nextN > n * n) return finish()
    } else if (started && v > nextN) {
      // Wrong number: a short red flash and a time penalty.
      misses++
      btn.style.background = "#be123c"
      btn.style.transform = "scale(0.94)"
      setTimeout(function () { btn.style.background = "linear-gradient(160deg,#3b2f73,#241d4a)"; btn.style.transform = "none" }, 220)
      if (navigator.vibrate && Zaad.phone) try { navigator.vibrate(40) } catch (e) {}
    }
    hud()
  }

  function finish() {
    done = true
    clearInterval(timer)
    var t = Math.round(elapsed() * 10) / 10
    var record = best.submit(t)
    hud()
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">Done!</p>' +
      '<p class="max-w-xs text-sm text-muted-foreground">1 to ' + n * n + ' in <strong class="text-foreground">' + t.toFixed(1) + "s</strong>" + (misses ? " (including " + misses + "s of penalties)" : "") + (record ? " — new personal best!" : ".") + "</p>" +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid fa-shuffle"></i> New grid</button></div>'
    overlay.querySelector("button").addEventListener("click", newGame)
    setTimeout(function () { overlay.classList.remove("hidden") }, 200)
  }

  gridEl.addEventListener("pointerdown", function (e) {
    var b = e.target.closest("[data-v]")
    if (!b) return
    e.preventDefault()
    tap(b)
  })
  root.querySelectorAll("[data-size]").forEach(function (b) {
    b.addEventListener("click", function () {
      n = Number(b.getAttribute("data-size"))
      root.querySelectorAll("[data-size]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)) })
      newGame()
    })
  })
  document.getElementById("nr-new").addEventListener("click", newGame)

  root.querySelector('[data-size="5"]').setAttribute("aria-pressed", "true")
  newGame()
})()
