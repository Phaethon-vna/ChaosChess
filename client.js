import * as THREE from "three";
import { kitSize, loadKit, placeKit, propGeometry } from "./props.js";
import { ANIMALS, buildAnimal, loadAnimals } from "./chars.js";

const $ = (s) => document.querySelector(s);
const COLORS = ["#e5484d", "#2f80ed", "#f5b301", "#2ba84a"]; // màu 4 người chơi
const GROUPS = ["#d3a679", "#9bd5f0", "#f7adc9", "#ffc07a", "#f58f80", "#fbe07a", "#93d49b", "#a3b1ee", "#86dccb", "#cfa6ee", "#cfe78c", "#b6c2d2"];



/* ---------- âm thanh: tổng hợp bằng WebAudio, không cần file ---------- */
const audio = { mode: +(localStorage.sound ?? 0), last: {} }; // mode 0: tất cả, 1: tắt nhạc, 2: tắt hết
function startAudio() {
  if (audio.ctx) return void audio.ctx.resume();
  const ctx = (audio.ctx = new AudioContext()), limit = ctx.createDynamicsCompressor();
  limit.connect(ctx.destination);
  audio.sfx = ctx.createGain();
  audio.music = ctx.createGain();
  audio.sfx.connect(limit);
  audio.music.connect(limit);
  const n = (audio.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)).getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  setSound(audio.mode);
  audio.next = ctx.currentTime + 0.1;
  setInterval(playMusic, 60);
}
addEventListener("pointerdown", startAudio);
addEventListener("keydown", startAudio);
function setSound(mode) {
  audio.mode = localStorage.sound = mode;
  $("#sound").textContent = ["♫", "♪", "✕"][mode];
  $("#sound").title = ["Âm thanh: bật", "Đã tắt nhạc nền", "Đã tắt tiếng"][mode] + " (phím M)";
  if (!audio.ctx) return;
  audio.sfx.gain.value = mode < 2 ? 0.8 : 0;
  audio.music.gain.value = mode < 1 ? 0.3 : 0;
}
function envelope(node, dur, v, at, bus) {
  const g = audio.ctx.createGain(), t = audio.ctx.currentTime + at;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  node.connect(g).connect(bus);
  return t;
}
function tone(freq, dur, { type = "triangle", v = 0.25, to = freq, at = 0, bus = audio.sfx } = {}) {
  const o = audio.ctx.createOscillator(), t = envelope(o, dur, v, at, bus);
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  o.start(t);
  o.stop(t + dur);
}
function hiss(dur, { v = 0.25, from = 2000, to = from, at = 0, kind = "lowpass", bus = audio.sfx } = {}) {
  const b = audio.ctx.createBufferSource(), f = audio.ctx.createBiquadFilter(), t = envelope(b.connect(f) && f, dur, v, at, bus);
  b.buffer = audio.noise;
  f.type = kind;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  b.start(t, Math.random() * 0.5, dur);
}
const notes = (list, gap, opt) => list.forEach((f, i) => tone(f, gap * 1.8, { ...opt, at: i * gap }));
const SFX = {
  click: () => tone(720, 0.05, { type: "square", v: 0.06 }),
  hop: () => tone(380, 0.09, { to: 620, v: 0.16 }),
  dice: () => { for (let i = 0; i < 7; i++) hiss(0.04, { at: i * 0.11 + Math.random() * 0.04, from: 3500, v: 0.3, kind: "bandpass" }); },
  turn: () => notes([659, 880], 0.12),
  coin: () => notes([988, 1319], 0.07, { type: "square", v: 0.08 }),
  lose: () => tone(320, 0.35, { type: "sawtooth", to: 110, v: 0.12 }),
  buy: () => notes([523, 659, 784], 0.08),
  event: () => notes([392, 370, 523], 0.11, { type: "sine" }),
  gift: () => notes([784, 988, 1175, 1568], 0.06, { type: "sine" }),
  boom: () => { hiss(0.5, { from: 1200, to: 60, v: 0.5 }); tone(130, 0.4, { to: 38, type: "sine", v: 0.5 }); },
  fire: () => { hiss(0.6, { from: 400, to: 4000, v: 0.2, kind: "bandpass" }); tone(200, 0.6, { to: 900, type: "sawtooth", v: 0.06 }); },
  ice: () => notes([2093, 1760, 2349, 1976], 0.05, { type: "sine", v: 0.15 }),
  block: () => { tone(1400, 0.4, { type: "square", to: 1380, v: 0.08 }); tone(2110, 0.3, { v: 0.12 }); },
  jump: () => tone(280, 0.16, { to: 640, v: 0.18 }),
  dash: () => hiss(0.18, { from: 900, to: 3800, v: 0.22, kind: "bandpass" }),
  hit: () => { tone(190, 0.2, { type: "square", to: 60, v: 0.2 }); hiss(0.1, { v: 0.3 }); },
  steal: () => notes([523, 784], 0.06, { type: "square", v: 0.09 }),
  out: () => tone(520, 0.5, { to: 80, type: "sawtooth", v: 0.13 }),
  beep: () => tone(520, 0.14, { type: "square", v: 0.12 }),
  go: () => tone(1040, 0.4, { type: "square", v: 0.12 }),
  red: () => tone(160, 0.3, { type: "square", v: 0.16 }),
  win: () => notes([523, 659, 784, 1047, 784, 1047], 0.11, { type: "square", v: 0.1 }),
  end: () => notes([523, 440, 392], 0.14),
};
function sfx(name) {
  if (audio.ctx?.state !== "running" || audio.mode === 2) return;
  const t = audio.ctx.currentTime;
  if (t - (audio.last[name] ?? -1) < 0.06) return; // nhiều tiếng giống nhau cùng lúc thì chỉ phát một
  audio.last[name] = t;
  SFX[name]();
}
const CHORDS = [[48, 64, 67, 72], [43, 62, 67, 71], [45, 60, 64, 69], [41, 60, 65, 69]];
let beat = 0;
function playMusic() {
  const { ctx, music: bus } = audio;
  if (ctx.state !== "running" || audio.mode || document.hidden) return void (audio.next = ctx.currentTime + 0.1);
  const fast = ["intro", "mini"].includes(S?.phase), step = fast ? 0.19 : 0.29;
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  for (; audio.next < ctx.currentTime + 0.2; audio.next += step, beat++) {
    const at = Math.max(0, audio.next - ctx.currentTime), c = CHORDS[((beat / 8) | 0) % 4], k = beat % 8;
    if (k % 4 === 0 || (fast && k % 2 === 0)) tone(hz(c[0]), step * 1.6, { at, bus, v: 0.35 });
    if (fast || k % 2 === 0 || k === 5) tone(hz(c[1 + ([0, 1, 2, 1, 2, 0, 1, 2][k])] + (fast && k > 3 ? 12 : 0)), step * 1.2, { at, bus, type: "square", v: 0.07 });
    if (fast || k === 4) hiss(0.05, { at, bus, from: 7000, kind: "highpass", v: k % 4 === 2 ? 0.25 : 0.1 });
  }
}

/* ---------- cảnh 3D ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $("#view"), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#a5dff0");
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight("#ffffff", "#c9b08a", 1.6));
const sun = new THREE.DirectionalLight("#fff3d6", 2.2);
const SUN = new THREE.Vector3(8, 22, 10);
sun.position.copy(SUN);
sun.castShadow = true;
sun.shadow.normalBias = 0.05; // mặt nghiêng không tự đổ bóng thành vằn
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19 });
scene.add(sun, sun.target);

const resize = () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener("resize", resize);
resize();

const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
function mesh(geo, material, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, typeof material === "string" ? mat(material) : material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent?.add(m);
  return m;
}
const ball = (r) => new THREE.SphereGeometry(r, 24, 16);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const cyl = (a, b, h, n = 32) => new THREE.CylinderGeometry(a, b, h, n);
/** Hộp bo tròn phồng như gối, mặt trên ở y = 0. */
function pad(w, h, r, puff = 0.1) {
  const k = w / 2 - puff, s = new THREE.Shape();
  s.moveTo(r - k, -k);
  for (const [x, y, a] of [[k - r, r - k, -1], [k - r, k - r, 0], [r - k, k - r, 1], [r - k, r - k, 2]]) s.absarc(x, y, r, (a * Math.PI) / 2, ((a + 1) * Math.PI) / 2);
  return new THREE.ExtrudeGeometry(s, { depth: h - 2 * puff, bevelSize: puff, bevelThickness: puff, bevelSegments: 3, curveSegments: 5 }).rotateX(-Math.PI / 2).translate(0, puff - h, 0);
}
/** Nhiều vật cùng hình vẽ một lần; put(o, món) đặt vị trí và trả về màu riêng nếu có. */
const _o = new THREE.Object3D(), _c = new THREE.Color();
function batch(geo, color, items, put, parent) {
  const m = new THREE.InstancedMesh(geo, mat(color), items.length);
  items.forEach((item, i) => {
    _o.position.set(0, 0, 0); _o.rotation.set(0, 0, 0); _o.scale.set(1, 1, 1);
    const c = put(_o, item);
    _o.updateMatrix();
    m.setMatrixAt(i, _o.matrix);
    if (c) m.setColorAt(i, _c.set(c));
  });
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
function dispose(obj) {
  obj.removeFromParent();
  obj.traverse((o) => {
    o.geometry?.dispose();
    if (o.isInstancedMesh) o.dispose();
    for (const m of [o.material ?? []].flat()) { m.map?.dispose(); m.dispose(); }
  });
}
function canvasTexture(w, h, draw) {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ---------- PNG -> mô hình 3D ---------- */
const VOX = 48;
const loadImage = (src) => new Promise((ok, fail) => {
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = () => fail(new Error("Không đọc được ảnh này"));
  im.src = src;
});

/** Xoá nền, cắt sát hình, thu về tối đa 48x48. Trả về data URL PNG. */
async function preparePng(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await loadImage(url);
    const s = Math.min(1, 256 / Math.max(im.width, im.height));
    const w = Math.max(1, Math.round(im.width * s)), h = Math.max(1, Math.round(im.height * s));
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(im, 0, 0, w, h);
    const id = ctx.getImageData(0, 0, w, h), d = id.data;
    let opaque = true;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 128) { opaque = false; break; }
    if (opaque) {
      // ảnh không có nền trong suốt: loang từ viền, xoá các điểm gần màu góc trên trái
      const bg = [d[0], d[1], d[2]], stack = [];
      for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
      for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
      while (stack.length) {
        const p = stack.pop(), i = p * 4;
        if (!d[i + 3] || Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 60) continue;
        d[i + 3] = 0;
        const x = p % w;
        if (x) stack.push(p - 1);
        if (x < w - 1) stack.push(p + 1);
        if (p >= w) stack.push(p - w);
        if (p < w * (h - 1)) stack.push(p + w);
      }
      ctx.putImageData(id, 0, 0);
    }
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] >= 128) {
      const x = i % w, y = (i / w) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (x1 < 0) throw new Error("Ảnh trống, hãy chọn ảnh khác");
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, VOX / Math.max(cw, ch));
    const out = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(cw * k)), height: Math.max(1, Math.round(ch * k)) });
    const octx = out.getContext("2d");
    octx.imageSmoothingQuality = "high";
    octx.drawImage(c, x0, y0, cw, ch, 0, 0, out.width, out.height);
    return out.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Mỗi điểm ảnh thành một khối; càng xa viền càng dày nên hình phồng lên. */
async function buildFromPng(src) {
  const im = await loadImage(src), w = im.width, h = im.height;
  if (w > VOX || h > VOX) throw new Error("Ảnh quá lớn");
  const ctx = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d");
  ctx.drawImage(im, 0, 0);
  const d = ctx.getImageData(0, 0, w, h).data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] >= 128;
  const cells = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid(x, y)) {
    let r = 1;
    const max = Math.max(w, h) / 5;
    while (r < max && solid(x - r, y) && solid(x + r, y) && solid(x, y - r) && solid(x, y + r)) r++;
    cells.push([x, y, r]);
  }
  const size = 1.75 / Math.max(h, w * 0.8);
  const m = new THREE.InstancedMesh(box(1, 1, 1), mat("#ffffff"), cells.length);
  const M = new THREE.Matrix4(), C = new THREE.Color(), big = Math.max(w, h);
  cells.forEach(([x, y, r], i) => {
    const depth = big * 0.12 + Math.sqrt(r * big) * 0.55;
    M.makeScale(size, size, size * depth).setPosition((x + 0.5 - w / 2) * size, (h - y - 0.5) * size, 0);
    m.setMatrixAt(i, M);
    const o = (y * w + x) * 4;
    m.setColorAt(i, C.setRGB(d[o] / 255, d[o + 1] / 255, d[o + 2] / 255, THREE.SRGBColorSpace));
  });
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  g.userData.flat = true;
  return g;
}

/* ---------- avatar trên sân ---------- */
class Avatar {
  constructor(key, p, i, png) {
    this.key = key;
    this.group = new THREE.Group();
    this.model = new THREE.Group();
    this.group.add(this.model);
    this.shown = p.pos ?? 0;
    this.route = []; // các ô còn phải nhảy qua
    this.target = new THREE.Vector3();
    this.yaw = 0;
    if (i >= 0) {
      mesh(new THREE.TorusGeometry(0.55, 0.07, 8, 32), COLORS[i], 0, 0.06, 0, this.group).rotation.x = Math.PI / 2;
      const tex = canvasTexture(256, 64, (c) => {
        c.font = "800 40px 'Baloo 2', sans-serif";
        c.textAlign = "center";
        c.lineWidth = 9; c.lineJoin = "round"; c.strokeStyle = COLORS[i]; c.fillStyle = "#fff"; // viền tên mang màu người chơi
        c.strokeText(p.name, 128, 46, 246);
        c.fillText(p.name, 128, 46, 246);
      });
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
      s.scale.set(2.4, 0.6, 1);
      s.position.y = 2.4;
      s.renderOrder = 5;
      this.group.add(s);
    }
    const use = (g) => { this.flat = g.userData.flat; this.act = g.userData.act; this.model.add(g); };
    if (png) buildFromPng(png).then(use, () => use(buildAnimal(p.char)));
    else use(buildAnimal(p.char));
    scene.add(this.group);
  }
  face(x, z, dt) {
    if (Math.hypot(x, z) < 0.05) return;
    const a = Math.atan2(x, z), want = this.flat ? Math.sin(a) * 0.9 : a; // hình từ PNG luôn hướng mặt ra camera
    const diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += diff * Math.min(1, dt * 12);
    this.model.rotation.y = this.yaw;
  }
  bob(t, moving, swing = moving) {
    this.model.rotation.x = 0;
    const dt = Math.min(0.1, Math.max(0, t - (this.seen ?? t)));
    this.seen = t;
    if (this.act) return void this.act(swing ? "run" : "idle", dt); // mô hình có sẵn hoạt cảnh; phần dưới dành cho hình tạo từ PNG
    this.model.position.y = moving ? Math.abs(Math.sin(t * 11)) * 0.18 : 0;
    this.model.rotation.z = moving ? Math.sin(t * 11) * 0.09 : 0;
    this.model.scale.y = moving ? 1 : 1 + Math.sin(t * 3) * 0.02;
  }
}

