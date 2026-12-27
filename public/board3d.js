import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/+esm";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js/+esm";

const S = 0.40521 / 7, TOP = 0.0174;
const names = { p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king" };
const flat = document.getElementById("board");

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

  function sync() {
    if (!state) return;
    pieces.clear();
    state.fen.split(" ")[0].split("/").forEach((row, r) => {
      let file = 0;
      for (const ch of row) {
        if (ch >= "1" && ch <= "8") { file += Number(ch); continue; }
        const piece = templates[(ch === ch.toUpperCase() ? "w" : "b") + ch.toLowerCase()].clone();
        place(piece, "abcdefgh"[file++] + (8 - r), piece.position.y);
        pieces.add(piece);
      }
    });
    mark.visible = !!selected;
    if (selected) place(mark, selected, TOP + 0.0005);
    const side = state.you === "b" ? 1 : -1;
    camera.position.set(0, 0.76, side * 0.54);
    camera.lookAt(0, -0.015, 0);
    renderer.render(scene, camera);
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
  sync();
}, undefined, () => { statusEl.textContent = "3D yuklanmadi, oddiy taxtada o‘ynang"; });
