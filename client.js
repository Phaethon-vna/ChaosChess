import * as THREE from "three";

const $ = (s) => document.querySelector(s);
const COLORS = ["#e5484d", "#2f80ed", "#f5b301", "#2ba84a"]; // màu 4 người chơi
const GROUPS = ["#9b6a43", "#7cc6ee", "#ec7fb0", "#f39237", "#d8433b", "#f4d03f", "#4caf6d", "#3f5fbf"];
const CHARS = ["Mèo", "Thỏ", "Gấu", "Ếch", "Vịt", "Robot"];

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
  $("#sound").textContent = ["🔊", "🔉", "🔇"][mode];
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
const scene = new THREE.Scene();
scene.background = new THREE.Color("#8fd3c8");
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight("#ffffff", "#b59f7a", 1.9));
const sun = new THREE.DirectionalLight("#fff3d6", 2.2);
sun.position.set(8, 22, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19 });
scene.add(sun);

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
function dispose(obj) {
  obj.removeFromParent();
  obj.traverse((o) => {
    o.geometry?.dispose();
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

/* ---------- nhân vật có sẵn ---------- */
function buildPreset(kind) {
  const g = new THREE.Group();
  const skin = ["#f2a65a", "#f3ecec", "#96683f", "#6fbf4b", "#ffd84d", "#9fb3c8"][kind];
  const add = (geo, color, x, y, z) => mesh(geo, color, x, y, z, g);
  const pair = (geo, color, x, y, z, f) => [-1, 1].forEach((s) => { const m = add(geo, color, s * x, y, z); f?.(m, s); });
  const robot = kind === 5;
  add(robot ? box(0.75, 0.6, 0.6) : new THREE.CapsuleGeometry(0.36, 0.25, 8, 20), skin, 0, 0.5, 0);
  const headY = 1.15;
  add(robot ? box(0.85, 0.62, 0.7) : ball(0.46), skin, 0, headY, 0);
  if (!robot) add(ball(0.27), "#fff6e6", 0, 0.5, 0.2).scale.set(1, 1.15, 0.8);
  pair(ball(0.14), robot ? "#4b5b6c" : skin, 0.2, 0.1, 0.08);
  pair(ball(0.12), skin, 0.44, 0.55, 0.05);
  const eyeY = kind === 3 ? 1.55 : headY + 0.07, eyeZ = kind === 3 ? 0.28 : robot ? 0.36 : 0.41;
  if (kind === 3) pair(ball(0.17), skin, 0.22, 1.53, 0.12);
  pair(ball(0.07), robot ? "#35e0c8" : "#1d2430", 0.17, eyeY, eyeZ);
  if (kind === 0) {
    pair(new THREE.ConeGeometry(0.17, 0.32, 4), skin, 0.27, 1.6, 0, (m, s) => (m.rotation.z = -s * 0.25));
    add(ball(0.05), "#e0627a", 0, 1.08, 0.46);
    add(new THREE.CapsuleGeometry(0.07, 0.45, 4, 10), skin, 0, 0.65, -0.45).rotation.x = -0.6;
  } else if (kind === 1) {
    pair(new THREE.CapsuleGeometry(0.1, 0.45, 6, 12), skin, 0.17, 1.8, 0, (m, s) => (m.rotation.z = -s * 0.15));
    pair(new THREE.CapsuleGeometry(0.05, 0.35, 6, 12), "#f3a6b8", 0.17, 1.8, 0.07, (m, s) => (m.rotation.z = -s * 0.15));
    add(ball(0.05), "#e0627a", 0, 1.08, 0.46);
    add(ball(0.15), "#ffffff", 0, 0.4, -0.4);
  } else if (kind === 2) {
    pair(ball(0.16), skin, 0.33, 1.52, 0);
    add(ball(0.17), "#e2c08d", 0, 1.04, 0.36);
    add(ball(0.06), "#1d2430", 0, 1.09, 0.52);
  } else if (kind === 3) {
    add(new THREE.TorusGeometry(0.2, 0.025, 8, 20, Math.PI), "#2f6b22", 0, 1.17, 0.42).rotation.z = Math.PI;
  } else if (kind === 4) {
    add(ball(0.2), "#f08a24", 0, 1.05, 0.46).scale.set(1.1, 0.4, 1);
    pair(ball(0.1), "#f08a24", 0.2, 0.07, 0.18);
    add(new THREE.ConeGeometry(0.12, 0.3, 10), skin, 0, 1.65, 0);
  } else {
    add(cyl(0.03, 0.03, 0.3), "#4b5b6c", 0, 1.6, 0);
    add(ball(0.09), "#e4572e", 0, 1.78, 0);
  }
  return g;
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
    this.target = new THREE.Vector3();
    this.yaw = 0;
    if (i >= 0) {
      mesh(new THREE.TorusGeometry(0.55, 0.07, 8, 32), COLORS[i], 0, 0.06, 0, this.group).rotation.x = Math.PI / 2;
      const tex = canvasTexture(256, 64, (c) => {
        c.font = "800 40px 'Baloo 2', sans-serif";
        c.textAlign = "center";
        c.lineWidth = 9; c.lineJoin = "round"; c.strokeStyle = "#23303f"; c.fillStyle = "#fff";
        c.strokeText(p.name, 128, 46, 246);
        c.fillText(p.name, 128, 46, 246);
      });
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
      s.scale.set(2.4, 0.6, 1);
      s.position.y = 2.5;
      s.renderOrder = 5;
      this.group.add(s);
    }
    const use = (g) => { this.flat = g.userData.flat; this.model.add(g); };
    if (png) buildFromPng(png).then(use, () => use(buildPreset(p.char)));
    else use(buildPreset(p.char));
    scene.add(this.group);
  }
  face(x, z, dt) {
    if (Math.hypot(x, z) < 0.05) return;
    const a = Math.atan2(x, z), want = this.flat ? Math.sin(a) * 0.9 : a; // hình từ PNG luôn hướng mặt ra camera
    const diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += diff * Math.min(1, dt * 12);
    this.model.rotation.y = this.yaw;
  }
  bob(t, moving) {
    this.model.position.y = moving ? Math.abs(Math.sin(t * 11)) * 0.18 : 0;
    this.model.rotation.z = moving ? Math.sin(t * 11) * 0.09 : 0;
    this.model.scale.y = moving ? 1 : 1 + Math.sin(t * 3) * 0.02;
  }
}

/* ---------- bàn cờ ---------- */
const board = new THREE.Group();
scene.add(board);
const STEP = 2.35, RISE = 1.6; // cạnh một ô, độ cao mỗi tầng
let tiles = [], tileObjs = [], mapKey = "", map = null, rings = [], spots = [];
const ringOf = (i) => rings[tiles[i].tier];
const nextTile = (i) => { const r = ringOf(i); return r.off + ((i - r.off + 1) % r.n); };
const ICON = {
  go: "🏁", chance: "❓", tax: "💸", jail: "🔒", arena: "⚔️", gojail: "🚓", ladder: "⬆️", slide: "⬇️",
  hole: "🌀", thief: "🦹", swap: "🔀", freeze: "🧊", meteor: "☄️", back: "⏪", landswap: "📜", rich: "💰", revolution: "✊", life: "🎡", salary: "💵",
  award: "🏅", gift: "🎁", rocket: "🚀", punch: "🥊", magnet: "🧲", ice: "🧊", hammer: "🔨", mine: "💣", boost: "🎲", shield: "🛡️",
};
const icon = (t) => ICON[t.key ?? t.type];
const TILE_BG = { go: "#bfe8b5", chance: "#ffe2a8", tax: "#e3d4ee", arena: "#ffc2ab", land: "#fffaf0", ladder: "#8fdc8a", slide: "#ff9a8a", life: "#ffc4e1", gift: "#ffe27a", event: "#4b3869" };

// sân khấu phòng chờ
const stage = new THREE.Group();
scene.add(stage);
mesh(cyl(16, 16, 0.4, 48), "#7dbb6c", 0, -0.35, 0, stage);
mesh(cyl(4.6, 4.6, 0.1, 48), "#f3e3bd", 0, -0.12, 0, stage);
for (const [x, z, s] of [[-5.5, -4, 1.2], [-3.8, -6.5, 1], [-8, -7, 1.3], [4, -6, 1.1], [6, -4.2, 1.2], [8.5, -7.5, 1.4], [0.5, -8.5, 1]]) {
  mesh(cyl(0.14, 0.18, 0.7, 8), "#8a5a35", x, 0.15 * s, z, stage);
  mesh(new THREE.ConeGeometry(0.85 * s, 1.5 * s, 8), "#3f8f5b", x, 0.4 + 0.75 * s, z, stage);
  mesh(new THREE.ConeGeometry(0.62 * s, 1.2 * s, 8), "#51a56b", x, 0.4 + 1.5 * s, z, stage);
}

/** Thang (vàng) hoặc cầu trượt (đỏ) nối giữa hai ô khác tầng. */
function buildLink(from, to, ladder) {
  const a = new THREE.Vector3(...from).lerp(new THREE.Vector3(...to), 0.22), b = new THREE.Vector3(...from).lerp(new THREE.Vector3(...to), 0.8);
  const g = new THREE.Group(), len = a.distanceTo(b);
  g.position.copy(a).lerp(b, 0.5);
  g.position.y += 0.45;
  map.add(g);
  g.lookAt(b.x, b.y + 0.45, b.z);
  const color = ladder ? "#f5b301" : "#e4572e";
  for (const s of [-1, 1]) mesh(box(0.1, ladder ? 0.1 : 0.25, len), color, s * 0.36, 0, 0, g);
  if (ladder) for (let d = -len / 2 + 0.2; d < len / 2; d += 0.4) mesh(box(0.7, 0.07, 0.09), "#ffd86b", 0, 0, d, g);
  else mesh(box(0.7, 0.06, len), "#ff8a70", 0, -0.05, 0, g);
}

// một dòng giải thích cho từng loại ô, hiện khi rê chuột
const TILE_INFO = {
  go: "Đi qua được thưởng", chance: "Rút một thẻ hên xui", tax: "Nộp $150", jail: "Ghé thăm, không sao cả", arena: "Cả bàn vào mini game",
  gojail: "Vào tù, mất một lượt", ladder: "Lên tầng trên", slide: "Rơi xuống tầng dưới", life: "Một biến cố cuộc đời", gift: "Nhận một vật phẩm",
  hole: "Văng tới ô bất kỳ", thief: "Lấy $200 của người nhiều tiền nhất", swap: "Đổi chỗ với một người", freeze: "Mất lượt sau",
  meteor: "Phá một ô đất bất kỳ", back: "Lùi 2 đến 6 ô", landswap: "Đổi một ô đất với người khác", rich: "Mất 10% tài sản", revolution: "Chia đều tiền mặt cả bàn",
};
const cash = (n) => "$" + (n >= 10000 ? (n / 1000).toFixed(1).replace(".0", "") + "k" : n);

/** Mặt ô. Đất có chủ: dải màu của chủ kèm tiền thuê, thay cho giá mua. */
function tileFace(t, owner, rent) {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = TILE_BG[t.type] ?? "#cfd8e3";
    c.fillRect(0, 0, 256, 256);
    c.textAlign = "center";
    c.fillStyle = t.type === "event" ? "#ffffff" : "#23303f";
    c.font = "800 42px 'Baloo 2', sans-serif";
    if (t.type === "land") {
      c.fillText(t.name, 128, 125, 240);
      if (owner >= 0) { c.fillStyle = COLORS[owner]; c.fillRect(0, 150, 256, 106); c.fillStyle = "#ffffff"; }
      c.font = "800 56px 'Baloo 2', sans-serif";
      c.fillText(cash(owner >= 0 ? rent : t.price), 128, owner >= 0 ? 222 : 205, 240);
      c.fillStyle = GROUPS[t.group];
      c.fillRect(0, 0, 256, 60);
    } else {
      c.fillText(t.name, 128, 225, 240);
      c.font = "110px sans-serif";
      c.fillText(icon(t), 128, 145);
    }
  });
}

