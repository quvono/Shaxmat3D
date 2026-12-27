// Telegram ismi va rasmi (sahifa tepasida)
const user = window.Telegram?.WebApp?.initDataUnsafe?.user;
if (user) {
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ") || user.username || "O‘yinchi";
  const box = document.createElement("div");
  box.style.cssText = "display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:8px;font-weight:600";
  const size = "width:40px;height:40px;border-radius:50%;flex:none;";
  // rasm bo‘lmasa yoki ochilmasa, ismning birinchi harfi chiqadi
  const letter = document.createElement("span");
  letter.style.cssText = size + "display:grid;place-items:center;background:#e3b23c;color:#111";
  letter.textContent = [...name][0].toUpperCase();
  let avatar = letter;
  if (user.photo_url) {
    avatar = document.createElement("img");
    avatar.style.cssText = size + "object-fit:cover";
    avatar.alt = "";
    avatar.onerror = () => avatar.replaceWith(letter);
    avatar.src = user.photo_url;
  }
  const label = document.createElement("span");
  label.style.cssText = "min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
  label.textContent = name;
  box.append(avatar, label);
  document.body.prepend(box);
}
