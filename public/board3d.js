import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/+esm";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js/+esm";

const S = 0.40521 / 7, TOP = 0.0174;
const names = { p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king" };
const flat = document.getElementById("board");

// ixcham tugmalar
const css = document.createElement("style");
css.textContent = ".act{margin:3px;padding:8px 12px;font-size:14px}body{padding-top:8px;font-size:14px}";
document.head.append(css);
document.getElementById("invite").textContent = "Taklif";
document.getElementById("again").textContent = "Yangi";
for (const node of document.body.querySelectorAll("div"))
  if (node.firstChild?.textContent.startsWith("Bot bilan")) node.firstChild.textContent = "Bot: ";

new GLTFLoader().load("chess.glb", gltf => {
  const size = Math.min(innerWidth - 32, 480);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(size, size);
  renderer.domElement.style.cssText = "display:block;margin:12px auto";
  flat.before(renderer.domElement);
  flat.style.display = "none";

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x555555, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(0.5, 1, -0.4);
  scene.add(sun, gltf.scene.getObjectByName("board"));

  const templates = {};
  for (const [t, n] of Object.entries(names))
    for (const [c, color] of [["w", "white"], ["b", "black"]])
      templates[c + t] = gltf.scene.getObjectByName(`piece_${n}_${color}_01`) || gltf.scene.getObjectByName(`piece_${n}_${color}`);

  const pieces = new THREE.Group();
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(S, S),
    new THREE.MeshBasicMaterial({ color: 0xe3b23c, transparent: true, opacity: 0.7 }));
  mark.rotation.x = -Math.PI / 2;
  scene.add(pieces, mark);

  // "e2" -> 3D o‘rni
  const place = (obj, name, y) =>
    obj.position.set((3.5 - (name.charCodeAt(0) - 97)) * S, y, (name[1] - 1 - 3.5) * S);

  let onBoard = {}, tweens = [];
  const render = () => renderer.render(scene, camera);

  // k: 0 dan 1 gacha
  function animate(step, done, ms = 260) {
    tweens.push({ step, done, ms, start: performance.now() });
    renderer.setAnimationLoop(now => {
      tweens = tweens.filter(t => {
        const k = Math.min(Math.max((now - t.start) / t.ms, 0), 1);
        t.step(k * k * (3 - 2 * k));
        if (k < 1) return true;
        t.done?.();
        return false;
      });
      render();
      if (!tweens.length) renderer.setAnimationLoop(null);
    });
  }

  function glide(obj, square, y, jump = 0) {
    const from = obj.position.clone(), to = new THREE.Vector3();
    place({ position: to }, square, y);
    if (from.distanceTo(to) < 0.0001) return;
    animate(k => {
      obj.position.lerpVectors(from, to, k);
      obj.position.y += Math.sin(Math.PI * k) * jump;
    });
  }

  function sync() {
    if (!state) return;
    const want = {};
    state.fen.split(" ")[0].split("/").forEach((row, r) => {
      let file = 0;
      for (const ch of row) {
        if (ch >= "1" && ch <= "8") { file += Number(ch); continue; }
        want["abcdefgh"[file++] + (8 - r)] = (ch === ch.toUpperCase() ? "w" : "b") + ch.toLowerCase();
      }
    });
    const next = {}, free = {};
    for (const [sq, obj] of Object.entries(onBoard)) {
      if (want[sq] === obj.userData.code) next[sq] = obj;
      else free[sq] = obj;
    }
    for (const [sq, code] of Object.entries(want)) {
      if (next[sq]) continue;
      // shu donani (yoki farzinga aylangan piyodani) eski joyidan topamiz
      const from = Object.keys(free).find(f => free[f].userData.code === code) ||
        Object.keys(free).find(f => f !== sq && free[f].userData.code === code[0] + "p");
      let obj = free[from];
      if (from) delete free[from];
      if (!obj || obj.userData.code !== code) {
        const fresh = templates[code].clone();
        fresh.userData = { code, y: templates[code].position.y, turn: fresh.rotation.z };
        if (obj) { fresh.position.copy(obj.position); pieces.remove(obj); }
        else place(fresh, sq, fresh.userData.y);
        pieces.add(fresh);
        obj = fresh;
      }
      next[sq] = obj;
    }
    // urilgan donalar kichrayib yo‘qoladi
    for (const obj of Object.values(free)) {
      pieces.remove(obj);
      scene.add(obj);
      const scale = obj.scale.clone();
      animate(k => obj.scale.copy(scale).multiplyScalar(1 - k), () => scene.remove(obj), 300);
    }
    onBoard = next;
    for (const [sq, obj] of Object.entries(next)) {
      const { code, y, turn } = obj.userData;
      glide(obj, sq, y + (sq === selected ? 0.014 : 0), code[1] === "n" ? 0.05 : 0);
      // mot bo‘lganda shoh yiqiladi
      const fallen = state.mate && code === state.turn + "k";
      const angle = turn + (fallen ? Math.PI / 2 : 0), was = obj.rotation.z;
      if (Math.abs(was - angle) > 0.01)
        animate(k => { obj.rotation.z = was + (angle - was) * k; }, null, 700);
    }
    mark.visible = !!selected;
    if (selected) place(mark, selected, TOP + 0.0005);
    const side = state.you === "b" ? 1 : -1;
    camera.position.set(0, 0.76, side * 0.54);
    camera.lookAt(0, -0.015, 0);
    render();
  }

  const draw2d = window.draw;
  window.draw = () => { draw2d(); sync(); };

  // 3D taxtadagi bosishni yashirin 2D katakka uzatamiz
  renderer.domElement.addEventListener("click", e => {
    const box = renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(
      (e.clientX - box.left) / box.width * 2 - 1,
      1 - (e.clientY - box.top) / box.height * 2), camera);
    const hit = ray.intersectObjects([...pieces.children, scene.getObjectByName("board")])[0];
    if (!hit) return;
    let p = hit.point, obj = hit.object;
    while (obj.parent && obj.parent !== pieces) obj = obj.parent;
    if (obj.parent === pieces) p = obj.position;
    const file = Math.round(3.5 - p.x / S), rank = Math.round(p.z / S + 3.5);
    if (file >= 0 && file < 8 && rank >= 0 && rank < 8)
      flat.querySelector(`[aria-label="${"abcdefgh"[file]}${rank + 1}"]`)?.click();
  });
  // 2D / 3D almashtirish
  const toggle = document.createElement("button");
  toggle.className = "act";
  toggle.textContent = "2D";
  toggle.onclick = () => {
    const to2d = toggle.textContent === "2D";
    renderer.domElement.style.display = to2d ? "none" : "block";
    flat.style.display = to2d ? "grid" : "none";
    toggle.textContent = to2d ? "3D" : "2D";
  };
  document.getElementById("again").after(toggle);
  sync();
}, undefined, () => { statusEl.textContent = "3D yuklanmadi, oddiy taxtada o‘ynang"; });
