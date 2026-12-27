// Maslahat, o‘yin tarixi, mavzular, kunlik masala, chaqiriq
import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.0.0/+esm";

const css = document.createElement("style");
css.textContent = `
#modal{position:fixed;inset:0;z-index:9;display:none;overflow:auto;background:#1d2b27;padding:16px}
.mini{display:grid;grid-template-columns:repeat(8,1fr);width:min(100%,360px);margin:12px auto}
.mini button{aspect-ratio:1;min-width:0;border:0;padding:0;font-size:min(8vw,32px);line-height:1}
body[data-theme="wood"] #board .sq{background-color:#f0d9b5}
body[data-theme="wood"] #board .dark{background-color:#b58863}
body[data-theme="blue"] #board .sq{background-color:#dee3e6}
body[data-theme="blue"] #board .dark{background-color:#6d8ba6}
#board .sq.sel{background-color:#e3b23c}`;
document.head.append(css);

const make = (tag, text, parent, cls) => {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  parent?.append(el);
  return el;
};
const modal = make("div", "", document.body);
modal.id = "modal";
const bar = make("div", "", document.body);
const note = make("div", "", document.body);
const button = (text, fn, parent = bar) => { make("button", text, parent, "act").onclick = fn; };

const glyph = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟\uFE0E" };
function mini(chess, parent, onClick, picked) {
  const grid = make("div", "", parent, "mini");
  chess.board().flat().forEach((p, i) => {
    const name = "abcdefgh"[i % 8] + (8 - Math.floor(i / 8));
    const cell = make("button", p ? glyph[p.type] : "", grid);
    const dark = (i + Math.floor(i / 8)) % 2;
    cell.style.background = name === picked ? "#e3b23c" : dark ? "#6f8f80" : "#e9e7e1";
    cell.style.color = p?.color === "w" ? "#fff" : "#111";
    if (p?.color === "w") cell.style.textShadow = "0 0 3px #000,0 0 2px #000";
    cell.onclick = () => onClick?.(name, p);
  });
}
function open(title) {
  modal.textContent = "";
  modal.style.display = "block";
  make("h3", title, modal);
  button("Yopish", () => { modal.style.display = "none"; }, modal);
}

// Maslahat: 2 yurishlik oddiy hisob
const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function score(chess, depth) {
  if (chess.isCheckmate()) return -1000 - depth;
  if (chess.isDraw()) return 0;
  if (!depth)
    return chess.board().flat().reduce((s, p) => p ? s + (p.color === chess.turn() ? 1 : -1) * value[p.type] : s, 0);
  let best = -Infinity;
  for (const m of chess.moves()) {
    chess.move(m);
    best = Math.max(best, -score(chess, depth - 1));
    chess.undo();
  }
  return best;
}
button("💡 Maslahat", () => {
  if (!state || state.turn !== state.you) { note.textContent = "Navbatingizni kuting"; return; }
  const chess = new Chess(state.fen);
  let best = -Infinity, move;
  for (const m of chess.moves({ verbose: true })) {
    chess.move(m);
    const s = -score(chess, 1) + Math.random() * 0.1;
    chess.undo();
    if (s > best) { best = s; move = m; }
  }
  if (!move) return;
  selected = move.from;
  window.draw();
  note.textContent = `Maslahat: ${move.from} → ${move.to}`;
});

// Tarix: sahifa ochilgandan beri ko‘rilgan holatlar
let history = [];
const baseDraw = window.draw;
window.draw = () => {
  baseDraw();
  const last = history.at(-1);
  if (last?.split(" ")[0] !== state.fen.split(" ")[0]) {
    if (state.fen.startsWith("rnbqkbnr/pppppppp/8/8/8/8/")) history = [];
    history.push(state.fen);
    note.textContent = "";
  }
};
if (state) window.draw();
button("📜 Tarix", () => {
  let i = history.length - 1;
  const show = () => {
    open(`Yurish ${i} / ${history.length - 1}`);
    if (history[i]) mini(new Chess(history[i]), modal);
    button("◀", () => { i = Math.max(i - 1, 0); show(); }, modal);
    button("▶", () => { i = Math.min(i + 1, history.length - 1); show(); }, modal);
  };
  show();
});

// Mavzular (2D doska)
const themes = ["green", "wood", "blue"];
try { document.body.dataset.theme = localStorage.theme || "green"; } catch {}
button("🎨 Mavzu", () => {
  const next = themes[(themes.indexOf(document.body.dataset.theme || "green") + 1) % themes.length];
  document.body.dataset.theme = next;
  try { localStorage.theme = next; } catch {}
});

// Kunlik masala: 1 yurishda mot
const puzzles = [
  "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1",
  "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
  "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
  "6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1"
];
button("🧩 Masala", () => {
  const fen = puzzles[Math.floor(Date.now() / 86400000) % puzzles.length];
  const chess = new Chess(fen);
  let from, message = `${chess.turn() === "w" ? "Oqlar" : "Qoralar"} 1 yurishda mot qilsin`;
  const show = () => {
    open(message);
    mini(chess, modal, (name, piece) => {
      if (chess.isCheckmate()) return;
      if (piece?.color === chess.turn()) from = name;
      else if (from) {
        try {
          chess.move({ from, to: name, promotion: "q" });
          if (chess.isCheckmate()) message = "Barakalla! Mot 🎉";
          else { chess.undo(); message = "Bu mot emas, yana urinib ko‘ring"; }
        } catch { message = "Bunday yurish mumkin emas"; }
        from = null;
      }
      show();
    }, from);
  };
  show();
});

button("📣 Chaqiriq", () => {
  const link = `https://t.me/${BOT}?startapp=${room}`;
  const url = "https://t.me/share/url?url=" + encodeURIComponent(link) +
    "&text=" + encodeURIComponent("♟ Meni shaxmatda yuta olasizmi?");
  tg?.initData ? tg.openTelegramLink(url) : window.open(url);
});
