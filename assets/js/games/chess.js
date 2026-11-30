/* Chess — ZaadGames. Full rules + a minimax (alpha-beta) computer opponent. */
(function () {
  "use strict"
  var root = document.getElementById("game-root")
  if (!root) return

  /* ================= Engine =================
     Board: 64-element array, index 0 = a8 (top-left), 63 = h1.
     Pieces: "PNBRQK" white, "pnbrqk" black, "" empty. */

  var FILES = "abcdefgh"
  var VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
  // Piece-square tables (white's point of view, rank 8 first).
  var PST = {
    p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
  }
  var KNIGHT = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]
  var KING = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]
  var DIAG = [[-1,-1],[-1,1],[1,-1],[1,1]]
  var ORTH = [[-1,0],[1,0],[0,-1],[0,1]]

  function color(p) { return p === p.toUpperCase() ? "w" : "b" }
  function other(c) { return c === "w" ? "b" : "w" }
  function sqName(i) { return FILES[i & 7] + (8 - (i >> 3)) }

  function initial() {
    var b = "rnbqkbnr".split("").concat("pppppppp".split(""))
    for (var i = 0; i < 32; i++) b.push("")
    b = b.concat("PPPPPPPP".split(""), "RNBQKBNR".split(""))
    return { b: b, turn: "w", castle: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0 }
  }

  function attacked(b, sq, by) {
    var r = sq >> 3, c = sq & 7, i, rr, cc, p
    var pr = by === "w" ? r + 1 : r - 1, P = by === "w" ? "P" : "p"
    if (pr >= 0 && pr < 8) {
      if (c > 0 && b[pr * 8 + c - 1] === P) return true
      if (c < 7 && b[pr * 8 + c + 1] === P) return true
    }
    var N = by === "w" ? "N" : "n", K = by === "w" ? "K" : "k"
    for (i = 0; i < 8; i++) {
      rr = r + KNIGHT[i][0]; cc = c + KNIGHT[i][1]
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === N) return true
      rr = r + KING[i][0]; cc = c + KING[i][1]
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === K) return true
    }
    var B = by === "w" ? "B" : "b", R = by === "w" ? "R" : "r", Q = by === "w" ? "Q" : "q"
    for (i = 0; i < 4; i++) {
      for (rr = r + DIAG[i][0], cc = c + DIAG[i][1]; rr >= 0 && rr < 8 && cc >= 0 && cc < 8; rr += DIAG[i][0], cc += DIAG[i][1]) {
        p = b[rr * 8 + cc]
        if (p) { if (p === B || p === Q) return true; break }
      }
      for (rr = r + ORTH[i][0], cc = c + ORTH[i][1]; rr >= 0 && rr < 8 && cc >= 0 && cc < 8; rr += ORTH[i][0], cc += ORTH[i][1]) {
        p = b[rr * 8 + cc]
        if (p) { if (p === R || p === Q) return true; break }
      }
    }
    return false
  }

  function kingSq(b, c) { return b.indexOf(c === "w" ? "K" : "k") }
  function inCheck(S) { return attacked(S.b, kingSq(S.b, S.turn), other(S.turn)) }

  function pseudo(S) {
    var out = [], b = S.b, us = S.turn
    function pawnTo(f, t, last) {
      if ((t >> 3) === last) "qrbn".split("").forEach(function (pr) { out.push({ f: f, t: t, promo: pr }) })
      else out.push({ f: f, t: t })
    }
    function slide(sq, dirs) {
      var r = sq >> 3, c = sq & 7
      dirs.forEach(function (d) {
        for (var rr = r + d[0], cc = c + d[1]; rr >= 0 && rr < 8 && cc >= 0 && cc < 8; rr += d[0], cc += d[1]) {
          var t = rr * 8 + cc
          if (!b[t]) out.push({ f: sq, t: t })
          else { if (color(b[t]) !== us) out.push({ f: sq, t: t }); break }
        }
      })
    }
    function step(sq, offs) {
      var r = sq >> 3, c = sq & 7
      offs.forEach(function (d) {
        var rr = r + d[0], cc = c + d[1]
        if (rr < 0 || rr > 7 || cc < 0 || cc > 7) return
        var t = rr * 8 + cc
        if (!b[t] || color(b[t]) !== us) out.push({ f: sq, t: t })
      })
    }
    for (var sq = 0; sq < 64; sq++) {
      var p = b[sq]
      if (!p || color(p) !== us) continue
      var r = sq >> 3, c = sq & 7, type = p.toLowerCase()
      if (type === "p") {
        var dir = us === "w" ? -1 : 1, start = us === "w" ? 6 : 1, last = us === "w" ? 0 : 7, r1 = r + dir
        if (r1 >= 0 && r1 < 8 && !b[r1 * 8 + c]) {
          pawnTo(sq, r1 * 8 + c, last)
          if (r === start && !b[(r + 2 * dir) * 8 + c]) out.push({ f: sq, t: (r + 2 * dir) * 8 + c, dbl: true })
        }
        for (var dc = -1; dc <= 1; dc += 2) {
          var c1 = c + dc
          if (c1 < 0 || c1 > 7 || r1 < 0 || r1 > 7) continue
          var t = r1 * 8 + c1
          if (b[t] && color(b[t]) !== us) pawnTo(sq, t, last)
          else if (t === S.ep) out.push({ f: sq, t: t, ep: true })
        }
      } else if (type === "n") step(sq, KNIGHT)
      else if (type === "b") slide(sq, DIAG)
      else if (type === "r") slide(sq, ORTH)
      else if (type === "q") slide(sq, DIAG.concat(ORTH))
      else if (type === "k") {
        step(sq, KING)
        var them = other(us)
        if (us === "w" && sq === 60 && !attacked(b, 60, them)) {
          if (S.castle.K && !b[61] && !b[62] && b[63] === "R" && !attacked(b, 61, them) && !attacked(b, 62, them)) out.push({ f: 60, t: 62, castle: true })
          if (S.castle.Q && !b[59] && !b[58] && !b[57] && b[56] === "R" && !attacked(b, 59, them) && !attacked(b, 58, them)) out.push({ f: 60, t: 58, castle: true })
        }
        if (us === "b" && sq === 4 && !attacked(b, 4, them)) {
          if (S.castle.k && !b[5] && !b[6] && b[7] === "r" && !attacked(b, 5, them) && !attacked(b, 6, them)) out.push({ f: 4, t: 6, castle: true })
          if (S.castle.q && !b[3] && !b[2] && !b[1] && b[0] === "r" && !attacked(b, 3, them) && !attacked(b, 2, them)) out.push({ f: 4, t: 2, castle: true })
        }
      }
    }
    return out
  }

  function make(S, m) {
    var b = S.b.slice(), p = b[m.f], us = S.turn, cap = b[m.t]
    b[m.t] = m.promo ? (us === "w" ? m.promo.toUpperCase() : m.promo) : p
    b[m.f] = ""
    if (m.ep) { b[m.t + (us === "w" ? 8 : -8)] = ""; cap = "p" }
    if (m.castle) {
      if (m.t === 62) { b[61] = b[63]; b[63] = "" }
      else if (m.t === 58) { b[59] = b[56]; b[56] = "" }
      else if (m.t === 6) { b[5] = b[7]; b[7] = "" }
      else if (m.t === 2) { b[3] = b[0]; b[0] = "" }
    }
    var c = { K: S.castle.K, Q: S.castle.Q, k: S.castle.k, q: S.castle.q }
    if (p === "K") c.K = c.Q = false
    if (p === "k") c.k = c.q = false
    if (m.f === 63 || m.t === 63) c.K = false
    if (m.f === 56 || m.t === 56) c.Q = false
    if (m.f === 7 || m.t === 7) c.k = false
    if (m.f === 0 || m.t === 0) c.q = false
    return { b: b, turn: other(us), castle: c, ep: m.dbl ? (m.f + m.t) / 2 : -1, half: p.toLowerCase() === "p" || cap ? 0 : S.half + 1 }
  }

  function legal(S) {
    return pseudo(S).filter(function (m) {
      var n = make(S, m)
      return !attacked(n.b, kingSq(n.b, S.turn), n.turn)
    })
  }

  function evaluate(S) {
    var s = 0
    for (var i = 0; i < 64; i++) {
      var p = S.b[i]
      if (!p) continue
      var t = p.toLowerCase()
      if (p !== t) s += VAL[t] + PST[t][i]
      else s -= VAL[t] + PST[t][(7 - (i >> 3)) * 8 + (i & 7)]
    }
    return S.turn === "w" ? s : -s
  }

  function order(S, moves) {
    moves.forEach(function (m) {
      var cap = S.b[m.t]
      m.o = (cap ? 10 * VAL[cap.toLowerCase()] - VAL[S.b[m.f].toLowerCase()] + 1000 : 0) + (m.promo === "q" ? 900 : 0)
    })
    return moves.sort(function (a, b) { return b.o - a.o })
  }

  var MATE = 100000

  function quiesce(S, alpha, beta, depth) {
    var stand = evaluate(S)
    if (stand >= beta) return beta
    if (stand > alpha) alpha = stand
    if (depth === 0) return alpha
    var caps = order(S, legal(S).filter(function (m) { return S.b[m.t] || m.ep || m.promo === "q" }))
    for (var i = 0; i < caps.length; i++) {
      var score = -quiesce(make(S, caps[i]), -beta, -alpha, depth - 1)
      if (score >= beta) return beta
      if (score > alpha) alpha = score
    }
    return alpha
  }

  function search(S, depth, alpha, beta, ply) {
    var moves = legal(S)
    if (!moves.length) return inCheck(S) ? -MATE + ply : 0
    if (S.half >= 100) return 0
    if (depth === 0) return quiesce(S, alpha, beta, 4)
    order(S, moves)
    for (var i = 0; i < moves.length; i++) {
      var score = -search(make(S, moves[i]), depth - 1, -beta, -alpha, ply + 1)
      if (score >= beta) return beta
      if (score > alpha) alpha = score
    }
    return alpha
  }

  var LEVEL = { easy: { depth: 1, noise: 200 }, medium: { depth: 3, noise: 40 }, hard: { depth: 4, noise: 0 } }

  function bestMove(S, level) {
    var cfg = LEVEL[level]
    var moves = legal(S)
    // Shuffle first so equal-scoring moves vary between games.
    for (var i = moves.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = moves[i]; moves[i] = moves[j]; moves[j] = t }
    order(S, moves)
    var best = null, bestScore = -Infinity, alpha = -Infinity
    moves.forEach(function (m) {
      var n = make(S, m)
      // With noise we need exact scores for every move; otherwise narrow the window.
      var score = cfg.noise
        ? -search(n, cfg.depth - 1, -Infinity, Infinity, 1) + (Math.random() - 0.5) * cfg.noise
        : -search(n, cfg.depth - 1, -Infinity, -alpha, 1)
      if (score > bestScore) { bestScore = score; best = m }
      if (score > alpha) alpha = score
    })
    return best
  }

  function san(S, m, moves) {
    var p = S.b[m.f], type = p.toLowerCase(), s
    if (m.castle) s = (m.t & 7) === 6 ? "O-O" : "O-O-O"
    else {
      var cap = S.b[m.t] || m.ep
      if (type === "p") s = (cap ? FILES[m.f & 7] + "x" : "") + sqName(m.t) + (m.promo ? "=" + m.promo.toUpperCase() : "")
      else {
        s = type.toUpperCase()
        var rivals = moves.filter(function (o) { return o.t === m.t && o.f !== m.f && S.b[o.f] === p })
        if (rivals.length) {
          var sameFile = rivals.some(function (o) { return (o.f & 7) === (m.f & 7) })
          var sameRank = rivals.some(function (o) { return (o.f >> 3) === (m.f >> 3) })
          s += !sameFile ? FILES[m.f & 7] : !sameRank ? String(8 - (m.f >> 3)) : sqName(m.f)
        }
        s += (cap ? "x" : "") + sqName(m.t)
      }
    }
    var n = make(S, m)
    if (inCheck(n)) s += legal(n).length ? "+" : "#"
    return s
  }

  function key(S) { return S.b.join(",") + S.turn + (S.castle.K ? "K" : "") + (S.castle.Q ? "Q" : "") + (S.castle.k ? "k" : "") + (S.castle.q ? "q" : "") + S.ep }

  function insufficient(b) {
    var rest = b.filter(function (p) { return p && p.toLowerCase() !== "k" })
    return rest.length === 0 || (rest.length === 1 && /[nb]/i.test(rest[0]))
  }

  /* ================= UI ================= */

  var ICON = { p: "fa-chess-pawn", n: "fa-chess-knight", b: "fa-chess-bishop", r: "fa-chess-rook", q: "fa-chess-queen", k: "fa-chess-king" }
  var NAME = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" }
  var MODES = [["easy", "Easy", "fa-robot"], ["medium", "Medium", "fa-robot"], ["hard", "Hard", "fa-robot"], ["pvp", "2 Players", "fa-user-group"]]
  var WHITE_PIECE = "text-white [filter:drop-shadow(0_0_1px_#1e1b2e)_drop-shadow(0_0_1px_#1e1b2e)_drop-shadow(0_2px_2px_rgba(0,0,0,0.35))]"
  var BLACK_PIECE = "text-[#1e1b2e] [filter:drop-shadow(0_1px_1px_rgba(255,255,255,0.3))]"

  root.innerHTML =
    '<div class="mx-auto flex w-full max-w-[820px] flex-col gap-4">' +
    '  <div class="seg grid grid-cols-4 [&>button]:px-2 [&>button]:text-xs sm:[&>button]:text-sm">' +
         MODES.map(function (m) { return '<button type="button" data-mode="' + m[0] + '" aria-pressed="false"><span class="hidden sm:inline"><i class="fa-solid ' + m[2] + '"></i></span> ' + m[1] + "</button>" }).join("") +
    "  </div>" +
    '  <div class="flex flex-col gap-4 md:flex-row md:items-start">' +
    '    <div class="relative mx-auto w-full max-w-[520px] md:mx-0 md:flex-1">' +
    '      <div id="ch-board" class="grid aspect-square grid-cols-8 grid-rows-8 overflow-hidden rounded-xl border border-border shadow-sm select-none" role="grid" aria-label="Chess board"></div>' +
    '      <div id="ch-promo" class="overlay hidden rounded-xl">' +
    '        <div class="flex flex-col items-center gap-3"><p class="font-heading text-lg font-semibold">Promote pawn to…</p>' +
    '          <div class="flex gap-2">' +
               ["q", "r", "b", "n"].map(function (k) { return '<button type="button" data-promo="' + k + '" class="btn btn-outline size-14 text-2xl" aria-label="Promote to ' + NAME[k] + '"><i class="fa-solid ' + ICON[k] + '"></i></button>' }).join("") +
    "          </div>" +
    '          <button type="button" data-promo-cancel class="text-sm text-muted-foreground hover:text-foreground">Cancel</button>' +
    "        </div>" +
    "      </div>" +
    "    </div>" +
    '    <div class="flex w-full flex-col gap-3 md:w-60">' +
    '      <p id="ch-status" class="rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm font-medium" aria-live="polite"></p>' +
    '      <div class="grid grid-cols-3 gap-2">' +
    '        <div class="stat [&>span:last-child]:text-primary"><span id="ch-wl">You</span><span id="ch-w">0</span></div>' +
    '        <div class="stat"><span>Draws</span><span id="ch-d">0</span></div>' +
    '        <div class="stat"><span id="ch-bl">CPU</span><span id="ch-bw">0</span></div>' +
    "      </div>" +
    '      <div class="space-y-1 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">' +
    '        <div class="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground" id="ch-cap-w" title="Pieces captured by White"></div>' +
    '        <div class="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground" id="ch-cap-b" title="Pieces captured by Black"></div>' +
    "      </div>" +
    '      <ol id="ch-moves" class="h-36 overflow-y-auto rounded-xl border border-border bg-background/60 px-3 py-2 font-mono text-sm md:h-52" aria-label="Move list"></ol>' +
    '      <div class="grid grid-cols-2 gap-2">' +
    '        <button type="button" id="ch-undo" class="btn btn-outline"><i class="fa-solid fa-rotate-left"></i> Undo</button>' +
    '        <button type="button" id="ch-new" class="btn btn-primary"><i class="fa-solid fa-plus"></i> New game</button>' +
    "      </div>" +
    "    </div>" +
    "  </div>" +
    "</div>"

  var boardEl = document.getElementById("ch-board")
  var promoEl = document.getElementById("ch-promo")
  var mode = "medium", states, sans, moveLog, S, legalNow, selected, over, thinking = false, gen = 0, pendingPromo = null
  var tally = { w: 0, b: 0, d: 0 }

  function outcome() {
    if (!legalNow.length) return inCheck(S) ? { winner: other(S.turn), text: "Checkmate" } : { text: "Draw by stalemate" }
    if (S.half >= 100) return { text: "Draw by the 50-move rule" }
    if (insufficient(S.b)) return { text: "Draw — insufficient material" }
    var k = key(S), n = 0
    states.forEach(function (x) { if (key(x) === k) n++ })
    if (n >= 3) return { text: "Draw by threefold repetition" }
    return null
  }

  function statusText() {
    var pvp = mode === "pvp"
    if (over) {
      if (!over.winner) return over.text + "."
      if (pvp) return "Checkmate — " + (over.winner === "w" ? "White" : "Black") + " wins!"
      return over.winner === "w" ? "Checkmate — you win! 🎉" : "Checkmate — the computer wins."
    }
    var t = pvp ? (S.turn === "w" ? "White" : "Black") + " to move" : thinking ? "Computer is thinking…" : "Your move (White)"
    return (inCheck(S) ? "Check! " : "") + t
  }

  function material(c) {
    return S.b.reduce(function (sum, p) { return p && color(p) === c ? sum + VAL[p.toLowerCase()] : sum }, 0)
  }

  // Captured pieces grouped by type ("pawn ×3") so the row stays compact,
  // plus the material lead in pawns on the side that's ahead.
  function capturedHtml(byColor) {
    var start = { p: 8, n: 2, b: 2, r: 2, q: 1 }, victim = other(byColor), html = ""
    ;["q", "r", "b", "n", "p"].forEach(function (t) {
      var have = S.b.filter(function (p) { return p && p.toLowerCase() === t && color(p) === victim }).length
      var lost = Math.max(0, start[t] - have) // promotions can push "have" above the start count
      if (!lost) return
      html += '<span class="inline-flex items-center gap-0.5" title="' + lost + " " + NAME[t] + (lost > 1 ? "s" : "") + '">' +
        '<i class="fa-solid ' + ICON[t] + '"></i>' + (lost > 1 ? '<span class="font-mono text-[11px]">×' + lost + "</span>" : "") + "</span>"
    })
    var lead = Math.round((material(byColor) - material(victim)) / 100)
    if (lead > 0) html += '<span class="ml-auto text-xs font-semibold text-foreground">+' + lead + "</span>"
    return html || '<span class="text-xs">—</span>'
  }

  function render() {
    var targets = selected >= 0 ? legalNow.filter(function (m) { return m.f === selected }) : []
    var last = moveLog[moveLog.length - 1]
    var checkSq = inCheck(S) ? kingSq(S.b, S.turn) : -1
    var html = ""
    for (var i = 0; i < 64; i++) {
      var r = i >> 3, c = i & 7, light = (r + c) % 2 === 0, p = S.b[i]
      var target = targets.filter(function (m) { return m.t === i })[0]
      html += '<button type="button" data-sq="' + i + '" class="relative grid place-items-center outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-amber-400 ' + (light ? "bg-[#ece8f7]" : "bg-[#9286cc]") + '"' +
        ' aria-label="' + sqName(i) + (p ? ", " + (color(p) === "w" ? "white " : "black ") + NAME[p.toLowerCase()] : "") + '">'
      if (last && (last.f === i || last.t === i)) html += '<span class="pointer-events-none absolute inset-0 bg-amber-300/45"></span>'
      if (i === selected) html += '<span class="pointer-events-none absolute inset-0 bg-amber-300/75"></span>'
      if (i === checkSq) html += '<span class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(239,68,68,0.95)_0%,rgba(239,68,68,0.4)_55%,transparent_75%)]"></span>'
      if (c === 0) html += '<span class="pointer-events-none absolute top-0.5 left-1 text-[10px] font-semibold ' + (light ? "text-[#9286cc]" : "text-[#ece8f7]") + '">' + (8 - r) + "</span>"
      if (r === 7) html += '<span class="pointer-events-none absolute right-1 bottom-0 text-[10px] font-semibold ' + (light ? "text-[#9286cc]" : "text-[#ece8f7]") + '">' + FILES[c] + "</span>"
      if (p) html += '<i class="fa-solid ' + ICON[p.toLowerCase()] + " pointer-events-none relative text-[clamp(1.05rem,6vw,2.6rem)] " + (color(p) === "w" ? WHITE_PIECE : BLACK_PIECE) + '"></i>'
      if (target) html += p || target.ep
        ? '<span class="pointer-events-none absolute inset-[5%] rounded-full border-[0.3rem] border-[#1e1b2e]/30"></span>'
        : '<span class="pointer-events-none absolute size-[28%] rounded-full bg-[#1e1b2e]/30"></span>'
      html += "</button>"
    }
    boardEl.innerHTML = html

    document.getElementById("ch-status").textContent = statusText()
    var pvp = mode === "pvp"
    document.getElementById("ch-wl").textContent = pvp ? "White" : "You"
    document.getElementById("ch-bl").textContent = pvp ? "Black" : "CPU"
    document.getElementById("ch-w").textContent = tally.w
    document.getElementById("ch-bw").textContent = tally.b
    document.getElementById("ch-d").textContent = tally.d
    document.getElementById("ch-cap-w").innerHTML = '<span class="w-10 shrink-0 text-xs font-medium">White</span>' + capturedHtml("w")
    document.getElementById("ch-cap-b").innerHTML = '<span class="w-10 shrink-0 text-xs font-medium">Black</span>' + capturedHtml("b")

    var list = document.getElementById("ch-moves"), rows = ""
    for (var k = 0; k < sans.length; k += 2) {
      rows += '<li class="grid grid-cols-[2rem_1fr_1fr]"><span class="text-muted-foreground">' + (k / 2 + 1) + ".</span><span>" + sans[k] + "</span><span>" + (sans[k + 1] || "") + "</span></li>"
    }
    list.innerHTML = rows || '<li class="text-muted-foreground">No moves yet</li>'
    list.scrollTop = list.scrollHeight
    document.getElementById("ch-undo").disabled = thinking || !!over || sans.length === 0
  }

  function play(m) {
    sans.push(san(S, m, legalNow))
    moveLog.push(m)
    S = make(S, m)
    states.push(S)
    legalNow = legal(S)
    selected = -1
    over = outcome()
    if (over) {
      if (over.winner) tally[over.winner]++
      else tally.d++
    }
    render()
    if (!over && mode !== "pvp" && S.turn === "b") computerTurn()
  }

  function computerTurn() {
    thinking = true
    render()
    var token = ++gen
    // Let the "thinking" state paint before the search blocks the main thread.
    setTimeout(function () {
      if (token !== gen) return
      var m = bestMove(S, mode)
      thinking = false
      if (m) play(m)
    }, 60)
  }

  boardEl.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-sq]")
    if (!btn || over || thinking || pendingPromo) return
    if (mode !== "pvp" && S.turn !== "w") return
    var sq = Number(btn.getAttribute("data-sq")), p = S.b[sq]
    if (selected >= 0) {
      var ms = legalNow.filter(function (m) { return m.f === selected && m.t === sq })
      if (ms.length > 1) { pendingPromo = ms; promoEl.classList.remove("hidden"); return }
      if (ms.length === 1) return play(ms[0])
    }
    selected = p && color(p) === S.turn && sq !== selected ? sq : -1
    render()
  })

  promoEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-promo],[data-promo-cancel]")
    if (!b || !pendingPromo) return
    var choice = b.getAttribute("data-promo"), ms = pendingPromo
    pendingPromo = null
    promoEl.classList.add("hidden")
    if (choice) play(ms.filter(function (m) { return m.promo === choice })[0])
    else { selected = -1; render() }
  })

  function newGame() {
    gen++
    thinking = false
    pendingPromo = null
    promoEl.classList.add("hidden")
    S = initial()
    states = [S]; sans = []; moveLog = []; selected = -1; over = null
    legalNow = legal(S)
    render()
  }

  document.getElementById("ch-new").addEventListener("click", newGame)
  document.getElementById("ch-undo").addEventListener("click", function () {
    if (thinking || over) return
    // Against the computer, take back both its reply and your move.
    var n = mode === "pvp" ? 1 : S.turn === "w" ? 2 : 1
    n = Math.min(n, sans.length)
    for (var i = 0; i < n; i++) { states.pop(); sans.pop(); moveLog.pop() }
    S = states[states.length - 1]
    legalNow = legal(S)
    selected = -1
    render()
  })

  root.querySelectorAll("[data-mode]").forEach(function (b) {
    b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")) })
  })
  function setMode(m) {
    mode = m
    tally = { w: 0, b: 0, d: 0 }
    root.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === mode)) })
    newGame()
  }

  setMode("medium")
})()