/* ---------- bàn cờ ---------- */
const board = new THREE.Group();
scene.add(board);
const STEP = 2.35, RISE = 2; // cạnh một ô, độ cao mỗi tầng
let tiles = [], tileObjs = [], mapKey = "", map = null, links = [], spots = [], place = null, pads = null;
/** Số ô ít nhất phải đi từ a tới b. */
function dist(a, b) {
  const seen = new Set([a]);
  for (let d = 0, layer = [a]; layer.length; d++) {
    if (layer.includes(b)) return d;
    layer = layer.flatMap((i) => tiles[i].next).filter((j) => !seen.has(j) && seen.add(j));
  }
  return -1;
}
const artOf = (t) => (t.type === "land" ? t.name : t.key ?? t.type);
const propMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
function prop(key, size, x, y, z, parent) {
  const m = mesh(propGeometry(key), propMat(), x, y, z, parent);
  m.scale.setScalar(size);
  return m;
}
/** Ảnh nền trong suốt chụp từ chính mô hình 3D, dùng cho thẻ, túi đồ và ảnh đại diện. Chụp một lần rồi giữ lại. */
const photos = {};
let studio = null;
function photo(key, build) {
  if (photos[key]) return photos[key];
  if (!studio) {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }), s = new THREE.Scene(), key = new THREE.DirectionalLight("#fff3d6", 2.4);
    r.setSize(224, 224);
    key.position.set(2, 4, 5);
    s.add(new THREE.HemisphereLight("#ffffff", "#e0c3a8", 1.9), key);
    studio = { r, s, cam: new THREE.PerspectiveCamera(26, 1, 0.1, 50) };
  }
  const { r, s, cam } = studio, m = build();
  s.add(m);
  const { center, radius } = new THREE.Box3().setFromObject(m).getBoundingSphere(new THREE.Sphere()), look = center;
  cam.position.set(0.28, 0.36, 1).normalize().multiplyScalar(radius * 0.93 / Math.sin((13 * Math.PI) / 180)).add(look);
  cam.lookAt(look);
  r.render(s, cam);
  dispose(m);
  return (photos[key] = r.domElement.toDataURL());
}
const pic = (key) => el("img", { className: "pic", alt: "", src: photo(key, () => new THREE.Mesh(propGeometry(key), propMat())) });
const facePic = (kind) => el("img", { alt: "", src: photo(`face${kind}`, () => buildAnimal(kind)) });
const TILE_BG = { go: "#c9f0bf", chance: "#ffe3a6", tax: "#e4d9f5", jail: "#d8deea", arena: "#ffc9b3", gojail: "#c6d5f3", land: "#fff6e3", ladder: "#bfe9f5", slide: "#ffc9d2", life: "#ffcfe4", gift: "#fff0a0", event: "#d9c9f7" };
const tileColor = (t) => (t.type === "land" ? GROUPS[t.group] : TILE_BG[t.type]);
const WAYS = ["#ff8a5c", "#5cbcec"]; // màu đường chính và lối tắt khi chọn ngã rẽ

/** Cây, hoa hoặc để trống theo vùng: đồng cỏ, đồi tím, núi tuyết; (x, z) quyết định hình nên mỗi ván vẫn khác nhau mà không cần gửi thêm gì. */
const PLANTS = [
  [["tree", "tree", "tree-pine"], ["flowers", "mushrooms"]],
  [["tree", "tree-pine", "tree-pine-small"], ["flowers-tall", "flowers"]],
  [["tree-snow", "tree-pine-snow", "tree-pine-snow-small"], ["rocks"]],
];
function decor(points, tier, parent) {
  const rand = (x, z, k) => Math.abs(Math.sin(x * 12.9 + z * 78.2 + k * 37.7) * 43758.5) % 1, spots = {};
  for (const [px, y, pz, big = 1] of points) {
    const r = rand(px, pz, 1), tall = r < 0.45 || big > 1;
    if (r > 0.65 && big === 1) continue;
    const list = PLANTS[tier][tall ? 0 : 1], name = list[(rand(px, pz, 2) * list.length) | 0];
    (spots[name] ??= []).push([px + (rand(px, pz, 3) - 0.5) * 0.4, y, pz + (rand(px, pz, 4) - 0.5) * 0.4, (tall ? 0.85 + rand(px, pz, 5) * 0.25 : 1.5) * big, rand(px, pz, 6) * 6.28]);
  }
  for (const name in spots) placeKit(name, spots[name], parent, tier === 1);
}

// sân khấu phòng chờ
const stage = new THREE.Group();
scene.add(stage);
mesh(cyl(16, 16, 0.4, 48), "#62cb8c", 0, -0.35, 0, stage);
mesh(cyl(4.6, 4.6, 0.1, 48), "#fff0d0", 0, -0.12, 0, stage);
const plantStage = () => decor([[-5.5, -4], [-3.8, -6.5], [-8, -7], [4, -6], [6, -4.2], [8.5, -7.5], [0.5, -8.5], [-6.5, -1.5], [7.5, -1.5]].map(([x, z]) => [x, -0.15, z, 1.5]), 0, stage);

/** Cáp treo (cabin chạy lên) hoặc cầu trượt (máng hồng trơn) nối hai ô khác tầng. at(t): chỗ đặt chân, t từ 0 tới 1. */
function buildLink(i) {
  const a = new THREE.Vector3(...spots[i]), b = new THREE.Vector3(...spots[tiles[i].to]), len = a.distanceTo(b), ladder = tiles[i].type === "ladder";
  const side = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize(), up = new THREE.Vector3(0, 1, 0);
  const link = { i, to: tiles[i].to, ladder, t: 0 };
  links.push(link);
  const tube = (k, h, r, color, cut = 0) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, n) => link.at(cut + ((1 - 2 * cut) * n) / 16).addScaledVector(side, k).addScaledVector(up, h))), 40, r, 8), color, 0, 0, 0, map);
  if (!ladder) {
    link.at = (t) => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t + 0.25 + Math.sin(Math.PI * t) * (0.6 + len * 0.1));
    const n = 32, pts = [], idx = [], cut = 1 / len; // chừa hai đầu để không che chữ trên ô
    for (let k = 0; k <= n; k++) {
      const p = link.at(cut + ((1 - 2 * cut) * k) / n);
      for (const s of [-0.5, 0.5]) pts.push(p.x + side.x * s, p.y, p.z + side.z * s);
      if (k < n) idx.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    }
    const floor = new THREE.BufferGeometry();
    floor.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    floor.setIndex(idx);
    floor.computeVertexNormals();
    mesh(floor, mat("#ffd9df", { side: THREE.DoubleSide }), 0, 0, 0, map).receiveShadow = false; // mặt mỏng tự đổ bóng sẽ bị vằn
    for (const k of [-0.52, 0.52]) tube(k, 0.06, 0.11, "#ffb9c4", cut);
    return;
  }
  // lên đủ cao trước rồi mới sang ngang, để cabin không đâm vào mép đảo trên
  link.at = (t) => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * THREE.MathUtils.smoothstep(t, 0, 0.4) + 0.12 + Math.sin(Math.PI * t) * 0.7);
  tube(0, 2.75, 0.035, "#cdbcaa");
  for (const p of [a, b]) { // một cột sau lưng ô, tay đòn vươn ra giữa, không che chữ
    mesh(new THREE.CapsuleGeometry(0.1, 2.7, 5, 10), "#fff3e2", p.x, p.y + 1.4, p.z - 1.05, map);
    mesh(new THREE.CapsuleGeometry(0.1, 1.05, 5, 10), "#fff3e2", p.x, p.y + 2.82, p.z - 0.52, map).rotation.x = Math.PI / 2;
  }
  const car = (link.cabin = new THREE.Group()), shell = "#ff9d7a";
  map.add(car);
  mesh(pad(1.5, 0.22, 0.35, 0.08), shell, 0, 0.08, 0, car);
  for (const x of [-0.62, 0.62]) for (const z of [-0.62, 0.62]) { // khung hở, không có mái để thấy người ngồi trong
    const foot = new THREE.Vector3(x, 0, z), top = new THREE.Vector3(0, 2.75, 0);
    mesh(cyl(0.045, 0.045, foot.distanceTo(top), 8), "#fff3e2", x / 2, 1.375, z / 2, car).quaternion.setFromUnitVectors(up, top.sub(foot).normalize());
  }
  mesh(ball(0.16), shell, 0, 2.75, 0, car);
}
/** Chỉ hố đen và hộp quà cử động, còn lại đứng yên cho đỡ rối; có người đứng thì thu nhỏ để khỏi che. */
function moveToys(now, dt) {
  const busy = new Set(avatars.map((a) => a.shown)), k = Math.min(1, dt * 8);
  tileObjs.forEach(({ toy }, i) => {
    const key = tiles[i].key;
    if (key === "hole") toy.rotation.z = Math.sin(now * 2) * 0.25;
    if (tiles[i].type === "gift") toy.position.y = spots[i][1] + 0.12 + Math.max(0, Math.sin(now * 2.6 + i)) ** 6 * 0.22;
    toy.scale.setScalar(THREE.MathUtils.lerp(toy.scale.x, busy.has(i) ? 0.65 : 1.15, k));
  });
}
/** Cabin tới đón người đứng ở ô, rảnh thì đậu yên giữa đường cho đỡ rối mắt. */
function moveLinks(dt) {
  for (const l of links) {
    if (!l.ladder) continue;
    const waiting = avatars.some((a) => a.shown === l.i);
    if (!l.busy) l.t += THREE.MathUtils.clamp((waiting ? 0 : 0.5) - l.t, -dt * 1.2, dt * 0.4);
    l.busy = false;
    l.cabin.position.copy(l.at(l.t));
  }
}

/** Đảo nổi dưới từng đường đi: mỗi ô một khối đất của bộ cảnh vật, góc khuất được lấp. Trả về chỗ trống để trồng cây. */
function buildIsland(tier) {
  const y = tier * RISE, path = tiles.filter((t) => t.tier === tier), key = (x, z) => `${x},${z}`;
  const used = new Set(path.map((t) => key(t.x, t.z))), near = new Map();
  for (const t of path) for (let dx = -1; dx < 2; dx++) for (let dz = -1; dz < 2; dz++) {
    const k = key(t.x + dx, t.z + dz);
    if (!used.has(k)) near.set(k, (near.get(k) ?? 0) + 1);
  }
  const solid = new Set([...used, ...[...near].filter(([, c]) => c >= 4).map(([k]) => k)]);
  for (const k of near.keys()) { // lấp nốt lỗ thủng bị vây từ ba phía
    const [x, z] = k.split(",").map(Number);
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => solid.has(key(x + a, z + b))).length > 2) solid.add(k);
  }
  const free = [...solid].filter((k) => !used.has(k)).map((k) => k.split(",").map(Number));
  const cells = [...path.map((t) => [t.x, t.z]), ...free];
  const size = (STEP + 1) / 2.08, [name, tall] = [["block-grass-overhang-large", 1], ["block-grass-overhang-large-tall", 2], ["block-snow-overhang-large-tall", 2]][tier];
  placeKit(name, cells.map(([x, z]) => place(x, y - 0.16 - tall * size, z).concat(size)), map, tier === 1);
  return free.map(([x, z]) => place(x, y - 0.16, z));
}

// một dòng giải thích cho từng loại ô, hiện khi rê chuột
const TILE_INFO = {
  go: "Đi qua được thưởng", chance: "Rút một thẻ hên xui", tax: "Nộp $150", jail: "Ghé thăm, không sao cả", arena: "Cả bàn vào mini game",
  gojail: "Vào tù, mất một lượt", ladder: "Cáp treo đưa lên tầng trên", slide: "Trượt xuống tầng dưới", life: "Một biến cố cuộc đời", gift: "Nhận một vật phẩm",
  hole: "Văng tới ô bất kỳ", thief: "Lấy $200 của người nhiều tiền nhất", swap: "Đổi chỗ với một người", freeze: "Mất lượt sau",
  meteor: "Phá một ô đất bất kỳ", back: "Lùi 2 đến 6 ô", landswap: "Đổi một ô đất với người khác", rich: "Mất 10% tài sản", revolution: "Chia đều tiền mặt cả bàn",
};
const cash = (n) => "$" + (n >= 10000 ? (n / 1000).toFixed(1).replace(".0", "") + "k" : n);

/** Mặt ô: miếng bo tròn một màu, nửa trên để trống đặt đồ vật, nửa dưới là chữ. Đất có chủ thì dải dưới mang màu của chủ kèm tiền thuê. */
function tileFace(t, owner, rent) {
  return canvasTexture(256, 256, (c) => {
    const base = new THREE.Color(tileColor(t)), soft = (k) => "#" + base.clone().lerp(new THREE.Color("#ffffff"), k).getHexString();
    c.beginPath(); c.roundRect(6, 6, 244, 244, 52); c.clip();
    c.fillStyle = soft(0.6); c.fillRect(0, 0, 256, 256);
    c.textAlign = "center"; c.textBaseline = "middle";
    const text = (s, y, size, color) => { c.font = `800 ${size}px 'Baloo 2', sans-serif`; c.fillStyle = color; c.fillText(s, 128, y, 216); };
    if (t.type === "land") {
      c.fillStyle = owner < 0 ? "#fffaf0" : COLORS[owner]; c.fillRect(0, 190, 256, 66);
      text(t.name, 164, 42, "#4a3a31");
      text(cash(owner >= 0 ? rent : t.price), 219, 46, owner >= 0 ? "#ffffff" : "#5b4636");
    } else text(t.name, 198, 42, "#4a3a31");
  });
}

