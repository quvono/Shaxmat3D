import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";

const val = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
let game, depth, timer, me = "w";
board.style.boxSizing = "border-box";

function score(g) {
  let s = 0;
  g.board().forEach((row, y) => row.forEach((p, x) => {
    if (!p) return;
    const center = p.type === "k" ? 0 : 14 - 2 * (Math.abs(3.5 - x) + Math.abs(3.5 - y));
    s += (p.color === g.turn() ? 1 : -1) * (val[p.type] + center);
  }));
  return s;
}

function search(g, d, a, b) {
  if (g.isCheckmate()) return -100000 - d;
  if (g.isDraw()) return 0;
  if (!d) return score(g);
  const moves = g.moves({ verbose: true }).sort((x, y) => (val[y.captured] || 0) - (val[x.captured] || 0));
  for (const m of moves) {
    g.move(m);
    a = Math.max(a, -search(g, d - 1, -b, -a));
    g.undo();
    if (a >= b) break;
  }
  return a;
}

function show() {
  state = { fen: game.fen(), turn: game.turn(), you: me, players: 2, canUndo: game.history().length > (me === "w" ? 0 : 1),
    check: game.inCheck(), mate: game.isCheckmate(), draw: game.isDraw() };
  selected = null;
  draw();
}

// Grossmeyster: Stockfish dvigateli (depth === 4)
const ENGINE = "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js";
let engine, waiting = 0, asked = null, guard;

// dvigatel yuklanmasa, oddiy "Qiyin" bot davom ettiradi
function fallback() {
  clearTimeout(guard);
  engine?.terminate();
  engine = null; waiting = 0; asked = null;
  if (depth !== 4) return;
  depth = 3;
  reply();
  statusEl.textContent = "Grossmeyster yuklanmadi, «Qiyin» bot o‘ynayapti";
}

function ask() {
  try {
    if (!engine) {
      // boshqa saytdagi skript worker ichida importScripts bilan ochiladi
      engine = new Worker(URL.createObjectURL(new Blob([`importScripts("${ENGINE}")`], { type: "text/javascript" })));
      engine.onerror = fallback;
      engine.onmessage = e => {
        const found = /^bestmove (\w{2})(\w{2})(\w)?/.exec(e.data);
        // bekor qilingan hisoblarning javobi tashlab yuboriladi
        if (!found || --waiting > 0) return;
        clearTimeout(guard);
        if (depth !== 4 || asked !== game.fen()) return;
        game.move({ from: found[1], to: found[2], promotion: found[3] });
        show();
      };
      engine.postMessage("uci");
    }
    asked = game.fen();
    waiting++;
    const moves = game.history({ verbose: true }).map(m => m.from + m.to + (m.promotion || "")).join(" ");
    engine.postMessage("position startpos" + (moves ? " moves " + moves : ""));
    engine.postMessage("go movetime 1500");
    clearTimeout(guard);
    guard = setTimeout(fallback, 20000);
  } catch { fallback(); }
}

// yangi o‘yin yoki qaytarishda eski hisobni to‘xtatadi
function cancel() {
  clearTimeout(timer);
  clearTimeout(guard);
  asked = null;
  if (waiting) engine?.postMessage("stop");
}

function reply() {
  // urish animatsiyasi tugashini kutamiz
  const wait = (window.battleUntil || 0) - performance.now();
  if (wait > 0) { timer = setTimeout(reply, wait + 200); return; }
  if (depth === 4) return ask();
  let best, top = -Infinity;
  for (const m of game.moves({ verbose: true })) {
    game.move(m);
    const s = -search(game, depth - 1, -Infinity, Infinity) + Math.random() * 8;
    game.undo();
    if (s > top) { top = s; best = m; }
  }
  if (best) game.move(best);
  show();
}

function start(level) {
  cancel();
  if (ws instanceof WebSocket) { ws.onclose = ws.onmessage = null; ws.close(); }
  game = new Chess();
  depth = level;
  // har yangi o‘yinda rang almashadi
  try { me = localStorage.botColor === "w" ? "b" : "w"; localStorage.botColor = me; }
  catch { me = me === "w" ? "b" : "w"; }
  document.getElementById("again").onclick = () => start(depth);
  ws = { send(text) {
    const { from, to, promotion = "q", undo } = JSON.parse(text);
    if (undo) {
      cancel();
      // o‘zingizning oxirgi yurishingizgacha qaytadi
      do game.undo(); while (game.turn() !== me);
      return show();
    }
    try { game.move({ from, to, promotion }); } catch { return; }
    setTimeout(show);
    if (!game.isGameOver()) timer = setTimeout(reply, 300);
  } };
  show();
  if (me === "b") timer = setTimeout(reply, 500);
}

const bar = document.createElement("div");
bar.append("Bot bilan o‘ynash: ");
["Oson", "O‘rta", "Qiyin", "🧠 Grossmeyster"].forEach((name, i) => {
  const btn = document.createElement("button");
  btn.className = "act";
  btn.textContent = name;
  btn.onclick = () => start(i + 1);
  bar.append(btn);
});
document.body.append(bar);
