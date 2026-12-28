// Pastki panel: tanlov, suhbat, tahlil, orqaga, oldinga
import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";

const el = (tag, text, parent, css) => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (css) e.style.cssText = css;
  parent?.append(e);
  return e;
};
const sheetCss = "position:fixed;left:0;right:0;bottom:64px;z-index:8;max-height:60vh;overflow:auto;background:#fff;border-radius:16px 16px 0 0;padding:12px;box-shadow:0 -4px 20px rgba(0,0,0,.3);display:none";
const menu = el("div", "", document.body, sheetCss);
const chat = el("div", "", document.body, sheetCss);
const review = el("div", "", document.body, sheetCss);
const sheets = [menu, chat, review];
const toggle = sheet => {
  const show = sheet.style.display === "none";
  sheets.forEach(s => s.style.display = "none");
  if (show) sheet.style.display = "block";
};

// "Tanlov" menyusi
menu.style.background = "#262421";
menu.style.color = "#fff";
const entry = (text, parent, fn) => {
  const b = el("button", text, parent, "display:block;width:100%;border:0;background:none;color:#fff;text-align:left;font-size:18px;font-weight:600;padding:16px 8px");
  b.onclick = fn;
  return b;
};
const main = el("div", "", menu);
const tools = el("div", "", menu, "display:none");
const settings = el("div", "", menu, "display:none");
const info = el("div", "", menu, "font-size:14px;padding:4px 8px");
const page = part => {
  [main, tools, settings].forEach(p => p.style.display = p === part ? "block" : "none");
  info.textContent = "";
};
const close = () => { menu.style.display = "none"; page(main); };
const online = () => ws instanceof WebSocket;

const press = id => { close(); document.getElementById(id).click(); };
entry("Raqib qidirish", main, () => press("find"));
entry("Do‘stni taklif qilish", main, () => press("invite"));
entry("Yurishni qaytarish", main, () => {
  if (document.getElementById("undo").disabled) info.textContent = "Hozir qaytarib bo‘lmaydi.";
  else press("undo");
});
entry("Yangi o‘yin", main, () => { close(); document.getElementById("again").click(); });
entry("Match-revansh", main, () => {
  if (!online()) { close(); document.getElementById("again").click(); }
  else if (state.you && state.players === 2) { close(); ws.send(JSON.stringify({ restart: true })); }
  else info.textContent = "Revansh uchun raqib kerak.";
});
entry("O‘yinni boshqalarga ko‘rsatish", main, () => {
  if (!online()) { info.textContent = "Faqat onlayn o‘yinni ko‘rsatish mumkin."; return; }
  // ikki o‘yinchidan keyin kirganlar tomoshabin bo‘ladi
  if (state.players < 2) { info.textContent = "Avval raqib qo‘shilsin, aks holda havolani ochgan odam o‘yinchi bo‘lib qoladi."; return; }
  const link = tg?.initData ? `https://t.me/${BOT}?startapp=${room}` : location.origin + "/?room=" + room;
  const url = "https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent("♟ O‘yinimni tomosha qiling");
  close();
  tg?.initData ? tg.openTelegramLink(url) : window.open(url);
});
entry("Sozlamalar", main, () => page(settings));
entry("Bot va mashqlar", main, () => page(tools));

const option = (label, key) => {
  const b = entry("", settings, () => {
    try { localStorage[key] = localStorage[key] ? "" : "1"; } catch {}
    paint();
  });
  const paint = () => {
    let off;
    try { off = localStorage[key]; } catch {}
    b.textContent = label + ": " + (off ? "o‘chiq" : "yoniq");
  };
  paint();
};
option("Ovoz", "mute");
option("Tebranish", "novib");
entry("Doska: 2D / 3D", settings, () => {
  [...document.querySelectorAll("button")].find(b => b.textContent === "2D" || b.textContent === "3D")?.click();
});
entry("‹ Ortga", settings, () => page(main));

// kam ishlatiladigan tugmalar
for (const box of [...document.body.children])
  if (box.tagName === "DIV" && !sheets.includes(box) && /Maslahat|Oson/.test(box.textContent) && !box.querySelector("#board,canvas")) tools.append(box);