function buildBoard() {
  if (map) dispose(map);
  map = new THREE.Group();
  board.add(map);
  links = [];
  const mid = (k) => (Math.min(...tiles.map((t) => t[k])) + Math.max(...tiles.map((t) => t[k]))) / 2, mx = mid("x"), mz = mid("z");
  place = (x, y, z) => [(x - mx) * STEP, y, (z - mz) * STEP]; // ô lưới -> tọa độ, giữa bàn là gốc
  spots = tiles.map((t) => place(t.x, t.tier * RISE, t.z));
  for (const tier of [0, 1, 2]) {
    const free = buildIsland(tier);
    if (tier === 2) { // ngôi sao vàng trên đỉnh
      const [x, y, z] = free.shift();
      placeKit("star", [[x, y + 0.1, z, 4.5]], map);
    }
    decor(free, tier, map);
  }
  // mũi tên chỉ chiều đi, nằm ở khe giữa hai ô; cứ 4 ô một mũi, riêng ngã rẽ thì lối nào cũng có
  const arrows = tiles.flatMap((t, i) => (i % 4 && t.next.length < 2 ? [] : t.next.map((j) => [spots[i], spots[j]])));
  batch(new THREE.ConeGeometry(0.26, 0.4, 3), "#ffffff", arrows, (o, [[x, y, z], [x2, , z2]]) => {
    o.position.set((x + x2) / 2, y + 0.17, (z + z2) / 2);
    o.rotation.set(Math.PI / 2, 0, -Math.atan2(x2 - x, z2 - z));
    o.scale.z = 0.3;
  }, map);
  tiles.forEach((t, i) => t.to != null && buildLink(i));
  pads = batch(pad(2.26, 0.42, 0.5, 0.12), "#ffffff", spots, (o, [x, y, z]) => { o.position.set(x, y + 0.1, z); return "#ffffff"; }, map);
  tileObjs = tiles.map((t, i) => {
    const [x, y, z] = spots[i];
    const top = mesh(new THREE.PlaneGeometry(2, 2), mat("#ffffff", { map: tileFace(t, -1, 0), transparent: true }), x, y + 0.115, z, map);
    top.rotation.x = -Math.PI / 2;
    top.castShadow = false;
    const houses = new THREE.Group();
    houses.position.set(x, y + 0.1, z - 0.85);
    map.add(houses);
    const toy = prop(artOf(t), 1.15, x, y + 0.12, z - 0.45, map);
    toy.rotation.x = -0.3; // ngả ra sau cho camera trên cao thấy mặt trước
    toy.visible = t.to == null; // ô cáp treo, cầu trượt đã có đồ thật
    return { houses, top, toy, face: "-1,0" };
  });
}
function updateBoard() {
  S.owner.forEach((o, i) => {
    const obj = tileObjs[i], { houses } = obj, face = `${o},${S.rent[i]}`;
    if (obj.face !== face) { // đổi chủ hoặc tiền thuê tăng
      const m = obj.top.material;
      m.map.dispose();
      m.map = tileFace(tiles[i], o, S.rent[i]);
      obj.face = face;
    }
    if (o < 0) _c.set(tileColor(tiles[i])).multiplyScalar(0.86); else _c.set(COLORS[o]); // gối mang màu chủ đất
    pads.setColorAt(i, _c);
    if (houses.children.length !== S.level[i] * 2) {
      [...houses.children].forEach(dispose);
      for (let k = 0; k < S.level[i]; k++) {
        const [hx, hz] = [[-0.86, 0.1], [0.86, 0.1], [-0.86, 0.55]][k]; // đứng hai bên công trình
        mesh(box(0.32, 0.28, 0.3), "#fffaf0", hx, 0.14, hz, houses);
        mesh(new THREE.ConeGeometry(0.29, 0.24, 4), "#ff7d6b", hx, 0.4, hz, houses).rotation.y = Math.PI / 4;
      }
    }
  });
  pads.instanceColor.needsUpdate = true;
}
/** Ở ngã rẽ: mũi tên nhún trên ô đầu mỗi lối, vòng sáng ở ô sẽ dừng. */
const forkMarks = new THREE.Group();
board.add(forkMarks);
function markFork() {
  [...forkMarks.children].forEach(dispose);
  if (S.phase !== "fork") return;
  S.offer.ways.forEach(({ to, end }, k) => {
    const glow = () => mat(WAYS[k], { emissive: WAYS[k], emissiveIntensity: 0.45 });
    const arrow = mesh(new THREE.ConeGeometry(0.45, 0.8, 20), glow(), spots[to][0], spots[to][1] + 1.2, spots[to][2], forkMarks);
    arrow.rotation.x = Math.PI;
    arrow.userData.y = arrow.position.y;
    if (end >= 0) mesh(new THREE.TorusGeometry(1.1, 0.12, 10, 36), glow(), spots[end][0], spots[end][1] + 0.2, spots[end][2], forkMarks).rotation.x = Math.PI / 2;
  });
}

const tray = new THREE.Group(); // khay xúc xắc gắn vào camera, luôn ở góc phải dưới màn hình
camera.add(tray);
scene.add(camera);
tray.rotation.x = 0.85;
tray.scale.setScalar(0.4);
mesh(cyl(2.2, 2.2, 0.1), "#fff0d0", 0, -0.09, 0, tray);
const dice = [0, 1].map((k) => {
  const faces = [1, 6, 2, 5, 3, 4].map((n) => mat("#ffffff", { map: canvasTexture(128, 128, (c) => {
    c.fillStyle = "#fff"; c.fillRect(0, 0, 128, 128);
    c.fillStyle = n === 1 ? "#d8433b" : "#5b4636";
    const a = 32, b = 64, e = 96;
    const at = { 1: [[b, b]], 2: [[a, a], [e, e]], 3: [[a, a], [b, b], [e, e]], 4: [[a, a], [a, e], [e, a], [e, e]], 5: [[a, a], [a, e], [b, b], [e, a], [e, e]], 6: [[a, a], [a, b], [a, e], [e, a], [e, b], [e, e]] };
    for (const [x, y] of at[n]) { c.beginPath(); c.arc(x, y, n === 1 ? 19 : 13, 0, 7); c.fill(); }
  }) }));
  return mesh(box(1.1, 1.1, 1.1), faces, k * 1.8 - 0.9, 0.5, 0, tray);
});
const DIE_ROT = { 1: [0, 0, Math.PI / 2], 2: [0, 0, 0], 3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0], 5: [Math.PI, 0, 0], 6: [0, 0, -Math.PI / 2] };
tray.traverse((o) => (o.castShadow = o.receiveShadow = false));
let diceStart = -9;

