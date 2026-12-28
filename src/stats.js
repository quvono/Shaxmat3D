// Telegram foydalanuvchisini tekshirish va statistika
const bytes = text => new TextEncoder().encode(text);
async function hmac(key, text) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(text)));
}

// initData haqiqiy bo‘lsa, Telegram foydalanuvchi id’sini qaytaradi
export async function verify(initData, token) {
  if (!initData || !token || initData.length > 4096) return null;
  const data = new URLSearchParams(initData);
  const hash = data.get("hash");
  data.delete("hash");
  const text = [...data].map(([k, v]) => k + "=" + v).sort().join("\n");
  const sign = await hmac(await hmac(bytes("WebAppData"), token), text);
  if ([...sign].map(b => b.toString(16).padStart(2, "0")).join("") !== hash) return null;
  if (Date.now() / 1000 - Number(data.get("auth_date")) > 86400) return null;
  try { return String(JSON.parse(data.get("user")).id); } catch { return null; }
}

// ism faqat tasdiqlangan initData’dan olinadi
export function nameOf(initData) {
  const user = JSON.parse(new URLSearchParams(initData).get("user"));
  return ([user.first_name, user.last_name].filter(Boolean).join(" ") || "O‘yinchi").slice(0, 64);
}
export const setName = (env, uid, name) =>
  profile(env, uid).fetch("https://do/internal/name?name=" + encodeURIComponent(name));
export const getLeaders = async env => (await profile(env, "top").fetch("https://do/internal/top")).json();

export const empty = () => ({ elo: 1200, win: 0, draw: 0, loss: 0 });
const profile = (env, uid) => env.ROOM.get(env.ROOM.idFromName("stats:" + uid));
export const getStats = async (env, uid) =>
  (await profile(env, uid).fetch("https://do/internal/get")).json();

// score: oqlar uchun 1 (yutdi), 0.5 (durang), 0 (yutqazdi)
export async function record(env, game, white, black, score) {
  const [a, b] = await Promise.all([getStats(env, white), getStats(env, black)]);
  const add = (uid, mine, theirs, result) =>
    profile(env, uid).fetch(`https://do/internal/add?game=${game}&score=${result}&delta=${Math.round(32 * (result - 1 / (1 + 10 ** ((theirs - mine) / 400))))}`);
  const updated = await Promise.all([
    add(white, a[game].elo, b[game].elo, score),
    add(black, b[game].elo, a[game].elo, 1 - score)
  ]);
  // reyting jadvalini yangilaymiz
  for (const [i, res] of updated.entries()) {
    const stats = await res.json();
    await profile(env, "top").fetch("https://do/internal/rank?" + new URLSearchParams(
      { uid: [white, black][i], game, name: stats.name || "O‘yinchi", elo: stats[game].elo }));
  }
}

// foydalanuvchi obyektining ichki so‘rovlari (tashqaridan yetib bo‘lmaydi)
export async function internal(storage, url) {
  if (url.pathname === "/internal/top" || url.pathname === "/internal/rank") {
    const top = (await storage.get("top")) || { chess: [], sh: [] };
    if (url.pathname === "/internal/rank") {
      const { uid, game, name, elo } = Object.fromEntries(url.searchParams);
      // eng kuchli 100 kishi saqlanadi
      top[game] = [...top[game].filter(p => p.uid !== uid), { uid, name, elo: Number(elo) }]
        .sort((x, y) => y.elo - x.elo).slice(0, 100);
      await storage.put("top", top);
    }
    const open = list => list.slice(0, 20).map(({ name, elo }) => ({ name, elo }));
    return Response.json({ chess: open(top.chess), sh: open(top.sh) });
  }
  const stats = (await storage.get("stats")) || { chess: empty(), sh: empty() };
  if (url.pathname === "/internal/name") {
    stats.name = url.searchParams.get("name");
    await storage.put("stats", stats);
  }
  if (url.pathname === "/internal/add") {
    const s = stats[url.searchParams.get("game")];
    const score = Number(url.searchParams.get("score"));
    s.elo = Math.max(100, s.elo + Number(url.searchParams.get("delta")));
    s[score === 1 ? "win" : score === 0 ? "loss" : "draw"]++;
    await storage.put("stats", stats);
  }
  return Response.json(stats);
}
