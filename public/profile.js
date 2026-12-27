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
    return (p, active) => {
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
      box.replaceChildren(avatar, label);
      return box;
    };
  }
  const top = card(), bottom = card();
  const board = document.getElementById("board");
  board.before(top(null));
  board.after(bottom(null));
  // turn: "me", "opp" yoki null
  window.showPlayers = (opp, turn) => {
    top(opp && { name: opp.name || "Raqib", photo: opp.photo || "" }, turn === "opp");
    bottom({ name: name || "Siz", photo: user?.photo_url || "" }, turn === "me");
  };
})();
