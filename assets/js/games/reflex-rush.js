/* Reflex Rush — ZaadGames */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var ROUNDS = 5
  var best = Zaad.best("reflex-rush", true)

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[640px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-stretch gap-2">' +
         Zaad.stat("Round", "rr-round") + Zaad.stat("Last", "rr-last", "[&>span:last-child]:text-primary") + Zaad.stat("Average", "rr-avg") + Zaad.bestStat("rr-best") +
    "  </div>" +
    '  <button type="button" id="rr-panel" class="flex aspect-[4/3] w-full cursor-pointer select-none flex-col items-center justify-center gap-3 rounded-2xl bg-gradient-to-br p-6 text-white shadow-lg transition-colors duration-100 sm:aspect-[16/9]">' +
    '    <i id="rr-icon" class="fa-solid text-4xl"></i>' +
    '    <span id="rr-title" class="font-heading text-3xl font-bold sm:text-4xl"></span>' +
    '    <span id="rr-sub" class="text-white/85"></span>' +
    '    <span id="rr-record" class="hidden rounded-full bg-white/20 px-3 py-1 text-sm">New personal best!</span>' +
    "  </button>" +
    '  <div id="rr-times" class="flex flex-wrap justify-center gap-2"></div>' +
    '  <button type="button" id="rr-again" class="btn btn-primary btn-lg hidden self-center"><i class="fa-solid fa-rotate-right"></i> Try again</button>' +
    "</div>"

  var panel = document.getElementById("rr-panel")
  // On a phone held upright, the tap panel grows to fill the full-screen view.
  var portrait = Zaad.phoneAspect(150)
  if (portrait) Zaad.fit(panel, portrait)
  var againBtn = document.getElementById("rr-again")
  var GRADIENTS = {
    idle: "from-indigo-500 to-violet-600", waiting: "from-rose-500 to-red-600", go: "from-emerald-400 to-green-600",
    result: "from-sky-500 to-blue-600", early: "from-amber-400 to-orange-500", done: "from-violet-500 to-fuchsia-600",
  }
  var phase, times, last, timer, goAt

  function avg() { return times.length ? Math.round(times.reduce(function (a, b) { return a + b }, 0) / times.length) : null }
  function rating(ms) {
    return ms < 200 ? "Lightning fast ⚡" : ms < 250 ? "Excellent" : ms < 300 ? "Above average" : ms < 350 ? "Average" : "Keep practicing"
  }

  function render(record) {
    var a = avg()
    var view = {
      idle: ["fa-hand-pointer", "Click to start", ROUNDS + " rounds. Wait for green, then click."],
      waiting: ["fa-hand-pointer", "Wait for green…", "Don't click yet"],
      go: ["fa-bolt", "CLICK!", ""],
      result: ["fa-bolt", last + " ms", "Round " + times.length + " of " + ROUNDS + " · click to continue"],
      early: ["fa-triangle-exclamation", "Too soon!", "Click to try this round again"],
      done: ["fa-bolt", a + " ms average", a ? rating(a) : ""],
    }[phase]
    panel.className = panel.className.replace(/from-\S+ to-\S+/, "").trim() + " " + GRADIENTS[phase]
    panel.classList.toggle("cursor-default", phase === "done")
    document.getElementById("rr-icon").className = "fa-solid text-4xl " + view[0]
    document.getElementById("rr-title").textContent = view[1]
    document.getElementById("rr-sub").textContent = view[2]
    document.getElementById("rr-record").classList.toggle("hidden", !(phase === "done" && record))
    document.getElementById("rr-round").textContent = Math.min(times.length + (phase === "done" ? 0 : 1), ROUNDS) + "/" + ROUNDS
    document.getElementById("rr-last").textContent = last ? last + "ms" : "—"
    document.getElementById("rr-avg").textContent = a ? a + "ms" : "—"
    var b = best.get()
    document.getElementById("rr-best").textContent = b === null ? "—" : b + "ms"
    document.getElementById("rr-times").innerHTML = times.map(function (t, i) {
      return '<span class="rounded-full bg-muted px-3 py-1 font-mono text-sm tabular-nums">#' + (i + 1) + ": " + t + "ms</span>"
    }).join("")
    againBtn.classList.toggle("hidden", phase !== "done")
  }

  function arm() {
    phase = "waiting"
    clearTimeout(timer)
    timer = setTimeout(function () { goAt = performance.now(); phase = "go"; render() }, 1200 + Math.random() * 2800)
    render()
  }

  function press() {
    if (phase === "idle" || phase === "result" || phase === "early") return arm()
    if (phase === "waiting") { clearTimeout(timer); phase = "early"; return render() }
    if (phase === "go") {
      last = Math.round(performance.now() - goAt)
      times.push(last)
      if (times.length >= ROUNDS) {
        phase = "done"
        render(best.submit(avg()))
      } else {
        phase = "result"
        render()
      }
    }
  }

  function restart() { clearTimeout(timer); phase = "idle"; times = []; last = null; render() }

  panel.addEventListener("pointerdown", function () { if (phase !== "done") press() })
  window.addEventListener("keydown", function (e) {
    if (e.code !== "Space" || phase === "done") return
    e.preventDefault()
    press()
  })
  againBtn.addEventListener("click", restart)

  restart()
})()
