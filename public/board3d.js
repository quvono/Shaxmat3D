import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/+esm";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js/+esm";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js/+esm";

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
  const size = Math.min(innerWidth - 16, 480);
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

  // barmoq bilan aylantirish, ikki barmoq bilan yaqinlashtirish
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.rotateSpeed = 0.8;
  controls.minPolarAngle = 0.05;
  controls.maxPolarAngle = 1.15;
  controls.minDistance = 0.6;
  controls.maxDistance = 1.3;
  controls.target.set(0, -0.015, 0);

  const templates = {};
  for (const [t, n] of Object.entries(names))
    for (const [c, color] of [["w", "white"], ["b", "black"]])
      templates[c + t] = gltf.scene.getObjectByName(`piece_${n}_${color}_01`) || gltf.scene.getObjectByName(`piece_${n}_${color}`);

  // qora kataklar yashil: qora donalar ajralib turadi
  const darkGeo = new THREE.PlaneGeometry(S, S), darkMat = new THREE.MeshBasicMaterial({ color: 0x6f8f80 });
  for (let file = 0; file < 8; file++)
    for (let rank = 0; rank < 8; rank++) {
      if ((file + rank) % 2) continue;
      const tile = new THREE.Mesh(darkGeo, darkMat);
      tile.rotation.x = -Math.PI / 2;
      tile.position.set((3.5 - file) * S, TOP + 0.0001, (rank - 3.5) * S);
      scene.add(tile);
    }

  const pieces = new THREE.Group();
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(S, S),
    new THREE.MeshBasicMaterial({ color: 0xe3b23c, transparent: true, opacity: 0.7 }));
  mark.rotation.x = -Math.PI / 2;
  scene.add(pieces, mark);

  // oxirgi yurish va mumkin yurishlar belgilari
  const hintGroup = new THREE.Group();
  scene.add(hintGroup);
  const paint = (color, opacity) =>
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const lastGeo = new THREE.PlaneGeometry(S, S), lastMat = paint(0xe3b23c, 0.4);
  const dotGeo = new THREE.CircleGeometry(S * 0.17, 24), dotMat = paint(0x2e9e5b, 0.85);
  const ringGeo = new THREE.RingGeometry(S * 0.38, S * 0.48, 32), ringMat = paint(0xd0342c, 0.9);
  function flag(geo, mat, square, lift) {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    place(m, square, TOP + lift);
    hintGroup.add(m);
  }

  // "e2" -> 3D o‘rni
  const place = (obj, name, y) =>
    obj.position.set((3.5 - (name.charCodeAt(0) - 97)) * S, y, (name[1] - 1 - 3.5) * S);

  let onBoard = {}, tweens = [], lastSide = 0;
  const render = () => {
    // burchakka burilganda doska ekrandan chiqib ketmasin
    const a = controls.getAzimuthalAngle();
    camera.zoom = 1.2 / (Math.abs(Math.sin(a)) + Math.abs(Math.cos(a)));
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  controls.addEventListener("change", render);

  // boshlang‘ich qulay burchak
  const home = () => {
    camera.position.set(0, 0.92, lastSide * 0.3);
    controls.update();
    render();
  };

  // k: 0 dan 1 gacha
  function animate(step, done, ms = 260, ease = true) {
    tweens.push({ step, done, ms, ease, start: performance.now() });
    renderer.setAnimationLoop(now => {
      tweens = tweens.filter(t => {
        const k = Math.min(Math.max((now - t.start) / t.ms, 0), 1);
        t.step(t.ease ? k * k * (3 - 2 * k) : k);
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

  // Urib yeyish: yaqinlashish, qulochkashlash, zarba
  let battle = null;
  const UP = new THREE.Vector3(0, 1, 0);
  const sparkGeo = new THREE.SphereGeometry(S * 0.07, 8, 6);
  const sparkMats = [0xffb020, 0xff5a2a, 0xffffff].map(color => new THREE.MeshBasicMaterial({ color }));
  // har bir donaning o‘z uslubi: sakrash balandligi, aylanish, zarbalar soni
  const styles = {
    p: { jump: 0.02, spin: 0, hits: 2 }, n: { jump: 0.11, spin: 0, hits: 1 },
    b: { jump: 0.03, spin: 1, hits: 1 }, r: { jump: 0.015, spin: 0, hits: 1 },
    q: { jump: 0.07, spin: 2, hits: 1 }, k: { jump: 0.02, spin: 0, hits: 2 }
  };
  const part = (k, a, b) => Math.min(Math.max((k - a) / (b - a), 0), 1);

  function fight(attacker, victim, square) {
    const style = styles[attacker.userData.code[1]];
    const from = attacker.position.clone(), to = new THREE.Vector3();
    place({ position: to }, square, attacker.userData.y);
    const hitAt = victim.position.clone();
    const dir = hitAt.clone().sub(from).setY(0).normalize();
    const side = new THREE.Vector3().crossVectors(UP, dir);
    const near = hitAt.clone().addScaledVector(dir, -S * 0.75).setY(from.y);
    const q0 = attacker.quaternion.clone(), v0 = victim.quaternion.clone();
    const turn = (axis, angle) => new THREE.Quaternion().setFromAxisAngle(axis, angle);
    pieces.remove(victim);
    scene.add(victim);
    const sparks = Array.from({ length: 18 }, (_, i) => {
      const m = new THREE.Mesh(sparkGeo, sparkMats[i % 3]);
      const a = i / 18 * Math.PI * 2;
      m.userData.v = new THREE.Vector3(Math.cos(a) * S, S * (0.4 + Math.random()), Math.sin(a) * S);
      m.visible = false;
      scene.add(m);
      return m;
    });
    let impact = false;

    const end = () => {
      if (!battle) return;
      battle = null;
      window.battleUntil = 0;
      attacker.position.copy(to);
      attacker.quaternion.copy(q0);
      attacker.userData.busy = false;
      scene.position.set(0, 0, 0);
      scene.remove(victim, ...sparks);
    };
    const step = k => {
      if (!battle) return;
      // 1) yaqinlashish
      const walk = part(k, 0, 0.3);
      attacker.position.lerpVectors(from, near, walk);
      attacker.position.y += Math.sin(Math.PI * walk) * style.jump;
      attacker.quaternion.copy(q0);
      // 2) zarbalar: orqaga tortilib, oldinga tashlanadi
      const strike = part(k, 0.3, 0.6);
      if (strike > 0 && strike < 1) {
        const wave = Math.sin(strike * Math.PI * 2 * style.hits);
        attacker.position.addScaledVector(dir, wave < 0 ? S * 0.6 * -wave : -S * 0.3 * wave);
        attacker.position.y += S * 0.5 * Math.max(wave, 0);
        attacker.quaternion.premultiply(turn(side, -0.45 * wave))
          .premultiply(turn(UP, strike * Math.PI * 2 * style.spin));
      }
      // 3) zarba tegdi: raqib uchib ketadi, uchqun sachraydi
      const fly = part(k, 0.55, 0.95);
      if (fly > 0) {
        if (!impact) { impact = true; try { if (!localStorage.novib) tg?.HapticFeedback?.impactOccurred("heavy"); } catch {} }
        victim.position.copy(hitAt).addScaledVector(dir, S * 1.8 * fly);
        victim.position.y += Math.sin(Math.PI * fly) * S * 1.2;
        victim.quaternion.copy(v0).premultiply(turn(side, fly * Math.PI * 1.5));
        victim.scale.setScalar(victim.userData.size * (1 - part(fly, 0.6, 1)));
        const shake = Math.max(1 - fly * 3, 0) * S * 0.12;
        scene.position.set(Math.sin(k * 300) * shake, 0, Math.cos(k * 370) * shake);
        for (const m of sparks) {
          m.visible = fly < 0.7;
          m.position.copy(hitAt).addScaledVector(m.userData.v, fly * 1.6);
          m.position.y += S * 0.5 - fly * fly * S * 2;
          m.scale.setScalar(Math.max(1 - fly / 0.7, 0));
        }
      }
      // 4) g‘olib katakni egallaydi
      const settle = part(k, 0.65, 0.9);
      if (settle > 0) attacker.position.lerpVectors(near, to, settle);
    };

    victim.userData.size = victim.scale.x;
    attacker.userData.busy = true;
    battle = { end, fen: state.fen };
    const ms = 1500;
    if (renderer.domElement.style.display !== "none") window.battleUntil = performance.now() + ms;
    animate(step, end, ms, false);
  }

  function sync() {
    if (!state) return;
    // jang tugamasdan yangi yurish kelsa, darhol yakunlaymiz
    if (battle && battle.fen !== state.fen) battle.end();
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
    // bitta dona yurib, raqib donasini olgan bo‘lsa, jang boshlanadi
    const lost = Object.entries(free);
    const movers = Object.entries(next).filter(([sq, obj]) => onBoard[sq] !== obj);
    if (lost.length === 1 && movers.length === 1) {
      const [at, victim] = lost[0], [sq, obj] = movers[0];
      const enemy = victim.userData.code[0] !== obj.userData.code[0];
      // o‘tib ketayotgan piyoda urilsa, katak boshqa bo‘ladi
      if (enemy && (at === sq || (obj.userData.code[1] === "p" && at[0] === sq[0]))) {
        fight(obj, victim, sq);
        delete free[at];
      }
    }
    // boshqa hollarda yo‘qolgan donalar kichrayib ketadi
    for (const obj of Object.values(free)) {
      pieces.remove(obj);
      scene.add(obj);
      const scale = obj.scale.clone();
      animate(k => obj.scale.copy(scale).multiplyScalar(1 - k), () => scene.remove(obj), 300);
    }
    onBoard = next;
    for (const [sq, obj] of Object.entries(next)) {
      const { code, y, turn, busy } = obj.userData;
      if (busy) continue;
      glide(obj, sq, y + (sq === selected ? 0.014 : 0), code[1] === "n" ? 0.05 : 0);
      // mot bo‘lganda shoh yiqiladi
      const fallen = state.mate && code === state.turn + "k";
      const angle = turn + (fallen ? Math.PI / 2 : 0), was = obj.rotation.z;
      if (Math.abs(was - angle) > 0.01)
        animate(k => { obj.rotation.z = was + (angle - was) * k; }, null, 700);
    }
    mark.visible = !!selected;
    if (selected) place(mark, selected, TOP + 0.0005);
    hintGroup.clear();
    for (const sq of window.hints?.last || []) flag(lastGeo, lastMat, sq, 0.0003);
    for (const m of window.hints?.moves || [])
      flag(m.hit ? ringGeo : dotGeo, m.hit ? ringMat : dotMat, m.to, 0.0007);
    // kamerani faqat tomon o‘zgarganda qaytaramiz
    const side = state.you === "b" ? 1 : -1;
    if (side !== lastSide) { lastSide = side; home(); }
    render();
  }

  const draw2d = window.draw;
  window.draw = () => { draw2d(); sync(); };

  // surishni bosishdan ajratamiz
  let startX = 0, startY = 0, dragged = false;
  renderer.domElement.addEventListener("pointerdown", e => {
    if (!e.isPrimary) { dragged = true; return; }
    startX = e.clientX; startY = e.clientY; dragged = false;
  });
  renderer.domElement.addEventListener("pointermove", e => {
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > 8) dragged = true;
  });

  // 3D taxtadagi bosishni yashirin 2D katakka uzatamiz
  renderer.domElement.addEventListener("click", e => {
    if (dragged) return;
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
  // kamerani joyiga qaytarish
  const reset = document.createElement("button");
  reset.className = "act";
  reset.textContent = "↺";
  reset.setAttribute("aria-label", "Doskani joyiga qaytarish");
  reset.onclick = home;
  toggle.onclick = () => {
    const to2d = toggle.textContent === "2D";
    renderer.domElement.style.display = to2d ? "none" : "block";
    reset.style.display = to2d ? "none" : "";
    flat.style.display = to2d ? "grid" : "none";
    toggle.textContent = to2d ? "3D" : "2D";
  };
  document.getElementById("again").after(toggle, reset);
  sync();
}, undefined, () => { statusEl.textContent = "3D yuklanmadi, oddiy taxtada o‘ynang"; });
