// O‘yinchilar: raqib doskaning tepasida, o‘zingiz pastida
(() => {
  const user = window.Telegram?.WebApp?.initDataUnsafe?.user;
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ") || user?.username || "";
  // serverga yuboriladigan ma’lumot
  window.myQuery = "&" + new URLSearchParams({ name, photo: user?.photo_url || "" });

  function card() {
    const box = document.createElement("div");
    box.style.cssText = "display:flex;align-items:center;justify-content:center;gap:8px;width:fit-content;max-width:90%;margin:6px auto;padding:4px 12px;border:2px solid transparent;border-radius:30px;font-weight:600";
    let shown;
    const time = document.createElement("span");
    time.style.cssText = "flex:none;font-variant-numeric:tabular-nums;background:#111;color:#fff;border-radius:8px;padding:2px 8px";
    time.style.display = "none";
    const render = (p, active) => {
      box.style.display = p ? "flex" : "none";
      if (!p) return box;
      box.style.borderColor = active ? "#e3b23c" : "transparent";
      const key = p.name + "|" + p.photo;
      if (key === shown) return box;
      shown = key;
      const size = "width:36px;height:36px;border-radius:50%;flex:none;";
      // rasm bo‘lmasa yoki ochilmasa, ismning birinchi harfi chiqadi
      const letter = document.createElement("span");
      letter.style.cssText = size + "display:grid;place-items:center;background:#e3b23c;color:#111";
      letter.textContent = [...p.name][0].toUpperCase();
      let avatar = letter;
      if (p.photo) {
        avatar = document.createElement("img");
        avatar.style.cssText = size + "object-fit:cover";
        avatar.alt = "";
        avatar.onerror = () => avatar.replaceWith(letter);
        avatar.src = p.photo;
      }
      const label = document.createElement("span");
      label.style.cssText = "min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
      label.textContent = p.name;
      box.replaceChildren(avatar, label, time);
      return box;
    };
    render.time = time;
    return render;
  }
  const top = card(), bottom = card();
  const board = document.getElementById("board");
  board.before(top(null));
  board.after(bottom(null));
  // soat: serverdan kelgan qoldiq vaqtdan teskari sanaydi
  let clock = null, mine = "w", at = 0;
  function tick() {
    for (const [c, color] of [[bottom, mine], [top, mine === "w" ? "b" : "w"]]) {
      c.time.style.display = clock?.min ? "" : "none";
      if (!clock?.min) continue;
      const ms = Math.max(0, clock[color] - (clock.running === color ? Date.now() - at : 0));
      const s = Math.ceil(ms / 1000);
      c.time.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
      c.time.style.background = s <= 30 ? "#c0392b" : "#111";
    }
  }
  setInterval(tick, 250);
  // value yangi kelganda sanoq qaytadan boshlanadi
  window.showClock = (value, color) => {
    const button = document.getElementById("timer");
    if (value !== clock) { clock = value; at = Date.now(); }
    mine = color || "w";
    button.hidden = !value || value.started || !!value.flag;
    button.textContent = value?.min ? "⏱ " + value.min + " daqiqa" : "⏱ Soatsiz";
    tick();
  };
  // 10 → 5 → soatsiz
  window.nextClock = () => ({ 15: 10, 10: 5, 5: 3, 3: 1, 1: 0, 0: 15 })[clock?.min ?? 10];
  // turn: "me", "opp" yoki null
  window.showPlayers = (opp, turn) => {
    top(opp && { name: opp.name || "Raqib", photo: opp.photo || "" }, turn === "opp");
    bottom({ name: name || "Siz", photo: user?.photo_url || "" }, turn === "me");
  };
})();