function buildBoard() {
  if (map) dispose(map);
  map = new THREE.Group();
  board.add(map);
  rings = [0, 1, 2].map((t) => ({ off: tiles.findIndex((x) => x.tier === t), n: tiles.filter((x) => x.tier === t).length }));
  spots = tiles.map((t, i) => {
    const { off, n } = rings[t.tier], side = n / 4, h = (STEP * side) / 2, j = i - off, k = (j % side) * STEP;
    const [x, z] = [[h - k, h], [-h, h - k], [-h + k, -h], [h, -h + k]][(j / side) | 0];
    return [x, t.tier * RISE, z];
  });
  rings.forEach(({ n }, t) => {
    const w = (STEP * n) / 4 + 3, y = t * RISE;
    mesh(box(w, t ? RISE : 0.5, w), ["#c98b54", "#8a6fb0", "#d9a520"][t], 0, y - 0.2 - (t ? RISE : 0.5) / 2, 0, map);
    mesh(box(w - 0.3, 0.06, w - 0.3), ["#7dbb6c", "#b59ad6", "#ffe08a"][t], 0, y - 0.19, 0, map);
  });
  const top = 2 * RISE; // cúp vàng trên đỉnh
  mesh(cyl(0.45, 0.6, 0.35), "#23303f", 0, top, 0, map);
  mesh(cyl(0.1, 0.16, 0.4), "#f5b301", 0, top + 0.35, 0, map);
  mesh(cyl(0.5, 0.2, 0.6), mat("#ffc933", { metalness: 0.4, roughness: 0.3 }), 0, top + 0.8, 0, map);
  tiles.forEach((t, i) => t.to != null && buildLink(spots[i], spots[t.to], t.type === "ladder"));
  tileObjs = tiles.map((t, i) => {
    const [x, y, z] = spots[i];
    const rim = mesh(box(2.25, 0.22, 2.25), "#23303f", x, y - 0.08, z, map);
    const side = mat("#efe3c6");
    const top = mesh(box(2.02, 0.3, 2.02), [side, side, mat("#ffffff", { map: tileFace(t, -1, 0) }), side, side, side], x, y - 0.05, z, map);
    top.userData.tile = i;
    const houses = new THREE.Group();
    houses.position.set(x, y + 0.1, z - 0.78);
    map.add(houses);
    return { rim, houses, top, face: "-1,0" };
  });
}
function updateBoard() {
  S.owner.forEach((o, i) => {
    const obj = tileObjs[i], { rim, houses } = obj, face = `${o},${S.rent[i]}`;
    if (obj.face !== face) { // đổi chủ hoặc tiền thuê tăng
      const m = obj.top.material[2];
      m.map.dispose();
      m.map = tileFace(tiles[i], o, S.rent[i]);
      obj.face = face;
    }
    rim.material.color.set(o < 0 ? "#23303f" : COLORS[o]);
    if (houses.children.length !== S.level[i] * 2) {
      [...houses.children].forEach(dispose);
      for (let k = 0; k < S.level[i]; k++) {
        mesh(box(0.4, 0.35, 0.36), "#fffaf0", (k - 1) * 0.6, 0.17, 0, houses);
        mesh(new THREE.ConeGeometry(0.36, 0.3, 4), "#d8433b", (k - 1) * 0.6, 0.49, 0, houses).rotation.y = Math.PI / 4;
      }
    }
  });
}

