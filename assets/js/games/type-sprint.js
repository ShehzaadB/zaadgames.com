/* Type Sprint — ZaadGames. Minimal typing test: type straight into the text. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return
  root.setAttribute("data-fs", "manual") // typing needs the on-screen keyboard; full screen stays opt-in

  var WORDS = ("the be of and a to in he have it that for they with as not on she at by this we you do but from or which one would all " +
    "will there say who make when can more if no man out other so what time up go about than into could state only new year some take " +
    "come these know see use get like then first any work now may such give over think most even find day also after way many must look " +
    "before great back through long where much should well people down own just because good each those feel seem how high too place " +
    "little world very still nation hand old life tell write become here show house both between need mean call develop under last right " +
    "move thing general school never same another begin while number part turn real leave might want point form off child few small since " +
    "against ask late home interest large person end open public follow during present without again hold around possible head consider " +
    "word program problem however lead system set order eye plan run keep face fact group play stand increase early course change help line").split(" ")
  var TIMES = [15, 30, 60, 120], COUNTS = [10, 25, 50, 100]

  /* ---------- Settings (remembered on this device) ---------- */
  var CFG_KEY = "zaadgames:type-sprint:config"
  var cfg = { mode: "time", time: 30, words: 25, punct: false, nums: false }
  try { var saved = JSON.parse(localStorage.getItem(CFG_KEY) || "null"); if (saved) for (var k in cfg) if (k in saved) cfg[k] = saved[k] } catch (e) {}
  function saveCfg() { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)) } catch (e) {} }

  function pick() { return WORDS[Math.floor(Math.random() * WORDS.length)] }
  function makeWords(n, startOfSentence) {
    var out = [], sentenceLeft = startOfSentence ? 0 : 1 + Math.floor(Math.random() * 8)
    for (var i = 0; i < n; i++) {
      var w = cfg.nums && Math.random() < 0.15 ? String(Math.floor(Math.random() * Math.pow(10, 1 + Math.floor(Math.random() * 4)))) : pick()
      if (cfg.punct) {
        if (sentenceLeft === 0) { w = w.charAt(0).toUpperCase() + w.slice(1); sentenceLeft = 4 + Math.floor(Math.random() * 9) }
        sentenceLeft--
        if (sentenceLeft === 0) w += Math.random() < 0.75 ? "." : Math.random() < 0.5 ? "?" : "!"
        else if (Math.random() < 0.1) w += Math.random() < 0.8 ? "," : Math.random() < 0.5 ? ";" : ":"
      }
      out.push(w)
    }
    return out
  }

  /* ---------- Markup ---------- */
  function seg(items) { return '<div class="flex items-center">' + items + "</div>" }
  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[820px] flex-col gap-6">' +
    '  <div id="ts-modes" class="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-xl bg-muted/60 px-3 py-1.5 text-sm transition-opacity duration-300 hover:opacity-100">' +
         seg('<button type="button" class="tlink" data-toggle="punct"><span class="font-mono">@</span> punctuation</button><button type="button" class="tlink" data-toggle="nums"><span class="font-mono">#</span> numbers</button>') +
    '    <span class="hidden h-5 w-px bg-border sm:block"></span>' +
         seg('<button type="button" class="tlink" data-mode="time"><i class="fa-solid fa-clock"></i> time</button><button type="button" class="tlink" data-mode="words"><i class="fa-solid fa-font"></i> words</button>') +
    '    <span class="hidden h-5 w-px bg-border sm:block"></span>' +
    '    <div class="flex items-center" id="ts-amounts"></div>' +
    "  </div>" +

    '  <div id="ts-test">' +
    '    <div class="mb-1 flex h-9 items-end justify-between font-mono">' +
    '      <span id="ts-live" class="text-2xl font-semibold text-primary"></span>' +
    '      <span id="ts-live-wpm" class="text-sm text-muted-foreground"></span>' +
    "    </div>" +
    '    <div id="ts-box" class="relative cursor-text">' +
    '      <input id="ts-input" class="pointer-events-none absolute top-0 left-0 size-px opacity-0" value="_" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Type the words shown">' +
    '      <div class="relative h-[4.95em] overflow-hidden font-mono text-[clamp(1.1rem,4.4vw,1.6rem)] leading-[1.65]">' +
    '        <div id="ts-words" class="relative transition-transform duration-150 ease-out" aria-hidden="true"></div>' +
    "      </div>" +
    '      <div id="ts-blur" class="absolute -inset-2 hidden place-items-center rounded-xl bg-background/70 text-sm font-medium backdrop-blur-[3px] [&:not(.hidden)]:grid">' +
    '        <span><i class="fa-solid fa-arrow-pointer mr-2"></i>Click here or press any key to focus</span>' +
    "      </div>" +
    "    </div>" +
    '    <div class="mt-6 flex justify-center">' +
    '      <button type="button" id="ts-restart" class="btn btn-ghost btn-icon text-muted-foreground" aria-label="Restart test" title="Restart test (Esc)"><i class="fa-solid fa-rotate-right"></i></button>' +
    "    </div>" +
    '    <p class="mt-1 text-center text-xs text-muted-foreground"><kbd class="kbd">tab</kbd> + <kbd class="kbd">enter</kbd> or <kbd class="kbd">esc</kbd> to restart</p>' +
    "  </div>" +

    '  <div id="ts-result" class="hidden"></div>' +
    "</div>"

  var modesEl = document.getElementById("ts-modes")
  var testEl = document.getElementById("ts-test")
  var resultEl = document.getElementById("ts-result")
  var wordsEl = document.getElementById("ts-words")
  var input = document.getElementById("ts-input")
  var blurEl = document.getElementById("ts-blur")
  var liveEl = document.getElementById("ts-live")
  var liveWpmEl = document.getElementById("ts-live-wpm")
  var restartBtn = document.getElementById("ts-restart")
  var caret = document.createElement("div")
  caret.className = "tw-caret blink"

  /* ---------- Test state ---------- */
  var words, typed, wordEls, wi, started, finished, startAt, ticker, samples, keys, totalChars, lastChars, secErrors, lastSecond, idleTimer, resultAt = 0

  function esc(ch) { return ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === "&" ? "&amp;" : ch }

  function wordInner(i) {
    var target = words[i], t = typed[i], html = ""
    var n = Math.max(target.length, t.length)
    for (var j = 0; j < n; j++) {
      var cls, ch
      if (j < t.length) {
        if (j < target.length) { cls = t[j] === target[j] ? "tw-c" : "tw-i"; ch = target[j] }
        else { cls = "tw-x"; ch = t[j] }
      } else { cls = "tw-u"; ch = target[j] }
      html += '<span class="' + cls + '">' + esc(ch) + "</span>"
    }
    return html
  }

  function paintWord(i) {
    var el = wordEls[i]
    if (!el) return
    el.innerHTML = wordInner(i)
    el.className = "tw-word" + (i < wi && typed[i] !== words[i] ? " tw-err" : "")
  }

  function renderAll() {
    wordsEl.innerHTML = ""
    wordEls = words.map(function (_, i) {
      var el = document.createElement("span")
      wordsEl.appendChild(el)
      return el
    })
    wordEls.forEach(function (_, i) { paintWord(i) })
    wordsEl.appendChild(caret)
    wordsEl.style.transform = "translateY(0)"
  }

  function appendWords(n) {
    var more = makeWords(n, false)
    more.forEach(function (w) {
      words.push(w)
      typed.push("")
      var el = document.createElement("span")
      wordsEl.insertBefore(el, caret)
      wordEls.push(el)
      paintWord(words.length - 1)
    })
  }

  function placeCaret(instant) {
    if (instant) caret.style.transition = "none"
    var wordEl = wordEls[wi]
    if (!wordEl) return
    var letters = wordEl.children, idx = typed[wi].length, left, top, h
    if (idx < letters.length) {
      left = letters[idx].offsetLeft; top = letters[idx].offsetTop; h = letters[idx].offsetHeight
    } else {
      var last = letters[letters.length - 1]
      left = last.offsetLeft + last.offsetWidth; top = last.offsetTop; h = last.offsetHeight
    }
    caret.style.left = left - 1 + "px"
    caret.style.top = top + h * 0.12 + "px"
    caret.style.height = h * 0.76 + "px"
    if (instant) { void caret.offsetWidth; caret.style.transition = "" } // jump, don't glide
    // Keep the active word on the 2nd of three visible lines.
    var lh = parseFloat(getComputedStyle(wordsEl).lineHeight)
    var line = Math.round((wordEl.offsetTop - wordEls[0].offsetTop) / lh)
    wordsEl.style.transform = "translateY(" + -Math.max(0, line - 1) * lh + "px)"
    // Solid caret while typing, blinking when idle.
    caret.classList.remove("blink")
    clearTimeout(idleTimer)
    idleTimer = setTimeout(function () { caret.classList.add("blink") }, 600)
  }

  /* ---------- Stats ---------- */
  function elapsed() { return started ? (Math.min(Date.now(), finished || Infinity) - startAt) / 1000 : 0 }

  function correctChars() {
    var n = 0
    for (var i = 0; i < wi; i++) if (typed[i] === words[i]) n += words[i].length + 1
    var cur = typed[wi] || ""
    if (cur && words[wi].indexOf(cur) === 0) n += cur.length
    return n
  }

  function charBreakdown() {
    var c = 0, inc = 0, extra = 0, missed = 0
    for (var i = 0; i <= Math.min(wi, words.length - 1); i++) {
      var t = typed[i], target = words[i]
      if (i === wi && !t) break
      for (var j = 0; j < target.length; j++) {
        if (j < t.length) t[j] === target[j] ? c++ : inc++
        else if (i < wi) missed++
      }
      if (t.length > target.length) extra += t.length - target.length
    }
    return { c: c, i: inc, x: extra, m: missed }
  }

  function updateLive() {
    if (cfg.mode === "time") liveEl.textContent = started ? Math.max(0, Math.ceil(cfg.time - elapsed())) : cfg.time
    else liveEl.textContent = Math.min(wi, cfg.words) + "/" + cfg.words
    var secs = elapsed()
    liveWpmEl.textContent = started && secs >= 1 ? Math.round(correctChars() / 5 / (secs / 60)) + " wpm" : ""
  }

  function sample(secondsSpan) {
    var secs = elapsed()
    var chars = totalChars - lastChars
    lastChars = totalChars
    samples.push({
      t: Math.round(secs * 10) / 10,
      wpm: secs > 0 ? correctChars() / 5 / (secs / 60) : 0,
      raw: (chars / 5) * (60 / secondsSpan),
      err: secErrors,
    })
    secErrors = 0
  }

  /* ---------- Flow ---------- */
  function start() {
    started = true
    startAt = Date.now()
    lastSecond = 0
    modesEl.classList.add("opacity-30")
    ticker = setInterval(function () {
      var secs = elapsed()
      while (Math.floor(secs) > lastSecond) { lastSecond++; sample(1) }
      updateLive()
      if (cfg.mode === "time" && secs >= cfg.time) finish()
    }, 100)
  }

  function finish() {
    if (finished) return
    finished = Date.now()
    clearInterval(ticker)
    var secs = cfg.mode === "time" ? cfg.time : elapsed()
    var partial = secs - lastSecond
    if (partial > 0.15) sample(partial)
    showResult(secs)
  }

  function typeChar(ch) {
    if (finished) return
    if (!started) start()
    var target = words[wi], cur = typed[wi]
    if (ch === " ") {
      if (!cur.length) return // ignore leading spaces
      keys.total++
      totalChars++
      if (cur === target) keys.correct++
      else secErrors++
      wi++
      if (cfg.mode === "time" && wi > words.length - 40) appendWords(50)
      paintWord(wi - 1)
      if (cfg.mode === "words" && wi >= cfg.words) { updateLive(); return finish() }
      placeCaret()
      updateLive()
      return
    }
    if (cur.length >= target.length + 15) return // cap runaway extra letters
    typed[wi] = cur + ch
    keys.total++
    totalChars++
    if (cur.length < target.length && ch === target[cur.length]) keys.correct++
    else secErrors++
    paintWord(wi)
    placeCaret()
    // In word mode, finishing the last word exactly ends the test.
    if (cfg.mode === "words" && wi === cfg.words - 1 && typed[wi] === target) { wi++; updateLive(); finish() }
  }

  function backspace(wholeWord) {
    if (finished || !started) return
    if (!typed[wi].length) {
      // Allow stepping back only into a word that has a mistake.
      if (wi > 0 && typed[wi - 1] !== words[wi - 1]) {
        wi--
        if (wholeWord) typed[wi] = ""
        paintWord(wi)
        paintWord(wi + 1)
      }
    } else {
      typed[wi] = wholeWord ? "" : typed[wi].slice(0, -1)
      paintWord(wi)
    }
    placeCaret()
  }

  function newTest(repeat) {
    clearInterval(ticker)
    if (!repeat || !words) words = makeWords(cfg.mode === "time" ? 100 : cfg.words, true)
    typed = words.map(function () { return "" })
    wi = 0; started = false; finished = 0; samples = []; keys = { correct: 0, total: 0 }
    totalChars = 0; lastChars = 0; secErrors = 0
    modesEl.classList.remove("opacity-30")
    resultEl.classList.add("hidden")
    testEl.classList.remove("hidden")
    renderAll()
    placeCaret(true)
    caret.classList.add("blink")
    updateLive()
    syncModes()
    focusInput()
  }

  function focusInput() {
    input.focus({ preventScroll: true })
    blurEl.classList.add("hidden")
  }

  /* ---------- Results ---------- */
  function chart(points) {
    if (points.length < 2) return '<p class="py-10 text-center text-sm text-muted-foreground">Type for at least two seconds to see a chart.</p>'
    var W = 600, H = 170, PL = 34, PR = 8, PT = 10, PB = 22
    var max = Math.max.apply(null, points.map(function (p) { return Math.max(p.wpm, p.raw) }))
    max = Math.max(20, Math.ceil((max * 1.1) / 20) * 20)
    var tMax = points[points.length - 1].t
    var x = function (t) { return PL + ((t - points[0].t) / Math.max(0.001, tMax - points[0].t)) * (W - PL - PR) }
    var y = function (v) { return PT + (1 - v / max) * (H - PT - PB) }
    var line = function (key) { return points.map(function (p, i) { return (i ? "L" : "M") + x(p.t).toFixed(1) + " " + y(p[key]).toFixed(1) }).join(" ") }
    var grid = [0, 0.5, 1].map(function (f) {
      var v = Math.round(max * f), yy = y(v).toFixed(1)
      return '<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + yy + '" y2="' + yy + '" class="stroke-border" stroke-width="1"/>' +
        '<text x="' + (PL - 6) + '" y="' + yy + '" dy="4" text-anchor="end" class="fill-muted-foreground" font-size="11">' + v + "</text>"
    }).join("")
    var xs = points.filter(function (p, i) { return i === 0 || i === points.length - 1 || (points.length > 12 ? i % Math.ceil(points.length / 6) === 0 : true) })
      .map(function (p) { return '<text x="' + x(p.t).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" class="fill-muted-foreground" font-size="11">' + Math.round(p.t) + "</text>" }).join("")
    var errs = points.filter(function (p) { return p.err }).map(function (p) {
      var cx = x(p.t), cy = y(p.raw)
      return '<path d="M' + (cx - 3) + " " + (cy - 3) + "l6 6m0 -6l-6 6" + '" class="stroke-rose-500" stroke-width="1.6" stroke-linecap="round"><title>' + p.err + " error" + (p.err > 1 ? "s" : "") + " at " + Math.round(p.t) + "s</title></path>"
    }).join("")
    return '<svg viewBox="0 0 ' + W + " " + H + '" class="h-auto w-full" role="img" aria-label="Words per minute over time">' + grid + xs +
      '<path d="' + line("raw") + '" fill="none" class="stroke-muted-foreground/50" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="' + line("wpm") + '" fill="none" class="stroke-primary" stroke-width="2.4" stroke-linejoin="round"/>' + errs + "</svg>" +
      '<div class="mt-1 flex justify-center gap-4 text-xs text-muted-foreground">' +
      '<span class="flex items-center gap-1.5"><span class="h-0.5 w-4 rounded bg-primary"></span>wpm</span>' +
      '<span class="flex items-center gap-1.5"><span class="h-0.5 w-4 rounded bg-muted-foreground/50"></span>raw</span>' +
      '<span class="flex items-center gap-1.5"><i class="fa-solid fa-xmark text-rose-500"></i>errors</span></div>'
  }

  function showResult(secs) {
    var minutes = secs / 60
    var wpm = correctChars() / 5 / minutes
    var raw = totalChars / 5 / minutes
    var acc = keys.total ? (keys.correct / keys.total) * 100 : 0
    var raws = samples.map(function (s) { return s.raw })
    var mean = raws.reduce(function (a, b) { return a + b }, 0) / (raws.length || 1)
    var sd = Math.sqrt(raws.reduce(function (a, b) { return a + (b - mean) * (b - mean) }, 0) / (raws.length || 1))
    var consistency = mean ? Math.max(0, Math.min(100, 100 - (sd / mean) * 100)) : 0
    var ch = charBreakdown()
    var label = cfg.mode === "time" ? "time " + cfg.time : "words " + cfg.words
    var mods = (cfg.punct ? " · punctuation" : "") + (cfg.nums ? " · numbers" : "")
    var valid = secs >= 2 && keys.total >= 5
    var best = Zaad.best("type-sprint-" + cfg.mode + "-" + (cfg.mode === "time" ? cfg.time : cfg.words) + (cfg.punct ? "-p" : "") + (cfg.nums ? "-n" : ""))
    var prev = best.get()
    var record = valid && Math.round(wpm) > 0 && best.submit(Math.round(wpm))

    var stat = function (label2, value, title) {
      return '<div><p class="text-xs text-muted-foreground">' + label2 + '</p><p class="font-mono text-xl font-semibold"' + (title ? ' title="' + title + '"' : "") + ">" + value + "</p></div>"
    }
    resultEl.innerHTML =
      '<div class="grid gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:items-center">' +
      '  <div class="flex gap-8 md:flex-col md:gap-3">' +
      '    <div><p class="text-sm text-muted-foreground">wpm</p><p class="font-heading text-6xl leading-none font-bold text-primary">' + Math.round(wpm) + "</p></div>" +
      '    <div><p class="text-sm text-muted-foreground">acc</p><p class="font-heading text-6xl leading-none font-bold text-primary">' + Math.round(acc) + '<span class="text-3xl">%</span></p></div>' +
      "  </div>" +
      '  <div class="min-w-0">' + chart(samples) + "</div>" +
      "</div>" +
      (record ? '<p class="mt-4 inline-flex items-center gap-2 rounded-full bg-amber-500/15 px-3 py-1 text-sm font-medium text-amber-700 dark:text-amber-400"><i class="fa-solid fa-trophy"></i> New personal best' + (prev !== null ? " (was " + prev + " wpm)" : "") + "</p>"
        : prev !== null && valid ? '<p class="mt-4 text-sm text-muted-foreground">Personal best for this mode: <span class="font-medium text-foreground">' + Math.max(prev, Math.round(wpm)) + " wpm</span></p>" : "") +
      (!valid ? '<p class="mt-4 text-sm text-rose-500">Test too short to count — type for at least a couple of seconds.</p>' : "") +
      '<div class="mt-6 grid grid-cols-2 gap-4 rounded-xl border border-border bg-background/60 p-4 sm:grid-cols-5">' +
        stat("test type", '<span class="text-base">' + label + "</span>", label + mods) +
        stat("raw", Math.round(raw)) +
        stat("characters", ch.c + '<span class="text-muted-foreground">/</span>' + ch.i + '<span class="text-muted-foreground">/</span>' + ch.x + '<span class="text-muted-foreground">/</span>' + ch.m, "correct / incorrect / extra / missed") +
        stat("consistency", Math.round(consistency) + "%") +
        stat("time", Math.round(secs) + "s") +
      "</div>" +
      (mods ? '<p class="mt-2 text-xs text-muted-foreground">Modifiers: ' + mods.slice(3) + "</p>" : "") +
      '<div class="mt-6 flex flex-wrap justify-center gap-2">' +
      '  <button type="button" id="ts-next" class="btn btn-primary btn-lg"><i class="fa-solid fa-chevron-right"></i> Next test</button>' +
      '  <button type="button" id="ts-repeat" class="btn btn-outline btn-lg"><i class="fa-solid fa-repeat"></i> Repeat test</button>' +
      "</div>" +
      '<p class="mt-2 text-center text-xs text-muted-foreground"><kbd class="kbd">enter</kbd> next test · <kbd class="kbd">esc</kbd> restart</p>'

    testEl.classList.add("hidden")
    resultEl.classList.remove("hidden")
    modesEl.classList.remove("opacity-30")
    document.getElementById("ts-next").addEventListener("click", function () { newTest(false) })
    document.getElementById("ts-repeat").addEventListener("click", function () { newTest(true) })
    // Keep focus on the hidden input: keys still in flight when the timer ends are
    // swallowed instead of clicking "Next test" and skipping the results.
    resultAt = Date.now()
  }

  /* ---------- Mode bar ---------- */
  function syncModes() {
    root.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === cfg.mode)) })
    root.querySelectorAll("[data-toggle]").forEach(function (b) { b.setAttribute("aria-pressed", String(!!cfg[b.getAttribute("data-toggle")])) })
    var list = cfg.mode === "time" ? TIMES : COUNTS, cur = cfg.mode === "time" ? cfg.time : cfg.words
    document.getElementById("ts-amounts").innerHTML = list.map(function (n) {
      return '<button type="button" class="tlink font-mono" data-amount="' + n + '" aria-pressed="' + (n === cur) + '">' + n + "</button>"
    }).join("")
  }
  modesEl.addEventListener("click", function (e) {
    var b = e.target.closest("button")
    if (!b) return
    if (b.hasAttribute("data-mode")) cfg.mode = b.getAttribute("data-mode")
    else if (b.hasAttribute("data-toggle")) cfg[b.getAttribute("data-toggle")] = !cfg[b.getAttribute("data-toggle")]
    else if (b.hasAttribute("data-amount")) cfg[cfg.mode === "time" ? "time" : "words"] = Number(b.getAttribute("data-amount"))
    saveCfg()
    newTest(false)
  })

  /* ---------- Input ---------- */
  input.addEventListener("keydown", function (e) {
    if (finished && e.key !== "Escape") {
      e.preventDefault()
      if (e.key === "Enter" && Date.now() - resultAt > 500) newTest(false)
      else if (e.key === "Tab") document.getElementById("ts-next").focus()
      return
    }
    if (e.key === "Escape") { e.preventDefault(); return newTest(false) }
    if (e.key === "Tab") { e.preventDefault(); restartBtn.focus(); return }
    if (e.key === "Backspace") { e.preventDefault(); return backspace(e.ctrlKey || e.altKey || e.metaKey) }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { e.preventDefault(); typeChar(e.key) }
  })
  // Fallback for mobile keyboards, which often don't report real key values.
  input.addEventListener("input", function (e) {
    if (e.inputType === "deleteContentBackward") backspace(false)
    else if (e.data) for (var i = 0; i < e.data.length; i++) typeChar(e.data[i])
    input.value = "_"
  })
  input.addEventListener("blur", function () {
    // Delay so clicks on the restart button don't flash the blur overlay.
    setTimeout(function () {
      var a = document.activeElement
      if (a !== input && a !== restartBtn && !testEl.classList.contains("hidden")) blurEl.classList.remove("hidden")
    }, 120)
  })
  input.addEventListener("focus", function () { blurEl.classList.add("hidden") })
  document.getElementById("ts-box").addEventListener("mousedown", function (e) { e.preventDefault(); focusInput() })
  restartBtn.addEventListener("click", function () { newTest(false) })

  document.addEventListener("keydown", function (e) {
    var tag = (document.activeElement && document.activeElement.tagName) || ""
    if (e.target === input || /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || document.querySelector("dialog[open]")) return
    if (e.key === "Escape") { e.preventDefault(); return newTest(false) }
    // Results screen (the hidden input loses focus when the test area hides).
    if (finished && !resultEl.classList.contains("hidden") && tag !== "BUTTON" && !e.ctrlKey && !e.metaKey) {
      if (e.key === "Enter") { e.preventDefault(); if (Date.now() - resultAt > 500) newTest(false) }
      else if (e.key === "Tab") { e.preventDefault(); document.getElementById("ts-next").focus() }
      else if (e.key === " ") e.preventDefault() // don't scroll the page with leftover spaces
      return
    }
    // Any printable key refocuses the test (except "/" which opens site search).
    if (!testEl.classList.contains("hidden") && e.key.length === 1 && e.key !== "/" && !e.ctrlKey && !e.metaKey && !e.altKey && tag !== "BUTTON") {
      e.preventDefault()
      focusInput()
      typeChar(e.key)
    }
  })

  window.addEventListener("resize", function () { if (!finished) placeCaret(true) })

  newTest(false)
  // Don't pop up on-screen keyboards on touch devices until the player taps.
  if (!window.matchMedia("(pointer: fine)").matches) { input.blur(); blurEl.classList.remove("hidden") }
})()
