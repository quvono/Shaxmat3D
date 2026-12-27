// Rus shashkasi qoidalari (brauzer va server uchun umumiy)
const dirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const crown = (p, r) => p === 1 && r === 0 ? 2 : p === -1 && r === 7 ? -2 : p;

// urish zanjirlari (rus shashkasi qoidasi)
function captures(b, pos, p, path, caps, out) {
  let found = false;
  for (const [dr, dc] of dirs) {
    let r = (pos >> 3) + dr, c = (pos & 7) + dc;
    if (Math.abs(p) === 2) while (inside(r, c) && !b[r*8+c]) { r += dr; c += dc; }
    if (!inside(r, c)) continue;
    const enemy = r*8 + c;
    if (b[enemy] * p >= 0 || caps.includes(enemy)) continue;
    r += dr; c += dc;
    while (inside(r, c) && !b[r*8+c]) {
      found = true;
      captures(b, r*8+c, crown(p, r), [...path, r*8+c], [...caps, enemy], out);
      if (Math.abs(p) !== 2) break;
      r += dr; c += dc;
    }
  }
  if (!found && caps.length) {
    // damka urishni davom ettira oladigan katakka tushishi shart
    out.push({ path, caps, piece: p });
  }
  return found;
}
export function moves(b, color) {
  const hits = [], quiet = [];
  b.forEach((p, from) => {
    if (p * color <= 0) return;
    const copy = b.slice(); copy[from] = 0;
    captures(copy, from, p, [from], [], hits);
    for (const [dr, dc] of dirs) {
      if (Math.abs(p) === 1 && dr !== -color) continue;
      let r = (from >> 3) + dr, c = (from & 7) + dc;
      while (inside(r, c) && !b[r*8+c]) {
        quiet.push({ path: [from, r*8+c], caps: [], piece: crown(p, r) });
        if (Math.abs(p) === 1) break;
        r += dr; c += dc;
      }
    }
  });
  if (!hits.length) return quiet;
  // damka: davom etish mumkin bo‘lgan yo‘l bo‘lsa, o‘sha katak tanlanadi
  return hits.filter(m => !hits.some(o => o !== m && o.caps.length > m.caps.length &&
    o.path[0] === m.path[0] && m.caps.every((x, i) => o.caps[i] === x) &&
    o.path.slice(0, m.caps.length).every((x, i) => m.path[i] === x)));
}
export function apply(b, m) {
  const n = b.slice();
  n[m.path[0]] = 0;
  for (const x of m.caps) n[x] = 0;
  n[m.path[m.path.length - 1]] = m.piece;
  return n;
}
export function search(b, color, depth, a, z) {
  const list = moves(b, color);
  if (!list.length) return -1000 - depth;
  if (!depth && !list[0].caps.length)
    return b.reduce((s, p) => s + Math.sign(p) * color * (Math.abs(p) === 2 ? 3 : p ? 1 : 0), 0);
  for (const m of list) {
    a = Math.max(a, -search(apply(b, m), -color, Math.max(depth - 1, 0), -z, -a));
    if (a >= z) break;
  }
  return a;
}

export const start = () => Array.from({ length: 64 }, (_, i) =>
  ((i >> 3) + (i & 7)) % 2 === 0 ? 0 : i < 24 ? -1 : i >= 40 ? 1 : 0);