for (const b of tools.querySelectorAll("button")) {
  if (b.textContent.includes("Tarix")) b.remove();
  else b.addEventListener("click", close);
}
entry("‹ Ortga", tools, () => page(main));

// yurishlar tarixi: view === null bo‘lsa, hozirgi holat
let hist = [], view = null;
const place = fen => fen.split(" ")[0];
const base = window.draw;
window.draw = () => {
  const live = state;
  const found = hist.indexOf(live.fen); // aynan shu FEN: yurish qaytarilgan
  if (place(live.fen) !== place(hist.at(-1) || "")) {
    view = null;
    if (found >= 0) hist.length = found + 1;
    else {
      if (live.fen.startsWith("rnbqkbnr/pppppppp/8/8/8/8/")) hist = [];
      hist.push(live.fen);
    }
  }
  if (view !== null) state = { ...live, fen: hist[view], mate: false, draw: false, check: false };
  base();
  state = live;
  if (view !== null) document.getElementById("status").textContent = `Ko‘rish: ${view} / ${hist.length - 1}`;
};
const step = d => {
  const last = hist.length - 1;
  const i = Math.min(Math.max((view ?? last) + d, 0), last);
  view = i === last ? null : i;
  selected = null;
  window.draw();
};
// eski holatda yurib bo‘lmaydi: doska bosilsa, hozirgiga qaytadi
document.getElementById("board").addEventListener("click", e => {
  if (view === null) return;
  e.stopPropagation();
  view = null;
  window.draw();
}, true);

// suhbat
const log = el("div", "", chat, "max-height:35vh;overflow:auto;text-align:left");
const row = el("div", "", chat, "display:flex;gap:6px;margin-top:8px");
const input = el("input", "", row, "flex:1;min-width:0;font-size:16px;padding:8px");
input.maxLength = 200;
input.placeholder = "Xabar yozing";
const send = el("button", "➤", row, "font-size:18px;padding:8px 16px");
send.onclick = () => {
  const text = input.value.trim();
  if (!text) return;
  if (!(ws instanceof WebSocket) || ws.readyState !== 1 || state.players < 2) {
    el("div", "Suhbat faqat raqib bilan onlayn o‘yinda ishlaydi.", log);
    return;
  }
  ws.send(JSON.stringify({ chat: text }));
  input.value = "";
};
input.onkeydown = e => { if (e.key === "Enter") send.onclick(); };

// tahlil
const value = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const evaluate = g => g.board().flat().reduce((s, p) => p ? s + (p.color === g.turn() ? 1 : -1) * value[p.type] : s, 0);
function search(g, depth, a, b) {
  if (g.isCheckmate()) return -100000 - depth;
  if (g.isDraw()) return 0;
  let moves = g.moves({ verbose: true });
  // chuqurlik tugagach faqat urishlar davom ettiriladi
  if (depth <= 0) {
    a = Math.max(a, evaluate(g));
    if (a >= b || depth < -3) return a;
    moves = moves.filter(m => m.captured);
  }
  moves.sort((x, y) => (value[y.captured] || 0) - (value[x.captured] || 0));
  for (const m of moves) {
    g.move(m.san);
    a = Math.max(a, -search(g, depth - 1, -b, -a));
    g.undo();
    if (a >= b) break;
  }
  return a;
}
const kinds = [[10, "★ Eng yaxshi"], [50, "✓ Yaxshi"], [120, "?! Noaniq"], [300, "? Xato"], [Infinity, "?? Qo‘pol xato"]];
let running = false;
async function analyse() {
  if (running) return;
  review.textContent = "";
  if (hist.length < 2) return el("div", "Tahlil uchun avval bir necha yurish qiling.", review);
  if (ws instanceof WebSocket && state.players === 2 && !state.mate && !state.draw && !state.clock?.flag)
    return el("div", "Onlayn o‘yin tugagach tahlil qilish mumkin.", review);
  running = true;
  const positions = [...hist];
  const stats = { w: { n: 0, sum: 0, count: [0, 0, 0, 0, 0] }, b: { n: 0, sum: 0, count: [0, 0, 0, 0, 0] } };
  const note = el("div", "", review);
  for (let i = 0; i + 1 < positions.length; i++) {
    note.textContent = `Tahlil: ${i + 1} / ${positions.length - 1}`;
    await new Promise(r => setTimeout(r, 20));
    const g = new Chess(positions[i]);
    const moves = g.moves({ verbose: true });
    const played = moves.find(m => place(m.after) === place(positions[i + 1]));
    if (!played) continue;
    const score = m => { g.move(m.san); const s = -search(g, 1, -Infinity, Infinity); g.undo(); return s; };
    const mine = score(played);
    const best = Math.max(...moves.map(score));
    const loss = Math.min(best - mine, 1000);
    const s = stats[g.turn()];
    s.n++;
    s.sum += 100 * Math.exp(-loss / 200);
    s.count[kinds.findIndex(k => loss <= k[0])]++;
  }
  running = false;
  const table = el("table", "", review, "width:100%;border-collapse:collapse");
  review.firstChild.remove();
  const line = (...cells) => { const tr = el("tr", "", table); cells.forEach(c => el("td", c, tr, "padding:4px")); };
  const accuracy = s => s.n ? (s.sum / s.n).toFixed(1) : "—";
  line("", "Oqlar", "Qoralar");
  line("Aniqlik", accuracy(stats.w), accuracy(stats.b));
  kinds.forEach((k, i) => line(k[1], stats.w.count[i], stats.b.count[i]));
  el("div", "Sodda tahlil: faqat bir necha yurish oldinga hisoblaydi.", review, "font-size:12px;margin-top:6px");
}

