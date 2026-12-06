/* Echo Pads — ZaadGames. Watch the pads light up, then repeat the growing sequence. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  // Colour, lit colour, tone (Hz), key labels
  var PADS = [
    { color: "#6d28d9", lit: "#c4b5fd", freq: 329.63, key: "1" },
    { color: "#0369a1", lit: "#7dd3fc", freq: 440.0, key: "2" },
    { color: "#047857", lit: "#6ee7b7", freq: 554.37, key: "3" },
    { color: "#b45309", lit: "#fcd34d", freq: 659.25, key: "4" },
  ]
  var KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, KeyQ: 0, KeyW: 1, KeyA: 2, KeyS: 3 }
  var best = Zaad.best("echo-pads")
  var coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[480px] flex-col gap-4">' +
    '  <div class="flex flex-wrap items-stretch gap-2">' +
         Zaad.stat("Round", "ep-round", "[&>span:last-child]:text-primary") + Zaad.stat("Step", "ep-step") + Zaad.bestStat("ep-best") +
    '    <button type="button" id="ep-sound" class="btn btn-ghost btn-icon ml-auto self-center" aria-label="Mute sound" title="Sound"><i class="fa-solid fa-volume-high"></i></button>' +
    "  </div>" +
    '  <p id="ep-status" class="text-center font-medium" aria-live="polite"></p>' +
    '  <div class="relative">' +
    '    <div id="ep-grid" class="grid aspect-square grid-cols-2 gap-3 rounded-3xl p-3 select-none" style="background:#14112a">' +
         PADS.map(function (p, i) {
           return '<button type="button" data-pad="' + i + '" class="relative rounded-2xl touch-none" aria-label="Pad ' + (i + 1) + '" style="background:' + p.color + ';transition:background-color 80ms,box-shadow 80ms,transform 80ms;-webkit-tap-highlight-color:transparent">' +
             (coarse ? "" : '<span class="absolute right-3 font-mono text-sm" style="bottom:8px;color:rgba(255,255,255,0.55)">' + p.key + "</span>") + "</button>"
         }).join("") +
    "    </div>" +
    '    <div class="overlay rounded-3xl" id="ep-overlay"></div>' +
    "  </div>" +
    "</div>"

  var pads = [].slice.call(root.querySelectorAll("[data-pad]"))
  var overlay = document.getElementById("ep-overlay"), statusEl = document.getElementById("ep-status")
  var soundBtn = document.getElementById("ep-sound")
  var seq = [], step = 0, phase = "idle", timers = [], muted = false, bestBefore = null

  /* ---------- Audio ---------- */
  var actx = null
  function tone(freq, dur, type, vol) {
    if (muted) return
    var AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    if (!actx) actx = new AC()
    if (actx.state === "suspended") actx.resume()
    var t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain()
    o.type = type || "triangle"; o.frequency.value = freq
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol || 0.25, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g); g.connect(actx.destination)
    o.start(t); o.stop(t + dur + 0.05)
  }

  /* ---------- Pads ---------- */
  function light(i, ms) {
    var el = pads[i], p = PADS[i]
    el.style.background = p.lit
    el.style.boxShadow = "0 0 36px " + p.lit
    el.style.transform = "scale(0.97)"
    tone(p.freq, Math.max(0.25, ms / 1000 + 0.1))
    later(function () { el.style.background = p.color; el.style.boxShadow = "none"; el.style.transform = "none" }, ms)
  }

  function later(fn, ms) { timers.push(setTimeout(fn, ms)) }
  function clearTimers() { timers.forEach(clearTimeout); timers = [] }

  // Playback quickens as the sequence grows.
  function speed() { return Math.max(170, 480 - seq.length * 18) }

  function playback() {
    phase = "watch"
    step = 0
    hud("Watch…")
    var on = speed(), gap = on * 0.45
    seq.forEach(function (pad, k) { later(function () { light(pad, on) }, 600 + k * (on + gap)) })
    later(function () { phase = "input"; hud(coarse ? "Your turn — tap the pads" : "Your turn") }, 600 + seq.length * (on + gap))
  }

  function nextRound() {
    seq.push(Math.floor(Math.random() * 4))
    playback()
  }

  function press(i) {
    if (phase !== "input") return
    if (i !== seq[step]) return fail(i)
    light(i, 220)
    step++
    hud()
    if (step === seq.length) {
      phase = "between"
      best.submit(seq.length)
      hud("Nice! +1")
      later(nextRound, 700)
    }
  }

  function fail(i) {
    phase = "over"
    var el = pads[i]
    el.style.background = "#e11d48"
    el.style.boxShadow = "0 0 36px #f43f5e"
    tone(110, 0.6, "sawtooth", 0.15)
    tone(116, 0.6, "sawtooth", 0.12)
    // Show which pad was expected.
    var want = seq[step]
    later(function () { el.style.background = PADS[i].color; el.style.boxShadow = "none"; light(want, 500) }, 450)
    var score = seq.length - 1, record = score > 0 && (bestBefore === null || score > bestBefore)
    hud("Wrong pad!")
    later(function () {
      showOverlay("Game over", "You repeated <strong class=\"text-foreground\">" + score + "</strong> step" + (score === 1 ? "" : "s") + (record ? " — new personal best!" : "."), "Play again", "fa-rotate-right", start)
    }, 1300)
  }

  function hud(msg) {
    document.getElementById("ep-round").textContent = seq.length
    document.getElementById("ep-step").textContent = phase === "input" || phase === "between" ? step + "/" + seq.length : "—"
    var b = best.get()
    document.getElementById("ep-best").textContent = b === null ? "—" : b
    if (msg !== undefined) statusEl.textContent = msg
  }

  function start() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur()
    clearTimers()
    seq = []
    bestBefore = best.get()
    overlay.classList.add("hidden")
    nextRound()
  }

  function showOverlay(title, text, label, icon, action) {
    overlay.innerHTML =
      '<div class="flex flex-col items-center gap-3"><p class="font-heading text-2xl font-bold">' + title + "</p>" +
      '<p class="max-w-xs text-sm text-muted-foreground">' + text + "</p>" +
      '<button type="button" class="btn btn-primary btn-lg"><i class="fa-solid ' + icon + '"></i> ' + label + "</button></div>"
    overlay.querySelector("button").addEventListener("click", action)
    overlay.classList.remove("hidden")
  }

  /* ---------- Input ---------- */
  pads.forEach(function (el, i) {
    el.addEventListener("pointerdown", function (e) { e.preventDefault(); press(i) })
    el.addEventListener("keydown", function (e) { if (e.code === "Enter" || e.code === "Space") { e.preventDefault(); press(i) } })
  })
  window.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !(e.code in KEYS)) return
    var t = e.target
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return
    if (phase === "input") { e.preventDefault(); press(KEYS[e.code]) }
  })
  soundBtn.addEventListener("click", function () {
    muted = !muted
    soundBtn.querySelector("i").className = "fa-solid " + (muted ? "fa-volume-xmark" : "fa-volume-high")
    soundBtn.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound")
  })

  hud("")
  showOverlay("Echo Pads", "Watch the pads light up, then repeat the pattern. Each round adds one more step and plays a little faster." + (coarse ? "" : " Keys: 1 2 3 4 or Q W A S."), "Start", "fa-play", start)
})()
