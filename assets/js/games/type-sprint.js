/* Type Sprint — ZaadGames */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var DURATION = 30
  var WORDS = ("the quick game play level score bright pixel jump run fast power coin quest hero light dark river stone cloud " +
    "storm track spark blast dream world magic orbit rocket laser bonus combo arcade puzzle simple timer smart final round " +
    "brave swift bold glow neon wave chase dash zone").split(" ")
  var best = Zaad.best("type-sprint")

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[720px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-stretch gap-2">' +
         Zaad.stat("Time", "ts-time", "[&>span:last-child]:text-primary") + Zaad.stat("WPM", "ts-wpm") + Zaad.stat("Accuracy", "ts-acc") + Zaad.bestStat("ts-best") +
    "  </div>" +
    '  <div id="ts-words" class="cursor-text rounded-2xl border border-border bg-card p-5 font-mono text-lg leading-9 sm:text-xl"></div>' +
    '  <div id="ts-input-row" class="flex gap-2">' +
    '    <input id="ts-input" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Start typing to begin…" aria-label="Type the highlighted word" class="input h-12 flex-1 rounded-xl px-4 font-mono text-lg">' +
    '    <button type="button" class="btn btn-outline btn-icon size-12" data-restart aria-label="Restart"><i class="fa-solid fa-rotate-right"></i></button>' +
    "  </div>" +
    '  <div id="ts-done" class="hidden flex-col items-center gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-5 text-center">' +
    '    <p id="ts-result" class="font-heading text-2xl font-bold"></p><p id="ts-detail" class="text-sm text-muted-foreground"></p>' +
    '    <button type="button" class="btn btn-primary btn-lg" data-restart><i class="fa-solid fa-rotate-right"></i> Try again</button>' +
    "  </div>" +
    "</div>"

  var input = document.getElementById("ts-input")
  var wordsEl = document.getElementById("ts-words")
  var words, index, results, correct, total, started, done, endAt, interval

  function makeWords(n) {
    var out = []
    for (var i = 0; i < n; i++) out.push(WORDS[Math.floor(Math.random() * WORDS.length)])
    return out
  }

  function timeLeft() { return started ? Math.max(0, Math.ceil((endAt - Date.now()) / 1000)) : DURATION }
  function wpm(elapsed) { return Math.round((correct / 5) * (60 / Math.max(1, elapsed))) }

  function renderWords() {
    var current = words[index] || ""
    var wrong = current.indexOf(input.value) !== 0
    var start = Math.max(0, index - 8)
    wordsEl.innerHTML = words.slice(start, start + 36).map(function (w, i) {
      var abs = start + i, cls = "mr-2.5 inline-block rounded px-0.5"
      if (abs < index) cls += results[abs] ? " text-emerald-600 dark:text-emerald-400" : " text-rose-500 line-through"
      else if (abs > index) cls += " text-muted-foreground"
      else cls += wrong ? " bg-rose-500/15 text-rose-600" : " bg-primary/15 text-foreground"
      return '<span class="' + cls + '">' + w + "</span>"
    }).join("")
    input.classList.toggle("border-rose-500", wrong)
  }

  function renderStats() {
    var left = timeLeft()
    document.getElementById("ts-time").textContent = left + "s"
    document.getElementById("ts-wpm").textContent = started ? wpm(DURATION - left) : 0
    document.getElementById("ts-acc").textContent = (total ? Math.round((correct / total) * 100) : 100) + "%"
    var b = best.get()
    document.getElementById("ts-best").textContent = b === null ? "—" : b + " wpm"
  }

  function finish() {
    done = true
    clearInterval(interval)
    var final = wpm(DURATION)
    var record = best.submit(final)
    renderStats()
    document.getElementById("ts-result").textContent = final + " WPM"
    document.getElementById("ts-detail").textContent = (total ? Math.round((correct / total) * 100) : 100) + "% accuracy · " +
      results.filter(Boolean).length + " correct words" + (record ? " · new personal best 🎉" : "")
    document.getElementById("ts-input-row").classList.add("hidden")
    var d = document.getElementById("ts-done")
    d.classList.remove("hidden")
    d.classList.add("flex")
  }

  input.addEventListener("input", function () {
    if (done) return
    if (!started) {
      started = true
      endAt = Date.now() + DURATION * 1000
      // Wall-clock timer so a throttled background tab can't stretch the test.
      interval = setInterval(function () { renderStats(); if (timeLeft() === 0) finish() }, 250)
    }
    var v = input.value
    if (/\s$/.test(v)) {
      var typed = v.trim()
      input.value = ""
      if (!typed) return renderWords()
      var target = words[index], ok = typed === target, partial = 0
      for (var i = 0; i < Math.min(typed.length, target.length); i++) if (typed[i] === target[i]) partial++
      correct += ok ? target.length + 1 : partial
      total += Math.max(typed.length, target.length) + 1
      results.push(ok)
      index++
      if (index >= words.length - 10) words = words.concat(makeWords(40))
      renderStats()
    }
    renderWords()
  })

  function restart() {
    clearInterval(interval)
    words = makeWords(80); index = 0; results = []; correct = 0; total = 0; started = false; done = false
    input.value = ""
    document.getElementById("ts-input-row").classList.remove("hidden")
    var d = document.getElementById("ts-done")
    d.classList.add("hidden")
    d.classList.remove("flex")
    renderWords()
    renderStats()
    input.focus({ preventScroll: true })
  }

  wordsEl.addEventListener("click", function () { input.focus() })
  root.querySelectorAll("[data-restart]").forEach(function (b) { b.addEventListener("click", restart) })

  restart()
})()