// panel
const nav = el("div", "", document.body, "position:fixed;left:0;right:0;bottom:0;z-index:8;display:flex;background:#222;padding-bottom:env(safe-area-inset-bottom,0px)");
const item = (icon, label, fn) => {
  const b = el("button", "", nav, "flex:1;height:64px;border:0;background:none;color:#fff;font-size:12px;padding:0");
  el("div", icon, b, "font-size:22px");
  const name = el("div", label, b);
  b.onclick = fn;
  return name;
};
item("☰", "Tanlov", () => { page(main); toggle(menu); });
const chatName = item("💬", "Suhbat", () => { toggle(chat); chatName.textContent = "Suhbat"; });
item("⭐", "Tahlil", () => { toggle(review); if (review.style.display === "block") analyse(); });
item("‹", "Orqaga", () => step(-1));
item("›", "Oldinga", () => step(1));
document.body.style.paddingBottom = "80px";
addEventListener("chat", e => {
  const { from, text } = e.detail;
  el("div", (from === state.you ? "Siz: " : "Raqib: ") + text, log, "padding:3px 0;overflow-wrap:anywhere");
  log.scrollTop = log.scrollHeight;
  if (from !== state.you && chat.style.display === "none") chatName.textContent = "Yangi xabar ●";
});
// sahifada faqat hozir kerak bo‘lgan tugmalar qoladi
const tidy = () => {
  const get = id => document.getElementById(id);
  const see = (b, on) => { if (b) b.style.display = on ? "" : "none"; };
  see(get("invite"), false);
  see(get("again"), false);
  const dim = [...document.querySelectorAll("button.act")].find(b => b.textContent === "2D" || b.textContent === "3D");
  see(dim, false);
  see(dim?.nextElementSibling, false);
  see(get("find"), get("find").textContent.startsWith("Qidir"));
  see(get("undo"), get("undo").textContent.includes("Rozi"));
  const over = state && (state.mate || state.draw || state.clock?.flag);
  see(get("rematch"), over || get("rematch").textContent.includes("Rozi"));
};
new MutationObserver(tidy).observe(document.body, { childList: true, subtree: true });
tidy();
if (state) window.draw();
{
  const q = new URLSearchParams(location.search);
  const named = text => [...document.querySelectorAll("button")].find(b => b.textContent.includes(text));
  if (q.has("quick")) document.getElementById("find").click();
  if (q.has("invite")) document.getElementById("invite").click();
  if (q.has("ai")) named(q.get("ai"))?.click();
  if (q.has("puzzle")) named("🧩 Masala")?.click();
  // sahifa yangilansa, amal takrorlanmaydi
  for (const key of ["invite", "ai", "puzzle", "quick"]) q.delete(key);
  history.replaceState(null, "", "?" + q + location.hash);
}
