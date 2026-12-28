// Shashka uchun pastki panel: tanlov, suhbat, tahlil, orqaga, oldinga
import { moves, apply, search } from "./draughts.js";

const sh = window.sh, tg = window.Telegram?.WebApp;
const get = id => document.getElementById(id);
const el = (tag, text, parent, css) => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (css) e.style.cssText = css;
  parent?.append(e);
  return e;
};
const css = "position:fixed;left:0;right:0;bottom:64px;z-index:8;max-height:60vh;overflow:auto;background:#262421;color:#fff;border-radius:16px 16px 0 0;padding:12px;display:none";
const menu = el("div", "", document.body, css), chat = el("div", "", document.body, css), review = el("div", "", document.body, css);
const toggle = sheet => {
  const show = sheet.style.display === "none";
  [menu, chat, review].forEach(s => s.style.display = "none");
  if (show) sheet.style.display = "block";
};

// tanlov
const list = el("div", "", menu), info = el("div", "", menu, "font-size:14px;padding:4px 8px");
const entry = (text, fn) => {
  const b = el("button", text, list, "display:block;width:100%;border:0;background:none;color:#fff;text-align:left;font-size:17px;font-weight:600;padding:11px 8px");
  b.onclick = () => fn(b);
  return b;
};
const press = id => { menu.style.display = "none"; get(id).click(); };
entry("Raqib qidirish", () => press("find"));
entry("Do‘stni taklif qilish", () => press("friend"));
entry("Bot bilan yangi o‘yin", () => press("bot"));
entry("Ikki kishi", () => press("two"));
entry("Yurishni qaytarish", () => {
  if (get("undo").disabled) info.textContent = "Hozir qaytarib bo‘lmaydi.";
  else press("undo");
});
entry("Match-revansh", () => {
  const s = sh.info;
  if (!s.online) return press(s.bot ? "bot" : "two");
  if (s.you && s.players === 2 && sh.send({ restart: true })) menu.style.display = "none";
  else info.textContent = "Revansh uchun raqib kerak.";
});
entry("O‘yinni boshqalarga ko‘rsatish", () => {
  const s = sh.info;
  if (!s.online || s.players < 2) { info.textContent = "Avval onlayn o‘yinda raqib qo‘shilsin."; return; }
  const url = "https://t.me/share/url?url=" + encodeURIComponent(s.link) + "&text=" + encodeURIComponent("O‘yinimni tomosha qiling");
  tg?.initData ? tg.openTelegramLink(url) : window.open(url);
});
const vibration = b => {
  let off;
  try { off = localStorage.novib; } catch {}
  b.textContent = "Tebranish: " + (off ? "o‘chiq" : "yoniq");
};
vibration(entry("", b => {
  try { localStorage.novib = localStorage.novib ? "" : "1"; } catch {}
  vibration(b);
}));
entry("🏠 Bosh sahifa", () => press("home"));

// suhbat
const log = el("div", "", chat, "max-height:35vh;overflow:auto;text-align:left");
const row = el("div", "", chat, "display:flex;gap:6px;margin-top:8px");
const input = el("input", "", row, "flex:1;min-width:0;font-size:16px;padding:8px");
input.maxLength = 200;
input.placeholder = "Xabar yozing";
const send = el("button", "➤", row, "font-size:18px;padding:8px 16px");
send.onclick = () => {
  const text = input.value.trim(), s = sh.info;
  if (!text) return;
  if (s.online && s.you && s.players === 2 && sh.send({ chat: text })) input.value = "";
  else el("div", "Suhbat faqat raqib bilan onlayn o‘yinda ishlaydi.", log);
};
input.onkeydown = e => { if (e.key === "Enter") send.onclick(); };

// tahlil
const kinds = [[0.2, "★ Eng yaxshi"], [1, "?! Noaniq"], [2, "? Xato"], [Infinity, "?? Qo‘pol xato"]];
let busy = false;
async function analyse() {
  if (busy) return;
  const { hist, online, players, over } = sh.info;
  review.textContent = "";
  if (hist.length < 2) return el("div", "Tahlil uchun avval bir necha yurish qiling.", review);
  if (online && players === 2 && !over) return el("div", "Onlayn o‘yin tugagach tahlil qilish mumkin.", review);
  busy = true;
  const positions = [...hist], note = el("div", "", review);
  const stats = [1, -1].map(color => ({ color, n: 0, sum: 0, count: kinds.map(() => 0) }));
  for (let i = 0; i + 1 < positions.length; i++) {
    note.textContent = `Tahlil: ${i + 1} / ${positions.length - 1}`;
    await new Promise(r => setTimeout(r, 20));
    const { board, turn } = positions[i];
    const all = moves(board, turn);
    const score = m => -search(apply(board, m), -turn, 3, -Infinity, Infinity);
    const played = all.find(m => String(apply(board, m)) === String(positions[i + 1].board));
    if (!played) continue;
    const loss = Math.min(Math.max(...all.map(score)) - score(played), 10);
    const s = stats[turn === 1 ? 0 : 1];
    s.n++;
    s.sum += 100 * Math.exp(-loss / 2);
    s.count[kinds.findIndex(k => loss <= k[0])]++;
  }
  busy = false;
  note.remove();
  const table = el("table", "", review, "width:100%");
  const line = (...cells) => { const tr = el("tr", "", table); cells.forEach(c => el("td", c, tr, "padding:4px")); };
  line("", "Oqlar", "Qoralar");
  line("Aniqlik", ...stats.map(s => s.n ? (s.sum / s.n).toFixed(1) : "—"));
  kinds.forEach((k, i) => line(k[1], ...stats.map(s => s.count[i])));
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
item("☰", "Tanlov", () => { info.textContent = ""; toggle(menu); });
const chatName = item("💬", "Suhbat", () => { toggle(chat); chatName.textContent = "Suhbat"; });
item("⭐", "Tahlil", () => { toggle(review); if (review.style.display === "block") analyse(); });
item("‹", "Orqaga", () => sh.step(-1));
item("›", "Oldinga", () => sh.step(1));
document.body.style.paddingBottom = "80px";
addEventListener("chat", e => {
  const mine = e.detail.from === (sh.info.you === 1 ? "w" : "b");
  el("div", (mine ? "Siz: " : "Raqib: ") + e.detail.text, log, "padding:3px 0;overflow-wrap:anywhere");
  log.scrollTop = log.scrollHeight;
  if (!mine && chat.style.display === "none") chatName.textContent = "Yangi xabar ●";
});

// sahifada faqat hozir kerak bo‘lgan tugmalar qoladi
window.shTidy = () => {
  const see = (id, on) => { get(id).style.display = on ? "" : "none"; };
  ["bot", "two", "friend", "home"].forEach(id => see(id, false));
  see("find", get("find").textContent.startsWith("Qidir"));
  see("undo", get("undo").textContent.includes("Rozi"));
  see("rematch", sh.info.over || get("rematch").textContent.includes("Rozi"));
};
new MutationObserver(window.shTidy).observe(get("find"), { childList: true });
window.shTidy();
const q = new URLSearchParams(location.search);
if (q.has("quick")) get("find").click();
if (q.has("invite")) get("friend").click();
for (const key of ["invite", "quick"]) q.delete(key);
history.replaceState(null, "", "?" + q + location.hash);