// giữ chuột (hoặc ngón tay) trên xúc xắc để lắc, thả ra để ném
const diceHit = mesh(box(4, 2, 2.4), "#ffffff", 0, 0.8, 0, tray); // vùng bấm rộng hơn xúc xắc cho dễ trúng
diceHit.visible = false;
const ray = new THREE.Raycaster();
let shaking = false;
const canRoll = () => entered && S?.phase === "roll" && S.turn === S.you;
const onDice = (e) => {
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  return canRoll() && ray.intersectObject(diceHit).length > 0;
};
const tileAt = (e) => entered && board.visible && (ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera), ray.intersectObject(pads)[0]);
const view = renderer.domElement;
view.addEventListener("click", (e) => { // bấm thẳng vào ô để chọn ngã rẽ
  const way = S?.phase === "fork" && S.turn === S.you ? S.offer.ways.findIndex((w) => [w.to, w.end].includes(tileAt(e)?.instanceId)) : -1;
  if (way >= 0) send({ t: "fork", way });
});
view.style.touchAction = "none";
view.addEventListener("pointerdown", (e) => {
  if (!onDice(e)) return;
  shaking = true;
  view.setPointerCapture(e.pointerId);
});
view.addEventListener("pointermove", (e) => {
  const dice = onDice(e), tip = $("#tip");
  view.style.cursor = shaking ? "grabbing" : dice ? "grab" : "";
  const hit = !dice && tileAt(e);
  tip.hidden = !hit;
  if (!hit) return;
  const i = hit.instanceId, t = tiles[i], o = S.owner[i];
  const text = t.type !== "land" ? TILE_INFO[t.key ?? t.type] : o < 0 ? `Chưa có chủ, giá $${t.price}` : `Của ${S.players[o].name}, thuê $${S.rent[i]}`;
  tip.replaceChildren(el("b", { textContent: t.name }), text);
  tip.style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - 240)}px, ${Math.max(8, e.clientY - 62)}px)`;
});
view.addEventListener("pointerleave", () => ($("#tip").hidden = true));
view.addEventListener("pointerup", () => {
  if (shaking && canRoll()) send({ t: "roll" });
  shaking = false;
  view.style.cursor = "";
});
view.addEventListener("pointercancel", () => (shaking = false));
let zoom = 1;
view.addEventListener("wheel", (e) => (zoom = Math.min(4.5, Math.max(0.7, zoom * (e.deltaY > 0 ? 1.12 : 0.89)))), { passive: true });

/* ---------- sân mini game: mỗi game trả về hàm cập nhật ---------- */
// mỗi game một chủ đề: land là vùng đất (0 cỏ, 1 tím, 2 tuyết), floor là hai màu sàn + hoa văn, wall là hàng rào, props là cảnh vật quanh sân. deep: sân lơ lửng trên cao
const GRASS = ["#8adba8", "#74d096"], VIOLET = ["#c5abf3", "#b393ec"], SNOW = ["#dfeafb", "#c3d6f3"], SAND = ["#f8d3ab", "#f3bf8f"];
const WOODS = ["tree", "tree", "tree-pine", "mushrooms", "flowers"], DUSK = ["tree", "tree-pine", "tree-pine-small", "flowers-tall"], ICE = ["tree-snow", "tree-pine-snow", "tree-pine-snow-small", "rocks"];
const THEMES = {
  crumble: { land: 1, sky: "#c9b8f5", ground: "#ff8a5c", deep: 1, floor: [...SAND, "check"], props: [...DUSK, "rocks"] },
  sumo: { land: 0, sky: "#a5dff0", ground: "#62cb8c", deep: 1, floor: [...SAND, "rings"], props: ["crowd", "crowd", "tree"] },
  coins: { land: 0, sky: "#a5dff0", ground: "#62cb8c", floor: [...GRASS, "check"], wall: "hedge", props: WOODS },
  sweeper: { land: 1, sky: "#c9b8f5", ground: "#8f68d8", deep: 1, floor: [...VIOLET, "rings"], props: DUSK },
  bomb: { land: 1, sky: "#c9b8f5", ground: "#a071dc", floor: [...VIOLET, "check"], wall: "hedge", props: [...DUSK, "rocks"] },
  paint: { land: 0, sky: "#a5dff0", ground: "#62cb8c", floor: ["#cfd6e4", "#b9c2d6", "check"], wall: "fence-straight", props: WOODS },
  meteors: { land: 0, sky: "#ffd9b0", ground: "#e79b66", floor: [...SAND, "cracks"], wall: "fence-straight", props: ["rocks", "rocks", "mushrooms", "tree-pine"] },
  hill: { land: 0, sky: "#a5dff0", ground: "#62cb8c", floor: [...GRASS, "check"], wall: "fence-straight", props: WOODS },
  crown: { land: 1, sky: "#c9b8f5", ground: "#a071dc", floor: [...VIOLET, "check"], wall: "hedge", props: DUSK },
  bulls: { land: 0, sky: "#ffe2b8", ground: "#e79b66", deep: 1, floor: [...SAND, "rings"], props: ["crowd", "crowd", "rocks"] },
  storm: { land: 2, sky: "#bcd3ec", ground: "#8fb2d8", deep: 1, floor: [...SNOW, "rings"], props: ICE },
  pinball: { land: 1, sky: "#b7a3ee", ground: "#7d58c9", floor: ["#9a7be0", "#8a69d6", "check"], wall: "hedge", props: DUSK },
  redlight: { land: 0, sky: "#a5dff0", ground: "#62cb8c", floor: [...GRASS, "stripes"], wall: "fence-straight", props: ["crowd", ...WOODS] },
  snowball: { land: 2, sky: "#bcd3ec", ground: "#e8eef8", floor: [...SNOW, "check"], wall: "fence-straight", props: ICE },
  colors: { land: 1, sky: "#c9b8f5", ground: "#8f68d8", deep: 1, floor: [...VIOLET, "check"], props: ["crowd", ...DUSK] },
  walls: { land: 0, sky: "#a5dff0", ground: "#62cb8c", deep: 1, floor: [...GRASS, "stripes"], props: ["crowd", ...WOODS] },
  goals: { land: 0, sky: "#a5dff0", ground: "#62cb8c", floor: [...GRASS, "stripes"], wall: "hedge", props: ["crowd", "crowd", "tree"] },
  balloon: { land: 1, sky: "#c9b8f5", ground: "#a071dc", floor: [...VIOLET, "check"], wall: "hedge", props: DUSK },
  moles: { land: 0, sky: "#ffe2b8", ground: "#e79b66", floor: [...SAND, "check"], wall: "fence-straight", props: ["rocks", "mushrooms", "tree", "tree-pine"] },
  chicks: { land: 0, sky: "#a5dff0", ground: "#62cb8c", floor: [...GRASS, "check"], wall: "fence-straight", props: WOODS },
  simon: { land: 1, sky: "#c9b8f5", ground: "#a071dc", floor: [...VIOLET, "stripes"], wall: "hedge", props: ["crowd", ...DUSK] },
};
let theme = THEMES.crumble;
const pickOne = (list) => list[(Math.random() * list.length) | 0];

function floorTop() {
  const [a, b, kind] = theme.floor;
  return mat("#ffffff", { map: canvasTexture(512, 512, (c) => {
    c.fillStyle = a;
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = c.strokeStyle = b;
    if (kind === "check") for (let i = 0; i < 100; i++) (((i / 10) | 0) + i) % 2 && c.fillRect((i % 10) * 51.2, ((i / 10) | 0) * 51.2, 51.2, 51.2);
    if (kind === "stripes") for (let i = 0; i < 10; i += 2) c.fillRect(0, i * 51.2, 512, 51.2);
    if (kind === "rings") for (let r = 250; r > 0; r -= 56) { c.lineWidth = 26; c.beginPath(); c.arc(256, 256, r, 0, 7); c.stroke(); }
    if (kind === "cracks") for (let i = 0; i < 40; i++) {
      let x = Math.random() * 512, y = Math.random() * 512;
      c.lineWidth = 2 + Math.random() * 6;
      c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 4; k++) c.lineTo((x += Math.random() * 90 - 45), (y += Math.random() * 90 - 45));
      c.stroke();
    }
    if (kind === "rings") return;
    c.strokeStyle = "#ffffff90"; c.lineWidth = 9; c.strokeRect(16, 16, 480, 480); // viền sân và ngôi sao giữa sân
    c.beginPath(); c.arc(256, 256, 84, 0, 7); c.stroke();
    c.fillStyle = "#ffffff70"; c.beginPath();
    for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, q = k % 2 ? 27 : 60; c.lineTo(256 + Math.cos(a) * q, 256 + Math.sin(a) * q); }
    c.fill();
  }) });
}
const floorBox = (g, w, h, y) => { const side = mat("#c9744c"); return mesh(box(w, h, w), [side, side, floorTop(), side, side, side], 0, y, 0, g); };
const floorCyl = (g, a, b, h) => { const side = mat(theme.floor[1]); return mesh(cyl(a, b, h, 48), [side, floorTop(), side], 0, -h / 2, 0, g); };

/** Cảnh vật quanh sân; sân lơ lửng thì mỗi món đứng trên một hòn đảo nhỏ. Khán giả là các con thú chọn ngẫu nhiên. Trả về hàm cập nhật theo khung hình. */
const blockOf = () => (theme.land === 2 ? "block-snow-large" : "block-grass-large");
function decorate(g, half) {
  const base = theme.deep ? -1.6 : -0.65, spots = {}, violet = theme.land === 1, fans = [];
  const fan = (x, y, z) => { const pet = buildAnimal((Math.random() * ANIMALS.length) | 0); pet.position.set(x, y, z); pet.rotation.y = Math.atan2(-x, -z); g.add(pet); fans.push(pet); };
  const land = mesh(new THREE.CircleGeometry(90, 48), theme.ground, 0, theme.deep ? -8 : -0.66, 0, g);
  land.rotation.x = -Math.PI / 2;
  for (let n = 0; n < 26; n++) {
    const a = ((n + Math.random() * 0.6) / 26) * Math.PI * 2, r = half * (theme.deep ? 1.35 : 1.5) + 0.6 + Math.random() * 6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const name = pickOne(theme.props), small = kitSmall.has(name);
    if (theme.deep) (spots[blockOf()] ??= []).push([x, base - 1.3, z, 1.3, a]);
    if (name === "crowd") {
      fan(x, base, z);
    } else (spots[name] ??= []).push([x, base, z, (small ? 2.6 : 1.4) * (0.85 + Math.random() * 0.35), Math.random() * 6.28]);
  }
  // đồi phía xa, chừa phía trước để không che camera
  const hill = (theme.land === 2 ? "block-snow" : "block-grass") + "-overhang-large-tall", low = theme.deep ? -8 : -0.7;
  for (let n = 0; n < 15; n++) {
    const a = Math.PI * (0.93 + (1.14 * (n + Math.random() * 0.5)) / 15), r = half * 1.5 + 11 + Math.random() * 9, size = 2.4 + Math.random() * 2.6, x = Math.cos(a) * r, z = Math.sin(a) * r, y = low - size * (0.5 + Math.random());
    (spots[hill] ??= []).push([x, y, z, size, Math.random() * 6.28]);
    (spots[ICE.includes(theme.props[0]) ? "tree-pine-snow" : "tree-pine"] ??= []).push([x, y + size * 2, z, 1.5 + Math.random(), 0]);
  }
  if (!theme.deep) { // khán đài hai bậc sau sân và dây cờ
    const back = -(half + 3.4);
    for (let k = 0; k < 9; k++) {
      (spots.platform ??= []).push([(k - 4) * 2.4, -0.65, back, [2.4, 3, 2.2]], [(k - 4) * 2.4, -0.65, back - 2.1, [2.4, 8, 2.2]]);
      if (k % 2) fan((k - 4) * 2.4, -0.02, back); else fan((k - 4) * 2.4, 1.02, back - 2.1);
    }
    const w = half + 0.9, flags = Array.from({ length: 17 }, (_, k) => (k / 8 - 1) * w), sag = (x) => 2.7 - (1 - (x / w) ** 2) * 0.7, at = -(half + 1);
    for (const x of [-w, w]) mesh(cyl(0.1, 0.12, 3.2, 8), "#c9744c", x, 1.2, at, g);
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(flags.map((x) => new THREE.Vector3(x, sag(x), at))), 32, 0.03, 5), "#fff6e6", 0, 0, 0, g);
    batch(new THREE.ConeGeometry(0.32, 0.6, 3), "#ffffff", flags.slice(1, -1), (o, x) => { o.position.set(x, sag(x) - 0.32, at); o.rotation.set(Math.PI, 0, 0); o.scale.z = 0.15; return ["#ff7a6b", "#ffd04d", "#6dbcf0", "#93d49b", "#c9a3ee"][Math.round(x * 3 + 90) % 5]; }, g);
  }
  for (const name in spots) placeKit(name, spots[name], g, violet && name !== "platform");
  // mây trôi phía xa, sân lơ lửng thì mây nằm bên dưới
  const puffs = Array.from({ length: 8 }, (_, n) => [(n - 3.5) * 9 + Math.random() * 4, theme.deep ? -6 : 3 + Math.random() * 3, theme.deep ? Math.random() * 40 - 28 : -half - 22 - Math.random() * 8, 1 + Math.random()]);
  const cloud = batch(ball(1), "#ffffff", puffs.flatMap((p) => [[0, 0, 1], [1.1, -0.1, 0.7], [-1.1, -0.1, 0.75]].map((q) => [p, q])), () => {}, g);
  cloud.castShadow = cloud.receiveShadow = cloud.frustumCulled = false;
  // hạt bay trong không khí: cánh hoa, đom đóm hoặc tuyết
  const kind = theme.land, dust = Array.from({ length: 70 }, () => [Math.random() * 44 - 22, Math.random() * 9, Math.random() * 40 - 24, Math.random() * 6]);
  const motes = batch(kind ? ball(1) : new THREE.PlaneGeometry(1, 0.6), "#ffffff", dust, (o, [, , , r]) => (kind === 2 ? "#ffffff" : kind ? "#fff3a8" : ["#ffb3c6", "#fff0b8", "#ffffff"][(r | 0) % 3]), g);
  motes.material.side = THREE.DoubleSide;
  if (kind === 1) motes.material.emissive.set("#ffe27a");
  motes.castShadow = motes.receiveShadow = motes.frustumCulled = false;
  return (now, dt) => {
    fans.forEach((f, i) => f.userData.act(i % 3 ? "dance" : "gesture-positive", dt));
    let n = 0;
    for (const [x, y, z, s] of puffs) for (const [dx, dy, r] of [[0, 0, 1], [1.1, -0.1, 0.7], [-1.1, -0.1, 0.75]]) {
      _o.position.set(((x + now * 0.7 + 45) % 90) - 45 + dx * s, y + dy * s, z);
      _o.rotation.set(0, 0, 0);
      _o.scale.set(r * s, r * s * 0.6, r * s * 0.8);
      _o.updateMatrix();
      cloud.setMatrixAt(n++, _o.matrix);
    }
    cloud.instanceMatrix.needsUpdate = true;
    dust.forEach(([x, y, z, r], i) => {
      _o.position.set(x + Math.sin(now * 0.8 + r) * 1.2, kind === 1 ? y * 0.5 + Math.sin(now + r * 3) * 0.6 : (((y - now * (kind ? 1.6 : 0.8)) % 9) + 9) % 9, z);
      _o.rotation.set(now + r, r, now * 0.7);
      _o.scale.setScalar(kind === 1 ? 0.06 + Math.sin(now * 3 + r) * 0.03 : kind ? 0.07 : 0.17);
      _o.updateMatrix();
      motes.setMatrixAt(i, _o.matrix);
    });
    motes.instanceMatrix.needsUpdate = true;
  };
}
const kitSmall = new Set(["flowers", "flowers-tall", "mushrooms", "rocks"]);
/** Lấp đầy một khối va chạm bằng các món của bộ cảnh vật, co giãn cho khít. stack: xếp chồng thay vì kéo cao. */
function fillBox(name, [x, z, w, d, bottom, top], g, stack) {
  const size = kitSize(name), W = w * 2, D = d * 2, H = top - bottom, u = Math.min(W, D), nx = Math.round(W / u), nz = Math.round(D / u), ny = stack ? Math.max(1, Math.round(H / u)) : 1, spots = [];
  const fit = [W / nx / size.x, H / ny / size.y, D / nz / size.z];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (let k = 0; k < ny; k++) spots.push([x - w + ((i + 0.5) * W) / nx, bottom + (k * H) / ny, z - d + ((j + 0.5) * D) / nz, fit]);
  placeKit(name, spots, g, theme.land === 1);
}

/** Dựng khối, bụi rậm, bệ nhún, cổng dịch chuyển. Trả về hàm cập nhật theo khung hình. */
function buildTerrain(g, map) {
  for (const b of map.blocks) {
    const [, , , , bottom, top] = b;
    if (bottom) fillBox("platform", b, g); // cầu gỗ
    else if (top > 2.5) fillBox("crate", b, g, true); // tường cao
    else fillBox(blockOf(), b, g);
  }
  const bushes = map.bushes.map(([x, z]) => {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    g.add(b);
    const leaves = placeKit(theme.land === 2 ? "tree-snow" : "tree", [[0, -2.15, 0, 2.4]], b, theme.land === 0).map((m) => m.material); // tán cây chạm đất, thân chìm dưới sàn; màu ngược với sân cho dễ thấy chỗ núp
    leaves.forEach((m) => (m.transparent = true));
    return { b, leaves };
  });
  const pads = map.pads.map(([x, z]) => { const p = new THREE.Group(); p.position.set(x, 0, z); placeKit("spring", [[0, 0, 0, [2.3, 1.2, 2.3]]], p); g.add(p); return p; });
  const portals = map.portals.map(([x, z]) => {
    mesh(cyl(0.8, 0.8, 0.06), mat("#7b2ff7", { emissive: "#7b2ff7", emissiveIntensity: 0.8 }), x, 0.04, z, g);
    const t = mesh(new THREE.TorusGeometry(0.8, 0.12, 6, 7), mat("#ff7af5", { emissive: "#ff3df2", emissiveIntensity: 0.6 }), x, 0.15, z, g);
    t.rotation.x = Math.PI / 2;
    return t;
  });
  return (now) => {
    pads.forEach((p, i) => (p.scale.y = 0.8 + Math.abs(Math.sin(now * 5 + i)) * 0.5));
    portals.forEach((p) => (p.rotation.z = now * 2));
    for (const { b, leaves } of bushes) {
      let mine = false, rustle = false;
      snap.b.forEach((q, i) => {
        if (!q[8] || Math.hypot(q[0] - b.position.x, q[2] - b.position.z) > 1.5) return;
        if (i === S.you) mine = true;
        const a = avatars[i]?.group.position;
        if (a && Math.hypot(q[0] - a.x, q[2] - a.z) > 0.05) rustle = true; // có người cựa quậy thì bụi rung
      });
      leaves.forEach((m) => (m.opacity = mine ? 0.4 : 1));
      b.rotation.z = rustle ? Math.sin(now * 30) * 0.09 : 0;
    }
  };
}

/** Bom rơi và bò húc, dùng chung cho mọi sân. */
function buildHazards(g) {
  const bombs = pool(g, ([, x, z, , h]) => {
    const m = new THREE.Group();
    m.position.set(x, h, z);
    m.userData.bomb = new THREE.Group();
    placeKit("bomb", [[0, -0.5, 0, 2.3]], m.userData.bomb);
    m.add(m.userData.bomb);
    m.userData.ring = mesh(new THREE.RingGeometry(1.9, 2.3, 32), mat("#ff2d20", { transparent: true, emissive: "#ff2d20", emissiveIntensity: 0.5 }), 0, 0.06, 0, m);
    m.userData.ring.rotation.x = -Math.PI / 2;
    return m;
  }, (m) => boom(m.position.x, m.position.z, 2.3, m.position.y));
  const bulls = pool(g, ([, , , dx, dz]) => {
    const m = buildAnimal(ANIMALS.findIndex(([id]) => id === "cow"));
    m.rotation.y = Math.atan2(dx, dz);
    return m;
  });
  let last = 0;
  return (now) => {
    const dt = Math.min(0.1, now - last);
    last = now;
    bombs(snap.bombs, (m, [, , , left]) => {
      m.userData.bomb.position.y = 0.5 + left * 9;
      m.userData.ring.scale.setScalar(0.35 + 0.65 * Math.min(1, 1.5 - left));
    });
    bulls(snap.bulls, (m, [, x, z]) => { m.position.set(x, 0, z); m.userData.act("run", dt * 1.6); });
  };
}

const ARENAS = {
  crumble(g) {
    const N = 11, s = 1.7;
    const size = (s * 0.97) / 2.08, at = (i) => [((i % N) - 5) * s, 0, (((i / N) | 0) - 5) * s], fall = new Float32Array(N * N);
    const cells = placeKit("block-grass-large", [...Array(N * N)].map((_, i) => { const [x, , z] = at(i); return [x, -size, z, size]; }), g);
    const paint = (i, c) => cells.forEach((m) => { m.setColorAt(i, _c.set(c)); m.instanceColor.needsUpdate = true; });
    for (let i = 0; i < N * N; i++) paint(i, (i + ((i / N) | 0)) % 2 ? "#ffffff" : "#e6efe6");
    const state = Array(N * N).fill("0"), M = new THREE.Matrix4();
    return (x, dt) => {
      for (let i = 0; i < N * N; i++) {
        if (x[i] !== state[i]) { state[i] = x[i]; if (x[i] === "1") paint(i, "#ff7a5c"); }
        if (x[i] === "0" || fall[i] < -14) continue;
        fall[i] = x[i] === "1" ? -0.05 - Math.random() * 0.06 : fall[i] - dt * 14;
        const [px, , pz] = at(i);
        for (const m of cells) m.setMatrixAt(i, M.makeScale(size, size, size).setPosition(px, fall[i] < -14 ? -999 : fall[i] - size, pz));
      }
      cells.forEach((m) => (m.instanceMatrix.needsUpdate = true));
    };
  },
  sumo(g) {
    const p = floorCyl(g, 1, 0.9, 1);
    const ring = mesh(new THREE.TorusGeometry(0.97, 0.03, 8, 64), "#d8433b", 0, 0.02, 0, g);
    ring.rotation.x = Math.PI / 2;
    const size = (x) => { p.scale.set(x, 1, x); ring.scale.set(x, x, 1); };
    size(9);
    return size;
  },
  coins(g) {
    square(g);
    const live = new Map();
    return (x, dt) => {
      const seen = new Set();
      for (const [id, kind, px, py, pz] of x) {
        seen.add(id);
        let m = live.get(id);
        if (!m) {
          m = new THREE.Group();
          if (kind === "coin") placeKit("coin-gold", [[0, -0.5, 0, 2.6]], m);
          else if (kind === "gem") placeKit("jewel", [[0, -0.5, 0, 2.8]], m);
          else {
            placeKit("bomb", [[0, -0.45, 0, 2.1]], m);
            m.userData.mark = mesh(new THREE.CircleGeometry(2, 32), mat("#d8433b", { transparent: true, opacity: 0.35 }), px, 0.03, pz, g);
            m.userData.mark.rotation.x = -Math.PI / 2;
            m.userData.mark.castShadow = false;
          }
          live.set(id, m);
          g.add(m);
        }
        m.position.set(px, py + 0.2, pz);
        m.rotation.y += dt * 3;
      }
      for (const [id, m] of live) if (!seen.has(id)) {
        if (m.userData.mark) { boom(m.position.x, m.position.z, 2); dispose(m.userData.mark); }
        dispose(m);
        live.delete(id);
      }
    };
  },
  sweeper(g) {
    floorCyl(g, 9, 8.4, 1);
    placeKit("pipe", [[0, 0, 0, [3.2, 3.4, 3.2]]], g);
    const bars = ["#ff7a5c", "#ffc53d"].map((c) => {
      const b = new THREE.Group();
      mesh(box(18, 0.4, 0.4), c, 0, 0.3, 0, b);
      b.visible = false;
      g.add(b);
      return b;
    });
    return (x) => bars.forEach((b, i) => { b.visible = i < x.length; b.rotation.y = -(x[i] ?? 0); });
  },
  bomb(g) {
    square(g);
    const b = new THREE.Group();
    placeKit("bomb", [[0, -0.45, 0, 1.9]], b);
    const spark = mesh(ball(0.13), mat("#ffb000", { emissive: "#ff7a00", emissiveIntensity: 1.5 }), 0, 0.62, 0, b);
    g.add(b);
    let last = null;
    return ([holder, fuse], dt, now) => {
      if (last && fuse > last.fuse) boom(last.x, last.z, 2.5);
      const p = avatars[holder]?.group.position;
      if (!p) return;
      b.position.set(p.x, p.y + 3.3, p.z);
      b.scale.setScalar(1 + (fuse < 3 ? 0.25 : 0.08) * Math.sin(now * (fuse < 3 ? 25 : 8)));
      spark.visible = Math.sin(now * 30) > 0;
      last = { fuse, x: p.x, z: p.z };
    };
  },
  paint(g) {
    square(g);
    const N = 14, s = 18 / N;
    const cells = [...Array(N * N)].map((_, i) => mesh(box(s * 0.94, 0.06, s * 0.94), "#f6f7f9", (i % N + 0.5) * s - 9, 0, (((i / N) | 0) + 0.5) * s - 9, g));
    return (x) => cells.forEach((c, i) => c.material.color.set(x[i] === "." ? "#f6f7f9" : COLORS[x[i]]));
  },
};
/** Giữ danh sách vật thể khớp với server theo id (phần tử đầu tiên). */
function pool(g, make, gone) {
  const live = new Map();
  return (list, update) => {
    const seen = new Set(list.map((e) => e[0]));
    for (const e of list) {
      let m = live.get(e[0]);
      if (!m) { m = make(e); live.set(e[0], m); g.add(m); }
      update(m, e);
    }
    for (const [id, m] of live) if (!seen.has(id)) { gone?.(m); dispose(m); live.delete(id); }
  };
}
Object.assign(ARENAS, {
  meteors(g) {
    square(g);
    const sync = pool(g, ([, x, z, r]) => {
      const m = new THREE.Group();
      m.position.set(x, 0, z);
      m.userData = { r, rock: mesh(new THREE.IcosahedronGeometry(r * 0.6), mat("#b5603f", { emissive: "#e0521c", emissiveIntensity: 0.45, flatShading: true }), 0, 9, 0, m) };
      const ring = mesh(new THREE.CircleGeometry(r, 32), mat("#d8291f", { transparent: true, opacity: 0.2 }), 0, 0.03, 0, m);
      ring.rotation.x = -Math.PI / 2;
      ring.castShadow = false;
      m.userData.ring = ring;
      return m;
    }, (m) => boom(m.position.x, m.position.z, m.userData.r));
    return (x, dt, now) => sync(x, (m, [, , , , left]) => {
      m.userData.rock.position.y = left * 11;
      m.userData.rock.rotation.set(now * 4, now * 3, 0);
      m.userData.ring.material.opacity = 0.2 + (1 - left / 1.4) * 0.6;
    });
  },
  hill(g) {
    square(g);
    const zone = mesh(cyl(2.8, 2.8, 4, 48), mat("#ffd43b", { emissive: "#ffb000", emissiveIntensity: 0.5, transparent: true, opacity: 0.4, depthWrite: false }), 0, 2, 0, g);
    zone.castShadow = false;
    const flag = new THREE.Group();
    placeKit("flag", [[0, 0, 0, 3.2]], flag);
    g.add(flag);
    return ([x, z], dt, now) => { zone.position.set(x, 2, z); flag.position.set(x, 4, z); flag.rotation.y = Math.sin(now * 2) * 0.4; zone.material.opacity = 0.38 + Math.sin(now * 6) * 0.1; };
  },
  crown(g) {
    square(g);
    const c = new THREE.Group();
    prop("crown", 0.85, 0, -0.2, 0, c);
    g.add(c);
    return ([holder, x, y, z], dt, now) => {
      const p = avatars[holder]?.group.position;
      c.visible = !p || !snap.b[holder][8] || holder === S.you; // núp bụi thì vương miện cũng khuất
      c.position.set(p?.x ?? x, p ? p.y + 2.9 * avatars[holder].group.scale.x : y + 0.8, p?.z ?? z);
      c.rotation.y = now * 2;
      c.scale.setScalar(p ? 1.2 : 1.8);
    };
  },
  bulls(g) {
    floorBox(g, 18, 1, -0.5);
    return () => {}; // đàn bò vẽ ở buildHazards
  },
  storm(g) {
    floorCyl(g, 8.5, 7.8, 1);
    const arrow = new THREE.Group(); // mũi tên chỉ hướng gió, dài theo sức gió
    mesh(box(0.5, 0.05, 2), "#2f80ed", 0, 0.04, 0, arrow);
    mesh(new THREE.ConeGeometry(0.7, 1, 3), "#2f80ed", 0, 0.04, 1.5, arrow).rotation.x = Math.PI / 2;
    g.add(arrow);
    const snow = [...Array(60)].map(() => mesh(box(0.08, 0.08, 0.7), "#ffffff", Math.random() * 24 - 12, Math.random() * 4 + 0.3, Math.random() * 24 - 12, g));
    return ([wx, wz], dt) => {
      const a = Math.atan2(wx, wz), w = Math.hypot(wx, wz);
      arrow.rotation.y = a;
      arrow.scale.set(1, 1, 0.5 + w / 8);
      for (const f of snow) {
        f.rotation.y = a;
        f.position.x += wx * dt * 1.6;
        f.position.z += wz * dt * 1.6;
        for (const k of ["x", "z"]) if (Math.abs(f.position[k]) > 12) f.position[k] *= -0.98;
      }
    };
  },
  pinball(g) {
    square(g);
    const balls = [];
    return (x, dt, now) => x.forEach(([bx, bz, age], i) => {
      const m = (balls[i] ??= mesh(ball(0.7), mat(["#ff4d6d", "#7cf29c", "#ffd43b", "#4dabf7"][i % 4], { roughness: 0.25 }), 0, 0, 0, g));
      m.position.set(bx, 0.7 * age, bz);
      m.scale.setScalar(Math.max(0.05, age));
    });
  },
  redlight(g) {
    square(g);
    for (let k = 0; k < 24; k++) mesh(box(0.8, 0.04, 0.8), k % 2 ? "#5b4636" : "#ffffff", ((k % 12) - 5.5) * 1.6 + ((k / 12) | 0) * 0.8 - 0.4, 0, -8.4 - ((k / 12) | 0) * 0.8, g);
    mesh(box(19, 0.04, 0.15), "#ffffff", 0, 0, 7.7, g);
    placeKit("flag", [[-9, 0, -8.8, 3], [8.2, 0, -8.8, 3]], g); // cờ ở vạch đích
    const glow = mesh(box(19, 0.02, 15.4), mat("#e5484d", { transparent: true, opacity: 0.35 }), 0, 0.01, 0, g);
    glow.castShadow = false;
    mesh(box(5.4, 1.7, 0.6), "#5b4636", 0, 0.9, -10.6, g);
    const lamps = ["red", "yellow", "green"].map((c, k) => [c, mesh(ball(0.62), "#333", (k - 1) * 1.6, 0.95, -10.2, g)]);
    const COLOR = { red: "#ff3b30", yellow: "#ffd60a", green: "#34d058" };
    return (light) => {
      glow.visible = light === "red";
      for (const [c, m] of lamps) { m.material.color.set(c === light ? COLOR[c] : "#39424e"); m.material.emissive.set(c === light ? COLOR[c] : "#000000"); }
    };
  },
});
/** Mảng vật thể không có id (đếm theo thứ tự): make tạo cái thứ i. */
const row = (g, make) => { const list = []; return (n) => { while (list.length < n) { const m = make(list.length); g.add(m); list.push(m); } list.forEach((m, i) => (m.visible = i < n)); return list; }; };
/** Vùng tròn màu trên sàn kèm lá cờ. */
function zoneMark(g, x, z, r, color) {
  const m = mesh(cyl(r, r, 0.06, 40), mat(color, { transparent: true, opacity: 0.75 }), x, 0.02, z, g);
  m.castShadow = false;
  mesh(new THREE.TorusGeometry(r, 0.09, 8, 44), color, x, 0.06, z, g).rotation.x = Math.PI / 2;
  return m;
}
const CALLS = [["ĐỎ", "#ff6f6f"], ["XANH", "#5aa9f0"], ["VÀNG", "#ffd04d"], ["TÍM", "#a97be8"]]; // màu được gọi trong game Đúng màu
const ORDERS = { up: "LÊN", down: "XUỐNG", left: "TRÁI", right: "PHẢI", jump: "SPACE", stop: "ĐỪNG BẤM" };
Object.assign(ARENAS, {
  snowball(g) {
    square(g);
    const sync = pool(g, () => mesh(ball(0.36), "#ffffff", 0, 0, 0));
    return (x, dt, now) => sync(x, (m, [, px, py, pz]) => { m.position.set(px, py, pz); m.rotation.x = now * 9; });
  },
  colors(g) {
    const N = 6, s = 3, at = (i) => [((i % N) - 2.5) * s, (((i / N) | 0) - 2.5) * s], y = new Float32Array(N * N), M = new THREE.Matrix4();
    const tiles = batch(pad(s * 0.95, 0.8, 0.5, 0.14), "#ffffff", [...Array(N * N).keys()], (o, i) => { const [x, z] = at(i); o.position.set(x, 0, z); return "#ffffff"; }, g);
    tiles.frustumCulled = false;
    const call = mesh(pad(2.6, 2.6, 0.6, 0.25), "#ffffff", 0, 4.2, -11, g);
    let seen = "";
    return ([cells, target, drop], dt, now) => {
      if (cells !== seen) { seen = cells; y.fill(1.2); [...cells].forEach((c, i) => tiles.setColorAt(i, _c.set(CALLS[c][1]))); tiles.instanceColor.needsUpdate = true; call.material.color.set(CALLS[target][1]); sfx("turn"); }
      for (let i = 0; i < N * N; i++) {
        y[i] = drop && +cells[i] !== target ? y[i] - dt * 14 : Math.max(0, y[i] - dt * 5);
        const [x, z] = at(i);
        tiles.setMatrixAt(i, M.makeTranslation(x, y[i], z));
      }
      tiles.instanceMatrix.needsUpdate = true;
      call.rotation.set(0.3, now * 1.2, 0);
      return `Về ô ${CALLS[target][0]}!`;
    };
  },
  walls(g) {
    const side = mat("#c9744c");
    mesh(box(18, 1, 12), [side, side, floorTop(), side, side, side], 0, -0.5, 0, g);
    const sync = pool(g, ([, , top, gaps, wide]) => {
      const m = new THREE.Group(), cuts = [...gaps].sort((a, b) => a - b).flatMap((c) => [c - wide, c + wide]);
      let from = -9;
      for (const [a, b] of [...Array(gaps.length + 1)].map((_, k) => [k ? cuts[2 * k - 1] : -9, k < gaps.length ? cuts[2 * k] : 9])) {
        from = Math.max(from, a);
        if (b - from > 0.3) fillBox(top < 1 ? "crate" : "brick", [(from + b) / 2, 0, (b - from) / 2, 0.45, 0, top], m, true);
      }
      return m;
    });
    return (x) => sync(x, (m, [, z]) => (m.position.z = z));
  },
  goals(g) {
    floorBox(g, 19.4, 0.6, -0.32);
    const e = 9.6, turns = [-Math.PI / 2, Math.PI / 2, Math.PI, 0];
    const doors = turns.map((turn, k) => {
      const side = new THREE.Group(), door = new THREE.Group(), u = 1.55;
      side.rotation.y = turn;
      g.add(side);
      side.add(door);
      const put = (xs, parent) => placeKit("hedge", xs.map((x) => [x, -0.1, e - 0.35 * u, [u, 2, u]]), parent, theme.land === 0);
      put([-8.9, -7.35, -5.8, -4.25, 4.25, 5.8, 7.35, 8.9], side);
      put([-2.7, -1.15, 0.4, 1.95, 2.9], door);
      if (k < S.players.length) {
        for (const x of [-3.4, 3.4]) mesh(cyl(0.16, 0.16, 2.2, 12), COLORS[k], x, 1, e, side);
        mesh(cyl(0.16, 0.16, 7, 12), COLORS[k], 0, 2.1, e, side).rotation.z = Math.PI / 2;
        const net = mesh(box(6.8, 0.05, 1.9), mat(COLORS[k], { transparent: true, opacity: 0.55 }), 0, 0, e - 1, side);
        net.castShadow = false;
      }
      return door;
    });
    const skin = () => canvasTexture(256, 128, (c) => { c.fillStyle = "#ffffff"; c.fillRect(0, 0, 256, 128); c.fillStyle = "#3b3f52"; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(((i * 64 + ((i / 4) | 0) * 32) % 256) + 12, 22 + ((i / 4) | 0) * 42, 13, 0, 7); c.fill(); } });
    const balls = row(g, () => mesh(ball(0.6), mat("#ffffff", { map: skin(), roughness: 0.4 })));
    return (x, dt) => {
      doors.forEach((d, k) => (d.visible = !snap.b[k]?.[3]));
      balls(x.length).forEach((m, i) => {
        if (!x[i]) return;
        const dx = x[i][0] - m.position.x, dz = x[i][1] - m.position.z;
        m.position.set(x[i][0], 0.6, x[i][1]);
        if (Math.hypot(dx, dz) < 3) { m.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), dz / 0.6); m.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), -dx / 0.6); }
      });
    };
  },
  balloon(g) {
    square(g);
    const pump = zoneMark(g, 0, 0, 3, "#ffd04d");
    S.players.forEach((_, i) => { const [x, z] = [[7.2, 7.2], [7.2, -7.2], [-7.2, 7.2], [-7.2, -7.2]][i]; zoneMark(g, x, z, 1.9, COLORS[i]); placeKit("flag", [[x + Math.sign(x) * 1.2, 0, z - 1.2, 2.6]], g); });
    const bags = S.players.map((_, i) => { const b = new THREE.Group(); mesh(ball(1), mat(COLORS[i], { roughness: 0.25 }), 0, 1.15, 0, b).scale.y = 1.15; mesh(new THREE.ConeGeometry(0.16, 0.2, 10), COLORS[i], 0, -0.05, 0, b); g.add(b); return b; });
    return (x, dt, now) => {
      pump.material.opacity = 0.6 + Math.sin(now * 6) * 0.2;
      bags.forEach((b, i) => {
        const p = avatars[i]?.group.position, want = x[i] ? 0.35 + x[i] * 0.055 : 0.001;
        if (b.scale.x > 0.3 && !x[i] && snap.b[i][5]) boom(b.position.x, b.position.z, 1.6, b.position.y); // nổ bóng
        b.scale.setScalar(x[i] ? THREE.MathUtils.lerp(b.scale.x, want, Math.min(1, dt * 12)) : want);
        if (p) b.position.set(p.x, p.y + 2.2 + (x[i] > 5 ? Math.sin(now * 30) * 0.04 : 0), p.z);
      });
      return x[S.you] ? `Đang giữ ${x[S.you]} điểm` : "Ra giữa sân bơm bóng";
    };
  },
  moles(g) {
    square(g);
    for (const x of [-5.5, 0, 5.5]) for (const z of [-5.5, 0, 5.5]) { mesh(cyl(1.05, 1.05, 0.05, 28), "#5a3a2c", x, 0.01, z, g).castShadow = false; mesh(new THREE.TorusGeometry(1.1, 0.24, 8, 26), "#c98a5c", x, 0.02, z, g).rotation.x = Math.PI / 2; }
    const sync = pool(g, ([, x, z, kind]) => {
      const m = new THREE.Group();
      if (kind === "bad") placeKit("bomb", [[0, 0, 0, 3]], m); else m.add(buildAnimal(ANIMALS.findIndex(([id]) => id === (kind === "gold" ? "lion" : "beaver"))));
      if (kind === "gold") mesh(new THREE.TorusGeometry(1.1, 0.08, 8, 28), mat("#ffd04d", { emissive: "#ffb000", emissiveIntensity: 0.6 }), 0, 0.1, 0, m).rotation.x = Math.PI / 2;
      m.position.set(x, -2, z);
      return m;
    });
    return (x, dt, now) => sync(x, (m, [id, , , , left]) => { m.position.y = -1.9 + 1.8 * Math.min(1, (1.7 - left) * 6, left * 6); m.rotation.y = Math.sin(now * 5 + id) * 0.3; });
  },
  chicks(g) {
    square(g);
    const h = S.mini.half, p = 4.2, pens = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    S.players.forEach((_, i) => {
      const [sx, sz] = pens[i], x = sx * (h - p / 2 + 0.4), z = sz * (h - p / 2 + 0.4);
      mesh(box(p + 0.6, 0.05, p + 0.6), mat(COLORS[i], { transparent: true, opacity: 0.5 }), x, 0.02, z, g).castShadow = false;
      placeKit("flag", [[sx * h, 0, sz * h, 3]], g);
      placeKit("fence-straight", [[sx * (h - p) , 0, z + sz * 1.2 - 0.42 * 1.6, [1.6, 1.5, 1.6], 0]].concat([[x + sx * 1.2, 0, sz * (h - p) - 0.42 * 1.6, [1.6, 1.5, 1.6], 0]]), g);
    });
    const chick = ANIMALS.findIndex(([id]) => id === "chick");
    const flock = row(g, () => { const m = buildAnimal(chick); m.scale.setScalar(0.55); return m; });
    return (x, dt) => flock(x.length).forEach((m, i) => {
      const [px, pz, vx, vz] = x[i], moving = Math.hypot(vx, vz) > 0.2;
      m.position.lerp(_o.position.set(px, 0, pz), Math.min(1, dt * 18));
      if (moving) m.rotation.y = Math.atan2(vx, vz);
      m.userData.act(moving ? "run" : "idle", dt);
    });
  },
  simon(g) {
    square(g);
    const faces = Object.fromEntries(Object.keys(ORDERS).map((k) => [k, canvasTexture(384, 288, (c) => {
      c.fillStyle = k === "stop" ? "#ff6f6f" : k === "jump" ? "#ffd04d" : "#6fc98a"; c.fillRect(0, 0, 384, 288);
      c.translate(192, 144); c.fillStyle = c.strokeStyle = "#ffffff"; c.lineWidth = 26; c.lineCap = "round";
      if (k === "stop") { c.beginPath(); c.arc(0, 0, 84, 0, 7); c.moveTo(-58, -58); c.lineTo(58, 58); c.stroke(); }
      else if (k === "jump") { c.font = "800 92px 'Baloo 2', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#5b4636"; c.fillText("SPACE", 0, 8); }
      else { c.rotate({ up: 0, right: 1, down: 2, left: 3 }[k] * Math.PI / 2); c.beginPath(); c.moveTo(0, -104); c.lineTo(88, -6); c.lineTo(36, -6); c.lineTo(36, 100); c.lineTo(-36, 100); c.lineTo(-36, -6); c.lineTo(-88, -6); c.fill(); }
    })]));
    mesh(box(8.8, 6.8, 0.4), "#c9744c", 0, 3.6, -6.2, g);
    for (const x of [-3.6, 3.6]) mesh(cyl(0.22, 0.26, 4, 10), "#a85c3a", x, 1.4, -6.5, g);
    const blank = new THREE.Color("#fff6e6"), screen = mesh(new THREE.PlaneGeometry(8, 6), mat("#ffffff"), 0, 3.6, -5.98, g);
    const lamps = S.players.map(() => mesh(ball(0.24), mat("#ffffff"), 0, 0, 0, g));
    g.addEventListener("removed", () => Object.values(faces).forEach((t) => t.dispose()));
    let shown = null;
    return ([cmd, marks]) => {
      if (cmd !== shown) { shown = cmd; screen.material.map = faces[cmd] ?? null; screen.material.color.copy(cmd ? _c.set("#ffffff") : blank); screen.material.needsUpdate = true; if (cmd) sfx("beep"); }
      lamps.forEach((l, i) => { const p = avatars[i]?.group.position; l.visible = !!marks[i] && !!p; if (p) l.position.set(p.x + 0.9, p.y + 2, p.z); l.material.color.set(marks[i] > 0 ? "#34d058" : "#ff3b30"); });
      return cmd ? `${ORDERS[cmd]}!` : "Chuẩn bị…";
    };
  },
});
function square(g) {
  const half = S.mini.half, e = half + 0.9, n = 12, len = (2 * e + 0.4) / n;
  floorBox(g, 2 * half + 1.4, 0.6, -0.32);
  const size = len, off = kitOff[theme.wall] * size, spots = [];
  for (let k = 0; k < n; k++) for (let q = 0; q < 4; q++) { // hàng rào bốn phía
    const at = (k + 0.5) * len - e - 0.2, out = e - off, turn = (q * Math.PI) / 2, c = Math.cos(turn), s = Math.sin(turn);
    spots.push([at * c + out * s, -0.1, out * c - at * s, [size, 1.9, size], turn]);
  }
  placeKit(theme.wall, spots, g, theme.wall === "hedge" && theme.land === 0);
}
const kitOff = { hedge: 0.35, "fence-straight": 0.42 }; // món gốc nằm lệch tâm về phía trước
let arena = null, snap = null;
const booms = [];
/** Vật phẩm bay từ người dùng tới mục tiêu rồi nổ; món tự dùng thì hiện trên đầu. */
const shots = [];
function shoot({ key, from, to, blocked, hit }) {
  const a = avatars[from]?.group.position.clone(), b = avatars[to]?.group.position.clone();
  if (!a || !b) return;
  const s = prop(key, 1.5, 0, 0, 0, null);
  scene.add(s);
  avatars[to].hold = performance.now() / 1000 + (from === to ? 0 : 0.75); // chờ trúng đòn rồi mới văng
  shots.push({ s, a, b, t: 0, self: from === to, loud: hit || ["rocket", "punch", "hammer"].includes(key), blocked });
  sfx(hit ? "boom" : key === "ice" ? "ice" : from === to ? "gift" : "fire");
  if (hit) boom(b.x, b.z, 1.6, b.y);
}
function moveShots(dt) {
  for (const k of shots) {
    k.t += dt / (k.self ? 1.4 : 0.75);
    k.s.position.lerpVectors(k.a, k.b, Math.min(1, k.t));
    k.s.position.y += 1.5 + (k.self ? 1.4 + k.t : Math.sin(Math.PI * Math.min(1, k.t)) * 4);
    k.s.rotation.set(0, k.self ? k.t * 4 : 0, k.self ? 0 : -k.t * 9);
    if (k.t < 1) continue;
    dispose(k.s);
    if (k.blocked) { sfx("block"); shots.push({ s: prop("shield", 2, 0, 0, 0, scene), a: k.b, b: k.b, t: 0, self: true }); }
    else if (k.loud) boom(k.b.x, k.b.z, 1.6, k.b.y);
    else if (!k.self) sfx("hit");
  }
  shots.splice(0, shots.length, ...shots.filter((k) => k.t < 1));
}
const mineMarks = new THREE.Group();
board.add(mineMarks);

// kho báu: rương vàng kèm số tiền, đứng trên ô của nó
let chest = null;
function placeChest([tile, pot]) {
  if (chest) dispose(chest);
  chest = new THREE.Group();
  placeKit("chest", [[0, 0, 0, 2.2]], chest);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, map: canvasTexture(256, 80, (c) => {
    c.font = "800 60px 'Baloo 2', sans-serif";
    c.textAlign = "center";
    c.lineWidth = 12; c.lineJoin = "round"; c.strokeStyle = "#7a3d00"; c.fillStyle = "#ffe27a";
    c.strokeText("$" + pot, 128, 60); c.fillText("$" + pot, 128, 60);
  }) }));
  label.scale.set(1.9, 0.6, 1);
  label.position.y = 1.35;
  label.renderOrder = 5;
  chest.add(label);
  chest.position.set(spots[tile][0], spots[tile][1], spots[tile][2] - 0.25);
  chest.userData.y = spots[tile][1] + 0.25;
  board.add(chest);
}

function boom(x, z, r, y = 0) {
  sfx("boom");
  const m = mesh(ball(1), mat("#ffb000", { emissive: "#ff5a00", transparent: true }), x, y + 0.5, z, scene);
  booms.push({ m, r, t: 0 });
}

/* ---------- mạng ---------- */
let ITEMS = {}, S = null, stateAt = 0, ws, pngs = {}, avatars = [], entered = false;
const send = (o) => ws?.readyState === 1 && ws.send(JSON.stringify(o));
function connect() {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
  ws.onopen = () => {
    const token = sessionStorage.token;
    if (token) send({ t: "rejoin", token });
    else showJoin(true);
  };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === "mini") { miniSounds(snap, m); snap = m; }
    else if (m.t === "hello") ITEMS = m.items;
    else if (m.t === "state") onState(m);
    else if (m.t === "avatars") pngs = m.png;
    else if (m.t === "joined") { sessionStorage.token = m.token; showJoin(false); }
    else if (m.t === "rejoin_failed") { delete sessionStorage.token; showJoin(true); }
    else if (m.t === "error") $("#error").textContent = m.text;
  };
  ws.onclose = () => { banner("Mất kết nối, đang thử lại…"); setTimeout(connect, 1500); };
}

function miniSounds(old, m) {
  if (!old || S?.phase !== "mini") return;
  const me = m.b[S.you], was = old.b[S.you], id = S.mini.id;
  if (me && me[5] > was[5]) sfx("hit");
  if (me && ["coins", "snowball", "balloon", "moles", "simon"].includes(id) && me[4] > was[4]) sfx("coin");
  if (me && id === "goals" && me[4] < was[4]) sfx("lose");
  if (m.b.some((b, i) => !b[3] && old.b[i][3])) sfx("out");
  if ((id === "crown" || id === "bomb") && m.x[0] !== old.x[0] && m.x[0] >= 0) sfx("steal");
  if (id === "redlight" && m.x !== old.x && m.x !== "yellow") sfx(m.x === "red" ? "red" : "go");
}
function stateSounds(old, s) {
  if (!old || s.you < 0) return;
  const me = s.players[s.you], was = old.players[s.you], changed = s.phase !== old.phase;
  if (changed && old.phase === "roll" && s.phase === "move") sfx("dice");
  if (changed && s.phase === "roll" && s.turn === s.you) sfx("turn");
  if (changed && s.phase === "show" && s.icon && old.phase !== "roll") sfx(s.icon === "gift" ? "gift" : "event");
  if (old.phase === "buy" && s.owner.some((o, i) => o !== old.owner[i] || s.level[i] > old.level[i])) sfx("buy");
  else if (me && was && s.phase !== "lobby" && old.phase !== "lobby" && me.money !== was.money) sfx(me.money > was.money ? "coin" : "lose");
  if (changed && s.phase === "result") sfx(s.result.find((r) => r.i === s.you)?.place === 1 ? "win" : "end");
  if (changed && s.phase === "over") sfx("win");
  if (s.icon === "award" && s.msg !== old.msg) sfx("win");
  if (s.phase !== "lobby" && old.phase !== "lobby" && s.treasure[0] !== old.treasure[0]) sfx("gift");
}

function onState(s) {
  const prev = S;
  S = s;
  stateAt = performance.now() / 1000;
  if (s.phase !== "roll" && prev?.phase === "roll") diceStart = stateAt;
  const key = JSON.stringify(s.tiles);
  const prevMap = mapKey;
  if (key !== mapKey) { mapKey = key; tiles = s.tiles; buildBoard(); avatars.forEach((a) => (a.route = [])); }
  s.players.forEach((p, i) => {
    const key = `${p.av}:${i}`;
    if (avatars[i]?.key !== key) {
      if (avatars[i]) dispose(avatars[i].group);
      avatars[i] = new Avatar(key, p, i, pngs[p.av]);
    }
  });
  avatars.splice(s.players.length).forEach((a) => dispose(a.group));
  const id = ["intro", "mini", "result"].includes(s.phase) ? s.mini.id : null;
  if (arena?.id !== id) {
    if (arena) dispose(arena.group);
    arena = null;
    theme = THEMES[id] ?? theme;
    scene.background.set(id ? theme.sky : "#a5dff0");
    if (id) {
      const group = new THREE.Group();
      scene.add(group);
      snap = null;
      arena = { id, group, live: decorate(group, s.mini.half), update: ARENAS[id](group), terrain: s.mini.map && buildTerrain(group, s.mini.map), hazards: buildHazards(group) };
    }
  }
  updateBoard();
  markFork();
  if (prev && s.path && s.path.n !== prev.path?.n) {
    const a = avatars[s.path.who];
    a.route.push(...s.path.tiles);
    if (prev.phase === "roll") a.hold = stateAt + 0.9; // chờ xúc xắc dừng
  }
  if (String(s.mines) !== String(prev?.mines)) {
    [...mineMarks.children].forEach(dispose);
    for (const i of s.mines) { prop("mine", 0.6, spots[i][0] + 0.8, spots[i][1] + 0.12, spots[i][2] + 0.75, mineMarks); }
  }
  if (key !== prevMap || String(s.treasure) !== String(prev?.treasure)) placeChest(s.treasure);
  if (prev && s.fx && s.fx.n !== prev.fx?.n) shoot(s.fx);
  if (s.phase !== "roll" || s.turn !== s.you || s.used) picked = null;
  stateSounds(prev, s);
  renderHud();
  if (prev && prev.phase !== "lobby" && s.phase !== "lobby") s.players.forEach((p, i) => floatMoney(i, p.money - (prev.players[i]?.money ?? p.money)));
}

/* ---------- HUD ---------- */
function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
/** Ảnh đại diện tròn nền màu người chơi. */
function faceOf(i) {
  const p = S.players[i], f = el("span", { className: "face", ariaHidden: true }, pngs[p.av] ? el("img", { src: pngs[p.av], alt: "" }) : facePic(p.char));
  f.style.setProperty("--c", COLORS[i]);
  return f;
}
const dot = (i) => { const d = el("span", { className: "dot" }); d.style.background = COLORS[i]; return d; };
function banner(text) {
  const b = $("#top .panel");
  b.hidden = !text;
  b.textContent = text;
}
const btn = (text, msg, main) => el("button", { textContent: text, className: main ? "main" : "", onclick: () => send(typeof msg === "function" ? msg() : msg) });

let picked = null; // ô đồ đang chờ chọn mục tiêu
function useSlot(i) {
  const key = S.players[S.you]?.items[i];
  if (!canRoll() || S.used || S.locked === S.you || !key || key === "shield") return;
  if (ITEMS[key][2]) { picked = picked === i ? null : i; renderHud(); }
  else send({ t: "item", slot: i });
}
function renderBag(show) {
  const items = S.players[S.you]?.items ?? [], locked = S.locked === S.you, ready = canRoll() && !S.used && !locked;
  $("#bag").hidden = !show;
  $("#bag").replaceChildren(...[0, 1, 2].map((i) => {
    const key = items[i], b = el("button", { className: `slot${picked === i ? " picked" : ""}`, onclick: () => useSlot(i) });
    if (!key) { b.disabled = true; b.ariaLabel = "Ô trống"; return b; }
    const [name, text] = ITEMS[key];
    b.ariaDisabled = !ready || key === "shield";
    b.ariaLabel = `${name}: ${text}`;
    b.append(pic(key), el("kbd", { textContent: key === "shield" ? "tự động" : locked ? "khóa" : i + 1 }), el("span", { className: "tip" }, el("b", { textContent: name }), text + (locked && key !== "shield" ? ". Đang khóa vì về bét, mở lại sau mini game tới." : "")));
    return b;
  }));
}

/** Số tiền vừa cộng hoặc trừ, bay ra cạnh bảng tên. */
function floatMoney(i, delta) {
  const card = $("#players").children[i];
  if (!delta || !card) return;
  const r = card.getBoundingClientRect();
  const f = el("div", { className: `float ${delta > 0 ? "up" : "down"}`, textContent: `${delta > 0 ? "+" : "−"}$${Math.abs(delta)}`, onanimationend: () => f.remove() });
  f.style.left = `${r.right + 10}px`;
  f.style.top = `${r.top + 6}px`;
  document.body.append(f);
}

const bar = () => el("div", { id: "bar" }, el("i"));
const btns = (...b) => el("div", { className: "btns" }, ...b);

/** Thẻ bài lật ra khi ai đó dừng ở một ô hoặc gặp sự kiện; mua đất và chuyện Cuộc đời cũng bấm ngay trên thẻ. Trả về true nếu đang hiện. */
const CARD_TITLE = { jail: "Ngồi tù", freeze: "Đóng băng", gojail: "Vào tù", salary: "Lĩnh lương", award: "Giải bí mật" };
let cardKey = "";
function renderCard() {
  const c = $("#card"), buy = S.phase === "buy", t = tiles[S.at], o = S.offer;
  const on = !S.mini && (buy || (S.phase === "show" && (S.icon || t)));
  c.hidden = !on;
  if (!on) { cardKey = ""; return false; }
  const item = ITEMS[S.icon], land = t?.type === "land" && !item, owner = land ? S.owner[S.at] : -1;
  const info = item ? item[1] : land ? (owner < 0 ? `Giá $${t.price}` : `Đất của ${S.players[owner].name}, thuê $${S.rent[S.at]}`) : t ? TILE_INFO[t.key ?? t.type] : "";
  const kids = [
    el("div", { className: "who" }, faceOf(S.turn), S.players[S.turn].name),
    el("div", { className: "art" }, pic(t && !item ? artOf(t) : S.icon)),
    el("h2", { textContent: item?.[0] ?? t?.name ?? CARD_TITLE[S.icon] ?? "" }),
  ];
  if (buy) {
    if (o.life) kids.push(el("b", { textContent: o.title }));
    kids.push(el("p", { textContent: o.text }));
    if (S.turn === S.you) kids.push(btns(btn(`${o.yes} ⏎`, { t: "buy", yes: true }, true), btn("Bỏ qua", { t: "buy", yes: false })));
    kids.push(bar());
  } else kids.push(el("p", { className: "hint", textContent: info }), el("b", { textContent: S.msg }));
  c.style.setProperty("--c", item ? TILE_BG.event : t ? tileColor(t) : TILE_BG.chance);
  c.replaceChildren(...kids);
  const key = `${S.round},${S.turn},${S.at},${item ? S.icon : ""}${t ? "" : S.msg}`;
  if (key !== cardKey) { c.classList.remove("flip"); void c.offsetWidth; c.classList.add("flip"); cardKey = key; } // chỉ lật khi sang thẻ mới
  return true;
}

function renderHud() {
  const playing = S.phase !== "lobby", cur = S.players[S.turn], mine = S.turn === S.you, mini = S.phase === "mini";
  const best = Math.max(...S.players.map((p) => (p.out ? -1 : p.worth)));
  $("#players").hidden = !playing;
  if (playing) $("#players").replaceChildren(...S.players.map((p, i) => {
    const status = p.out ? "Phá sản" : !p.on ? "Mất mạng" : p.skip === "jail" ? "Trong tù" : p.skip ? "Đóng băng" : "";
    const info = el("div", { className: "info" }, el("div", { className: "row" }, el("b", {}, p.name, p.worth === best && S.round > 1 ? pic("crown") : ""), el("span", { className: "money", id: `m${i}`, textContent: mini ? "" : "$" + p.money })));
    const d = el("div", { className: `pl${!S.mini && i === S.turn ? " turn" : ""}${p.on && !p.out ? "" : " off"}`, title: `${p.job}, lương $${p.salary}/vòng${p.married ? ", đã cưới" : ""}${p.kids ? `, ${p.kids} con` : ""}` }, faceOf(i), info);
    d.style.setProperty("--c", COLORS[i]);
    if (!mini) info.append(el("div", { className: "row hint" },
      el("span", { textContent: status || `Tổng ${cash(p.worth)}` }),
      el("span", {}, ...p.items.map(pic))));
    return d;
  }));
  const me = S.players[S.you], [gold, pot] = S.treasure, on = playing && me;
  const far = !on ? "" : tiles[gold].tier !== tiles[me.pos].tier ? ` ở tầng ${tiles[gold].tier + 1}` : ` cách ${dist(me.pos, gold)} ô`;
  $("#round").textContent = !playing ? "" : S.round === S.rounds ? "Vòng cuối!" : `Vòng ${S.round}/${S.rounds}`;
  $("#gold").replaceChildren(...(playing && !S.mini && S.phase !== "over" ? [pic("bag"), ` $${pot}${far}`] : []));
  $("#tip").hidden = true; // camera sắp đổi chỗ, chú thích cũ sẽ chỉ nhầm ô
  renderBag(playing && !S.mini && S.phase !== "over" && S.you >= 0 && !S.players[S.you].out);
  const carded = renderCard();
  banner(playing && !S.mini && !carded ? S.msg : "");

  const a = $("#action"), kids = [];
  const name = (i) => S.players[i].name;
  if (S.phase === "lobby" && S.you >= 0) {
    kids.push(el("h2", { textContent: `Phòng chờ ${S.players.length}/4` }));
    if (S.host === S.you) {
      const sel = el("select", { id: "rounds", ariaLabel: "Số vòng" }, ...[5, 10, 15, 20].map((n) => el("option", { value: n, textContent: `${n} vòng`, selected: n === +($("#rounds")?.value ?? 10) })));
      const go = btn("Bắt đầu", () => ({ t: "start", rounds: +sel.value }), true);
      go.disabled = S.players.length < 2;
      kids.push(el("p", { className: "hint", textContent: "Giàu nhất khi hết vòng thì thắng" }), btns(sel, go));
      if (go.disabled) kids.push(el("p", { className: "hint", textContent: "Cần thêm người. Gửi bạn bè địa chỉ ở cửa sổ server." }));
    } else kids.push(el("p", { textContent: `Chờ ${name(S.host)} bắt đầu…` }));
  } else if (S.phase === "roll") {
    if (mine && picked !== null) {
      const [title, text] = ITEMS[cur.items[picked]], slot = picked;
      kids.push(el("p", {}, el("b", { textContent: `${title}: ` }), text));
      kids.push(btns(...S.players.flatMap((p, i) => {
        if (i === S.you || p.out) return [];
        const b = btn(p.name, { t: "item", slot, target: i });
        b.className = "target";
        b.style.setProperty("--c", COLORS[i]);
        return [b];
      }), el("button", { textContent: "Hủy", onclick: () => { picked = null; renderHud(); } })));
    } else if (mine) kids.push(btns(btn("Đổ xúc xắc ⏎", { t: "roll" }, true)));
    else kids.push(el("p", { textContent: `Lượt của ${cur.name}` }));
    kids.push(bar());
  } else if (S.phase === "fork") {
    const { steps, ways } = S.offer;
    kids.push(el("h2", { textContent: mine ? `Rẽ lối nào? Còn ${steps} ô` : `${cur.name} đang chọn đường…` }));
    if (mine) kids.push(btns(...ways.map(({ end }, way) => {
      const b = btn(`${way ? "Lối tắt" : "Đường chính"}${end < 0 ? " → ngã rẽ nữa" : ` → ${tiles[end].name}`}`, { t: "fork", way }, !way);
      b.classList.add("way");
      b.style.setProperty("--c", WAYS[way]);
      if (end >= 0) b.prepend(pic(artOf(tiles[end])));
      b.append(el("kbd", { textContent: way ? "2" : "1 ⏎" }));
      return b;
    })));
    kids.push(bar());
  } else if (S.phase === "intro") {
    kids.push(el("h2", { textContent: S.mini.name }), el("p", { textContent: S.mini.desc }));
    if (S.mini.mut) kids.push(el("p", { className: "mut", textContent: `Biến tấu ${S.mini.mut[1]}: ${S.mini.mut[2]}` }));
    kids.push(
      el("p", { className: "hint", textContent: `WASD hoặc phím mũi tên: chạy · Space: ${S.mini.act.toLowerCase()}${S.mini.dash ? " · Shift: lao" : ""}` }));
    if (S.you >= 0) kids.push(S.players[S.you].ready ? el("p", { textContent: "Đang chờ người khác…" }) : btns(btn("Sẵn sàng ⏎", { t: "ready" }, true)));
    kids.push(bar());
  } else if (S.phase === "result") {
    kids.push(el("h2", { textContent: "Kết quả" }), el("table", {}, ...S.result.map((r) =>
      el("tr", {}, el("td", { textContent: `#${r.place}` }), el("td", {}, dot(r.i), name(r.i)), el("td", { className: "hint", textContent: [r.first && "đi trước", r.locked && "khóa túi đồ", r.gift].filter(Boolean).join(" · ") }), el("td", { textContent: `+$${r.gain}` })))), bar());
  } else if (S.phase === "over") {
    const rank = S.players.map((p, i) => ({ p, i })).sort((x, y) => x.p.out - y.p.out || y.p.worth - x.p.worth);
    kids.push(el("h2", { textContent: `${rank[0].p.name} là tỷ phú!` }), el("table", {}, ...rank.map(({ p, i }, k) =>
      el("tr", {}, el("td", { textContent: `#${k + 1}` }), el("td", {}, dot(i), p.name), el("td", {}, ...Array.from({ length: p.medals }, () => pic("award"))), el("td", { textContent: p.out ? "Phá sản" : "$" + p.worth })))));
    if (S.host === S.you) kids.push(btns(btn("Chơi ván mới", { t: "again" }, true)));
  }
  a.hidden = !kids.length;
  a.replaceChildren(...kids);
}

