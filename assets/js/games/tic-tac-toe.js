/* Tic-Tac-Toe — ZaadGames */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  var LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
  var MODES = [["easy", "Easy", "fa-robot"], ["medium", "Medium", "fa-robot"], ["hard", "Hard", "fa-robot"], ["pvp", "2 Players", "fa-user-group"]]

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[440px] flex-col gap-4">' +
    '  <div class="seg grid grid-cols-4 [&>button]:px-2 [&>button]:text-xs sm:[&>button]:text-sm">' +
         MODES.map(function (m) { return '<button type="button" data-mode="' + m[0] + '" aria-pressed="false"><span class="hidden sm:inline"><i class="fa-solid ' + m[2] + '"></i></span> ' + m[1] + "</button>" }).join("") +
    "  </div>" +
    '  <div class="grid grid-cols-3 gap-2">' +
    '    <div class="stat [&>span:last-child]:text-primary"><span id="tt-xl">You</span><span id="tt-x">0</span></div>' +
    '    <div class="stat"><span>Draws</span><span id="tt-d">0</span></div>' +
    '    <div class="stat"><span id="tt-ol">Computer</span><span id="tt-o">0</span></div>' +
    "  </div>" +
    '  <p id="tt-status" class="text-center font-medium" aria-live="polite"></p>' +
    '  <div id="tt-board" class="grid aspect-square grid-cols-3 gap-2.5 rounded-2xl bg-muted/60 p-2.5"></div>' +
    '  <button type="button" id="tt-reset" class="btn btn-outline btn-lg self-center"><i class="fa-solid fa-rotate-right"></i> <span>Restart</span></button>' +
    "</div>"

  var boardEl = document.getElementById("tt-board")
  var statusEl = document.getElementById("tt-status")
  var resetBtn = document.getElementById("tt-reset")
  var mode = "medium", board, xTurn, tally, aiTimer

  function winner(b) {
    for (var i = 0; i < LINES.length; i++) {
      var l = LINES[i]
      if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { mark: b[l[0]], line: l }
    }
    return null
  }
  function full(b) { return b.every(Boolean) }

  function minimax(b, turn, depth) {
    var w = winner(b)
    if (w) return w.mark === "O" ? 10 - depth : depth - 10
    if (full(b)) return 0
    var scores = []
    for (var i = 0; i < 9; i++) {
      if (b[i]) continue
      b[i] = turn
      scores.push(minimax(b, turn === "X" ? "O" : "X", depth + 1))
      b[i] = null
    }
    return turn === "O" ? Math.max.apply(null, scores) : Math.min.apply(null, scores)
  }

  function aiMove(b) {
    var empty = []
    b.forEach(function (c, i) { if (!c) empty.push(i) })
    var randomness = mode === "easy" ? 0.7 : mode === "medium" ? 0.3 : 0
    if (Math.random() < randomness) return empty[Math.floor(Math.random() * empty.length)]
    var bestScore = -Infinity, move = empty[0]
    empty.forEach(function (i) {
      var copy = b.slice()
      copy[i] = "O"
      var s = minimax(copy, "X", 0)
      if (s > bestScore) { bestScore = s; move = i }
    })
    return move
  }

  function render() {
    var w = winner(board), done = !!w || full(board)
    boardEl.innerHTML = board.map(function (c, i) {
      var cls = "grid cursor-pointer place-items-center rounded-xl bg-card text-5xl shadow-xs transition-all"
      if (!c && !done) cls += " hover:bg-accent"
      if (w && w.line.indexOf(i) !== -1) cls += " bg-primary/15 ring-2 ring-primary"
      var mark = c === "X" ? '<i class="fa-solid fa-xmark pop text-sky-500"></i>' : c === "O" ? '<i class="fa-solid fa-o pop text-[0.8em] text-rose-500"></i>' : ""
      return '<button type="button" data-i="' + i + '" class="' + cls + '" aria-label="Square ' + (i + 1) + (c ? ", " + c : "") + '">' + mark + "</button>"
    }).join("")

    var pvp = mode === "pvp"
    statusEl.textContent = w
      ? (pvp ? "Player " + w.mark + " wins!" : w.mark === "X" ? "You win! 🎉" : "The computer wins.")
      : full(board) ? "It's a draw."
      : pvp ? "Player " + (xTurn ? "X" : "O") + " to move"
      : xTurn ? "Your move" : "Computer is thinking…"

    document.getElementById("tt-xl").textContent = pvp ? "Player X" : "You"
    document.getElementById("tt-ol").textContent = pvp ? "Player O" : "Computer"
    document.getElementById("tt-x").textContent = tally.X
    document.getElementById("tt-o").textContent = tally.O
    document.getElementById("tt-d").textContent = tally.draw
    resetBtn.className = "btn btn-lg self-center " + (done ? "btn-primary" : "btn-outline")
    resetBtn.querySelector("span").textContent = done ? "Play again" : "Restart"
  }

  function commit(i, mark) {
    board[i] = mark
    xTurn = mark === "O"
    var w = winner(board)
    if (w) tally[w.mark]++
    else if (full(board)) tally.draw++
    render()
    if (!w && !full(board) && mode !== "pvp" && !xTurn) {
      aiTimer = setTimeout(function () { commit(aiMove(board), "O") }, 380)
    }
  }

  boardEl.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-i]")
    if (!btn) return
    var i = Number(btn.getAttribute("data-i"))
    if (board[i] || winner(board) || full(board)) return
    if (mode !== "pvp" && !xTurn) return
    commit(i, xTurn ? "X" : "O")
  })

  function reset() {
    clearTimeout(aiTimer)
    board = Array(9).fill(null)
    xTurn = true
    render()
  }

  root.querySelectorAll("[data-mode]").forEach(function (b) {
    b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")) })
  })
  function setMode(m) {
    mode = m
    tally = { X: 0, O: 0, draw: 0 }
    root.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === mode)) })
    reset()
  }
  resetBtn.addEventListener("click", reset)

  setMode("medium")
})()
