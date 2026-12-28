// Mumkin yurishlar, oxirgi yurish, urilgan donalar, ovoz va tebranish
import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.0.0/+esm";

const flat = document.getElementById("board");
const css = document.createElement("style");
css.textContent = `
.sq.last{box-shadow:inset 0 0 0 100px rgba(227,178,60,.45)}
.sq.hint{background-image:radial-gradient(circle,rgba(0,0,0,.4) 20%,transparent 23%)}
.sq.hit{background-image:radial-gradient(circle,transparent 56%,rgba(190,40,30,.75) 59%)}
.taken{min-height:24px;font-size:20px;letter-spacing:1px;color:#111;text-shadow:0 0 2px #fff,0 0 2px #fff}
.taken.white{color:#fff;text-shadow:0 0 2px #000}`;
document.head.append(css);

const top = document.createElement("div"), bottom = document.createElement("div");
statusEl.after(top);
flat.after(bottom);

// ovoz (birinchi bosishdan keyin ishlaydi)
let audio;
addEventListener("pointerdown", () => {
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
});
function beep(freq, ms, delay = 0) {
  try { if (localStorage.mute) return; } catch {}
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + delay;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.2, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + ms / 1000);
}
function signal(captured) {
  let haptic = tg?.HapticFeedback;
  try { if (localStorage.novib) haptic = null; } catch {}
  if (state.mate) { beep(520, 200); beep(390, 200, 0.2); beep(260, 400, 0.4); haptic?.notificationOccurred("error"); }
  else if (state.check) { beep(880, 120); beep(880, 120, 0.16); haptic?.notificationOccurred("warning"); }
  else if (captured) { beep(220, 160); haptic?.impactOccurred("heavy"); }
  else { beep(440, 80); haptic?.impactOccurred("light"); }
}

const squares = fen => {
  const cells = fen.split(" ")[0].replaceAll("/", "").replace(/\d/g, n => ".".repeat(n));
  const out = {};
  [...cells].forEach((p, i) => { if (p !== ".") out["abcdefgh"[i % 8] + (8 - Math.floor(i / 8))] = p; });
  return out;
};
const isWhite = p => p === p.toUpperCase();

let prev = null, last = [];
function track(now) {
  if (!prev) { prev = now; return; }
  const emptied = Object.keys(prev).filter(s => !now[s]);
  const filled = Object.keys(now).filter(s => now[s] !== prev[s]);
  if (!emptied.length && !filled.length) return;
  const captured = Object.keys(now).length < Object.keys(prev).length;
  // ko‘p katak o‘zgarsa, bu yangi o‘yin
  if (state.fen.startsWith("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/") || emptied.length > 2 || filled.length > 2 || !filled.length) last = [];
  else {
    const to = filled.find(s => now[s].toLowerCase() === "k") || filled[0];
    const from = emptied.find(s => prev[s] === now[to]) ||
      emptied.find(s => isWhite(prev[s]) === isWhite(now[to]));
    last = from ? [from, to] : [];
    if (from) signal(captured);
  }
  prev = now;
}

const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const icon = { p: "♟\uFE0E", n: "♞", b: "♝", r: "♜", q: "♛" };
function showTaken(now) {
  const list = white => Object.entries(start).map(([t, n]) => {
    const left = Object.values(now).filter(p => p === (white ? t.toUpperCase() : t)).length;
    return icon[t].repeat(Math.max(n - left, 0));
  }).join("");
  const mineWhite = state.you !== "b";
  // tepada raqib urgan donalar, pastda siz urganlar
  top.textContent = list(mineWhite);
  top.className = "taken" + (mineWhite ? " white" : "");
  bottom.textContent = list(!mineWhite);
  bottom.className = "taken" + (mineWhite ? "" : " white");
}

const baseDraw = window.draw;
window.draw = () => {
  baseDraw();
  const now = squares(state.fen);
  track(now);
  showTaken(now);
  let moves = [];
  if (selected) {
    try { moves = new Chess(state.fen).moves({ square: selected, verbose: true }); } catch {}
  }
  window.hints = { last, moves: moves.map(m => ({ to: m.to, hit: !!m.captured })) };
  for (const el of flat.children) {
    const name = el.getAttribute("aria-label");
    if (last.includes(name)) el.classList.add("last");
    const move = window.hints.moves.find(m => m.to === name);
    if (move) el.classList.add(move.hit ? "hit" : "hint");
  }
};
if (state) window.draw();