/* ---------- màn hình vào phòng ---------- */
let myChar = +(localStorage.char ?? 0), myPng = localStorage.png || null, preview = null;
function showJoin(on) {
  entered = !on;
  $("#join").hidden = !on;
  if (preview) { dispose(preview.group); preview = null; }
  if (on) pick();
}
function pick() {
  if (preview) dispose(preview.group);
  preview = new Avatar("preview", { char: myChar }, -1, myPng);
  [...$("#chars").children].forEach((b, i) => b.setAttribute("aria-pressed", !myPng && i === myChar));
  $("#pngBtn").setAttribute("aria-pressed", !!myPng);
}
$("#name").value = localStorage.name ?? "";
$("#pngBtn").onclick = () => $("#file").click();
$("#file").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  $("#error").textContent = "";
  try { myPng = await preparePng(f); pick(); } catch (err) { $("#error").textContent = err.message; }
};
$("#join").onsubmit = (e) => {
  e.preventDefault();
  $("#error").textContent = "";
  Object.assign(localStorage, { name: $("#name").value, char: myChar, png: myPng ?? "" });
  send({ t: "join", name: $("#name").value, char: myChar, png: myPng });
};

/* ---------- phím ---------- */
const keys = new Set();
const KEYMAP = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
let lastIn = "0,0";
function sendInput() {
  let x = 0, z = 0;
  for (const k of keys) { x += KEYMAP[k][0]; z += KEYMAP[k][1]; }
  x = Math.sign(x); z = Math.sign(z);
  if (lastIn !== (lastIn = `${x},${z}`)) send({ t: "in", x, z });
}
setSound(audio.mode);
$("#sound").onclick = () => setSound((audio.mode + 1) % 3);
document.addEventListener("click", (e) => e.target.closest("button") && sfx("click"));
addEventListener("keydown", (e) => {
  if (!entered || !S || e.target.tagName === "SELECT") return;
  if (e.code === "KeyM" && !e.repeat) return setSound((audio.mode + 1) % 3);
  const digit = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
  if (digit && canRoll() && !e.repeat) {
    const k = digit[1] - 1;
    return void (picked === null ? useSlot(k) : $("#action").querySelectorAll(".target")[k]?.click());
  }
  if (digit && S.phase === "fork" && S.turn === S.you && !e.repeat) return send({ t: "fork", way: digit[1] - 1 });
  if (e.code === "Escape" && picked !== null) { picked = null; return renderHud(); }
  if (KEYMAP[e.code]) { keys.add(e.code); sendInput(); e.preventDefault(); }
  else if (e.code === "Space") {
    if (S.phase !== "mini") return;
    e.preventDefault();
    if (!e.repeat) { send({ t: "act" }); sfx(S.mini.act === "Lao" ? "dash" : "jump"); }
  } else if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
    if (S.phase === "mini" && S.mini.dash && !e.repeat) { send({ t: "dash" }); sfx("dash"); }
  } else if (e.code === "Enter" || e.code === "NumpadEnter") {
    if (e.repeat || e.target.tagName === "BUTTON" || !["roll", "buy", "fork", "intro"].includes(S.phase)) return;
    e.preventDefault();
    $("#card:not([hidden]) .main, #action .main")?.click();
  }
});
addEventListener("keyup", (e) => { if (keys.delete(e.code)) sendInput(); });
addEventListener("blur", () => { keys.clear(); sendInput(); });

