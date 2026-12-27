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
  state = { fen: game.fen(), turn: game.turn(), you: me, players: 2,
    check: game.inCheck(), mate: game.isCheckmate(), draw: game.isDraw() };
  selected = null;
  draw();
}

function reply() {
  // urish animatsiyasi tugashini kutamiz
  const wait = (window.battleUntil || 0) - performance.now();
  if (wait > 0) { timer = setTimeout(reply, wait + 200); return; }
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
  clearTimeout(timer);
  if (ws instanceof WebSocket) { ws.onclose = ws.onmessage = null; ws.close(); }
  game = new Chess();
  depth = level;
  // har yangi o‘yinda rang almashadi
  try { me = localStorage.botColor === "w" ? "b" : "w"; localStorage.botColor = me; }
  catch { me = me === "w" ? "b" : "w"; }
  ws = { send(text) {
    const { from, to, promotion = "q" } = JSON.parse(text);
    try { game.move({ from, to, promotion }); } catch { return; }
    setTimeout(show);
    if (!game.isGameOver()) timer = setTimeout(reply, 300);
  } };
  show();
  if (me === "b") timer = setTimeout(reply, 500);
}

const bar = document.createElement("div");
bar.append("Bot bilan o‘ynash: ");
["Oson", "O‘rta", "Qiyin"].forEach((name, i) => {
  const btn = document.createElement("button");
  btn.className = "act";
  btn.textContent = name;
  btn.onclick = () => start(i + 1);
  bar.append(btn);
});
document.body.append(bar);