const tray = new THREE.Group(); // khay xúc xắc gắn vào camera, luôn ở góc phải dưới màn hình
camera.add(tray);
scene.add(camera);
tray.rotation.x = 0.85;
tray.scale.setScalar(0.4);
mesh(cyl(2.2, 2.2, 0.1), "#f3e3bd", 0, -0.09, 0, tray);
const dice = [0, 1].map((k) => {
  const faces = [1, 6, 2, 5, 3, 4].map((n) => mat("#ffffff", { map: canvasTexture(128, 128, (c) => {
    c.fillStyle = "#fff"; c.fillRect(0, 0, 128, 128);
    c.fillStyle = n === 1 ? "#d8433b" : "#23303f";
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
const view = renderer.domElement;
view.style.touchAction = "none";
view.addEventListener("pointerdown", (e) => {
  if (!onDice(e)) return;
  shaking = true;
  view.setPointerCapture(e.pointerId);
});
view.addEventListener("pointermove", (e) => {
  const dice = onDice(e), tip = $("#tip");
  view.style.cursor = shaking ? "grabbing" : dice ? "grab" : "";
  const hit = entered && board.visible && !dice && (ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera), ray.intersectObjects(tileObjs.map((o) => o.top))[0]);
  tip.hidden = !hit;
  if (!hit) return;
  const i = hit.object.userData.tile, t = tiles[i], o = S.owner[i];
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
view.addEventListener("wheel", (e) => (zoom = Math.min(2.4, Math.max(0.7, zoom * (e.deltaY > 0 ? 1.12 : 0.89)))), { passive: true });

/* ---------- sân mini game: mỗi game trả về hàm cập nhật ---------- */
// mỗi game một chủ đề: trời, đất xung quanh, hai màu sàn + hoa văn, màu tường, cảnh vật. deep: sân lơ lửng trên cao
const THEMES = {
  crumble: { sky: "#3b1f4a", ground: "#ff5a1f", deep: 1, floor: ["#f7d9a0", "#f2c77c", "check"], props: ["rock", "crystal"], tint: ["#ff8a3d", "#ffd166", "#c43d5a"] },
  sumo: { sky: "#f7b7c5", ground: "#4f9d69", deep: 1, floor: ["#f2cf96", "#d98e5f", "rings"], props: ["crowd", "crowd", "lantern"], tint: ["#e5484d", "#2f80ed", "#f5b301", "#8e5bd0"] },
  coins: { sky: "#ffcfe6", ground: "#ff9ecb", floor: ["#c9f2d9", "#fdf3c9", "check"], wall: ["#ff5c8a", "#ffffff"], block: ["#8ad7f5", "#ff9ecb", "#b892ff", "#ffd166"], props: ["lolly", "lolly", "mushroom"], tint: ["#ff5c8a", "#5cc8ff", "#ffd166", "#9b6bff"] },
  sweeper: { sky: "#1c1445", ground: "#2b1f6b", deep: 1, floor: ["#6a5cff", "#36c5f0", "rings"], props: ["crystal"], tint: ["#ff3df2", "#36f0d0", "#ffe14d"] },
  bomb: { sky: "#25304f", ground: "#3a4668", floor: ["#51608a", "#e8935a", "check"], wall: ["#ffd43b", "#23303f"], block: ["#3fa7a0", "#d9546a", "#7d8bb5", "#f0b54a"], props: ["lantern", "rock"], tint: ["#ffb347", "#ff6f61", "#7ad7f0"] },
  paint: { sky: "#b9e8ff", ground: "#7fd1ae", floor: ["#cfd6e4", "#b9c2d6", "check"], wall: ["#e5484d", "#2f80ed", "#f5b301", "#2ba84a"], props: ["mushroom", "lolly", "tree"], tint: ["#e5484d", "#2f80ed", "#f5b301", "#2ba84a"] },
  meteors: { sky: "#e8743b", ground: "#b5532c", floor: ["#e9b872", "#c97f4a", "cracks"], wall: ["#7a3b26", "#a85a35"], props: ["cactus", "rock", "cactus"], tint: ["#8c4a32", "#6d3a2b", "#c2673e"] },
  hill: { sky: "#9ad9ff", ground: "#5fae57", floor: ["#8ed16f", "#6fbb5c", "check"], wall: ["#a8703f", "#d9a066"], block: ["#e9c46a", "#e76f51", "#8d99ae", "#b5835a"], props: ["tree", "tree", "mushroom"], tint: ["#e5484d", "#f5b301", "#ff8fab"] },
  crown: { sky: "#55408c", ground: "#37285f", floor: ["#b9a7e0", "#8f7cc4", "check"], wall: ["#f5c542", "#6b4fa8"], block: ["#4fb3bf", "#e07a5f", "#5d6b8a", "#f2cc8f"], props: ["lantern", "crystal", "tree"], tint: ["#ffd166", "#ff5c8a", "#5ce1e6"] },
  bulls: { sky: "#ffdf9e", ground: "#c8553d", deep: 1, floor: ["#eec07b", "#d9534f", "rings"], props: ["crowd"], tint: ["#e5484d", "#2f80ed", "#f5b301", "#2ba84a", "#8e5bd0"] },
  storm: { sky: "#5f7fa8", ground: "#2b4a73", deep: 1, floor: ["#e3f6ff", "#a9d8f0", "rings"], props: ["pine", "pine", "rock"], tint: ["#dff3ff", "#a8c8e0"] },
  pinball: { sky: "#120f2b", ground: "#1d1846", floor: ["#2a2560", "#3c2f86", "check"], wall: ["#ff3df2", "#36f0d0"], props: ["crystal"], tint: ["#ff3df2", "#36f0d0", "#ffe14d", "#7c5cff"] },
  redlight: { sky: "#bfe3ff", ground: "#8ac26a", floor: ["#b7dd93", "#9ccf7a", "stripes"], wall: ["#ffffff", "#e5484d"], props: ["tree", "crowd", "pine"], tint: ["#e5484d", "#f5b301", "#2f80ed"] },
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
  }) });
}
const floorBox = (g, w, h, y) => { const side = mat(theme.floor[1]); return mesh(box(w, h, w), [side, side, floorTop(), side, side, side], 0, y, 0, g); };
const floorCyl = (g, a, b, h) => { const side = mat(theme.floor[1]); return mesh(cyl(a, b, h, 48), [side, floorTop(), side], 0, -h / 2, 0, g); };

const PROPS = {
  tree(g, c) { mesh(cyl(0.2, 0.28, 1.2, 8), "#8a5a35", 0, 0.6, 0, g); mesh(ball(1.1), "#4caf6d", 0, 2, 0, g); mesh(ball(0.8), "#7bd389", 0.5, 2.6, 0.2, g); for (let k = 0; k < 4; k++) mesh(ball(0.16), c, Math.cos(k * 1.6) * 0.95, 2 + Math.sin(k) * 0.4, Math.sin(k * 1.6) * 0.95, g); },
  pine(g) { mesh(cyl(0.18, 0.22, 0.8, 8), "#6d4a30", 0, 0.4, 0, g); for (let k = 0; k < 3; k++) { mesh(new THREE.ConeGeometry(1.2 - k * 0.3, 1.3, 9), "#2f7d5b", 0, 1.2 + k * 0.8, 0, g); mesh(new THREE.ConeGeometry(0.75 - k * 0.2, 0.6, 9), "#f4fbff", 0, 1.6 + k * 0.8, 0, g); } },
  cactus(g, c) { const m = "#4f9d5d"; mesh(new THREE.CapsuleGeometry(0.4, 1.8, 6, 12), m, 0, 1.3, 0, g); for (const s of [-1, 1]) { mesh(new THREE.CapsuleGeometry(0.2, 0.6, 6, 10), m, s * 0.75, 1.5 + s * 0.2, 0, g); mesh(box(0.6, 0.25, 0.25), m, s * 0.5, 1.2 + s * 0.2, 0, g); } mesh(ball(0.22), "#ff5c8a", 0, 2.7, 0, g); },
  rock(g, c) { for (const [x, r] of [[0, 1], [0.9, 0.6], [-0.7, 0.5]]) mesh(new THREE.DodecahedronGeometry(r), c, x, r * 0.6, x * 0.4, g); },
  crystal(g, c) { for (const [x, h, t] of [[0, 2.6, 0], [0.6, 1.6, -0.35], [-0.55, 1.8, 0.3]]) { const m = mesh(new THREE.ConeGeometry(0.45, h, 5), mat(c, { emissive: c, emissiveIntensity: 0.45, roughness: 0.2 }), x, h / 2, x * 0.5, g); m.rotation.z = t; } },
  mushroom(g, c) { mesh(cyl(0.3, 0.42, 1.2, 12), "#fff3dc", 0, 0.6, 0, g); mesh(ball(1), c, 0, 1.2, 0, g).scale.y = 0.65; for (let k = 0; k < 5; k++) mesh(ball(0.17), "#ffffff", Math.cos(k * 1.26) * 0.65, 1.62, Math.sin(k * 1.26) * 0.65, g); },
  lolly(g, c) { mesh(cyl(0.1, 0.1, 2.2, 8), "#ffffff", 0, 1.1, 0, g); mesh(cyl(0.95, 0.95, 0.35, 28), c, 0, 2.8, 0, g).rotation.x = Math.PI / 2; mesh(new THREE.TorusGeometry(0.55, 0.12, 8, 24), "#ffffff", 0, 2.8, 0.12, g); },
  lantern(g, c) { mesh(cyl(0.1, 0.14, 3, 8), "#2b2f38", 0, 1.5, 0, g); mesh(ball(0.5), mat(c, { emissive: c, emissiveIntensity: 0.9 }), 0, 3.2, 0, g); mesh(cyl(0.3, 0.3, 0.15, 12), "#2b2f38", 0, 3.7, 0, g); },
  crowd(g) { for (let k = 0; k < 5; k++) { const x = (k - 2) * 0.85, y = 0.5 + (k % 2) * 0.35; mesh(new THREE.CapsuleGeometry(0.32, 0.5, 5, 10), pickOne(theme.tint), x, y, 0, g); mesh(ball(0.28), pickOne(["#ffdfc4", "#e0ac69", "#8d5524", "#f1c27d"]), x, y + 0.75, 0, g); } },
};
function decorate(g, half) {
  const base = theme.deep ? -1.8 : -0.65;
  const land = mesh(new THREE.CircleGeometry(90, 48), theme.ground, 0, theme.deep ? -8 : -0.66, 0, g);
  land.rotation.x = -Math.PI / 2;
  for (let n = 0; n < 24; n++) {
    const a = ((n + Math.random() * 0.6) / 24) * Math.PI * 2, r = half * (theme.deep ? 1.35 : 1.5) + Math.random() * 6;
    const p = new THREE.Group();
    p.position.set(Math.cos(a) * r, base, Math.sin(a) * r);
    p.scale.setScalar(0.8 + Math.random() * 0.6);
    g.add(p);
    if (theme.deep) mesh(cyl(1.9, 0.8, 1.2, 9), theme.floor[1], 0, -0.6, 0, p); // đảo nhỏ lơ lửng
    const kind = pickOne(theme.props);
    PROPS[kind](p, pickOne(theme.tint));
    p.rotation.y = kind === "crowd" ? Math.atan2(-p.position.x, -p.position.z) : Math.random() * 0.8 - 0.4;
  }
}

/** Dựng khối, bụi rậm, bệ nhún, cổng dịch chuyển. Trả về hàm cập nhật theo khung hình. */
function buildTerrain(g, map) {
  const [low, tower, wall, bridge] = theme.block;
  for (const [x, z, w, d, bottom, top] of map.blocks) {
    const color = bottom ? bridge : top > 2.5 ? wall : top > 1.5 ? tower : low;
    mesh(box(w * 2, top - bottom, d * 2), color, x, (top + bottom) / 2, z, g);
    mesh(box(w * 2 + 0.1, 0.1, d * 2 + 0.1), mat(new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.45)), x, top - 0.04, z, g);
  }
  const bushes = map.bushes.map(([x, z]) => {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    const leaves = ["#2f8f4e", "#3fae62", "#56c777"].map((c) => mat(c, { transparent: true }));
    for (const [dx, dy, dz, r] of [[0, 0.9, 0, 1], [0.75, 0.6, 0.3, 0.75], [-0.75, 0.6, 0.2, 0.75], [0.2, 0.6, 0.8, 0.7], [-0.2, 0.6, -0.8, 0.75], [0.1, 1.6, 0.1, 0.6]]) mesh(ball(r), pickOne(leaves), dx, dy, dz, b);
    g.add(b);
    return { b, leaves };
  });
  const pads = map.pads.map(([x, z]) => { mesh(cyl(0.85, 0.95, 0.12), "#23303f", x, 0.04, z, g); return mesh(cyl(0.65, 0.65, 0.12), mat("#36f0a0", { emissive: "#12c97a", emissiveIntensity: 0.7 }), x, 0.14, z, g); });
  const portals = map.portals.map(([x, z]) => {
    mesh(cyl(0.8, 0.8, 0.06), mat("#7b2ff7", { emissive: "#7b2ff7", emissiveIntensity: 0.8 }), x, 0.04, z, g);
    const t = mesh(new THREE.TorusGeometry(0.8, 0.12, 6, 7), mat("#ff7af5", { emissive: "#ff3df2", emissiveIntensity: 0.6 }), x, 0.15, z, g);
    t.rotation.x = Math.PI / 2;
    return t;
  });
  return (now) => {
    pads.forEach((p, i) => (p.position.y = 0.16 + Math.abs(Math.sin(now * 5 + i)) * 0.12));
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
    m.userData.bomb = mesh(ball(0.55), "#1d2030", 0, 12, 0, m);
    mesh(ball(0.14), mat("#ffb000", { emissive: "#ff7a00", emissiveIntensity: 1.5 }), 0.2, 0.6, 0, m.userData.bomb);
    m.userData.ring = mesh(new THREE.RingGeometry(1.9, 2.3, 32), mat("#ff2d20", { transparent: true, emissive: "#ff2d20", emissiveIntensity: 0.5 }), 0, 0.06, 0, m);
    m.userData.ring.rotation.x = -Math.PI / 2;
    return m;
  }, (m) => boom(m.position.x, m.position.z, 2.3, m.position.y));
  const bulls = pool(g, ([, , , dx, dz]) => {
    const m = new THREE.Group(), hide = pickOne(["#5a3626", "#2e2a35", "#8c4a32"]);
    mesh(box(1, 0.9, 1.7), hide, 0, 0.75, 0, m);
    mesh(box(0.7, 0.65, 0.6), hide, 0, 0.95, 1.05, m);
    mesh(new THREE.TorusGeometry(0.13, 0.035, 6, 14), "#ffd43b", 0, 0.75, 1.38, m);
    for (const s of [-1, 1]) {
      mesh(new THREE.ConeGeometry(0.1, 0.5, 8), "#fff6e6", s * 0.42, 1.35, 1.1, m).rotation.z = -s * 0.5;
      mesh(ball(0.07), "#ff3b30", s * 0.2, 1.05, 1.37, m);
      for (const z of [-0.6, 0.6]) mesh(box(0.22, 0.5, 0.22), "#241812", s * 0.35, 0.2, z, m);
    }
    m.rotation.y = Math.atan2(dx, dz);
    return m;
  });
  return (now) => {
    bombs(snap.bombs, (m, [, , , left]) => {
      m.userData.bomb.position.y = 0.5 + left * 9;
      m.userData.ring.scale.setScalar(0.35 + 0.65 * Math.min(1, 1.5 - left));
    });
    bulls(snap.bulls, (m, [id, x, z]) => m.position.set(x, Math.abs(Math.sin(now * 14 + id)) * 0.25, z));
  };
}

const ARENAS = {
  crumble(g) {
    const N = 11, s = 1.7;
    const cells = [...Array(N * N)].map((_, i) =>
      mesh(box(s * 0.95, 0.5, s * 0.95), mat(new THREE.Color().setHSL(0.45 + (((i / N) | 0) / N) * 0.4, 0.65, (i + ((i / N) | 0)) % 2 ? 0.55 : 0.68)), ((i % N) - 5) * s, -0.25, (((i / N) | 0) - 5) * s, g));
    return (x, dt) => cells.forEach((c, i) => {
      if (x[i] === "1") { c.material.color.set("#e4572e"); c.position.y = -0.3 + Math.random() * 0.05; }
      if (x[i] === "2") { c.position.y -= dt * 14; c.visible = c.position.y > -14; }
    });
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
          if (kind === "coin") mesh(cyl(0.45, 0.45, 0.12, 24), mat("#ffc933", { metalness: 0.4, roughness: 0.35 }), 0, 0, 0, m).rotation.x = Math.PI / 2;
          else if (kind === "gem") mesh(new THREE.OctahedronGeometry(0.5), mat("#36c5f0", { roughness: 0.15 }), 0, 0, 0, m);
          else {
            mesh(ball(0.5), "#2b2f38", 0, 0, 0, m);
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
    mesh(cyl(1.5, 1.7, 2, 24), "#ff3df2", 0, 1, 0, g);
    const bars = ["#e4572e", "#f5b301"].map((c) => {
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
    mesh(ball(0.42), "#2b2f38", 0, 0, 0, b);
    const spark = mesh(ball(0.13), mat("#ffb000", { emissive: "#ff7a00", emissiveIntensity: 1.5 }), 0.15, 0.48, 0, b);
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
      m.userData = { r, rock: mesh(new THREE.IcosahedronGeometry(r * 0.6), mat("#5b4038", { emissive: "#c2410c", emissiveIntensity: 0.5 }), 0, 9, 0, m) };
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
    return ([x, z], dt, now) => { zone.position.set(x, 2, z); zone.material.opacity = 0.38 + Math.sin(now * 6) * 0.1; };
  },
  crown(g) {
    square(g);
    const c = new THREE.Group(), gold = mat("#ffc933", { metalness: 0.4, roughness: 0.3 });
    mesh(cyl(0.42, 0.36, 0.3, 20), gold, 0, 0, 0, c);
    for (let k = 0; k < 5; k++) mesh(new THREE.ConeGeometry(0.13, 0.34, 8), gold, Math.cos(k * 1.257) * 0.32, 0.28, Math.sin(k * 1.257) * 0.32, c);
    g.add(c);
    return ([holder, x, y, z], dt, now) => {
      const p = avatars[holder]?.group.position;
      c.visible = !p || !snap.b[holder][8] || holder === S.you; // núp bụi thì vương miện cũng khuất
      c.position.set(p?.x ?? x, p ? p.y + 3.1 * avatars[holder].group.scale.x : y + 0.8, p?.z ?? z);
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
    for (let k = 0; k < 24; k++) mesh(box(0.8, 0.04, 0.8), k % 2 ? "#23303f" : "#ffffff", ((k % 12) - 5.5) * 1.6 + ((k / 12) | 0) * 0.8 - 0.4, 0, -8.4 - ((k / 12) | 0) * 0.8, g);
    mesh(box(19, 0.04, 0.15), "#ffffff", 0, 0, 7.7, g);
    const glow = mesh(box(19, 0.02, 15.4), mat("#e5484d", { transparent: true, opacity: 0.35 }), 0, 0.01, 0, g);
    glow.castShadow = false;
    mesh(box(5.4, 1.7, 0.6), "#23303f", 0, 0.9, -10.6, g);
    const lamps = ["red", "yellow", "green"].map((c, k) => [c, mesh(ball(0.62), "#333", (k - 1) * 1.6, 0.95, -10.2, g)]);
    const COLOR = { red: "#ff3b30", yellow: "#ffd60a", green: "#34d058" };
    return (light) => {
      glow.visible = light === "red";
      for (const [c, m] of lamps) { m.material.color.set(c === light ? COLOR[c] : "#39424e"); m.material.emissive.set(c === light ? COLOR[c] : "#000000"); }
    };
  },
});
function square(g) {
  const half = S.mini.half, e = half + 0.9, n = 12, len = (2 * e + 0.4) / n;
  floorBox(g, 2 * half + 1.4, 0.6, -0.32);
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) { // tường sọc màu
    const c = theme.wall[k % theme.wall.length], at = (k + 0.5) * len - e - 0.2;
    mesh(box(len, 0.8, 0.45), c, at, 0.05, s * e, g);
    mesh(box(0.45, 0.8, len), c, s * e, 0.05, at, g);
  }
}
let arena = null, snap = null;
const booms = [];
function emoji(key, size) {
  const tex = canvasTexture(128, 128, (c) => { c.font = "96px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(ICON[key], 64, 70); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.scale.setScalar(size);
  s.renderOrder = 6;
  return s;
}
/** Vật phẩm bay từ người dùng tới mục tiêu rồi nổ; món tự dùng thì hiện trên đầu. */
const shots = [];
function shoot({ key, from, to, blocked, hit }) {
  const a = avatars[from]?.group.position.clone(), b = avatars[to]?.group.position.clone();
  if (!a || !b) return;
  const s = emoji(key, 1.7);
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
    k.s.material.rotation = k.self ? 0 : k.t * 9;
    if (k.t < 1) continue;
    dispose(k.s);
    if (k.blocked) { sfx("block"); shots.push({ s: scene.add(emoji("shield", 2.2)).children.at(-1), a: k.b, b: k.b, t: 0, self: true }); }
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
  const gold = mat("#ffc933", { metalness: 0.4, roughness: 0.3, emissive: "#ff9d00", emissiveIntensity: 0.25 });
  mesh(box(1.1, 0.5, 0.7), "#8a4b26", 0, 0.25, 0, chest);
  const lid = mesh(cyl(0.35, 0.35, 1.1, 20), "#a55c30", 0, 0.5, 0, chest);
  lid.rotation.z = Math.PI / 2;
  for (const x of [-0.42, 0.42]) mesh(box(0.12, 0.9, 0.76), gold, x, 0.43, 0, chest);
  mesh(box(0.24, 0.28, 0.1), gold, 0, 0.5, 0.36, chest);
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
  if (me && id === "coins" && me[4] > was[4]) sfx("coin");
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
  if (key !== mapKey) { mapKey = key; tiles = s.tiles; buildBoard(); }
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
    scene.background.set(id ? theme.sky : "#8fd3c8");
    if (id) {
      const group = new THREE.Group();
      scene.add(group);
      snap = null;
      decorate(group, s.mini.half);
      arena = { id, group, update: ARENAS[id](group), terrain: s.mini.map && buildTerrain(group, s.mini.map), hazards: buildHazards(group) };
    }
  }
  updateBoard();
  if (String(s.mines) !== String(prev?.mines)) {
    [...mineMarks.children].forEach(dispose);
    for (const i of s.mines) { const e = emoji("mine", 0.9); e.position.set(spots[i][0] + 0.7, spots[i][1] + 0.6, spots[i][2] - 0.6); mineMarks.add(e); }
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
const dot = (i) => { const d = el("span", { className: "dot" }); d.style.background = COLORS[i]; return d; };
function banner(text, big) {
  const b = $("#top .panel");
  b.hidden = !text;
  b.classList.toggle("big", !!big);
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
    b.append(ICON[key], el("kbd", { textContent: key === "shield" ? "tự động" : locked ? "🔒" : i + 1 }), el("span", { className: "tip" }, el("b", { textContent: name }), text + (locked && key !== "shield" ? ". Đang khóa vì về bét, mở lại sau mini game tới." : "")));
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

function renderHud() {
  const playing = S.phase !== "lobby", cur = S.players[S.turn], mine = S.turn === S.you, mini = S.phase === "mini";
  const best = Math.max(...S.players.map((p) => (p.out ? -1 : p.worth)));
  $("#players").hidden = !playing;
  if (playing) $("#players").replaceChildren(...S.players.map((p, i) => {
    const status = p.out ? "Phá sản" : !p.on ? "Mất mạng" : p.skip === "jail" ? "🔒 Trong tù" : p.skip ? "🧊 Đóng băng" : "";
    const d = el("div", { className: `pl${!S.mini && i === S.turn ? " turn" : ""}${p.on && !p.out ? "" : " off"}`, title: `${p.job}, lương $${p.salary}/vòng${p.married ? ", đã cưới" : ""}${p.kids ? `, ${p.kids} con` : ""}` },
      el("div", { className: "row" }, el("b", { textContent: (p.worth === best && S.round > 1 ? "👑 " : "") + p.name }), el("span", { className: "money", id: `m${i}`, textContent: mini ? "" : "$" + p.money })));
    d.style.setProperty("--c", COLORS[i]);
    if (!mini) d.append(el("div", { className: "row hint" },
      el("span", { textContent: status || `Tổng ${cash(p.worth)}` }),
      el("span", { textContent: p.items.map((k) => ICON[k]).join(" ") })));
    return d;
  }));
  const me = S.players[S.you], [gold, pot] = S.treasure, ring = playing && me && ringOf(me.pos);
  const far = !ring ? "" : tiles[gold].tier !== tiles[me.pos].tier ? ` ở tầng ${tiles[gold].tier + 1}` : ` cách ${(gold - me.pos + ring.n) % ring.n} ô`;
  $("#round").textContent = !playing ? "" : S.round === S.rounds ? "Vòng cuối!" : `Vòng ${S.round}/${S.rounds}`;
  $("#gold").textContent = playing && !S.mini && S.phase !== "over" ? `💰 $${pot}${far}` : "";
  $("#tip").hidden = true; // camera sắp đổi chỗ, chú thích cũ sẽ chỉ nhầm ô
  renderBag(playing && !S.mini && S.phase !== "over" && S.you >= 0 && !S.players[S.you].out);
  // ô sự kiện: hiện to kèm biểu tượng cho cả bàn cùng thấy
  const big = S.phase === "show" && S.icon;
  banner(playing && !S.mini ? (big ? ICON[S.icon] + " " : "") + S.msg : "", big);

  const a = $("#action"), kids = [];
  const bar = () => el("div", { id: "bar" }, el("i"));
  const btns = (...b) => el("div", { className: "btns" }, ...b);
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
  } else if (S.phase === "buy") {
    const o = S.offer;
    kids.push(el("h2", { textContent: mine ? o.title : `${cur.name}: ${o.title}` }), el("p", { textContent: o.text }));
    if (mine) kids.push(btns(btn(`${o.yes} ⏎`, { t: "buy", yes: true }, true), btn("Bỏ qua", { t: "buy", yes: false })));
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
      el("tr", {}, el("td", { textContent: `#${r.place}` }), el("td", {}, dot(r.i), name(r.i)), el("td", { className: "hint", textContent: [r.first && "🎲 đi trước", r.locked && "🔒 khóa túi đồ", r.gift && `🎁 ${r.gift}`].filter(Boolean).join(" · ") }), el("td", { textContent: `+$${r.gain}` })))), bar());
  } else if (S.phase === "over") {
    const rank = S.players.map((p, i) => ({ p, i })).sort((x, y) => x.p.out - y.p.out || y.p.worth - x.p.worth);
    kids.push(el("h2", { textContent: `${rank[0].p.name} là tỷ phú!` }), el("table", {}, ...rank.map(({ p, i }, k) =>
      el("tr", {}, el("td", { textContent: `#${k + 1}` }), el("td", {}, dot(i), p.name), el("td", { textContent: "🏅".repeat(p.medals) }), el("td", { textContent: p.out ? "Phá sản" : "$" + p.worth })))));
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
$("#chars").append(...CHARS.map((n, i) => el("button", { type: "button", textContent: n, onclick: () => { myChar = i; myPng = null; pick(); } })));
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
  if (e.code === "Escape" && picked !== null) { picked = null; return renderHud(); }
  if (KEYMAP[e.code]) { keys.add(e.code); sendInput(); e.preventDefault(); }
  else if (e.code === "Space") {
    if (S.phase !== "mini") return;
    e.preventDefault();
    if (!e.repeat) { send({ t: "act" }); sfx(S.mini.act === "Lao" ? "dash" : "jump"); }
  } else if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
    if (S.phase === "mini" && S.mini.dash && !e.repeat) { send({ t: "dash" }); sfx("dash"); }
  } else if (e.code === "Enter" || e.code === "NumpadEnter") {
    if (e.repeat || e.target.tagName === "BUTTON" || !["roll", "buy", "intro"].includes(S.phase)) return;
    e.preventDefault();
    $("#action .main")?.click();
  }
});
addEventListener("keyup", (e) => { if (keys.delete(e.code)) sendInput(); });
addEventListener("blur", () => { keys.clear(); sendInput(); });

/* ---------- vòng vẽ ---------- */
const camPos = new THREE.Vector3(0, 8, 14), camLook = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
const SPOT = [[-0.5, -0.1], [0.5, -0.1], [-0.5, 0.65], [0.5, 0.65]];
let prevT = performance.now() / 1000;

function moveOnBoard(a, i, now, dt) {
  const p = S.players[i];
  const at = (k) => new THREE.Vector3(spots[k][0] + SPOT[i][0], spots[k][1] + 0.1, spots[k][2] + SPOT[i][1]);
  const from = at(a.shown);
  let to = null, speed = 0.22, high = 0.7;
  if (a.shown !== p.pos && now > (a.hold ?? 0)) {
    if (p.fly || tiles[a.shown].tier !== tiles[p.pos].tier) { to = p.pos; speed = 0.9; high = 4; } // bay vòng cung tới ô khác
    else if (S.phase !== "move" || i !== S.turn || now - stateAt > 0.9) to = nextTile(a.shown);
  }
  if (to === null) {
    a.hop = 0;
    a.group.position.lerp(from, Math.min(1, dt * 14));
    a.face(0, 1, dt);
  } else {
    a.hop = Math.min(1, (a.hop ?? 0) + dt / speed);
    const end = at(to);
    a.face(end.x - from.x, end.z - from.z, dt);
    a.group.position.copy(from).lerp(end, a.hop);
    a.group.position.y += Math.sin(Math.PI * a.hop) * high;
    if (a.hop === 1) { a.hop = 0; a.shown = to; sfx("hop"); }
  }
  a.bob(now, false);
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

  if (inMini && snap) {
    arena.update(snap.x, dt, now);
    arena.terrain?.(now);
    arena.hazards(now);
  }
  const cd = S?.phase === "mini" && snap ? (snap.time < 0 ? Math.ceil(-snap.time) : snap.time < 0.7 ? "Chạy!" : "") : "";
  if ($("#count").textContent !== String(cd)) {
    $("#count").textContent = cd;
    if (cd) sfx(cd === "Chạy!" ? "go" : "beep");
  }
  moveShots(dt);
  if (chest) { chest.position.y = chest.userData.y + Math.sin(now * 3) * 0.12; chest.rotation.y = Math.sin(now * 1.5) * 0.35; }
  if (S?.phase === "mini" && snap) {
    banner(`${S.mini.name} · ${Math.max(0, Math.ceil(snap.dur - Math.max(0, snap.time)))}s`);
    const unit = { coins: " xu", paint: " ô", hill: " điểm", crown: " điểm", redlight: "%" }[S.mini.id];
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
    const z = S.phase === "over" ? 2.2 : zoom, near = Math.min(1, Math.max(0, 2 - z)) * 0.85; // càng xa càng nhìn về giữa bàn
    wantLook.set(p.x * near - 0.5, p.y * near, p.z * near + 0.8);
    wantPos.set(wantLook.x, wantLook.y + 16 * z * far, wantLook.z + 11 * z * far);
  }
  const k = 1 - Math.exp(-4 * dt);
  camera.position.copy(camPos.lerp(wantPos, k));
  camera.lookAt(camLook.lerp(wantLook, k));
  renderer.render(scene, camera);
}
// chờ font để chữ trên ô đất đúng kiểu, tối đa 3 giây
await Promise.race([Promise.all([700, 800].map((w) => document.fonts.load(`${w} 42px 'Baloo 2'`, "Aấ$"))).catch(() => {}), new Promise((ok) => setTimeout(ok, 3000))]);
connect();
frame();