/* ---------- vòng vẽ ---------- */
const camPos = new THREE.Vector3(0, 8, 14), camLook = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
const SPOT = [[-0.5, 0.15], [0.5, 0.15], [-0.5, 0.75], [0.5, 0.75]];
let prevT = performance.now() / 1000;

function moveOnBoard(a, i, now, dt) {
  const p = S.players[i];
  const at = (k) => new THREE.Vector3(spots[k][0] + SPOT[i][0], spots[k][1] + 0.12, spots[k][2] + SPOT[i][1]);
  const from = at(a.shown);
  let to = null, speed = 0.22, high = 0.7, link = null;
  if (now > (a.hold ?? 0)) {
    if (a.route.length) to = a.route[0];
    else if (a.shown !== p.pos) { // bị đưa tới ô khác: đi cáp treo, cầu trượt, hoặc bay vòng cung
      to = p.pos; speed = 0.9; high = 4;
      link = links.find((l) => l.i === a.shown && l.to === to);
      if (link) speed = link.ladder ? 2.1 : 1.6;
    }
  }
  if (to === null) {
    a.hop = 0;
    a.group.position.lerp(from, Math.min(1, dt * 14));
    a.face(0, 1, dt);
  } else {
    a.hop = Math.min(1, (a.hop ?? 0) + dt / speed);
    const end = at(to);
    a.face(end.x - from.x, end.z - from.z, dt);
    if (link) {
      const t = link.ladder ? THREE.MathUtils.smoothstep(a.hop, 0, 1) : a.hop, spot = link.at(t);
      spot.y += 0.1;
      a.group.position.lerp(spot, a.hop < 0.1 ? Math.min(1, dt * 12) : 1); // bước vào cabin hoặc máng trượt rồi mới đi theo
      if (link.ladder) { link.t = t; link.busy = true; }
    } else {
      a.group.position.copy(from).lerp(end, a.hop);
      a.group.position.y += Math.sin(Math.PI * a.hop) * high;
    }
    if (a.hop === 1) { a.hop = 0; a.shown = to; a.route.shift(); sfx("hop"); }
  }
  a.bob(now, false, to !== null && !link);
  if (link && !link.ladder) a.model.rotation.x = -0.75; // ngả người ra sau khi trượt
}

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now() / 1000, dt = Math.min(0.1, now - prevT);
  prevT = now;
  const lobby = !S || S.phase === "lobby" || !entered, inMini = !!arena && entered;
  board.visible = !inMini && !lobby;
  stage.visible = !inMini && lobby;
  if (arena) arena.group.visible = inMini;

  if (preview) {
    preview.group.position.set(1.5, 0, 0);
    preview.bob(now, false);
    preview.model.rotation.y = Math.sin(now * 0.8) * 0.9;
  }
  avatars.forEach((a, i) => {
    a.group.visible = entered;
    a.group.scale.setScalar(inMini && S.mini?.mut?.[0] === "giant" ? 1.55 : 1);
    if (!entered) return;
    if (inMini) {
      const b = snap?.b[i];
      if (!b) return void a.group.position.set(5 * Math.cos((2 * Math.PI * i) / avatars.length + Math.PI / 4), 0, 5 * Math.sin((2 * Math.PI * i) / avatars.length + Math.PI / 4));
      a.group.visible = !!b[3] && (!b[8] || i === S.you); // người khác núp trong bụi thì không thấy
      a.target.set(b[0], b[1], b[2]);
      const moving = Math.hypot(a.target.x - a.group.position.x, a.target.z - a.group.position.z) > 0.06;
      a.group.position.lerp(a.target, 1 - Math.exp(-18 * dt));
      if (b[5]) a.model.rotation.y = now * 12;
      else a.face(b[6], b[7], dt);
      a.bob(now, moving && !!b[9]);
    } else if (lobby) {
      a.shown = 0;
      a.group.position.set((i - (avatars.length - 1) / 2) * 2, 0, 0);
      a.face(0, 1, dt);
      a.bob(now + i, false);
    } else moveOnBoard(a, i, now, dt);
  });

  if (inMini) arena.live(now, dt);
  if (inMini && snap) {
    arena.hint = arena.update(snap.x, dt, now);
    arena.terrain?.(now);
    arena.hazards(now);
  }
  const cd = S?.phase === "mini" && snap ? (snap.time < 0 ? Math.ceil(-snap.time) : snap.time < 0.7 ? "Chạy!" : "") : "";
  if ($("#count").textContent !== String(cd)) {
    $("#count").textContent = cd;
    if (cd) sfx(cd === "Chạy!" ? "go" : "beep");
  }
  moveShots(dt);
  if (board.visible) {
    moveLinks(dt);
    moveToys(now, dt);
    for (const m of forkMarks.children) if (m.userData.y) m.position.y = m.userData.y + Math.abs(Math.sin(now * 5)) * 0.4;
  }
  if (chest) { chest.position.y = chest.userData.y + Math.sin(now * 3) * 0.12; chest.rotation.y = Math.sin(now * 1.5) * 0.35; }
  if (S?.phase === "mini" && snap) {
    banner(`${S.mini.name} · ${Math.max(0, Math.ceil(snap.dur - Math.max(0, snap.time)))}s${typeof arena?.hint === "string" && arena.hint ? ` · ${arena.hint}` : ""}`);
    const unit = { coins: " xu", paint: " ô", hill: " điểm", crown: " điểm", redlight: "%", snowball: " điểm", goals: " mạng", balloon: " điểm", moles: " điểm", chicks: " gà", simon: " điểm" }[S.mini.id];
    snap.b.forEach((b, i) => { const m = $(`#m${i}`); if (m) m.textContent = unit ? (unit === "%" && b[4] > 99 ? "Về đích" : b[4] + unit) : b[3] ? "Còn sống" : "Bị loại"; });
  }
  const bar = $("#bar i");
  if (bar && S.left != null) bar.style.transform = `scaleX(${Math.max(0, (S.left - (now - stateAt)) / S.total)})`;

  for (const b of booms) {
    b.t += dt * 3;
    b.m.scale.setScalar(b.r * Math.min(1, b.t * 1.5));
    b.m.material.opacity = Math.max(0, 1 - b.t);
    if (b.t >= 1) dispose(b.m);
  }
  booms.splice(0, booms.length, ...booms.filter((b) => b.t < 1));

  tray.visible = !lobby && !inMini;
  tray.position.set(3.28 * camera.aspect - 1.15, -2.25, -9);
  dice.forEach((d, k) => {
    const t = (now - diceStart) / 0.9;
    if (t < 1) { d.rotation.set(now * 13 + k, now * 17, now * 11); d.position.y = 0.6 + Math.sin(Math.PI * t) * 3; }
    else if (shaking && canRoll()) {
      d.rotation.set(now * 19 + k * 2, now * 23, now * 16);
      d.position.y = 1.5 + Math.sin(now * 35 + k * 2) * 0.25;
    } else if (S?.dice) {
      d.rotation.set(...DIE_ROT[S.dice[k]]);
      d.position.y = 0.5 + (canRoll() ? Math.abs(Math.sin(now * 4 + k * 0.5)) * 0.3 : 0); // nhún nhảy mời bấm
    }
  });

  const far = Math.max(1, 1.5 / camera.aspect); // màn hình hẹp thì lùi xa hơn
  if (inMini) {
    const q = ((S.mini?.half ?? 9) / 9) * far; // sân to thì lùi xa hơn
    wantPos.set(-1.8, 21 * q, 17 * q);
    wantLook.set(-1.8, 0, 0.5);
  }
  else if (lobby) { wantPos.set(0, 2.6, 9); wantLook.set(0, 0.8, 0); }
  else {
    const p = avatars[S.turn]?.group.position ?? wantLook.set(0, 0, 0);
    const z = S.phase === "over" ? 4 : zoom, wide = Math.min(far, 1.5), near = Math.min(1, Math.max(0, 2 - z)) * 0.85; // càng xa càng nhìn về giữa bàn
    wantLook.set(p.x * near - 0.5, p.y * near, p.z * near + 0.8);
    wantPos.set(wantLook.x, wantLook.y + 13.5 * z * wide, wantLook.z + 9.5 * z * wide);
  }
  const k = 1 - Math.exp(-4 * dt);
  camera.position.copy(camPos.lerp(wantPos, k));
  camera.lookAt(camLook.lerp(wantLook, k));
  // nắng đi theo chỗ đang nhìn vì bàn cờ rộng hơn vùng đổ bóng
  sun.target.position.copy(board.visible ? camLook : sun.target.position.set(0, 0, 0)).round();
  sun.position.copy(sun.target.position).add(SUN);
  const reach = board.visible ? 30 : 19, cam = sun.shadow.camera;
  if (cam.right !== reach) { Object.assign(cam, { left: -reach, right: reach, top: reach, bottom: -reach }); cam.updateProjectionMatrix(); }
  renderer.render(scene, camera);
}
// chờ font để chữ trên ô đất đúng kiểu, tối đa 3 giây
await Promise.all([loadAnimals(), loadKit()]).catch((e) => { banner("Không tải được hình trong game, hãy tải lại trang"); throw e; });
plantStage();
$("#chars").append(...ANIMALS.map(([, n], i) => el("button", { type: "button", onclick: () => { myChar = i; myPng = null; pick(); } }, facePic(i), n)));
await Promise.race([Promise.all([700, 800].map((w) => document.fonts.load(`${w} 42px 'Baloo 2'`, "Aấ$"))).catch(() => {}), new Promise((ok) => setTimeout(ok, 3000))]);
connect();
frame();
