import * as THREE from "three";
import { castBody, kitSize, kitTone, loadCast, loadKit, moves, placeKit, propGeometry, wearKit } from "./props.js";
import { ANIMALS, GEARS, HATS, HEROES, SKINS, buildAnimal, buildHero, loadAnimals } from "./chars.js";
import { forecast, makeSky } from "./sky.js";
import { cardName, isStrong, makeFilm } from "./film.js";
import { keepNames, speak, tr } from "./lang.js";
import { applyVolume, audio, own, setMusic, setOwn, setShared, sfx, startAudio } from "./sound.js";
import { DICE, ROLL, Tray, buildDie, faceUrl, setFace } from "./dice.js";
import { FRAMES } from "./frames.js";
import { BOOS, askBoo, booReady, buildBoo } from "./boo.js";
import { canTalk, joinVoice, leaveVoice, linked, onRtc, pressTalk, resumeVoice, setHold, setVoiceSend, setVoiceVolume, syncVoice, talking, toggleMic, voice } from "./voice.js";
import { STICKERS, PHRASES, OLD_PHRASES, stickerBase, stickerUrl, drawSticker } from "./stickers.js";

const $ = (s) => document.querySelector(s);
const TEAM = [["Đỏ", "#e5484d"], ["Xanh dương", "#2f80ed"], ["Vàng", "#f5b301"], ["Xanh lá", "#2ba84a"], ["Tím", "#8e4ec6"], ["Hồng", "#f062a6"]];
const COLORS = TEAM.slice(0, 4).map(([, c]) => c); // màu của 4 người đang chơi, cập nhật theo lựa chọn của từng người
const GROUPS = ["#d3a679", "#9bd5f0", "#f7adc9", "#ffc07a", "#f58f80", "#fbe07a", "#93d49b", "#a3b1ee", "#86dccb", "#cfa6ee", "#cfe78c", "#b6c2d2", "#e8a3a3", "#8fd3f5", "#f5c9a0", "#c8b8f0", "#a8dcb8", "#f2a0d2"];



/* ---------- cài đặt ---------- */
const KEYS = { up: "KeyW", left: "KeyA", down: "KeyS", right: "KeyD", act: "Space", dash: "ShiftLeft", view: "KeyV", log: "KeyL", pause: "KeyP", help: "KeyH", mute: "KeyM", full: "KeyF", setup: "KeyO", chat: "KeyT", mic: "KeyN", talk: "KeyG", peek: "KeyC", hide: "KeyX" }; // phím mặc định
const TOUCH = matchMedia("(pointer: coarse)").matches; // điện thoại, máy tính bảng
const slim = () => innerWidth <= 800 && innerHeight > 500; // màn hẹp cầm dọc; cầm ngang thì dùng bố cục máy tính thu gọn
const DEFAULTS = { master: 80, music: 80, sfx: 100, ambient: 70, voice: 100, mute: false, fps: 0, light: TOUCH, rich: null, meter: false, escFull: false, chat: true, hold: false, lang: "vi", dark: "light", sky: "auto", weather: true };
const settings = (() => {
  let saved = {};
  try { saved = JSON.parse(localStorage.settings ?? "{}"); } catch { /* dữ liệu hỏng thì dùng mặc định */ }
  return { ...DEFAULTS, ...saved, keys: { ...KEYS, ...saved.keys } };
})();
const saveSettings = () => (localStorage.settings = JSON.stringify(settings));
audio.settings = settings;
addEventListener("pointerdown", startAudio);
addEventListener("keydown", startAudio);
const DUSKY = "#7f8cb8"; // màu trời chiều đầy sương, dùng cho cả game
/** Bài nhạc hợp với khung cảnh đang thấy. */
function chooseMusic(now) {
  const phase = entered ? S?.phase : "lobby", quiet = !!S?.paused;
  runCloud(!!tune && entered && !own.board.length, quiet);
  if (!phase || phase === "lobby") return setMusic(S?.castle ? "gate" : "lobby", { theme: true });
  if (phase === "over") return setMusic(S.castle ? "feast" : "over", { theme: true });
  if (phase === "intro") return setMusic("prep", { quiet });
  if (phase === "mini") {
    if (!snap || snap.keys || snap.time < 0) return setMusic("prep", { quiet: true });
    return setMusic(["grass", "dusk", "ice"][theme.land], { quiet: quiet || S.mini.id === "bell" && snap.x?.[0] === "count", speed: snap.dur - snap.time < 10 ? 1.15 : 1 }); // mười giây cuối nhanh hẳn lên
  }
  const place = tiles[(S.players[S.you] ?? S.players[S.turn])?.pos]?.tier ?? 0; // mỗi đảo một bài, theo chỗ mình đang đứng
  const last = S.limit && S.round >= S.limit;
  setMusic(S.castle ? S.threats.length ? "tense" : S.era ? "unrest" : "calm" : ["jungle", "sea", "snow"][place], { quiet, place, theme: last, speed: last ? 1.12 : 1 });
}
/** Playlist SoundCloud của phòng: thanh phát chính thức của SoundCloud, mỗi máy tự phát, chạy suốt cả ván; không phát được thì nhạc của game chạy như thường. */
let tune = "", tuneNote = "", cloud = null;
function setTune(url) {
  if (url === tune) return;
  tune = url;
  cloud?.bar.remove();
  cloud = null;
}
async function openCloud() {
  const bar = el("iframe", { id: "cloud", allow: "autoplay", tabIndex: -1, title: "SoundCloud", src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(tune)}&auto_play=false` }), me = (cloud = { bar, at: -1e9, fails: 0 });
  if (!window.SC) await new Promise((done) => document.head.append(el("script", { src: "https://w.soundcloud.com/player/api.js", onload: done }))); // mất mạng thì chờ mãi, nhạc của game vẫn chạy
  if (cloud !== me) return;
  document.body.append(bar);
  const w = SC.Widget(bar), on = SC.Widget.Events;
  w.bind(on.READY, () => (me.w = w));
  w.bind(on.PLAY_PROGRESS, () => { me.at = performance.now(); me.fails = 0; });
  w.bind(on.ERROR, () => ++me.fails < 20 && w.next()); // bài bị chặn thì qua bài sau
  w.bind(on.FINISH, () => w.getSounds((all) => w.getCurrentSoundIndex((i) => { if (i >= all.length - 1) { w.skip(0); w.seekTo(0); w.play(); } }))); // hết playlist thì quay lại từ đầu
}
function runCloud(on, quiet) {
  if (on && !cloud && audio.ctx) openCloud();
  audio.hush = on && performance.now() - (cloud?.at ?? -1e9) < 3000; // 3 giây không thấy nhạc chạy là coi như tắt
  if (!cloud?.w) return;
  const volume = settings.mute ? 0 : Math.round((settings.master * settings.music * (quiet ? 0.3 : 1)) / 400); // bài trên SoundCloud thu rất to nên chỉ mở tối đa 25%
  if (volume !== cloud.volume) cloud.w.setVolume((cloud.volume = volume));
  if (on !== cloud.on) { cloud.on = on; cloud.bar.hidden = !on; on ? cloud.w.play() : cloud.w.pause(); }
}
addEventListener("blur", () => setTimeout(() => { if (document.activeElement?.id === "cloud") { document.activeElement.blur(); focus(); } }, 300)); // bấm vào thanh nhạc xong thì trả bàn phím lại cho game
/** Mình có đang phải ra giá không: chủ đất cộng thêm phần trăm hoặc trả lời người hỏi mua, hoặc người còn đấu giá được. */
const dealing = (s) => (["price", "ask"].includes(s.phase) ? s.offer.host === s.you : s.phase === "bid" && s.offer.can.includes(s.you));
let lastTick = -1;
/** Năm giây cuối của lượt mình hoặc của mini game thì kêu tích tắc. */
function clockTicks(now) {
  const turn = entered && S && ((S.turn === S.you && ["roll", "buy", "fork"].includes(S.phase)) || dealing(S)) && S.left !== null ? S.left - (now - stateAt) : -1;
  const left = S?.paused ? -1 : S?.phase === "mini" && snap && !snap.keys && snap.time > 0 ? snap.dur - snap.time : turn;
  const k = left > 0 && left <= 5 ? Math.ceil(left) : -1;
  if (k !== lastTick && k > 0) sfx("tick");
  lastTick = k;
}

/* ---------- cảnh 3D ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $("#view"), antialias: true, powerPreference: "high-performance" }); // máy hai card thì xin dùng card rời
const card = cardName(renderer);
settings.rich ??= !TOUCH && isStrong(card); // lần đầu vào: có card rời thì bật sẵn mức Rực rỡ
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // bóng đổ vẽ lại theo nhịp trong frame()
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
const air = makeSky(scene, { reduced: () => matchMedia("(prefers-reduced-motion: reduce)").matches }), { sun } = air;
/* Tình huống nào kéo theo trời nấy */
const TWIST_SKY = { storm: "storm", lightning: "storm", blizzard: "snow", fog: "fog", tailwind: "wind" };
/** Chọn giờ và thời tiết cho cảnh đang thấy. Đồ họa nhẹ máy thì trời đứng yên một kiểu. */
function setAir() {
  if (arena) return air.set({ scope: arena.id, color: _c.set(theme.sky).lerp(new THREE.Color(DUSKY), 0.45).getHex(), near: [1.3, 3.2] }); // trời trò nào cũng ngả sang chiều sương
  const castle = !!S?.castle, board = !!S && entered && !["lobby", "over"].includes(S.phase), twist = S?.twist?.[0];
  let hour = "dusk", weather = "clear";
  if (fancy()) {
    if (board) [hour, weather] = forecast(S.round, S.players.map((p) => p.name).join());
    if (board && TWIST_SKY[twist]) weather = TWIST_SKY[twist];
    if (settings.sky !== "auto") hour = settings.sky;
    else if (board && twist === "blackout") hour = "night";
    if (!settings.weather) weather = "clear";
  }
  air.set({ scope: `${board}${castle}`, hour, weather, gloomy: castle, near: castle ? [1.3, 3.2] : [4, 12] });
}
const fancy = () => !settings.light && strain < 3;
const SUN = new THREE.Vector3(8, 22, 10);
const LOW_SUN = new THREE.Vector3(15, 18, 9); // nắng xiên trong mini game: bóng dài làm rõ cao thấp
sun.position.copy(SUN);
sun.castShadow = true;
sun.shadow.normalBias = 0.05; // mặt nghiêng không tự đổ bóng thành vằn
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19 });

const resize = () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  film?.resize();
};
let film = null, filming = false; // dây chuyền hậu kỳ của mức Rực rỡ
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
  return new THREE.ExtrudeGeometry(s, { depth: h - 2 * puff, bevelSize: puff, bevelThickness: puff, bevelSegments: 2, curveSegments: 3 }).rotateX(-Math.PI / 2).translate(0, puff - h, 0);
}
/** Nhiều vật cùng hình vẽ một lần; put(o, món) đặt vị trí và trả về màu riêng nếu có. */
const _o = new THREE.Object3D(), _c = new THREE.Color();
function batch(geo, color, items, put, parent) {
  const m = new THREE.InstancedMesh(geo, color.isMaterial ? color : mat(color), items.length);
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
    if (!o.geometry?.userData.shared) o.geometry?.dispose();
    o.skeleton?.dispose();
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

/* ---------- avatar trên sân ---------- */
class Avatar {
  constructor(key, p, i) {
    this.key = key;
    this.group = new THREE.Group();
    this.model = new THREE.Group();
    this.group.add(this.model);
    this.shown = p.pos ?? 0;
    this.route = []; // các ô còn phải nhảy qua
    this.target = new THREE.Vector3();
    this.yaw = 0;
    if (i >= 0) {
      this.ring = mesh(new THREE.TorusGeometry(0.6, 0.07, 8, 32), COLORS[i], 0, 0.06, 0, this.group);
      this.ring.rotation.x = Math.PI / 2;
      const s = this.label = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false }));
      this.color = COLORS[i];
      this.rename(p.name);
      this.group.add(s);
    }
    const body = booOf(p) ? buildBoo(p.boo) : heroic() ? buildHero(p.hero) : buildAnimal(p.char, p);
    this.act = body.userData.act;
    this.model.add(body);
    scene.add(this.group);
  }
  /** Vẽ tên trên đầu; cưới hay chia tay thì vẽ lại. Dài quá thì cắt bằng dấu ba chấm. */
  rename(name, mate = "", tag = "") {
    tag = tr(tag);
    if (`${name}${mate}|${tag}` === this.name) return;
    this.name = `${name}${mate}|${tag}`;
    const tall = tag ? 102 : 64; // có tag thì tấm biển cao thêm một dòng, chân biển vẫn sát đầu nhân vật
    this.label.scale.set(3.6, (3.6 * tall) / 384, 1);
    this.label.position.y = 2.1 + (1.8 * tall) / 384;
    this.label.renderOrder = tag ? 6 : 5;
    const m = this.label.material;
    m.map?.dispose();
    m.map = canvasTexture(384, tall, (c) => {
      c.font = "800 40px 'Baloo 2', sans-serif";
      c.textAlign = "center";
      c.lineWidth = 9; c.lineJoin = "round"; c.strokeStyle = this.color; c.fillStyle = "#fff"; // viền tên mang màu người chơi
      let cut = name;
      while (cut.length > 2 && c.measureText(cut + mate).width > 370) cut = `${cut.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
      const text = cut + mate;
      c.strokeText(text, 192, 46);
      c.fillText(text, 192, 46);
      if (!tag) return;
      const [dark, light, rim, ink] = TAG_INK[tagKind(tag)];
      c.font = "800 22px 'Baloo 2', sans-serif";
      const w = Math.min(300, c.measureText(tag).width + 28), fill = c.createLinearGradient(192 - w / 2, 0, 192 + w / 2, 0);
      [dark, light, dark].forEach((color, k) => fill.addColorStop(k / 2, color));
      c.beginPath(); c.roundRect(192 - w / 2, 64, w, 34, 14);
      c.fillStyle = fill; c.fill();
      c.lineWidth = 3; c.strokeStyle = rim; c.stroke();
      c.fillStyle = ink; c.fillText(tag, 192, 89, w - 20);
    });
    m.needsUpdate = true;
  }
  face(x, z, dt) {
    if (Math.hypot(x, z) < 0.05) return;
    const want = Math.atan2(x, z);
    const diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += diff * Math.min(1, dt * 12);
    this.model.rotation.y = this.yaw;
  }
  bob(t, moving) {
    this.model.rotation.x = 0;
    const dt = Math.min(0.1, Math.max(0, t - (this.seen ?? t)));
    this.seen = t;
    this.act(t < (this.groove ?? 0) ? "dance" : moving ? "run" : "idle", dt);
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
const CASTLE_ART = { jail: "cell", gojail: "cell", gift: "loot", tunnel: "secret", life: "fortune", chance: "notice" };
const artOf = (t) => (t.type === "land" ? t.name : (S.castle && CASTLE_ART[t.key ?? t.type]) || (t.key ?? t.type));
const propMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
const sootMat = () => { const m = propMat(); if (S?.castle) m.color.set("#8f8783"); return m; }; // nhà cửa bàn Trung Cổ ám khói
/** Bàn Trung Cổ dùng hình trung cổ cho túi đồ; luật và khóa vẫn chung với Ba đảo. */
const RELICS = { rocket: "firebow", punch: "gauntlet", magnet: "lodestone", ice: "frostbook", hammer: "maul", mine: "powderkeg", boost: "merlindice", shield: "roundshield" };
const relic = (key) => (S?.castle && RELICS[key]) || key;
function prop(key, size, x, y, z, parent) {
  const m = mesh(propGeometry(relic(key)), propMat(), x, y, z, parent);
  m.scale.setScalar(size);
  return m;
}
/** Ảnh nền trong suốt chụp từ chính mô hình 3D, dùng cho thẻ, túi đồ và ảnh đại diện. Chụp một lần rồi giữ lại. */
const photos = {};
let studio = null;
const PET_FRAME = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.2); // chụp con nào cũng cùng khung để nhìn đều nhau
function openStudio() {
  if (studio) return studio;
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }), s = new THREE.Scene(), key = new THREE.DirectionalLight("#fff3d6", 2.4);
  r.setSize(224, 224);
  key.position.set(2, 4, 5);
  s.add(new THREE.HemisphereLight("#ffffff", "#e0c3a8", 1.9), key);
  return (studio = { r, s, cam: new THREE.PerspectiveCamera(26, 1, 0.1, 50) });
}
function photo(key, build, frame) {
  if (photos[key]) return photos[key];
  const { r, s, cam } = openStudio(), m = build();
  s.add(m);
  const { center, radius } = frame ?? new THREE.Box3().setFromObject(m).getBoundingSphere(new THREE.Sphere()), look = center;
  cam.position.set(0.28, 0.36, 1).normalize().multiplyScalar(radius * 0.93 / Math.sin((13 * Math.PI) / 180)).add(look);
  cam.lookAt(look);
  r.render(s, cam);
  dispose(m);
  return (photos[key] = r.domElement.toDataURL());
}
/** Thẻ sự kiện vẽ theo khung bộ 3D Card Kit (Quaternius, CC0): viền đen bo góc, hoa văn trắng bốn góc, nền chuyển màu có tia sáng, giữa là ảnh chụp đồ 3D của game. Màu nền cho biết chuyện tốt hay xấu. */
const CARD_MOOD = { bad: ["#ff6a5c", "#c92b45", "sparks"], good: ["#7fe08a", "#23a26b", "coins"], chaos: ["#b98cff", "#6a3fd1", "swirl"], win: ["#ffe27a", "#f08a1c", "coins"], item: ["#7cc8ff", "#2f6fd6", "shine"], life: ["#ffb3d6", "#e0558f", "shine"], plain: ["#ffd88a", "#f2994a", "shine"] };
const MOOD_OF = {
  bad: "tax jail gojail thief meteor hole freeze back mine punch hammer ice police banana toilet chain needle tunnel",
  good: "salary gift award rich wallet bag heart go station",
  win: "crown",
  chaos: "swap landswap revolution ufo party fiesta casino duck magnet",
  life: "life",
};
const moodOf = (key) => Object.keys(MOOD_OF).find((m) => MOOD_OF[m].split(" ").includes(key)) ?? "plain";
const CARD_EXTRA = { meteor: "streaks" };
const cardFaces = {};
/** Vẽ mặt thẻ một lần rồi giữ lại; mood là tên trong CARD_MOOD hoặc một màu (đất vẽ theo màu nhóm). */
async function cardFace(key, mood = moodOf(key)) {
  const id = `${key}|${mood}`;
  if (cardFaces[id]) return cardFaces[id];
  const [lite, deep, kind] = CARD_MOOD[mood] ?? [new THREE.Color(mood).lerp(new THREE.Color("#ffffff"), 0.45).getStyle(), mood, "shine"], extra = CARD_EXTRA[key] ?? kind;
  const W = 300, H = 420, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d"), rnd = (k) => Math.abs(Math.sin(k * 91.7 + key.length * 13.1) * 4375.5) % 1;
  g.fillStyle = "#333"; g.beginPath(); g.roundRect(0, 0, W, H, 26); g.fill(); // viền đen
  g.save(); g.beginPath(); g.roundRect(10, 10, W - 20, H - 20, 18); g.clip();
  const bg = g.createLinearGradient(0, 0, W * 0.4, H); bg.addColorStop(0, lite); bg.addColorStop(1, deep);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = "#ffffff26"; // tia sáng từ góc trên phải
  for (let k = 0; k < 9; k++) { const a = Math.PI * (0.52 + k * 0.055); g.beginPath(); g.moveTo(W - 10, 10); g.lineTo(W - 10 + Math.cos(a) * 900, 10 + Math.sin(a) * 900); g.lineTo(W - 10 + Math.cos(a + 0.025) * 900, 10 + Math.sin(a + 0.025) * 900); g.fill(); }
  const glow = g.createRadialGradient(W / 2, H * 0.5, 10, W / 2, H * 0.5, 150); glow.addColorStop(0, "#ffffff70"); glow.addColorStop(1, "#ffffff00");
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  const sparkle = () => { g.fillStyle = "#fff"; for (const [x, y, s] of [[70, 110, 14], [236, 300, 18], [222, 96, 10], [66, 318, 10]]) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, l = i % 2 ? s * 0.3 : s; g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); } g.fill(); } };
  const doodle = (front) => {
    if (extra === "sparks" && front) {
      g.fillStyle = "#ffe14a"; g.strokeStyle = "#7a1d1d"; g.lineWidth = 3;
      for (const [x, y, s] of [[58, 140, 1], [242, 120, -1], [250, 250, -1], [50, 270, 1]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26 * s, y + 14); g.lineTo(x + 12 * s, y + 20); g.lineTo(x + 36 * s, y + 44); g.lineTo(x + 6 * s, y + 26); g.lineTo(x + 18 * s, y + 20); g.closePath(); g.fill(); g.stroke(); }
      g.font = "900 64px 'Baloo 2', sans-serif"; g.textAlign = "center"; g.fillStyle = "#fff"; g.lineWidth = 6; g.strokeText("!", 236, 98); g.fillText("!", 236, 98);
    }
    if (extra === "streaks" && !front) { g.lineCap = "round"; for (let k = 0; k < 7; k++) { g.strokeStyle = k % 2 ? "#ffd24a" : "#ff8a3a"; g.lineWidth = 10 - k; const x = 90 + k * 22, y = 120 + k * 14; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 150, y - 130); g.stroke(); } }
    if (extra === "streaks" && front) { g.fillStyle = "#ffffffc0"; for (let k = 0; k < 10; k++) { g.beginPath(); g.arc(50 + rnd(k) * 200, 300 + rnd(k + 9) * 70, 12 + rnd(k + 3) * 16, 0, 7); g.fill(); } } // bụi khói chỗ rơi
    if (extra === "coins" && !front) for (let k = 0; k < 9; k++) {
      const x = 40 + rnd(k) * 220, y = 40 + rnd(k + 5) * 340, r = 12 + rnd(k + 2) * 10;
      g.save(); g.translate(x, y); g.rotate(rnd(k + 7) * 2); g.scale(1, 0.55 + rnd(k + 4) * 0.45);
      g.fillStyle = "#c98a12"; g.beginPath(); g.arc(0, 3, r, 0, 7); g.fill(); g.fillStyle = "#ffd23f"; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.fillStyle = "#c98a12"; g.font = `900 ${r * 1.2}px 'Baloo 2', sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("$", 0, 1); g.restore();
    }
    if (extra === "swirl" && !front) { g.strokeStyle = "#ffffff40"; g.lineWidth = 8; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(W / 2, H / 2, 40 + k * 34, k * 1.3, k * 1.3 + 4); g.stroke(); } }
    if (front && extra !== "sparks" && extra !== "streaks") sparkle();
  };
  doodle(false);
  const img = new Image();
  img.src = photo(key, () => new THREE.Mesh(propGeometry(key), propMat()));
  await img.decode();
  g.drawImage(img, 30, 80, 240, 240);
  doodle(true);
  g.restore();
  corners(g, W, H, "#fff");
  return (cardFaces[id] = c.toDataURL());
}
/** Hoa văn trắng ở bốn góc như bộ gốc. */
function corners(g, W, H, color) {
  g.strokeStyle = color; g.lineWidth = 6; g.lineJoin = "miter";
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    g.save(); g.translate(sx > 0 ? 24 : W - 24, sy > 0 ? 24 : H - 24); g.scale(sx, sy);
    g.beginPath(); g.moveTo(0, 46); g.lineTo(0, 0); g.lineTo(46, 0); g.moveTo(12, 34); g.lineTo(12, 12); g.lineTo(30, 12); g.lineTo(30, 26); g.lineTo(20, 26); g.stroke();
    g.restore();
  }
}
/** Mặt lưng chung: nền đỏ viền vàng, tia vàng hình chữ thập, ngọc xanh ở giữa. */
let cardBackUrl = "";
function cardBack() {
  if (cardBackUrl) return cardBackUrl;
  const W = 300, H = 420, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#e8a81c"; g.beginPath(); g.roundRect(0, 0, W, H, 26); g.fill();
  g.fillStyle = "#ffd23f"; g.beginPath(); g.roundRect(6, 6, W - 12, H - 12, 22); g.fill();
  const bg = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 260); bg.addColorStop(0, "#b8203a"); bg.addColorStop(1, "#7a1424");
  g.fillStyle = bg; g.beginPath(); g.roundRect(22, 22, W - 44, H - 44, 14); g.fill();
  g.strokeStyle = "#ffd23f"; g.lineWidth = 7;
  for (const r of [96, 120]) { g.beginPath(); g.arc(W / 2, H / 2, r, 0, 7); g.stroke(); }
  g.fillStyle = "#ffd23f";
  for (const [dx, dy, l] of [[0, -1, 170], [0, 1, 170], [-1, 0, 128], [1, 0, 128]]) { // tia nhọn hình chữ thập
    g.beginPath(); g.moveTo(W / 2 + dx * l, H / 2 + dy * l); g.lineTo(W / 2 + dy * 14, H / 2 - dx * 14); g.lineTo(W / 2 - dy * 14, H / 2 + dx * 14); g.fill();
  }
  const gem = g.createRadialGradient(W / 2 - 12, H / 2 - 12, 4, W / 2, H / 2, 46); gem.addColorStop(0, "#d6ff9a"); gem.addColorStop(0.6, "#6fdc3a"); gem.addColorStop(1, "#2f8a1a");
  g.fillStyle = "#ffd23f"; g.beginPath(); g.arc(W / 2, H / 2, 54, 0, 7); g.fill();
  g.fillStyle = gem; g.beginPath(); g.arc(W / 2, H / 2, 44, 0, 7); g.fill();
  corners(g, W, H, "#ffd23f");
  return (cardBackUrl = c.toDataURL());
}
/** Lá bài hai mặt cho thẻ sự kiện: lưng úp trước, lật ra mặt tranh. */
function cardArt(key, mood) {
  if (key === "chance" && S?.castle) key = "notice"; // hộp dấu hỏi là đồ của bàn Ba đảo
  mood ??= moodOf(key); key = relic(key);
  const front = el("img", { className: "front", alt: "" }), id = `${key}|${mood}`;
  if (cardFaces[id]) front.src = cardFaces[id];
  else cardFace(key, mood).then((u) => (front.src = u)).catch(() => (front.src = photo(key, () => new THREE.Mesh(propGeometry(key), propMat()))));
  return el("div", { className: "art tcard" }, el("img", { className: "back", alt: "", src: cardBack() }), front);
}
const pic = (key) => { key = relic(key); return el("img", { className: "pic", alt: "", src: photo(key, () => new THREE.Mesh(propGeometry(key), propMat())) }); };
const HAT_FRAME = new THREE.Sphere(new THREE.Vector3(0, 1.12, 0), 1.35);
let castReady = false; // nhân vật Trung Cổ tải ngầm sau khi vào game; chưa xong thì tạm dùng con vật
const heroic = () => castReady && S?.castle;
const heroPic = (k) => el("img", { alt: "", src: photo(`hero${k}`, () => { const m = buildHero(k); m.userData.act("idle", 0.1); return m; }, HERO_FRAME) });
const booPic = (id) => el("img", { alt: "", src: photo(`boo${id}`, () => { const m = buildBoo(id); m.userData.act("idle", 0.1); return m; }, HERO_FRAME) });
/** Hình Bangboo của người này đã tải xong chưa; chưa thì tải ngầm và tạm hiện nhân vật thường. */
function booOf(p) {
  if (p.boo && !booReady(p.boo)) askBoo(p.boo, booCame);
  return p.boo && booReady(p.boo);
}
function booCame() {
  if (S) { dress(S); renderHud(); }
  if (!entered) { renderRoom(); pick(); }
}
const HERO_FRAME = new THREE.Sphere(new THREE.Vector3(0, 1.05, 0), 1.0);
const facePic = (kind, look = {}) => el("img", { alt: "", src: photo(`face${kind}-${look.skin ?? 0}-${look.hat ?? 0}-${look.gear ?? 0}`, () => buildAnimal(kind, look), look.hat ? HAT_FRAME : PET_FRAME) });
const TILE_BG = { go: "#c9f0bf", chance: "#ffe3a6", tax: "#e4d9f5", jail: "#d8deea", arena: "#ffc9b3", gojail: "#c6d5f3", land: "#fff6e3", ladder: "#bfe9f5", slide: "#ffc9d2", life: "#ffcfe4", job: "#c8ebdd", station: "#d5e9f3", park: "#d3ecc4", gift: "#fff0a0", event: "#d9c9f7" };
const tileColor = (t) => (t.type === "land" ? GROUPS[t.group] : TILE_BG[t.type]);
const WAYS = ["#ff8a5c", "#5cbcec"]; // màu đường chính và lối tắt khi chọn ngã rẽ

/** Cây, hoa hoặc để trống theo vùng: rừng, biển, núi tuyết (tên có @ là đồ tự dựng trong props.js); (x, z) quyết định hình nên mỗi ván vẫn khác nhau mà không cần gửi thêm gì. */
const PLANTS = [
  [["tree", "tree-pine", "@deadtree", "@lamp"], ["flowers", "mushrooms", "@tomb"]],
  [["@palmtree", "@palmtree", "@lamp"], ["@starfish", "@shell", "@tomb"]],
  [["tree-snow", "tree-pine-snow", "@deadtree", "@lamp"], ["rocks", "@tomb"]],
];
const rand = (x, z, k) => Math.abs(Math.sin(x * 12.9 + z * 78.2 + k * 37.7) * 43758.5) % 1;
const SEA_SIZE = { palmtree: 2.1, parasol: 1.5, coral: 1.1, starfish: 0.6, shell: 0.5, beachball: 0.55, sailboat: 1.7, buoy: 0.8, lamp: 1.9, deadtree: 2.1, tomb: 0.85, fir: 2.2, oak: 2.1, stones: 0.8, boulder: 0.9 };
/** Trồng một loại cảnh vật ở nhiều chỗ: món của bộ Platformer Kit hoặc đồ tự dựng. */
let lampLight = null; // quầng sáng của đèn đường, chỉ thấy khi trời tối
const lamps = [];
function plant(kind, spots, parent) {
  if (kind === "@lamp" && parent === map) lamps.push(...spots.map(([x, y, z]) => [x, y + SEA_SIZE.lamp * 0.9, z]));
  if (kind[0] !== "@") return placeKit(kind, spots, parent);
  return [batch(propGeometry(kind.slice(1), true), ["@stones", "@boulder"].includes(kind) ? sootMat() : propMat(), spots, (o, [x, y, z, , turn]) => { o.position.set(x, y, z); o.rotation.y = turn; o.scale.setScalar(SEA_SIZE[kind.slice(1)] * (0.85 + rand(x, z, 11) * 0.3)); }, parent)];
}
function decor(points, tier, parent, low = () => false) { // low: chỗ chỉ được mọc cây thấp
  const spots = {};
  for (const [px, y, pz, big = 1] of points) {
    const r = rand(px, pz, 1), tall = (r < 0.45 || big > 1) && !low(px, pz);
    if (r > 0.65 && big === 1) { if (!tier) (spots[r > 0.82 ? "plant" : "grass"] ??= []).push([px, y, pz, 2 + rand(px, pz, 7), rand(px, pz, 6) * 6.28]); continue; }
    const list = PLANTS[tier][tall ? 0 : 1], name = list[(rand(px, pz, 2) * list.length) | 0];
    (spots[name] ??= []).push([px + (rand(px, pz, 3) - 0.5) * 0.4, y, pz + (rand(px, pz, 4) - 0.5) * 0.4, (tall ? 0.85 + rand(px, pz, 5) * 0.25 : 1.5) * big, rand(px, pz, 6) * 6.28]);
  }
  for (const name in spots) plant(name, spots[name], parent);
}

// sân khấu phòng chờ
const stage = new THREE.Group();
scene.add(stage);
mesh(cyl(48, 48, 0.4, 64), "#5f9482", 0, -0.35, 0, stage); // đủ rộng để không thấy mép
mesh(cyl(4.6, 4.6, 0.1, 48), "#d9d3df", 0, -0.12, 0, stage);
/** Bục trao giải: chỗ đứng của hạng 1 tới 4 [x, độ cao], người hạng 4 đứng dưới đất. */
const PLACES = [[0, 1.5], [-2.3, 1], [2.3, 0.6], [4.5, 0]];
const podium = new THREE.Group();
podium.visible = false;
stage.add(podium);
PLACES.slice(0, 3).forEach(([x, h], k) => {
  const front = canvasTexture(256, 256, (c) => { c.fillStyle = "#ffffff"; c.font = "800 190px 'Baloo 2', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(k + 1, 128, 138); });
  mesh(box(2.2, h, 2), ["#ffc83d", "#b9c6d6", "#e0a070"][k], x, h / 2 - 0.07, 0, podium);
  const size = Math.min(1, h * 0.85), m = mesh(new THREE.PlaneGeometry(size, size), mat("#ffffff", { map: front, transparent: true }), x, h / 2 - 0.07, 1.02, podium);
  m.castShadow = false;
});
const paper = Array.from({ length: 130 }, () => [Math.random() * 12 - 5, Math.random() * 8, Math.random() * 5 - 3, Math.random() * 6.28]);
const confetti = batch(new THREE.PlaneGeometry(0.17, 0.11), mat("#ffffff", { side: THREE.DoubleSide }), paper, (o, [, , , r]) => ["#ff7a6b", "#ffd04d", "#6dbcf0", "#93d49b", "#c9a3ee"][(r * 9 | 0) % 5], podium);
confetti.castShadow = confetti.receiveShadow = confetti.frustumCulled = false;
function movePodium(now) {
  const landed = now - overAt - (S.players.length - 1) * REVEAL;
  podium.children.slice(0, 6).forEach((m, k) => (m.visible = (k >> 1) < S.players.length));
  confetti.visible = landed > 0.4 && !settings.light;
  if (!confetti.visible) return;
  drift(confetti, paper, now, 1.3);
}
/** Đặt máy quay để vùng rộng w, cao h quanh (cx, cy) nằm gọn trong khoảng màn hình trống. */
function frameStage([left, top, right, bottom], cx, cy, w, h) {
  const tan = Math.tan(Math.PI / 9), d = Math.max((h * innerHeight) / Math.max(80, bottom - top), (w * innerWidth) / Math.max(80, right - left) / camera.aspect) / (2 * tan), half = tan * d;
  const x = cx - ((left + right) / innerWidth - 1) * half * camera.aspect, y = cy - (1 - (top + bottom) / innerHeight) * half;
  wantPos.set(x, y + d * 0.2, d);
  wantLook.set(x, y, 0);
}
/** Cho các mảnh nhỏ rơi vòng lại từ trên xuống. */
function drift(m, list, now, speed) {
  list.forEach(([x, y, z, r], i) => {
    _o.position.set(x + Math.sin(now + r) * 0.5, (((y - now * speed) % 8) + 8) % 8, z);
    _o.rotation.set(now * 2 + r, r, now * 1.4);
    _o.scale.setScalar(1);
    _o.updateMatrix();
    m.setMatrixAt(i, _o.matrix);
  });
  m.instanceMatrix.needsUpdate = true;
}
/** Góc phố ma London ở phòng chờ: tháp đồng hồ, bốt điện thoại, đèn khí, bia mộ, ma bay lượn và sương trôi. Trả về hàm cử động. */
function ghostStage() {
  const put = (key, size, x, z, turn = 0, y = -0.1) => { const m = mesh(propGeometry(key), propMat(), x, y, z, stage); m.scale.setScalar(size); m.rotation.y = turn; return m; };
  put("London", 5.4, 0.6, -6.4);
  put("phonebox", 2.3, -3.6, -4, 0.35);
  put("tomb", 1.2, 3.1, -3.6, -0.3); put("tomb", 0.95, 4.3, -4.6, 0.2); put("tomb", 1.05, -5.6, -3.1, 0.5);
  put("deadtree", 3.4, 5.6, -5.6, 0.6); put("deadtree", 3, -6.6, -5.4, 2);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, transparent: true, map: canvasTexture(256, 256, (c) => { // trăng rằm có quầng
    const g = c.createRadialGradient(128, 128, 46, 128, 128, 126);
    g.addColorStop(0, "rgba(255, 238, 200, .55)"); g.addColorStop(1, "rgba(255, 238, 200, 0)");
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    c.fillStyle = "#fff3d2"; c.beginPath(); c.arc(128, 128, 50, 0, 6.3); c.fill();
    c.fillStyle = "#f0dcae"; for (const [x, y, r] of [[112, 112, 10], [144, 128, 7], [122, 150, 8], [148, 102, 5]]) { c.beginPath(); c.arc(x, y, r, 0, 6.3); c.fill(); }
  }) }));
  halo.position.set(-5.4, 4.5, -13); halo.scale.setScalar(5.6);
  stage.add(halo);
  const posts = [[-7.4, -1.4], [-2.1, -4.7], [2.4, -5], [7.4, -1.6]];
  for (const [x, z] of posts) put("lamp", 3, x, z);
  const glow = posts.map(([x, z]) => { const m = mesh(ball(0.42), mat("#ffd98a", { emissive: "#ffb84d", transparent: true, opacity: 0.45, depthWrite: false }), x, 2.62, z, stage); m.castShadow = false; return m; });
  const spirits = [[-4.6, 2.9, 1.5], [4.4, 3.4, 1.2], [2.2, 4.8, 0.9]].map(([x, y, s]) => put("ghost", s, x, -4, 0, y));
  const wisps = Array.from({ length: 26 }, () => [Math.random() * 24 - 12, Math.random() * 1.1, Math.random() * 6 - 9, Math.random() * 6.28]); // chỉ trôi phía sau nhân vật
  const fog = batch(new THREE.SphereGeometry(1, 10, 8), mat("#dfe6f5", { transparent: true, opacity: 0.13, depthWrite: false }), wisps, () => {}, stage);
  fog.castShadow = fog.receiveShadow = fog.frustumCulled = false;
  return (now) => {
    glow.forEach((m, k) => (m.material.opacity = 0.38 + Math.sin(now * 9 + k * 2) * 0.05 + (Math.sin(now * 2.3 + k * 1.7) > 0.96 ? -0.25 : 0))); // đèn khí chập chờn
    spirits.forEach((m, k) => { const a = now * 0.35 + k * 2.1; m.position.x = [-4.6, 4.4, 2.2][k] + Math.sin(a) * 1.6; m.position.y = [2.9, 3.4, 4.8][k] + Math.sin(now * 1.3 + k) * 0.35; m.rotation.y = Math.cos(a) * 0.8; });
    fog.visible = !settings.light;
    if (!fog.visible) return;
    wisps.forEach(([x, y, z, r], i) => { _o.position.set(((((x + now * 0.45 + 12) % 24) + 24) % 24) - 12, y, z); _o.rotation.set(0, r, 0); _o.scale.set(1.9 + Math.sin(r) * 0.6, 0.42, 1); _o.updateMatrix(); fog.setMatrixAt(i, _o.matrix); });
    fog.instanceMatrix.needsUpdate = true;
  };
}
let haunt = null; // cử động của góc phố ma
const plantStage = () => { haunt = ghostStage(); decor([[-8.5, -7], [8.5, -7.5], [-8.6, -2.6], [8.8, -3]].map(([x, z]) => [x, -0.15, z, 1.5]), 0, stage); };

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

/** Các ô lưới viền quanh đảo, dày hai ô. */
function ringOf(solid) {
  const ring = new Set();
  for (const k of solid) {
    const [x, z] = k.split(",").map(Number);
    for (let dx = -2; dx < 3; dx++) for (let dz = -2; dz < 3; dz++) { const n = `${x + dx},${z + dz}`; if (Math.abs(dx * dz) < 4 && !solid.has(n)) ring.add(n); } // bỏ bốn góc cho mép đỡ vuông
  }
  return ring;
}
/** Vùng biển quanh đảo cát: mặt nước gợn sóng, san hô, thuyền, phao; bao ngoài là vành đá cát cao hơn mặt nước như thành hồ. */
let sea = null; // những thứ cần cử động: { water, boats }
function waveTexture(draw, x, y) {
  const t = canvasTexture(256, 256, draw);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(x, y);
  return t;
}
function buildSea(solid, y, size) {
  const ring = ringOf(solid), top = y - 1.1, spots = {}, soil = [], rims = [], boats = [], edge = (STEP + 1) / 2 - 0.3;
  for (const k of ring) {
    const [x, z] = k.split(",").map(Number), [px, , pz] = place(x, 0, z), r = (n) => rand(x + 3, z + 7, n);
    soil.push([px, top - 2 * size, pz, size]);
    const at = [px + (r(1) - 0.5) * 1.2, top, pz + (r(2) - 0.5) * 1.2, 1, r(3) * 6.28];
    if (r(4) < 0.13) boats.push(at); else if (r(4) < 0.62) (spots[r(5) < 0.55 ? "@coral" : r(5) < 0.8 ? "rocks" : "@buoy"] ??= []).push(at.with(3, 1.6));
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const n = `${x + dx},${z + dz}`;
      if (ring.has(n) || solid.has(n)) continue;
      const bx = px + dx * edge, bz = pz + dz * edge, high = top + 0.55 + r(6 + dx + dz * 2) * 0.3;
      rims.push([bx, high - 2 * size, bz, dx ? [0.55, size, size] : [size, size, 0.55]]);
      const q = r(12 + dx + dz * 2), along = (r(16 + dx + dz * 2) - 0.5) * 1.6; // thỉnh thoảng có đá, bụi lá hoặc cây dừa mọc trên vành
      if (q < 0.6) (spots[q < 0.3 ? "rocks" : q < 0.47 ? "grass" : "@palmtree"] ??= []).push([bx + (dz ? along : 0), high, bz + (dx ? along : 0), q < 0.3 ? 1.3 : 1.8, q * 20]);
    }
  }
  placeKit("block-snow-overhang-large-tall", soil, map).forEach((m) => m.material.color.set("#4fc3dc"));
  placeKit("block-snow-overhang-large-tall", rims, map).forEach((m) => m.material.color.set("#f0cf95"));
  for (const kind in spots) plant(kind, spots[kind], map);
  const water = waveTexture((c) => {
    c.fillStyle = "#46c4e0"; c.fillRect(0, 0, 256, 256);
    c.lineCap = "round";
    for (const [x, yy, w, a] of [[30, 40, 60, 0.7], [150, 84, 78, 0.5], [60, 140, 70, 0.6], [170, 190, 54, 0.7], [20, 226, 48, 0.45]]) { c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = 9; c.beginPath(); c.moveTo(x, yy); c.quadraticCurveTo(x + w / 4, yy - 13, x + w / 2, yy); c.quadraticCurveTo(x + (w * 3) / 4, yy + 13, x + w, yy); c.stroke(); }
  }, 1, 1);
  const surface = batch(new THREE.PlaneGeometry(STEP + 1, STEP + 1).rotateX(-Math.PI / 2), mat("#ffffff", { map: water, transparent: true, opacity: 0.85, roughness: 0.25 }), soil, (o, [x, , z], i) => { o.position.set(x, top + 0.03 + (Math.round(x / STEP) & 1) * 0.004 + (Math.round(z / STEP) & 1) * 0.008, z); }, map);
  surface.castShadow = false;
  sea = { water, boats: boats.map(([x, by, z, , turn], i) => { const b = mesh(propGeometry("sailboat"), propMat(), x, by, z, map); b.scale.setScalar(SEA_SIZE.sailboat); b.rotation.y = turn; b.userData = { y: by, i }; return b; }) };
}
function moveSea(now) {
  if (!sea) return;
  sea.water.offset.set(now * 0.05, Math.sin(now * 0.6) * 0.05);
  for (const b of sea.boats) { const { y, i } = b.userData; b.position.y = y + Math.sin(now * 1.4 + i) * 0.07; b.rotation.z = Math.sin(now * 1.1 + i * 2) * 0.09; }
}

/* Thời tiết trên bàn cờ: card đồ họa tự tính chuyển động, mỗi khung chỉ cập nhật đồng hồ. */
const sky = { uTime: { value: 0 }, uScale: { value: 1 } };
let weather = null; // nhóm hạt bay và gió; chế độ nhẹ máy thì ẩn
const shader = (uniforms, vertexShader, fragmentShader) => new THREE.ShaderMaterial({
  uniforms: { ...sky, ...Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: typeof v === "string" ? new THREE.Color(v) : v }])) },
  vertexShader: `uniform float uTime, uScale; ${vertexShader}`, fragmentShader: `uniform float uTime; ${fragmentShader}`, transparent: true, depthWrite: false, side: THREE.DoubleSide });
function fx(Kind, attributes, material, parent) {
  const g = new THREE.BufferGeometry();
  for (const k in attributes) g.setAttribute(k, new THREE.Float32BufferAttribute(attributes[k][0].flat(), attributes[k][1]));
  const m = new Kind(g, material);
  m.frustumCulled = false;
  m.renderOrder = 1; // luôn vẽ sau mặt nước, không thì nước đè lên sóng
  parent.add(m);
}
/** Hạt rơi chéo theo gió (tuyết, lá) trên các ô đã cho. */
function falling(cells, y, count, look) {
  const at = Array.from({ length: count }, () => { const [x, z] = cells[(Math.random() * cells.length) | 0], [px, , pz] = place(x + Math.random() - 0.5, 0, z + Math.random() - 0.5); return [px, y, pz]; });
  fx(THREE.Points, { position: [at, 3], seed: [at.map(() => [Math.random(), Math.random()]), 2] }, shader(look, `
    uniform float uSize, uTall, uSpeed, uDrift, uSway; attribute vec2 seed; varying float vA, vTurn;
    void main() {
      float t = fract(seed.x + uTime * uSpeed * (0.7 + 0.6 * seed.y));
      vec3 p = position + vec3(uDrift * (t - 0.5) + sin(uTime * 1.3 + seed.y * 40.0) * uSway, uTall * (1.0 - t), uDrift * 0.25 * (t - 0.5) + cos(uTime + seed.x * 30.0) * uSway);
      vA = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.92, t);
      vTurn = uTime * (1.0 + seed.y * 2.0) + seed.x * 6.28;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = max(2.0, uSize * (0.6 + 0.8 * seed.y) * uScale / -mv.z);
      gl_Position = projectionMatrix * mv;
    }`, `
    uniform vec3 uCore, uRim; uniform float uFlat; varying float vA, vTurn;
    void main() {
      vec2 q = gl_PointCoord - 0.5;
      q = mat2(cos(vTurn), sin(vTurn), -sin(vTurn), cos(vTurn)) * q; q.y *= uFlat;
      float d = length(q);
      if (d > 0.5) discard;
      gl_FragColor = vec4(mix(uCore, uRim, smoothstep(0.22, 0.5, d)), vA * 0.95);
      #include <colorspace_fragment>
    }`), weather);
}
/** Vệt gió cong lướt ngang đảo. */
function gusts(cells, y) {
  const spots = Array.from({ length: 34 }, () => { const [x, z] = cells[(Math.random() * cells.length) | 0]; return place(x, y + 0.8 + Math.random() * 2.2, z); });
  const position = [], uv = [], seed = [];
  for (const [x, h, z] of spots) {
    const s = Math.random();
    for (let k = 0; k < 24; k++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { position.push([x + ((k + a) / 24 - 0.5) * 8, h, z]); uv.push([(k + a) / 24, b]); seed.push([s]); }
  }
  fx(THREE.Mesh, { position: [position, 3], uv: [uv, 2], seed: [seed, 1] }, shader({}, `
    attribute float seed; varying vec2 vUv; varying float vT;
    void main() {
      vUv = uv; vT = fract(uTime * 0.16 + seed);
      vec3 p = position;
      float bend = sin(uv.x * 7.0 + seed * 20.0) * 0.22;
      p.x += vT * 5.0; p.y += bend + (uv.y - 0.5) * 0.17; p.z += bend * 0.5 - (uv.y - 0.5) * 0.17;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`, `
    varying vec2 vUv; varying float vT;
    void main() {
      float head = vT * 1.7 - 0.2, a = smoothstep(head - 0.5, head, vUv.x) * smoothstep(head + 0.04, head, vUv.x) * smoothstep(0.5, 0.2, abs(vUv.y - 0.5));
      gl_FragColor = vec4(vec3(0.62, 0.82, 1.0), a * 0.9);
      #include <colorspace_fragment>
    }`), weather);
}
/** Sóng bạc đầu chạy vào bờ cát, đập vào rồi rút ra, kèm giọt nước bắn lên. Bờ là cạnh giữa ô cát và ô nước. */
function buildWaves(solid, top) {
  const H = (STEP + 1) / 2, R = 1.7, position = [], local = [], drops = [], seeds = [];
  const quad = (corners) => { for (const k of [0, 1, 2, 0, 2, 3]) { const [x, z, a, b] = corners[k]; position.push([x, top, z]); local.push([a, b]); } };
  for (const key of solid) {
    const [x, z] = key.split(",").map(Number), [px, , pz] = place(x, 0, z), land = (a, b) => solid.has(`${x + a},${z + b}`);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (land(dx, dz)) continue;
      const at = (along, out) => [px + dx * out + dz * along, pz + dz * out + dx * along];
      const [from, to] = [-1, 1].map((s) => s * (land(dz * s, dx * s) ? STEP / 2 : H)); // góc lồi thì kéo tới sát góc
      quad([[...at(from, H), 0, 0], [...at(to, H), 0, 0], [...at(to, H + R), 0, R], [...at(from, H + R), 0, R]]);
      for (let k = 0; k < 4; k++) { const [a, b] = at((Math.random() - 0.5) * STEP, H + 0.08); drops.push([a, top, b]); seeds.push([Math.random(), dx, dz]); }
    }
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (!land(dx, 0) && !land(0, dz) && !land(dx, dz)) {
      const cx = px + dx * H, cz = pz + dz * H;
      quad([[cx, cz, 0, 0], [cx + dx * R, cz, R, 0], [cx + dx * R, cz + dz * R, R, R], [cx, cz + dz * R, 0, R]]);
    }
  }
  const phase = "float phase(vec2 w, float lag) { return fract(uTime * 0.17 + lag + 0.6 * sin(w.x * 0.3) + 0.5 * sin(w.y * 0.37)); }"; // hai lớp sóng nối đuôi (lag 0 và 0.5), mỗi đoạn bờ tới lệch nhau một chút
  fx(THREE.Mesh, { position: [position, 3], local: [local, 2] }, shader({}, `
    attribute vec2 local; varying vec2 vL, vW;
    void main() { vL = local; vW = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, `
    varying vec2 vL, vW; ${phase}
    float wave(float d, float ph, float ripple) {
      float far = ${R.toFixed(1)}, front = far * (1.0 - ph) + ripple * 0.07, born = smoothstep(0.0, 0.3, ph);
      float crest = smoothstep(0.24, 0.08, abs(d - front)) * born;
      float bubbles = smoothstep(0.0, 0.6, sin(vW.x * 8.0 + ripple * 2.0) * sin(vW.y * 8.0 - ripple * 2.0));
      float trail = step(front, d) * smoothstep(0.8, 0.0, d - front) * bubbles * 0.7 * born;
      float reach = 0.16 + 0.62 * exp(-ph * 4.0) + ripple * 0.05, wash = smoothstep(reach, reach - 0.12, d) * (0.6 + 0.4 * exp(-ph * 4.0)); // vừa vỗ vào thì bọt lan rộng rồi rút
      return max(max(crest, trail), wash) * smoothstep(far, far - 0.35, d);
    }
    void main() {
      float d = length(vL), ripple = sin(vW.x * 4.1 + uTime) * 0.5 + sin(vW.y * 5.3 - uTime * 0.8) * 0.5;
      float a = max(wave(d, phase(vW, 0.0), ripple), wave(d, phase(vW, 0.5), ripple));
      if (a < 0.01) discard;
      gl_FragColor = vec4(vec3(1.0), a * 0.92);
      #include <colorspace_fragment>
    }`), map);
  fx(THREE.Points, { position: [drops, 3], seed: [seeds, 3] }, shader({}, `
    attribute vec3 seed; varying float vA; ${phase}
    void main() {
      float s = phase(position.xz, step(0.5, seed.x) * 0.5) / 0.17 - seed.x * 0.15, up = 3.4 + seed.x * 1.8; // số giây kể từ lúc sóng đập vào bờ
      vec3 p = position + vec3(seed.y * s * 0.7, max(0.0, up * s - 5.2 * s * s), seed.z * s * 0.7);
      vA = step(0.0, s) * step(5.2 * s, up);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = max(2.0, (0.1 + 0.1 * seed.x) * uScale / -mv.z) * vA;
      gl_Position = projectionMatrix * mv;
    }`, `
    varying float vA;
    void main() {
      if (vA < 0.5 || length(gl_PointCoord - 0.5) > 0.5) discard;
      gl_FragColor = vec4(0.93, 0.99, 1.0, 0.95);
      #include <colorspace_fragment>
    }`), weather);
}
function buildWeather(tier, solid, y) {
  if (!tier) { weather = new THREE.Group(); map.add(weather); }
  const cells = [...solid, ...ringOf(solid)].map((k) => k.split(",").map(Number));
  if (tier === 0) falling(cells, y - 0.3, 70, { uSize: 0.34, uTall: 6, uSpeed: 0.11, uDrift: 4, uSway: 0.5, uFlat: 2.1, uCore: S.castle ? "#8a6f45" : "#b7dd5a", uRim: S.castle ? "#4f3d2a" : "#6fb246" });
  if (tier < 2) falling(cells, y - 0.2, 130, { uSize: 0.16, uTall: 5, uSpeed: 0.05, uDrift: 7, uSway: 0.8, uFlat: 1, uCore: "#eafff4", uRim: "#8fe8c8" }); // đốm ma trơi
  if (tier === 1) buildWaves(solid, y - 1.03);
  if (tier === 2) { falling(cells, y - 0.2, 1300, { uSize: 0.15, uTall: 8, uSpeed: 0.17, uDrift: 6, uSway: 0.25, uFlat: 1, uCore: "#ffffff", uRim: "#dbe8f8" }); gusts(cells, y); }
}
/** Cảnh quanh bàn: biển mây trôi phía dưới, đảo nhỏ theo vùng gần nhất, khinh khí cầu và chim. Tất cả đứng xa đường đi. */
let skyline = null; // những thứ cần cử động: { clouds, balloons }
function buildSkyline() {
  const xs = spots.map((s) => s[0]), zs = spots.map((s) => s[2]), [x0, x1, z0, z1] = [Math.min(...xs) - 30, Math.max(...xs) + 30, Math.min(...zs) - 34, Math.max(...zs) + 24];
  const nearest = (x, z) => spots.reduce((best, s, i) => { const d = Math.hypot(s[0] - x, s[2] - z); return d < best[0] ? [d, i] : best; }, [1e9, 0]);
  // rải đều: chia lưới rồi xê dịch trong từng ô lưới
  const scatter = (step, seed) => { const out = []; for (let x = x0; x < x1; x += step) for (let z = z0; z < z1; z += step) out.push([x + rand(x, z, seed) * step, z + rand(x, z, seed + 1) * step]); return out; };
  const puffs = scatter(11, 1).flatMap(([x, z]) => {
    const r = 1.6 + rand(x, z, 3) * 2, y = -11 - rand(x, z, 4) * 5;
    return [[0, 0, 0, 1], [1.1, -0.15, 0.2, 0.75], [-1.1, -0.2, -0.1, 0.7], [0.2, -0.2, 0.8, 0.65]].map(([a, b, c, k]) => [x + a * r, y + b * r, z + c * r, r * k]);
  });
  const clouds = batch(new THREE.SphereGeometry(1, 9, 6), mat(S.castle ? "#6a7083" : "#b9c1de", { emissive: S.castle ? "#3a3f50" : "#8f9ac4", emissiveIntensity: 0.35 }), puffs, (o, [x, y, z, r]) => { o.position.set(x, y, z); o.scale.set(r * 1.25, r * 0.6, r); }, weather);
  clouds.castShadow = clouds.receiveShadow = clouds.frustumCulled = false;
  const blocks = {}, balloons = [], peaks = {};
  for (const [x, z] of scatter(15, 7)) {
    const [d, i] = nearest(x, z), tier = tiles[i].tier, r = (n) => rand(x, z, n);
    if (d < 14 || d > 34) continue; // gần quá thì chạm vành đảo, xa quá thì không ai thấy
    if (S.castle) { // núi đá nhô lên khỏi biển mây thay cho đảo bay
      if (r(10) < 0.7 && z < 8) (peaks[["mountainA", "mountainBw", "mountainC", "mountainB", "mountainAw"][(r(11) * 5) | 0]] ??= []).push([x, -13 + r(12) * 2, z, 8 + r(13) * 5, r(14) * 6.28]);
      continue;
    }
    if (r(10) < 0.18) { balloons.push([x, 1 + r(11) * 3, z]); continue; }
    if (r(10) > 0.78) continue;
    const y = tier * RISE - 4 + r(12) * 3, size = 1.3 + r(13) * 0.9, tops = [[x, y, z, size]];
    for (let n = 0; n < 1 + r(14) * 2; n++) { const a = r(15 + n) * 6.28, s = size * 0.62; tops.push([x + Math.cos(a) * size * 1.35, y - 0.5 - n * 0.4, z + Math.sin(a) * size * 1.35, s]); }
    (blocks[tier] ??= []).push(...tops);
  }
  for (const key in peaks) plantProps(key, peaks[key]).castShadow = false;
  for (const tier in blocks) {
    const t = +tier, name = t ? "block-snow-overhang-large-tall" : "block-grass-overhang-large-tall";
    placeKit(name, blocks[t].map(([x, y, z, s]) => [x, y - 2 * s, z, s]), map).forEach((m) => t === 1 && m.material.color.set("#ffe3a8"));
    decor(blocks[t].flatMap(([x, y, z, s]) => (s > 1.2 ? [[x - s * 0.4, y, z - s * 0.4, 1.35], [x + s * 0.45, y, z + s * 0.3]] : [[x, y, z]])), t, map);
  }
  skyline = { clouds, balloons: balloons.map(([x, y, z], i) => { const spook = S.castle || i % 3; const b = mesh(propGeometry(spook ? "ghost" : "hotair", true), propMat(), x, y, z, map); b.scale.setScalar(spook ? 3.2 : 4.2); b.userData = { x, y, i }; return b; }) };
  // dơi: mỗi con hai cánh, bay vòng theo đàn ba con; card đồ họa tự tính
  const wing = [], bird = [];
  const flocks = scatter(34, 20).filter(([x, z]) => nearest(x, z)[0] > 6);
  flocks.forEach(([x, z], f) => { for (let n = 0; n < 3; n++) for (const s of [-1, 1]) for (const [a, b] of [[0, 0.22], [0, -0.22], [1, -0.12]]) { wing.push([a * s, b, n]); bird.push([x, z, f]); } });
  if (wing.length) fx(THREE.Mesh, { position: [wing, 3], bird: [bird, 3] }, shader({}, `
    attribute vec3 bird;
    void main() {
      float a = uTime * 0.22 + bird.z * 2.1 - position.z * 0.16, r = 7.0 + position.z * 1.1;
      vec2 dir = vec2(-sin(a), cos(a)), side = vec2(dir.y, -dir.x);
      float flap = sin(uTime * 7.0 + position.z * 1.7 + bird.z) * 0.45 + 0.15;
      vec2 at = bird.xy + vec2(cos(a), sin(a)) * r + dir * position.y * 1.6 + side * position.x * 0.85;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(at.x, 2.5 + mod(bird.z, 3.0) + abs(position.x) * flap, at.y, 1.0);
    }`, `
    void main() { gl_FragColor = vec4(0.17, 0.12, 0.25, 1.0); }`), weather);
}
function moveWeather(now) {
  if (skyline) {
    skyline.clouds.material.emissiveIntensity = air.cloudGlow;
    skyline.clouds.position.set(Math.sin(now * 0.05) * 5, 0, Math.cos(now * 0.04) * 2);
    for (const b of skyline.balloons) { const { x, y, i } = b.userData; b.position.set(x + Math.sin(now * 0.15 + i) * 1.5, y + Math.sin(now * 0.6 + i * 2) * 0.5, b.position.z); b.rotation.y = now * 0.1 + i; }
  }
  if (lampLight) { lampLight.visible = !settings.light; lampLight.material.opacity = air.night * (0.92 + Math.sin(now * 7) * 0.05); }
  if (!weather) return;
  sky.uTime.value = now;
  sky.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  weather.visible = !settings.light;
}

/** Vành rừng rậm quanh đảo, mọc trên bậc đất thấp hơn nên không che ô; mép ngoài buông dây leo. */
const LEDGE = 1.7; // bậc rừng thấp hơn mặt đường chừng này
function buildJungle(solid, y, size, name, tier) {
  const from = map.children.length, ring = ringOf(solid), spots = {}, soil = [], vines = [], add = (kind, ...spot) => (spots[kind] ??= []).push(spot);
  for (const k of ring) {
    const [x, z] = k.split(",").map(Number), [px, , pz] = place(x, 0, z), r = (n) => rand(x + 3, z + 7, n), top = y - LEDGE - r(9) * 0.5;
    const front = [-1, 0, 1].some((d) => solid.has(`${x + d},${z - 1}`) || solid.has(`${x + d},${z - 2}`)); // nằm phía trước đường đi: cây phải thấp
    soil.push([px, top - 2 * size, pz, size]);
    const trees = S.castle ? ["@fir", "@oak", "@fir", "@deadtree"] : PLANTS[tier][0].filter((k) => k !== "@lamp"); // đèn đường chỉ đứng cạnh lối đi
    for (let n = 0; n < 3; n++) {
      const at = [px + (r(10 + n) - 0.5) * 1.9, top, pz + (r(20 + n) - 0.5) * 1.9];
      if (r(30 + n) < (front ? 0.55 : 0.8)) add(trees[(r(40 + n) * trees.length) | 0], ...at, front ? 0.75 + r(50 + n) * 0.2 : 1.1 + r(50 + n) * 0.9, r(60 + n) * 6.28);
      else add(tier === 2 ? "rocks" : r(70 + n) < 0.5 ? "plant" : "grass", ...at, 2.4 + r(80 + n), r(60 + n) * 6.28);
    }
    if (!tier && !ring.has(`${x},${z + 1}`) && !solid.has(`${x},${z + 1}`)) for (let n = 0; n < 4; n++) // mép trước: dây leo
      vines.push([px - 1.2 + n * 0.8 + r(n) * 0.4, top - 0.2, pz + (STEP + 1) / 2 + 0.04, 0.9 + r(n + 5) * 2.4]);
  }
  placeKit(name, soil, map).forEach((m) => m.material.color.set(tier ? "#c9d6ea" : S.castle ? "#9a948a" : "#8fbf95")); // nền rừng sẫm hơn đường đi
  for (const kind in spots) plant(kind, spots[kind], map);
  if (S.castle) for (const m of map.children.slice(from)) m.castShadow = false; // rừng nằm ngoài tường thành, bóng đổ ra đó không ai thấy
  if (!vines.length) return;
  batch(new THREE.CapsuleGeometry(0.05, 1, 3, 6).translate(0, -0.5, 0), S.castle ? "#3a4632" : "#2f8f5b", vines, (o, [x, vy, z, len]) => { o.position.set(x, vy, z); o.scale.y = len; }, map);
  batch(new THREE.SphereGeometry(0.17, 5, 3), S.castle ? "#59663f" : "#6fd08c", vines.flatMap((v) => Array.from({ length: Math.ceil(v[3] * 2.2) }, (_, n) => [...v, n])), (o, [x, vy, z, , n]) => { o.position.set(x + (n % 2 ? 0.11 : -0.11), vy - 0.2 - n * 0.45, z + 0.05); o.scale.set(1.1, 0.55, 0.5); o.rotation.z = n % 2 ? -0.6 : 0.6; }, map);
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
  // loang từ ngoài vào: ô trống nào nước không tới được là lỗ thủng trong lòng đảo, lấp luôn
  const xs = path.map((t) => t.x), zs = path.map((t) => t.z), [x0, x1, z0, z1] = [Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...zs) - 1, Math.max(...zs) + 1];
  const outside = new Set([key(x0, z0)]), queue = [[x0, z0]];
  for (const [x, z] of queue) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const [p, q] = [x + a, z + b], k = key(p, q);
    if (p < x0 || p > x1 || q < z0 || q > z1 || solid.has(k) || outside.has(k)) continue;
    outside.add(k);
    queue.push([p, q]);
  }
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (!outside.has(key(x, z))) solid.add(key(x, z));
  const free = [...solid].filter((k) => !used.has(k)).map((k) => k.split(",").map(Number));
  const cells = [...path.map((t) => [t.x, t.z]), ...free];
  const size = (STEP + 1) / 2.08, [name, tall] = [["block-grass-overhang-large", 1], ["block-snow-overhang-large-tall", 2], ["block-snow-overhang-large-tall", 2]][tier];
  placeKit(name, cells.map(([x, z]) => place(x, y - 0.16 - tall * size, z).concat(size)), map).forEach((m) => tier === 1 && m.material.color.set("#ffe3a8")); // đảo giữa là cát
  if (S.castle) { // chân tường thành là một bậc đất rộng một ô, rừng mọc thấp hơn ở phía ngoài
    const step = new Set(solid);
    for (const [x, z] of cells) for (let dx = -1; dx < 2; dx++) for (let dz = -1; dz < 2; dz++) step.add(key(x + dx, z + dz));
    placeKit("block-grass-overhang-large-tall", [...step].filter((k) => !solid.has(k)).map((k) => { const [px, , pz] = place(...k.split(",").map(Number).toSpliced(1, 0, 0)); return [px, y - MOUND - 2 * size, pz, size]; }), map);
    buildJungle(step, y - MOUND, size, "block-grass-overhang-large-tall", tier);
  } else if (tier === 1) buildSea(solid, y, size); else
  buildJungle(solid, y, size, name.replace("large", "large-tall").replace("-tall-tall", "-tall"), tier);
  buildWeather(tier, solid, y);
  return free.map(([x, z]) => place(x, y - 0.16, z));
}

/* ---------- bàn Trung Cổ ---------- */
const MOUND = 0.9; // bậc đất dưới chân tường thành thấp hơn mặt đường chừng này
// làng quanh hào: [món, x, z, cỡ, góc xoay]. Dải phía sau để trống nhà cao vì sẽ che chữ trên hàng ô cuối
const VILLAGE = [
  ["alehouse", -8.1, 7.9, 2.3, 0.35], ["homeRed", -5.4, 8.6, 2, 0.1], ["marketRed", -2.9, 8.7, 2, 0.1], ["marketBlue", 2.9, 8.7, 2, -0.1], ["marketGold", 5.4, 8.5, 2, -0.2], ["homeBlue", 8.4, 8, 2.6, -0.4],
  ["homeGold", -8.5, 4.6, 2.3, 0.6], ["smithy", -8.5, 1.4, 2.6, 0.6], ["homeGreen", -8.6, -2, 2.5, 0.6], ["windmill", -8.4, -5.2, 3.1, 0.4],
  ["church", 8.5, 4.4, 3.1, -0.4], ["wellhouse", 8.3, 1.4, 1.7, 0], ["homeRed", 8.6, -1.6, 2.3, -0.6], ["sawmill", 8.4, -5, 2.8, -0.5],
  ["camp", -6.3, 6.1, 1.2, 0.8], ["barrow", 6.5, 6.4, 1.2, 2.4], ["weapons", -6.9, 3, 0.8, 0.7], ["target", -5.3, 6.4, 0.8, 0.5], ["timbers", 6.9, -3.6, 1.2, 0.5], ["ashlar", 6.8, 3.3, 0.9, 0.3], ["sacks", 7, 0.6, 0.6, 0.3], ["hay", 6.6, -6.2, 1, 0.4], ["hay", 7.4, -7.1, 1, 1.2], ["wheat", -6.2, -7.8, 2, 0], ["wheat", -3.9, -7.8, 2, 0], ["wheat", 4.2, -7.8, 2, 0], ["cart", 0.3, -7.6, 1.4, 0.2],
];
// đồ KayKit rải quanh làng, cùng cách ghi với VILLAGE
const CLUTTER = [["table", -6.3, -5.8, 1.9, 0.5], ["kegs", -7.1, -6.9, 1.3, 0.3], ["crates", 4, 7.35, 1.1, -0.3], ["hoard", 2.7, 3.35, 1.5, -0.4]];
// nhân vật quanh lâu đài: [ai, động tác, x, z, hướng nhìn], cùng tỉ lệ với VILLAGE
const FOLK = [["bones", "Idle_A", -1.45, 7.5, 0], ["bones", "Idle_B", 1.45, 7.5, 0], ["minion", "Interact", -5.6, -6.7, 0], ["lich", "Idle_B", 7.3, 3, -0.7], ["minion", "Idle_A", -7.3, -5, 0.9]]; // toàn lính xương: hiệp sĩ, pháp sư là người chơi
let cast = []; // [{ body, mixer, walk }]; walk: đường đi theo thời gian
/** Cho lính xương và rồng ra bàn. */
function callCast(half, grow, ground) {
  const add = (name, move, x, z, turn, walk, size = 0.88) => { const body = castBody(name), one = { body, mixer: new THREE.AnimationMixer(body), walk }; one.mixer.clipAction(moves.find((c) => c.name === move)).play(); one.body.position.set(x, ground, z); one.body.rotation.y = turn; one.body.scale.multiplyScalar(size); map.add(one.body); cast.push(one); };
  for (const [name, move, x, z, turn] of FOLK) add(name, move, x * grow, z * grow, turn);
  const ring = (r, speed, from, y = 0) => (b, now) => { const a = from + now * speed; b.position.set(Math.cos(a) * r, ground + y, Math.sin(a) * r); b.rotation.y = -a + (speed < 0 ? Math.PI : 0); };
  add("lich", "Walking_A", 0, 0, 0, ring(6.9 * grow, 0.09, 1));
  add("bones", "Walking_A", 0, 0, 0, ring(6.9 * grow, 0.09, 4.2));
  // lính xương canh Ngục tối ở góc trước bên trái, giữa con đường và tường thành
  const lane = half + 2.05, far = 5 * STEP;
  add("bones", "Idle_B", -half - 0.3, lane, 0.3);
  add("lich", "Idle_A", -lane, half - 1.5 * STEP, 0.9);
  add("minion", "Walking_A", 0, lane, 0, (b, now) => { const t = (now * 0.9) % (2 * far), back = t > far; b.position.x = -half + 0.5 * STEP + (back ? 2 * far - t : t); b.rotation.y = back ? -Math.PI / 2 : Math.PI / 2; });
  const fly = ring(5.3 * grow, 0.32, 0); // lượn thấp trên hào nước, bay cao hơn thì che mất chữ trên ô
  add("dragon", "fly", 0, 0, 0, (b, now) => { fly(b, now); b.position.y = 3.6 + Math.sin(now * 0.7) * 0.4; b.rotation.z = -0.22; }, 0.0085);
}
function moveCast(now, dt) {
  for (const { body, mixer, walk } of cast) { body.visible = !settings.light; if (body.visible) { mixer.update(dt); walk?.(body, now); } }
}
/** Quầng sáng cam quanh lửa đuốc, chỉ là ảnh cộng màu chứ không phải đèn thật. */
function haloes(at) {
  const map2 = canvasTexture(64, 64, (c) => { const r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "#ffb060"); r.addColorStop(0.35, "#8a4212"); r.addColorStop(1, "#000000"); c.fillStyle = r; c.fillRect(0, 0, 64, 64); });
  const lights = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at.flat(), 3)), new THREE.PointsMaterial({ map: map2, size: 3.8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  map.add(lights);
  return lights;
}
/** Đường lát đá, lâu đài trong hào nước, làng quanh hào và tường thành bọc ngoài. */
function buildCastle(free) {
  const ground = -0.16, half = Math.max(...spots.map(([x]) => x)), grow = half / (5 * STEP), village = [...VILLAGE, ...CLUTTER].map(([key, x, z, size, turn]) => [key, x * grow, z * grow, size * grow, turn]); // làng và lâu đài dựng cho bàn 40 ô, bàn to hơn thì nở theo
  const put = (key, list) => plantProps(key, list.map(([x, z, size, turn = 0, y = ground]) => [x, y, z, size, turn]));
  // con đường: một khung vuông lát đá cuội dưới các ô
  const frame = (o, i) => { const s = new THREE.Shape(), h = new THREE.Path(); s.moveTo(-o, -o).lineTo(o, -o).lineTo(o, o).lineTo(-o, o); h.moveTo(-i, -i).lineTo(-i, i).lineTo(i, i).lineTo(i, -i); s.holes.push(h); return new THREE.ShapeGeometry(s); };
  const cobble = canvasTexture(256, 256, (c) => {
    c.fillStyle = "#8f877c"; c.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 6; r++) for (let k = 0; k < 6; k++) { const n = rand(r, k, 3); c.fillStyle = ["#c4bbad", "#b5ac9e", "#d0c8ba"][(n * 3) | 0]; for (const x of [k * 43 + (r % 2) * 21, k * 43 + (r % 2) * 21 - 258]) { c.beginPath(); c.roundRect(x + 3, r * 43 + 3, 36, 36, 13); c.fill(); } }
  });
  cobble.wrapS = cobble.wrapT = THREE.RepeatWrapping;
  cobble.repeat.set(0.42, 0.42);
  const flat = (geo, material, y, z = 0) => { const m = mesh(geo, material, 0, y, z, map); m.rotation.x = -Math.PI / 2; m.castShadow = false; return m; };
  flat(frame(half + 1.42, half - 1.42), mat("#8a8580", { map: cobble }), ground + 0.03);
  flat(new THREE.PlaneGeometry(1.7 * grow, 3.8 * grow), mat("#7d6a50"), ground + 0.025, 8.5 * grow); // lối từ cầu ra đường
  // hào nước: hai bờ đá, cầu bắc qua ở mặt trước
  flat(new THREE.RingGeometry(4.9 * grow, 6.6 * grow, 64), mat("#2f4d57", { emissive: "#12303a", emissiveIntensity: 0.35, roughness: 0.15 }), ground + 0.04);
  for (const r of [4.9, 6.6]) flat(new THREE.TorusGeometry(r * grow, 0.15, 6, 64), mat("#7f7a72"), ground + 0.05);
  put("drawbridge", [[0, 5.75 * grow, 2.1 * grow]]);
  const fort = mesh(propGeometry("citadel"), sootMat(), 0, ground, 0, map);
  fort.scale.setScalar(6.6 * grow);
  for (const key of new Set(village.map(([k]) => k))) put(key, village.filter(([k]) => k === key).map(([, ...at]) => at));
  // cờ và đuốc dọc mép trong con đường, trừ cạnh sau
  const edge = [-4, -2, 0, 2, 4].flatMap((k) => [[-half + 1.75, k * STEP * grow, k], [half - 1.75, k * STEP * grow, k + 1]]).concat([-3.5, -1, 1, 3.5].map((k, n) => [k * STEP * grow, half - 1.75, n]));
  put("torch", edge.filter(([, , n]) => n % 4 === 0 || n % 4 === 2).map(([x, z]) => [x, z, 1.3]));
  haloes(edge.filter(([, , n]) => n % 4 === 0 || n % 4 === 2).map(([x, z]) => [x, ground + 1.25, z]).concat([[-1.2 * grow, 1.5, 3.9 * grow], [1.2 * grow, 1.5, 3.9 * grow]]));
  put("bannerBlue", edge.filter(([, , n]) => Math.abs(n % 4) === 1).map(([x, z]) => [x, z, 1.7]));
  put("banner", edge.filter(([, , n]) => Math.abs(n % 4) === 3).map(([x, z]) => [x, z, 1.7]));
  // tường thành trên bậc đất bao quanh, tháp ở bốn góc và hai bên cổng trước
  const far = half / STEP + 1, out = far * STEP + 0.45, wall = [];
  for (let k = -far; k <= far; k++) wall.push([k * STEP, out, 0], [k * STEP, -out, Math.PI], [out, k * STEP, Math.PI / 2], [-out, k * STEP, -Math.PI / 2]);
  const long = STEP / 1.15; // propGeometry đã co món đồ về bề ngang 1.15
  put("rampart", wall.map(([x, z, turn]) => [x, z, long, turn, -MOUND])).castShadow = false;
  put("bastion", [[-out, out], [out, out], [-out, -out], [out, -out], [-STEP, out], [STEP, out]].map(([x, z], k) => [x, z, k < 4 ? 3.6 : 2.9, 0, -MOUND]));
  if (castReady) callCast(half, grow, ground);
  // cỏ hoa ở chỗ trống
  const spare = free.filter(([x, , z]) => Math.hypot(x, z) > 7.2 * grow && Math.max(Math.abs(x), Math.abs(z)) < half - 2.1 && !(Math.abs(x) < 1.6 * grow && z > 0) && village.every(([, a, b, s]) => Math.hypot(a - x, b - z) > 0.75 * s));
  const bed = {};
  for (const [x, , z] of spare) for (let n = 0; n < 2; n++) (bed[["grass", "@tomb", "plant", "@stones", "@boulder"][(rand(x, z, n) * 5) | 0]] ??= []).push([x + rand(x, z, n + 5) * 1.6 - 0.8, ground, z + rand(x, z, n + 7) * 1.6 - 0.8, 1.7, rand(x, z, n + 9) * 6.28]);
  const from = map.children.length;
  for (const kind in bed) plant(kind, bed[kind], map);
  for (const m of map.children.slice(from)) m.castShadow = false; // bụi cỏ thấp, bỏ bóng cho nhẹ
}
/** Đặt một món của props.js ở nhiều chỗ [x, y, z, cỡ, góc xoay], vẽ gộp một lần. */
const plantProps = (key, list) => batch(propGeometry(key, list.length > 4), sootMat(), list, (o, [x, y, z, size, turn]) => { o.position.set(x, y, z); o.rotation.y = turn; o.scale.setScalar(size); }, map);

// một dòng giải thích cho từng loại ô, hiện khi rê chuột
const TILE_INFO = {
  go: "Đi qua được thưởng", chance: "Rút một thẻ hên xui", tax: "Nộp $150", jail: "Ghé thăm, không sao cả", arena: "Cả bàn vào mini game",
  gojail: "Vào tù, mất một lượt", ladder: "Cáp treo lên tầng trên, phí $100", slide: "Trượt xuống tầng dưới, phí $50", station: "Khu của chung, không ai mua được", park: "Nghỉ chân, không mất gì", life: "Một biến cố cuộc đời", job: "Bắt buộc chọn một trong ba nghề", gift: "Nhận một vật phẩm",
  hole: "Văng tới ô bất kỳ", thief: "Móc ít nhất $400 của người nhiều tiền nhất", swap: "Đổi chỗ với một người", freeze: "Mất lượt sau",
  meteor: "Phá một ô đất bất kỳ", back: "Lùi 2 đến 6 ô", landswap: "Đổi một ô đất với người khác", rich: "Mất 10% tài sản", revolution: "Chia đều tiền mặt cả bàn",
  casino: "Cược 20% tiền mặt: thắng gấp đôi hoặc mất", tunnel: "Chui hầm, ra ở ô cách 8 tới 15 ô phía trước", police: "Phạt 10% tiền mặt vào rương kho báu", wallet: "Đổi tiền mặt với một người ngẫu nhiên", fiesta: "Cả bàn góp tiền mừng tân gia",
};
const infoOf = (t) => (t.type === "tax" ? `Nộp $${t.price}` : t.type === "gojail" && S.castle ? "Vào ngục, nộp tiền hoặc đổ đôi mới được ra" : TILE_INFO[t.key ?? t.type]);
/** Tiền thuê ô i; Kent và Thames tính theo số điểm vừa đổ nên ghi số lần nhân. */
const rentText = (i) => (tiles[i].times ? `${S.times[tiles.filter((t, k) => t.times && S.owner[k] === S.owner[i]).length - 1]} × xúc xắc` : cash(S.rent[i]));
const cash = (n) => (n < 0 ? "−" : "") + "$" + (Math.abs(n) >= 10000 ? (Math.abs(n) / 1000).toFixed(1).replace(".0", "") + "k" : Math.abs(n));

/** Mặt ô: miếng bo tròn một màu, nửa trên để trống đặt đồ vật, nửa dưới là chữ. Đất có chủ thì dải dưới mang màu của chủ kèm tiền thuê. */
function tileFace(t, owner, rent, price = t.price, trend = 0) {
  return canvasTexture(256, 256, (c) => {
    const base = new THREE.Color(tileColor(t)), soft = (k) => "#" + base.clone().lerp(new THREE.Color("#ffffff"), k).getHexString();
    c.beginPath(); c.roundRect(6, 6, 244, 244, 52); c.clip();
    const old = S.castle && t.type !== "go";
    c.fillStyle = old ? "#eadbb8" : t.build ? "#fdf3dc" : soft(0.6); c.fillRect(0, 0, 256, 256);
    if (t.build || old) { c.fillStyle = old ? "#" + base.clone().lerp(new THREE.Color("#5a4632"), 0.3).getHexString() : tileColor(t); c.fillRect(0, 0, 256, 100); c.fillStyle = "#4a3a2c"; c.fillRect(0, 100, 256, 6); } // bàn Trung Cổ: dải màu của bộ ở đầu ô như cờ tỷ phú
    if (t.type === "go" && !S.castle) for (let k = 0; k < 16; k++) for (const [x, y] of [[k * 16, 0], [k * 16, 240], [0, k * 16], [240, k * 16]]) { c.fillStyle = (k + (x + y) / 16) % 2 ? "#2f2a3a" : "#ffffff"; c.fillRect(x, y, 16, 16); } // viền caro như vạch xuất phát
    c.textAlign = "center"; c.textBaseline = "middle";
    const text = (s, y, size, color) => { c.font = `800 ${size}px 'Baloo 2', sans-serif`; c.fillStyle = color; c.fillText(s, 128, y, 230); }, name = tr(t.name);
    if (t.type === "land") {
      c.fillStyle = owner < 0 ? (old ? "#f3e8cc" : "#fffaf0") : COLORS[owner]; c.fillRect(0, 168, 256, 88);
      text(name, 138, 54, "#33261e");
      text((trend > 0 ? "▲" : trend < 0 ? "▼" : "") + (owner >= 0 ? rent : cash(price)), 203, 60, owner >= 0 ? "#ffffff" : trend > 0 ? "#1d7f39" : trend < 0 ? "#c2352c" : "#33261e");
    } else { // tên dài thì xuống dòng ở khoảng trắng gần giữa nhất, để chữ vẫn to
      const cuts = [...name].flatMap((x, k) => (x === " " ? [k] : [])).sort((a, b) => Math.abs(a - name.length / 2) - Math.abs(b - name.length / 2));
      if (name.length < 8 || !cuts.length) text(name, 176, 60, "#33261e");
      else { text(name.slice(0, cuts[0]), 138, 52, "#33261e"); text(name.slice(cuts[0] + 1), 187, 52, "#33261e"); }
    }
  });
}

/** Hoạt cảnh sự kiện của một đảo, tự dọn sau vài giây. */
const SHOW = 7.3, ISLE_NAMES = ["Đảo rừng", "Đảo biển", "Đảo tuyết"];
let isle = null; // { group, tier, at, update }
/** Tâm đảo, nửa bề rộng, nửa bề dài. */
function isleArea(tier) {
  const on = spots.filter((_, i) => tiles[i].tier === tier), [x0, x1, z0, z1] = [[0, 0], [0, 1], [2, 0], [2, 1]].map(([k, top]) => Math[top ? "max" : "min"](...on.map((s) => s[k])));
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: (x1 - x0) / 2 + STEP, d: (z1 - z0) / 2 + STEP };
}
function endIsle() { if (isle) dispose(isle.group); isle = null; }
function startIsle(key, tier) {
  endIsle();
  const group = new THREE.Group(), { cx, cz, w, d } = isleArea(tier), any = (r) => (Math.random() * 2 - 1) * r;
  group.position.set(cx, tier * RISE, cz);
  board.add(group);
  /** Mưa đồ vật; wind: bị gió thổi ngang nhanh tới đâu. */
  const rain = (n, geo, material, size, speed, wind = 0, color) => {
    const list = Array.from({ length: n }, () => [any(w), Math.random() * 12, any(d), Math.random() * 6.28]);
    const m = batch(geo, material, list, color ?? (() => {}), group);
    m.castShadow = m.receiveShadow = m.frustumCulled = false;
    return (t) => {
      list.forEach(([x, y, z, r], i) => {
        _o.position.set(((((x + w + t * wind) % (2 * w)) + 2 * w) % (2 * w)) - w, (((y - t * speed) % 12) + 12) % 12, z);
        _o.rotation.set(t * 2 + r, r, t * 1.5);
        _o.scale.setScalar(size * Math.min(1, t * 3, (SHOW - t) * 3));
        _o.updateMatrix();
        m.setMatrixAt(i, _o.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    };
  };
  const update = {
    monkeys() {
      const kind = ANIMALS.findIndex(([id]) => id === "monkey"), pack = Array.from({ length: 11 }, () => { const m = buildAnimal(kind), loot = prop(pickOne(["gift", "bag", "rocket", "boost"]), 0.8, 0, 1.5, 0, m); loot.castShadow = false; m.scale.setScalar(1.9); group.add(m); return [m, any(d * 0.8), Math.random() * 1.4, Math.random() < 0.5 ? 1 : -1]; });
      return (t, dt) => pack.forEach(([m, z, late, way]) => { const x = way * (-w - 2 + (t - late) * (2 * w + 4) / 3.4); m.visible = t > late && Math.abs(x) < w + 2; m.position.set(x, 0.1 + Math.abs(Math.sin(t * 9 + late)) * 0.6, z); m.rotation.y = (way * Math.PI) / 2; m.userData.act("run", dt); });
    },
    fruit: () => rain(90, new THREE.SphereGeometry(1, 10, 8), mat("#ffffff"), 0.34, 5, 0, (o, [, , , r]) => ["#ff6f5e", "#ffb83d", "#ffe14d", "#b06fe0", "#7fd06a"][(r * 9 | 0) % 5]),
    wave() {
      const wall = mesh(new THREE.CylinderGeometry(3.4, 3.4, 2 * d + 8, 28, 1, false, 0, Math.PI).rotateX(Math.PI / 2), mat("#38aede", { transparent: true, opacity: 0.82, roughness: 0.2, side: THREE.DoubleSide }), 0, 0, 0, group);
      const foam = batch(new THREE.SphereGeometry(1, 10, 8), "#ffffff", Array.from({ length: 70 }, () => [any(0.9), any(d + 4), 0.35 + Math.random() * 0.5]), (o, [x, z, r]) => { o.position.set(x + 1.2, 3.1, z); o.scale.setScalar(r); }, group);
      wall.castShadow = foam.castShadow = false;
      return (t) => { const x = -w - 6 + (t / 4) * (2 * w + 12), high = Math.sin(Math.min(1, t / 4) * Math.PI) * 0.35 + 0.75; for (const m of [wall, foam]) { m.position.x = x; m.scale.y = high; m.visible = t < 4; } foam.rotation.x = 0; foam.position.y = Math.sin(t * 9) * 0.15; };
    },
    chest() {
      const coins = rain(60, new THREE.CylinderGeometry(1, 1, 0.25, 14), mat("#ffcf3d", { emissive: "#c98a00", emissiveIntensity: 0.4 }), 0.32, 4.5);
      const beam = mesh(cyl(1.1, 1.5, 12, 24), mat("#ffe680", { emissive: "#ffd04d", transparent: true, opacity: 0.35, depthWrite: false }), 0, 6, 0, group);
      beam.castShadow = false;
      return (t) => { coins(t); const s = spots[S.treasure[0]]; beam.position.set(s[0] - cx, 6, s[2] - cz); beam.material.opacity = 0.3 + Math.sin(t * 6) * 0.1; };
    },
    blizzard() {
      const snow = rain(700, new THREE.OctahedronGeometry(1), mat("#ffffff", { emissive: "#cfe4ff", emissiveIntensity: 0.6 }), 0.16, 5, 22);
      const haze = mesh(box(2 * w + 4, 0.1, 2 * d + 4), mat("#eaf3ff", { transparent: true, opacity: 0, depthWrite: false }), 0, 4, 0, group);
      haze.castShadow = haze.receiveShadow = false;
      return (t) => { snow(t); haze.material.opacity = Math.min(0.4, t * 0.4, (SHOW - t) * 0.4); };
    },
    aurora() {
      const ribbons = ["#1fe08a", "#22b4ff", "#a45bff"].map((c, k) => { const m = mesh(new THREE.PlaneGeometry(2 * w + 6, 4.5, 60, 1), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }), 0, 5 + k * 0.5, -d * 0.6 + k * d * 0.5, group); m.castShadow = m.receiveShadow = false; m.rotation.x = -0.5; return m; });
      const night = mesh(box(2 * w + 60, 0.1, 2 * d + 60), new THREE.MeshBasicMaterial({ color: "#16224f", transparent: true, opacity: 0, depthWrite: false }), 0, 3.2, 0, group); // trời tối đi thì cực quang mới nổi
      night.castShadow = night.receiveShadow = false;
      ribbons.forEach((m) => (m.renderOrder = 2));
      const dust = rain(120, new THREE.OctahedronGeometry(1), mat("#eafff4", { emissive: "#7fffc0", emissiveIntensity: 0.9 }), 0.1, 1);
      return (t) => {
        dust(t);
        night.material.opacity = Math.min(0.5, t * 0.6, (SHOW - t) * 0.6);
        ribbons.forEach((m, k) => {
          const p = m.geometry.attributes.position;
          for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.35 + t * 1.6 + k * 2) * 1.4);
          p.needsUpdate = true;
          m.material.opacity = Math.min(0.6, t * 0.6, (SHOW - t) * 0.6);
        });
      };
    },
  }[key]();
  isle = { group, tier, at: performance.now() / 1000, update };
}
function buildBoard() {
  endIsle();
  if (map) dispose(map);
  map = new THREE.Group();
  board.add(map);
  links = [];
  cast = [];
  if (S.castle) kitTone.set("#cfc6b8");
  wearKit(S.castle);
  sea = null;
  lamps.length = 0;
  const mid = (k) => (Math.min(...tiles.map((t) => t[k])) + Math.max(...tiles.map((t) => t[k]))) / 2, mx = mid("x"), mz = mid("z");
  place = (x, y, z) => [(x - mx) * STEP, y, (z - mz) * STEP]; // ô lưới -> tọa độ, giữa bàn là gốc
  spots = tiles.map((t) => place(t.x, t.tier * RISE, t.z));
  wideZoom = Math.max(...spots.map(([x, , z]) => Math.max((Math.abs(x) + 2 * STEP) / 7.4, (Math.abs(z) + 2 * STEP) / 5.6)));
  for (const tier of S.castle ? [0] : [0, 1, 2]) {
    const free = buildIsland(tier);
    if (S.castle) { buildCastle(free); break; }
    if (tier === 2) { // ngôi sao vàng trên đỉnh
      const [x, y, z] = free.shift();
      placeKit("star", [[x, y + 0.1, z, 4.5]], map);
    }
    decor(free, tier, map, (x, z) => spots.some((s) => Math.abs(s[0] - x) < 1 && z > s[2] && z - s[2] < STEP * 1.3)); // cây ngay phía trước sẽ che chữ trên ô
  }
  buildSkyline();
  lampLight = lamps.length ? haloes(lamps) : null;
  if (lampLight) lampLight.material.size = 6;
  kitTone.set("#ffffff");
  wearKit(false);
  // mũi tên chỉ chiều đi, nằm ở khe giữa hai ô; cứ 4 ô một mũi, riêng ngã rẽ thì lối nào cũng có
  const arrows = tiles.flatMap((t, i) => (i % 4 && t.next.length < 2 ? [] : t.next.map((j) => [spots[i], spots[j]])));
  batch(new THREE.ConeGeometry(0.26, 0.4, 3), "#ffffff", arrows, (o, [[x, y, z], [x2, , z2]]) => {
    o.position.set((x + x2) / 2, y + 0.17, (z + z2) / 2);
    o.rotation.set(Math.PI / 2, 0, -Math.atan2(x2 - x, z2 - z));
    o.scale.z = 0.3;
  }, map);
  tiles.forEach((t, i) => t.to != null && buildLink(i));
  pads = batch(pad(2.26, 0.42, 0.5, 0.12), "#ffffff", spots, (o, [x, y, z]) => { o.position.set(x, y + 0.1, z); return S.castle ? "#b3a588" : "#ffffff"; }, map);
  tileObjs = tiles.map((t, i) => {
    const [x, y, z] = spots[i];
    const top = mesh(new THREE.PlaneGeometry(2, 2), mat("#ffffff", { map: tileFace(t, -1, 0), transparent: true }), x, y + 0.115, z, map);
    top.rotation.x = -Math.PI / 2;
    top.castShadow = false;
    const houses = new THREE.Group();
    houses.position.set(x, y + 0.1, z - 0.85);
    map.add(houses);
    const toy = mesh(propGeometry(artOf(t), true), propMat(), x, y + 0.12, z - 0.65, map);
    toy.scale.setScalar(S.castle && t.x % 13 === 0 && t.z % 13 ? 0.7 : 0.9); // hai cạnh dọc của bàn Trung Cổ: ô nào cũng đứng ngay trước ô khác, đồ cao sẽ che giá
    toy.rotation.x = -0.3; // ngả ra sau cho camera trên cao thấy mặt trước
    toy.visible = t.to == null && t.type !== "go"; // ô cáp treo, cầu trượt đã có đồ thật; ô đầu tầng có cổng lớn
    if (t.type === "go") buildGate(t, x, y, z);
    return { houses, top, toy, face: "" };
  });
}
/** Cổng lớn ở ô đầu mỗi tầng: hai trụ caro, băng rôn tên ô, cờ trên đỉnh, vòng sáng dưới chân. Nhìn từ xa vẫn biết đâu là chỗ xuất phát. */
const gates = [];
function buildGate(t, x, y, z) {
  const g = new THREE.Group(), W = 1.15, H = 2.7;
  g.position.set(x, y + 0.1, z - 0.35);
  map.add(g);
  const checker = canvasTexture(64, 256, (c) => { for (let k = 0; k < 16; k++) for (let j = 0; j < 4; j++) { c.fillStyle = (k + j) % 2 ? "#2f2a3a" : "#ffffff"; c.fillRect(j * 16, k * 16, 16, 16); } });
  const P = H - 0.45; // trụ dừng ở mép dưới băng rôn, không đâm xuyên lên chữ
  if (S.castle) mesh(propGeometry("gatehouse"), sootMat(), 0, 0, 0, g).scale.setScalar(2.9);
  else for (const s of [-1, 1]) mesh(box(0.26, P, 0.26), mat("#ffffff", { map: checker }), s * W, P / 2, 0, g);
  const sign = canvasTexture(512, 128, (c) => {
    c.fillStyle = S.castle ? "#5b3d27" : "#e8432a"; c.beginPath(); c.roundRect(4, 4, 504, 120, 28); c.fill();
    c.strokeStyle = S.castle ? "#d9ab4e" : "#ffffff"; c.lineWidth = 8; c.stroke();
    c.font = "800 74px 'Baloo 2', sans-serif"; c.fillStyle = S.castle ? "#f6e3b4" : "#ffffff"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(tr(t.name).toUpperCase(), 256, 70, 470);
  });
  const side = mat(S.castle ? "#4a3120" : "#c9341e"), banner = mesh(box(S.castle ? 2.1 : 2 * W + 0.7, S.castle ? 0.56 : 0.8, 0.16), [side, side, side, side, mat("#ffffff", { map: sign }), side], 0, H - 0.05, S.castle ? 0.2 : 0, g);
  banner.rotation.x = -0.25; // ngả về phía máy quay cho dễ đọc
  const flag = 1.3 / kitSize("race-flag").y; // cờ caro đua xe của Racing Kit
  if (!S.castle) placeKit("race-flag", [[-W, H + 0.3, -0.1, flag, 0.3], [W, H + 0.3, -0.1, flag, -0.3]], g); // cắm trên nóc băng rôn
  const ring = mesh(new THREE.TorusGeometry(1.3, 0.09, 8, 40), mat("#ffd94a", { emissive: "#ffb300", emissiveIntensity: 0.9 }), 0, 0.06, 0.35, g);
  ring.rotation.x = Math.PI / 2;
  ring.castShadow = false;
  gates.push({ g, ring, sign });
  g.addEventListener("removed", () => { sign.dispose(); checker.dispose(); gates.splice(gates.findIndex((k) => k.g === g), 1); });
}
function moveGates(now) {
  for (const { ring } of gates) {
    const s = 1 + Math.sin(now * 3) * 0.08;
    ring.scale.set(s, s, 1);
    ring.material.emissiveIntensity = 0.6 + Math.sin(now * 3) * 0.4;
  }
}
const staleFaces = new Set(); // sang vòng là giá cả bàn đổi cùng lúc, nên mỗi khung hình chỉ vẽ lại vài ô cho khỏi khựng
function redrawTiles(n) {
  for (const i of staleFaces) {
    if (n-- <= 0) return;
    staleFaces.delete(i);
    const m = tileObjs[i]?.top.material;
    if (!m) continue;
    m.map.dispose();
    m.map = tileFace(tiles[i], S.owner[i], S.owner[i] >= 0 ? rentText(i) : "", S.price[i], S.trend[i]);
  }
}
const trendText = (i) => (S.trend[i] ? ` (${S.trend[i] > 0 ? "▲" : "▼"}${Math.abs(S.trend[i])}%)` : "");
function updateBoard() {
  S.owner.forEach((o, i) => {
    const obj = tileObjs[i], { houses } = obj, face = `${o},${o >= 0 ? rentText(i) : ""},${S.price[i]},${S.trend[i]}`;
    if (obj.face !== face) { obj.face = face; staleFaces.add(i); } // đổi chủ, đổi giá hoặc tiền thuê tăng
    if (o < 0) S.castle ? _c.set("#b3a588") : _c.set(tileColor(tiles[i])).multiplyScalar(0.86); else _c.set(COLORS[o]); // gối mang màu chủ đất
    pads.setColorAt(i, _c);
    if ((houses.userData.level ?? 0) !== S.level[i]) {
      houses.userData.level = S.level[i];
      [...houses.children].forEach(dispose);
      if (S.level[i] > 4) { // khách sạn thay cho bốn căn nhà
        mesh(box(0.42, 0.62, 0.5), "#e0483e", -0.84, 0.31, 0.3, houses);
        mesh(box(0.5, 0.1, 0.58), "#ffd35a", -0.84, 0.66, 0.3, houses);
        for (const y of [0.2, 0.44]) mesh(box(0.3, 0.1, 0.02), "#fff3c4", -0.84, y, 0.56, houses);
      } else for (let k = 0; k < S.level[i]; k++) {
        const [hx, hz] = [[-0.86, 0.1], [0.86, 0.1], [-0.86, 0.55], [0.86, 0.55]][k]; // đứng hai bên công trình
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

/** Các ô có thể dừng trong lượt này, kể cả khi rẽ lối tắt; máy quay lùi vừa đủ để thấy hết. */
function reachable() {
  const p = S.players[S.turn], far = 12 * (1 + (p.boost ? 1 : 0) + (S.twist?.[0] === "speed" ? 1 : 0)) + (S.twist?.[0] === "tailwind" ? 3 : 0) + (S.twist?.[0] === "dice3" ? 6 : 0) + (S.twist?.[0] === "fog" ? 4 : 0), npc = S.twist?.[0] === "npc", slow = S.twist?.[0] === "slowmo", back = S.twist?.[0] === "reverse"; // giống roll() và walk() của máy chủ
  const seen = new Set([p.pos]);
  let edge = [p.pos];
  for (let k = 0; k < (npc ? (far * 7) / 12 : slow ? Math.ceil(far / 2) : far); k++) {
    edge = edge.flatMap((i) => (back ? [tiles.findIndex((t) => t.next.includes(i))] : tiles[i].next)).filter((i) => !seen.has(i) && seen.add(i));
  }
  return [...seen];
}
const tileText = (i) => {
  const t = tiles[i], o = S.owner[i];
  return t.type !== "land" ? infoOf(t) : o < 0 ? `Chưa có chủ, giá $${S.price[i]}${trendText(i)}` : `Của ${S.players[o].name}, thuê ${rentText(i)}. Giá đất $${S.price[i]}${trendText(i)}`;
};
/** Giá hoặc tiền thuê ngắn gọn, ghi trên nút chọn đường. */
const tileTag = (i) => (tiles[i].type !== "land" ? "" : S.owner[i] < 0 ? `$${S.price[i]}` : S.owner[i] === S.turn ? "(đất nhà)" : `−${rentText(i)}`);
function showTip(i, x, y) {
  const tip = $("#tip");
  tip.hidden = false;
  const t = tiles[i], set = t.type === "land" ? tiles.flatMap((u, k) => (u.type === "land" && u.group === t.group ? [k] : [])) : [];
  const box = set.length ? el("div", { className: "set" }, ...setRows(set, -2)) : "";
  if (box) box.style.setProperty("--g", GROUPS[t.group]);
  tip.replaceChildren(el("b", { textContent: t.name }), tileText(i), box); // cả bộ màu của ô này và chủ từng ô
  tip.style.transform = `translate(${Math.max(8, Math.min(x + 16, innerWidth - tip.offsetWidth - 8))}px, ${Math.max(8, y - 62)}px)`;
}

const dicer = new Tray(camera), tray = dicer.group; // khay xúc xắc gắn vào camera, luôn ở góc phải dưới màn hình
scene.add(camera);
let diceStart = -9, thrower = 0, rolledBy = -1; // thrower: người vừa đổ hoặc sắp đổ, khay hiện bộ xúc xắc của người đó; rolledBy: hai mặt đang nằm trên khay là của ai

// giữ chuột (hoặc ngón tay) trên xúc xắc để lắc, thả ra để ném
const diceHit = mesh(box(4, 2, 2.4), "#ffffff", 0, 0.8, 0, tray); // vùng bấm rộng hơn xúc xắc cho dễ trúng
diceHit.visible = false;
const ray = new THREE.Raycaster();
let shaking = false;
const canRoll = () => entered && S?.phase === "roll" && S.turn === S.you;
const oneHuman = () => S.players.filter((p) => p.on && !p.bot).length === 1; // chơi một mình với máy
const canSkip = () => S.turn === S.you || (S.players[S.turn]?.bot && oneHuman());
const canThrow = () => canRoll() || (entered && S?.phase === "order" && S.first[S.you] === null);
const onDice = (e) => {
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  return canThrow() && ray.intersectObject(diceHit).length > 0;
};
const tileAt = (e) => entered && board.visible && (ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera), ray.intersectObject(pads)[0]);
const body3 = new THREE.Box3(), bodySize = new THREE.Vector3(1.7, 3, 1.4), bodyMid = new THREE.Vector3();
/** Phòng chờ: số thứ tự người có nhân vật (kể cả biển tên) nằm dưới con trỏ, không trúng ai thì -1. */
const avatarAt = (e) => {
  if (!entered || S?.phase !== "lobby") return -1;
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  return avatars.findIndex((a) => ray.ray.intersectsBox(body3.setFromCenterAndSize(bodyMid.copy(a.group.position).setY(a.group.position.y + 1.5), bodySize)));
};
const view = renderer.domElement;
let pan = null, panned = false; // pan: đang kéo bản đồ
view.addEventListener("click", (e) => { // bấm nhân vật ở phòng chờ để xem hồ sơ, bấm thẳng vào ô để chọn ngã rẽ
  const who = avatarAt(e);
  if (who >= 0) { sfx("click"); return showProfile(S.players[who].av); }
  const way = S?.phase === "fork" && S.turn === S.you && !panned ? S.offer.ways.findIndex((w) => [w.to, w.end].includes(tileAt(e)?.instanceId)) : -1;
  if (way >= 0) { sfx("click"); return send({ t: "fork", way }); }
  const hit = e.pointerType === "touch" && !panned && tileAt(e); // không rê chuột được thì chạm vào ô để xem
  if (hit) showTip(hit.instanceId, e.clientX, e.clientY);
});
view.style.touchAction = "none";
const fingers = new Map(); // ngón tay đang chạm: hai ngón thì chụm, mở để phóng to thu nhỏ
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
for (const t of ["pointerup", "pointercancel"]) view.addEventListener(t, (e) => fingers.delete(e.pointerId));
view.addEventListener("pointerdown", (e) => {
  if (reading !== null) { reading = null; renderHud(); }
  if (TOUCH) { watch(-1); $("#tip").hidden = true; }
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size > 1) { pan = null; shaking = false; panned = true; return view.setPointerCapture(e.pointerId); }
  panned = false;
  if (onDice(e)) shaking = true;
  else if (entered && board.visible && e.button === 0) pan = [e.clientX, e.clientY];
  else return;
  view.setPointerCapture(e.pointerId);
});
view.addEventListener("pointermove", (e) => {
  if (fingers.has(e.pointerId)) {
    const was = fingers.size > 1 && spread();
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (was) return zoomBy(was / Math.max(1, spread()));
  }
  if (pan) {
    const dx = e.clientX - pan[0], dy = e.clientY - pan[1];
    if (!panned && Math.hypot(dx, dy) < 6) return; // rung tay lúc bấm thì chưa phải kéo
    if (!panned) keepView();
    const k = (2 * camPos.distanceTo(camLook) * Math.tan(Math.PI / 9)) / innerHeight;
    moved.x = THREE.MathUtils.clamp(moved.x - dx * k, -90, 90);
    moved.z = THREE.MathUtils.clamp(moved.z - dy * k * 1.2, -60, 60); // máy quay nhìn chếch nên chiều dọc bị ép ngắn lại
    pan = [e.clientX, e.clientY]; panned = true;
    $("#tip").hidden = true;
    return;
  }
  const dice = onDice(e);
  view.style.cursor = shaking ? "var(--nut), grabbing" : dice ? "var(--nut), grab" : avatarAt(e) >= 0 ? "var(--nut), pointer" : "";
  const hit = !dice && tileAt(e);
  if (hit) showTip(hit.instanceId, e.clientX, e.clientY); else $("#tip").hidden = true;
});
view.addEventListener("pointerleave", () => ($("#tip").hidden = true));
view.addEventListener("pointerup", () => {
  if (shaking && canThrow()) send({ t: "roll" });
  shaking = false; pan = null;
  view.style.cursor = "";
});
view.addEventListener("pointercancel", () => { shaking = false; pan = null; });
let zoom = 1, wideZoom = 5.3; // wideZoom: mức lùi vừa đủ thấy cả ba đảo
let eye = "auto", autoZoom = 1; // auto: theo người tới lượt; free: người chơi tự kéo, tự lăn chuột; isle: cả đảo; all: cả bàn
const moved = new THREE.Vector3(), aimed = new THREE.Vector3(); // moved: quãng đã kéo; aimed: chỗ máy quay tự động đang ngắm
const WHOLE = ["over", "jobs", "order", "count"]; // các bước tự lùi ra cho thấy cả bàn, sau đó người chơi vẫn kéo và lăn chuột được
const resetView = (to = "auto") => { eye = to; zoom = 1; moved.set(0, 0, 0); };
/** Bắt đầu tự kéo hoặc lăn chuột: giữ nguyên khung đang thấy rồi chỉnh từ đó. */
const keepView = () => { if (eye !== "free") { zoom = autoZoom; moved.set(0, 0, 0); eye = "free"; } };
const zoomBy = (k) => { if (!entered || !board.visible) return; keepView(); zoom = Math.min(wideZoom + 0.3, Math.max(0.4, zoom * k)); };
view.addEventListener("wheel", (e) => zoomBy(e.deltaY > 0 ? 1.12 : 0.89), { passive: true });

let barHeight = 0; // bảng nút ở đáy cao bao nhiêu: màn dọc xếp túi đồ và khay xúc xắc lên trên nó
new ResizeObserver(() => { barHeight = $("#action").offsetHeight; document.body.style.setProperty("--bar", `${barHeight}px`); }).observe($("#action"));
for (const id of ["players", "menu"]) new ResizeObserver(() => document.body.style.setProperty(`--${id}`, `${$(`#${id}`).offsetHeight}px`)).observe($(`#${id}`));

let rolledKey = "";
/** Bảng nhỏ trên khay: ai đổ, hai mặt, tổng, có ra đôi không. */
function showRoll(p, rolling, mine) {
  const box = $("#rolled"), fresh = rolledBy === thrower && !rolling, key = `${thrower},${fresh},${S.thrown},${rolling},${mine},${shaking},${p?.name}`;
  box.hidden = !p || ["over", "count", "jobs", "lobby"].includes(S.phase) || (S.phase === "show" && ["twist", "award", "champ"].includes(S.icon));
  if (key === rolledKey) return;
  rolledKey = key;
  const [a, b] = S.dice, pair = a === b;
  box.classList.toggle("pair", !mine && fresh && pair);
  box.style.setProperty("--c", COLORS[thrower]);
  box.replaceChildren(el("small", { textContent: mine ? "Tới lượt bạn" : p?.name ?? "" }), ...(mine ? [el("b", { textContent: shaking ? "Thả ra để ném!" : "Giữ để lắc" })]
    : !fresh ? [el("b", { textContent: rolling ? "…" : "sắp đổ" })] : [el("b", { className: "sum", textContent: a + b }), el("span", {}, ...[a, b].map((n) => el("img", { src: faceUrl(p?.dice ?? 0, n), alt: n }))), ...(pair ? [el("em", { textContent: "Đôi!" })] : [])]));
}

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
  chop: { land: 2, sky: "#bcd3ec", ground: "#e8eef8", floor: [...SNOW, "check"], wall: "fence-straight", props: ICE },
  shells: { land: 1, sky: "#c9b8f5", ground: "#a071dc", floor: [...VIOLET, "stripes"], wall: "hedge", props: ["crowd", "crowd", ...DUSK] },
  dizzy: { land: 0, sky: "#a5dff0", ground: "#62cb8c", deep: 1, floor: [...GRASS, "check"], props: ["crowd", ...WOODS] },
  snowroll: { land: 2, sky: "#bcd3ec", ground: "#e8eef8", floor: [...SNOW, "check"], wall: "fence-straight", props: ["crowd", ...ICE] },
  gifts: { land: 2, sky: "#bcd3ec", ground: "#dfe9f6", floor: [...SNOW, "check"], wall: "hedge", props: ICE },
  lava: { land: 0, sky: "#ffd9b0", ground: "#e79b66", floor: ["#b9a08f", "#a68c7b", "cracks"], wall: "fence-straight", props: ["rocks", "rocks", "mushrooms", "tree-pine"] },
  draw: { land: 0, sky: "#ffe2b8", ground: "#e79b66", floor: [...SAND, "cracks"], wall: "fence-straight", props: ["crowd", "crowd", "rocks"] },
  glass: { land: 1, sky: "#b7a3ee", ground: "#5a4a9c", deep: 1, floor: [...VIOLET, "check"], props: ["crowd", ...DUSK] },
  tug: { land: 0, sky: "#d9f2ff", ground: "#9bd38a", floor: ["#e8d6b8", "#dcc7a5", "check"], wall: "fence-straight", props: ["crowd", "crowd", "tree", "flowers"] },
  lights: { land: 2, sky: "#1d2747", ground: "#3d4a6b", floor: ["#59647f", "#4d5873", "cracks"], wall: "fence-straight", props: ["rocks", "rocks", "tree-pine-snow"] },
  spicy: { land: 0, sky: "#ffe2b8", ground: "#e79b66", floor: ["#f6c3b0", "#f0ab93", "check"], wall: "fence-straight", props: ["crowd", "crowd", "rocks"] },
  toilet: { land: 0, sky: "#a5dff0", ground: "#62cb8c", floor: ["#e6f4fa", "#c4e2ee", "check"], wall: "fence-straight", props: ["crowd", "crowd", ...WOODS] },
  simon: { land: 1, sky: "#c9b8f5", ground: "#a071dc", floor: [...VIOLET, "stripes"], wall: "hedge", props: ["crowd", ...DUSK] },
  dance: { land: 1, sky: "#4a3f7a", ground: "#6b55a8", floor: ["#5a4a8f", "#4f4082", "check"], wall: "fence-straight", props: ["crowd", "crowd", "crowd", "tree-pine"] },
  beat: { land: 1, sky: "#3f4a7a", ground: "#55609f", floor: ["#4a5590", "#404b83", "check"], wall: "fence-straight", props: ["crowd", "crowd", "crowd", "tree-pine"] },
  echo: { land: 1, sky: "#5a3f7a", ground: "#7a55a0", floor: ["#6a4a8f", "#5f4082", "check"], wall: "fence-straight", props: ["crowd", "crowd", "crowd", "tree-pine"] },
  recall: { land: 1, sky: "#8f86c9", ground: "#6a58ab", deep: 1, floor: [...VIOLET, "check"], props: ["crowd", ...DUSK] },
  pairs: { land: 1, sky: "#a99be0", ground: "#8f68d8", floor: ["#b7a6e0", "#a794d6", "check"], wall: "hedge", props: DUSK },
  cook: { land: 0, sky: "#ffd9b0", ground: "#8a7f9f", floor: ["#e9dccb", "#cbb8a4", "check"], wall: "fence-straight", props: ["crowd", "crowd", "mushrooms", "tree-pine"] },
  ghosts: { land: 1, sky: "#4a4f7f", ground: "#5b5f8f", floor: ["#7f84b0", "#7378a5", "cracks"], wall: "fence-straight", props: ["rocks", "tree-pine", "tree-pine-small"] },
};
const STONES = ["#b9b2a6", "#a69e92"], TURF = ["#93a873", "#86996a"];
Object.assign(THEMES, Object.fromEntries(Object.entries({ // trò riêng của bàn Trung Cổ: chung một vùng quê u ám, old đổi cả công trình lẫn khán giả
  dragon: { floor: ["#8d8690", "#77707c", "cracks"], wall: "fence-straight" },
  maze: { floor: [...TURF, "check"], wall: "hedge" },
  tarts: { floor: [...STONES, "check"], wall: "hedge" },
  volley: { floor: ["#a59a78", "#968b6b", "cracks"], wall: "fence-straight" },
  plague: { floor: [...STONES, "cracks"], wall: "fence-straight" },
  archery: { floor: [...TURF, "stripes"], wall: "fence-straight" },
  derby: { floor: [...TURF, "check"], wall: "fence-straight" },
  table: { floor: [...STONES, "rings"], wall: "fence-straight" },
  auction: { floor: ["#a07f63", "#94735a", "stripes"], wall: "fence-straight" },
  bell: { floor: [...STONES, "check"], wall: "fence-straight" },
  tower: { floor: [...STONES, "stripes"], wall: "fence-straight" },
  siege: { floor: ["#93a873", "#86996a", "cracks"], wall: "fence-straight" },
  crest: { floor: ["#8d8690", "#827b86", "check"], wall: "hedge" },
  pilgrims: { floor: ["#b3a37c", "#a6966f", "cracks"], wall: "fence-straight" },
  thames: { floor: [...TURF, "check"], wall: "fence-straight" },
  blaze: { floor: ["#8f8377", "#83776c", "cracks"], wall: "fence-straight" },
  powder: { floor: ["#7d7681", "#736c77", "check"], wall: "fence-straight" },
  tin: { floor: ["#8a6f58", "#7f654f", "cracks"], wall: "fence-straight" },
  bowls: { floor: [...TURF, "stripes"], wall: "hedge" },
  barrow: { floor: ["#7f8f62", "#75855a", "cracks"], wall: "fence-straight" },
  fence: { floor: [...TURF, "check"], wall: "hedge" },
  masque: { floor: ["#8b7f9c", "#80748f", "check"], wall: "hedge" },
  dover: { floor: [...TURF, "check"], wall: "fence-straight" },
}).map(([id, look]) => [id, { land: 0, old: 1, sky: "#aab6c4", ground: "#7f8f63", props: ["crowd", "tree-pine", "rocks", "tree-pine-small"], ...look }])));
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
/** Độ cao mặt đất tại (x, z) của sân đang chơi, giống cách server tính. peak: chỗ cao nhất trong bán kính r. */
const RISE_STEP = 0.5;
const shade = (color, y) => _c.set(color).multiplyScalar(0.78 + Math.min(2, y) * 0.13); // chỗ thấp tối, chỗ cao sáng
function groundAt(x, z) {
  const { hills, tiers, half } = S.mini;
  if (hills) {
    const n = Math.sqrt(hills.length), s = S.mini.id === "crumble" ? 1.7 : (2 * half) / n, cell = (v) => Math.min(n - 1, Math.max(0, Math.floor(v / s + n / 2)));
    return hills[cell(z) * n + cell(x)] * RISE_STEP;
  }
  const d = Math.hypot(x, z);
  return Math.max(0, ...tiers.filter(([r]) => d <= r).map(([, h]) => h));
}
const peak = (x, z, r) => Math.max(...[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].map(([a, b]) => groundAt(x + a * r, z + b * r)));
/** Địa hình bậc thang: mỗi ô một khối đất, càng cao càng sáng. */
function buildHills(g) {
  const { hills, half } = S.mini, n = Math.sqrt(hills.length), s = (2 * half) / n, k = (s * 1.005) / 2.08;
  const cells = hills.map((h, i) => [((i % n) + 0.5) * s - half, h * RISE_STEP, (((i / n) | 0) + 0.5) * s - half]);
  placeKit("block-snow-large", cells.map(([x, y, z]) => [x, y - 2.2, z, [k, 2.2, k]]), g).forEach((m) => {
    cells.forEach(([, y], i) => m.setColorAt(i, shade(theme.floor[(i + ((i / n) | 0)) % 2], y)));
    m.instanceColor.needsUpdate = true;
  });
}
/** Sân tròn nhiều tầng. Trả về các đĩa để thu nhỏ theo sân. */
const buildTiers = (g) => S.mini.tiers.map(([r, h], i) => [mesh(cyl(r, r + 0.12, 0.45, 64), [mat(theme.floor[1]), mat(theme.floor[i % 2 ? 0 : 1]), mat(theme.floor[1])], 0, h - 0.225, 0, g), r]);
/** Thành sân dày: mép cỏ rủ xuống, dưới là các lớp đất lẫn đá. */
const THICK = 2.8;
function earth(length) {
  const t = canvasTexture(512, 256, (c) => {
    const layers = [["#d98a5c", 0], ["#c9744c", 96], ["#a85c3e", 168], ["#8a4a36", 222]];
    for (const [color, y] of layers) { c.fillStyle = color; c.fillRect(0, y, 512, 256 - y); }
    for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? "#f0b088" : "#7d4433"; c.beginPath(); c.ellipse((i * 97) % 512, 80 + ((i * 53) % 160), 9 + (i % 4) * 4, 6 + (i % 3) * 3, 0, 0, 7); c.fill(); }
    c.fillStyle = theme.floor[1]; c.fillRect(0, 0, 512, 34);
    for (let x = 0; x < 512; x += 64) { c.beginPath(); c.ellipse(x + 32, 34, 32, 14 + ((x / 64) % 3) * 9, 0, 0, 7); c.fill(); }
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.x = Math.round(length / 7);
  return mat("#ffffff", { map: t });
}
const floorSlab = (g, w, d, top = 0) => { const [x, z] = [earth(d), earth(w)]; return mesh(box(w, THICK, d), [x, x, floorTop(), mat("#8a4a36"), z, z], 0, top - THICK / 2, 0, g); };
const floorBox = (g, w, h, y) => floorSlab(g, w, w, y + h / 2);
const floorCyl = (g, a, b) => mesh(cyl(a, b, THICK, 64), [earth(a * 6.3), floorTop(), mat("#8a4a36")], 0, -THICK / 2, 0, g);

/** Bốn bối cảnh quanh sân: công trình lớn (đồ trong props.js), màu hồ nước, cây cỏ nhỏ rải trên đất. */
const SCENES = {
  farm: { big: ["mill", "hut", "hut", "Dublin"], pond: "#5cc8ea", small: ["grass", "grass", "flowers", "flowers-tall", "plant"] },
  desert: { big: ["pyramid", "cactus", "cactus", "Marrakesh"], pond: "#54c9d8", small: ["rocks", "grass", "plant"] },
  magic: { big: ["crystal", "toadstool", "Prague", "toadstool"], pond: "#f3a6e6", small: ["mushrooms", "flowers-tall", "grass", "plant"] },
  old: { big: ["watch", "tents", "barn", "keep"], pond: "#4d6f78", small: ["rocks", "grass", "plant", "mushrooms"] },
  snow: { big: ["igloo", "snowman", "Zurich", "igloo"], pond: "#a9dcf5", small: ["rocks", "tree-pine-snow-small"] },
};
const sceneOf = () => SCENES[theme.old ? "old" : theme.land === 2 ? "snow" : theme.land ? "magic" : theme.ground === "#e79b66" ? "desert" : "farm"];
// chỗ đặt công trình với sân nửa cạnh 11: hai bên và hai góc sau, nơi máy quay nhìn thấy; [x, z, cỡ]
const SITES = [[-16.5, -14, 4.6], [17, -13.5, 4.4], [-18.5, -5.5, 3.6], [18.5, -4.5, 3.8], [-23, -19, 5], [23.5, -19, 5], [-17.5, 3, 3], [18, 4, 3.2], [-8, -21.5, 4.4], [8.5, -22, 4.4]];
/** Dựng bối cảnh. Trả về các quả khinh khí cầu cần cử động. */
function buildScene(g, half, base) {
  const { big, pond, small } = sceneOf(), q = half / 11, items = {}, shift = (Math.random() * big.length) | 0, wet = theme.deep ? -1 : 2 + ((Math.random() * 2) | 0);
  SITES.forEach(([x, z, size], n) => {
    const at = [x * q, base, z * q, size];
    if (n === wet) { // hồ nước nhỏ có bờ
      mesh(new THREE.CircleGeometry(3.1, 36), theme.land === 2 ? "#ffffff" : "#f3d9a4", at[0], base + 0.05, at[2], g).rotation.x = -Math.PI / 2;
      mesh(new THREE.CircleGeometry(2.6, 36), mat(pond, { roughness: 0.2 }), at[0], base + 0.09, at[2], g).rotation.x = -Math.PI / 2;
      if (theme.land !== 2) (items.sailboat ??= []).push([at[0], base + 0.05, at[2], 1.8]);
    } else (items[n % 2 ? (theme.old ? ["deadtree", "tomb", "torch", "chapel"] : ["London", "phonebox", "lamp", "deadtree"])[((n >> 1) + shift) % 4] : big[(n + shift) % big.length]] ??= []).push(at);
  });
  for (const key in items) batch(propGeometry(key, true), propMat(), items[key], (o, [x, y, z, s]) => { o.position.set(x, y, z); o.rotation.y = Math.atan2(-x, 12 - z); o.scale.setScalar(s); }, g);
  if (theme.deep) placeKit((theme.land === 2 ? "block-snow" : "block-grass") + "-overhang-large-tall", Object.values(items).flat().map(([x, y, z, s]) => [x, y - s * 1.24 + 0.05, z, s * 0.62]), g, theme.land === 1); // sân lơ lửng: mỗi công trình trên một hòn đảo
  else {
    const spots = {};
    for (let n = 0; n < 90; n++) {
      const a = Math.random() * 6.28, r = half * 1.12 + 1.5 + Math.random() * 13, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.max(Math.abs(x), Math.abs(z)) < half + 1.6 || (Math.abs(x) < 12 && z < -half && z > -half - 8) || nearSite(x, z, q, 3)) continue; // chừa sân, khán đài và công trình
      (spots[pickOne(small)] ??= []).push([x, base, z, 1.8 + Math.random() * 1.2, a * 9]);
    }
    for (const name in spots) placeKit(name, spots[name], g, theme.land === 1);
  }
  return [[-21, -12], [20.5, -9.5]].map(([x, z], i) => { const b = mesh(propGeometry(theme === THEMES.ghosts ? "hotair" : "ghost"), propMat(), x * q, 1, z * q, g); b.scale.setScalar(2.4); b.userData = { y: theme.deep ? -1 : 1.2, i }; return b; });
}
const nearSite = (x, z, q, far) => SITES.some(([a, b]) => Math.hypot(x - a * q, z - b * q) < far);
/** Mặt đất quanh sân loang mảng sáng tối thay vì một màu. */
function groundMat() {
  const tint = (k) => "#" + new THREE.Color(theme.ground).lerp(new THREE.Color(k > 0 ? "#ffffff" : "#3a2a55"), Math.abs(k)).getHexString();
  const t = canvasTexture(512, 512, (c) => {
    c.fillStyle = theme.ground; c.fillRect(0, 0, 512, 512);
    for (let n = 0; n < 26; n++) {
      const x = Math.random() * 512, y = Math.random() * 512, r = 22 + Math.random() * 50, turn = Math.random() * 3;
      c.fillStyle = tint(n % 2 ? 0.08 : -0.06);
      for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.6, turn, 0, 7); c.fill(); } // vẽ lặp qua mép để ghép liền
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(7, 7);
  return mat("#ffffff", { map: t });
}

/** Cảnh vật quanh sân; sân lơ lửng thì mỗi món đứng trên một hòn đảo nhỏ. Khán giả là các con thú chọn ngẫu nhiên. Trả về hàm cập nhật theo khung hình. */
const festive = ["wizard", "wizard", "halo"].map((key) => HATS.findIndex((h) => h[1] === key)); // mũ của khán giả
const blockOf = () => (theme.land === 2 ? "block-snow-large" : "block-grass-large");
function decorate(g, half) {
  const base = theme.deep ? -1.6 : 0.05 - THICK, spots = {}, violet = theme.land === 1, fans = [];
  const fan = (x, y, z) => { const pet = theme.old && castReady ? buildHero(pickOne(["bones", "bones", "minion", "lich"])) : buildAnimal((Math.random() * ANIMALS.length) | 0, { hat: Math.random() < 0.5 ? festive[(Math.random() * 3) | 0] : 0 }); pet.position.set(x, y, z); pet.rotation.y = Math.atan2(-x, -z); g.add(pet); fans.push(pet); };
  const land = mesh(new THREE.CircleGeometry(90, 48), groundMat(), 0, theme.deep ? -9 : 0.04 - THICK, 0, g);
  land.rotation.x = -Math.PI / 2;
  const balloons = buildScene(g, half, base), q = half / 11;
  for (let n = 0; n < 26; n++) {
    const a = ((n + Math.random() * 0.6) / 26) * Math.PI * 2, r = half * (theme.deep ? 1.35 : 1.5) + 0.6 + Math.random() * 6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (nearSite(x, z, q, 3.4)) continue;
    const name = pickOne(theme.props), small = kitSmall.has(name);
    if (theme.deep) (spots[blockOf()] ??= []).push([x, base - 1.3, z, 1.3, a]);
    if (name === "crowd") {
      fan(x, base, z);
    } else (spots[name] ??= []).push([x, base, z, (small ? 2.6 : 1.4) * (0.85 + Math.random() * 0.35), Math.random() * 6.28]);
  }
  // đồi phía xa, chừa phía trước để không che camera
  const hill = (theme.land === 2 ? "block-snow" : "block-grass") + "-overhang-large-tall", low = theme.deep ? -9 : -THICK;
  for (let n = 0; n < 15; n++) {
    const a = Math.PI * (0.93 + (1.14 * (n + Math.random() * 0.5)) / 15), r = half * 1.5 + 15 + Math.random() * 9, size = 2.4 + Math.random() * 2.6, x = Math.cos(a) * r, z = Math.sin(a) * r, y = low - size * (0.5 + Math.random());
    (spots[hill] ??= []).push([x, y, z, size, Math.random() * 6.28]);
    (spots[ICE.includes(theme.props[0]) ? "tree-pine-snow" : "tree-pine"] ??= []).push([x, y + size * 2, z, 1.5 + Math.random(), 0]);
  }
  if (!theme.deep) { // khán đài hai bậc sau sân và dây cờ
    const back = -(half + 3.4);
    for (let k = 0; k < 9; k++) {
      (spots[blockOf()] ??= []).push([(k - 4) * 2.4, base, back - 1, [1.16, -0.6 - base, 2.1]]); // bệ đất đỡ khán đài
      (spots.platform ??= []).push([(k - 4) * 2.4, -0.65, back, [2.4, 3, 2.2]], [(k - 4) * 2.4, -0.65, back - 2.1, [2.4, 8, 2.2]]);
      if (k % 2) fan((k - 4) * 2.4, -0.02, back); else fan((k - 4) * 2.4, 1.02, back - 2.1);
    }
    const w = half + 0.9, flags = Array.from({ length: 17 }, (_, k) => (k / 8 - 1) * w), sag = (x) => 2.7 - (1 - (x / w) ** 2) * 0.7, at = -(half + 1);
    for (const x of [-w, w]) mesh(cyl(0.1, 0.12, 5.6, 8), "#c9744c", x, 0, at, g);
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
    for (const b of balloons) { b.position.y = b.userData.y + Math.sin(now * 0.7 + b.userData.i * 2) * 0.5; b.rotation.y = now * 0.12; }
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
    m.position.set(x, S.mini.hills ? peak(x, z, 1.6) : h, z);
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
    m.scale.setScalar(1.25); // thân rộng 1.5 = đúng vùng húc của server
    return m;
  });
  const boxes = pool(g, () => { const m = new THREE.Group(); placeKit("crate-item", [[0, -0.45, 0, 2]], m); return m; });
  const bubbles = S.players.map(() => { const m = mesh(ball(1.25), mat("#8fd8ff", { transparent: true, opacity: 0.32, depthWrite: false, roughness: 0.1 }), 0, 0, 0, g); m.castShadow = false; m.visible = false; return m; });
  const wall = new THREE.Group(); // vòng sinh tử: màn lửa cam giữa hai vành vàng, khác màu đỏ của vùng báo bom và thiên thạch
  const curtain = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 3, 72, 1, true), new THREE.MeshBasicMaterial({ color: "#ff8a1f", transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  curtain.position.y = 1.5;
  wall.add(curtain);
  for (const y of [0.15, 3]) {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.28, 72, 1, true), new THREE.MeshBasicMaterial({ color: "#ffe14d", side: THREE.DoubleSide }));
    rim.position.y = y;
    wall.add(rim);
  }
  wall.visible = false;
  g.add(wall);
  let last = 0, opened = 0;
  return (now) => {
    const dt = Math.min(0.1, now - last);
    last = now;
    boxes(snap.boxes ?? [], (m, [id, x, y, z]) => {
      m.userData.drop = Math.max(0, (m.userData.drop ?? 9) - dt * 16); // rơi từ trên xuống
      m.position.set(x, y + 0.75 + m.userData.drop + Math.sin(now * 3 + id) * 0.12, z);
      m.rotation.y = now * 1.5 + id;
    });
    wall.visible = snap.zone != null;
    if (wall.visible) {
      const r = Math.max(0.01, THREE.MathUtils.lerp(wall.scale.x, snap.zone, 0.3));
      wall.scale.set(r, 1, r);
      curtain.material.opacity = 0.42 + Math.sin(now * 8) * 0.1;
    }
    bubbles.forEach((m, i) => { const a = avatars[i]?.group; m.visible = !!snap.b[i]?.[10] && !!a?.visible; if (a) m.position.copy(a.position).setY(a.position.y + 0.8); });
    if (snap.opened && snap.opened[0] !== opened) {
      const [n, i, , text, good] = snap.opened;
      opened = n;
      if (avatars[i]) shout(avatars[i].group, text, good);
      sfx(`box_${snap.opened[2]}`);
    }
    bombs(snap.bombs, (m, [, , , left]) => {
      m.userData.bomb.position.y = 0.5 + left * 9;
      m.userData.ring.scale.setScalar(0.35 + 0.65 * Math.min(1, 1.5 - left));
    });
    bulls(snap.bulls, (m, [, x, z]) => { const y = Math.hypot(x, z) < 20 && Math.max(Math.abs(x), Math.abs(z)) < S.mini.half ? groundAt(x, z) : 0; m.position.set(x, THREE.MathUtils.lerp(m.position.y, y, 0.3), z); m.userData.act("run", dt * 1.6); });
  };
}

const ARENAS = {
  crumble(g) {
    const N = 13, s = 1.7;
    const size = (s * 0.97) / 2.08, hill = S.mini.hills.map((h) => h * RISE_STEP), at = (i) => [((i % N) - 6) * s, hill[i], (((i / N) | 0) - 6) * s], fall = new Float32Array(N * N);
    const cells = placeKit("block-grass-large", [...Array(N * N)].map((_, i) => { const [x, y, z] = at(i); return [x, y - size * 2.6, z, [size, size * 2.6, size]]; }), g);
    const paint = (i, c) => cells.forEach((m) => { m.setColorAt(i, shade(c, hill[i])); m.instanceColor.needsUpdate = true; });
    for (let i = 0; i < N * N; i++) paint(i, (i + ((i / N) | 0)) % 2 ? "#ffffff" : "#e6efe6");
    const state = Array(N * N).fill("0"), M = new THREE.Matrix4();
    return (x, dt) => {
      for (let i = 0; i < N * N; i++) {
        if (x[i] !== state[i]) { state[i] = x[i]; paint(i, x[i] === "1" ? "#ff7a5c" : (i + ((i / N) | 0)) % 2 ? "#ffffff" : "#e6efe6"); }
        if (x[i] === "0" ? !fall[i] : fall[i] < -14) continue;
        fall[i] = x[i] === "0" ? 0 : x[i] === "1" ? -0.05 - Math.random() * 0.06 : fall[i] - dt * 14;
        const [px, py, pz] = at(i);
        for (const m of cells) m.setMatrixAt(i, M.makeScale(size, size * 2.6, size).setPosition(px, fall[i] < -14 ? -999 : py + fall[i] - size * 2.6, pz));
      }
      cells.forEach((m) => (m.instanceMatrix.needsUpdate = true));
    };
  },
  sumo(g) {
    const p = floorCyl(g, 1, 0.86), tiers = buildTiers(g);
    const ring = mesh(new THREE.TorusGeometry(0.97, 0.03, 8, 64), "#d8433b", 0, 0.02, 0, g);
    ring.rotation.x = Math.PI / 2;
    const size = (x) => { tiers.forEach(([m, r]) => { const k = Math.min(1, (x - 0.05) / r); m.scale.set(k, 1, k); }); p.scale.set(x, 1, x); ring.scale.set(x, x, 1); };
    size(11);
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
    floorCyl(g, 11, 9.8);
    placeKit("pipe", [[0, 0, 0, [3.2, 3.4, 3.2]]], g);
    const bars = ["#ff7a5c", "#ffc53d"].map((c) => {
      const b = new THREE.Group();
      mesh(box(22, 0.4, 0.4), c, 0, 0.3, 0, b);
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
    const N = 14, e = S.mini.half, s = (2 * e) / N;
    const cells = [...Array(N * N)].map((_, i) => mesh(box(s * 0.94, 0.06, s * 0.94), "#f6f7f9", (i % N + 0.5) * s - e, S.mini.hills[i] * RISE_STEP + 0.01, (((i / N) | 0) + 0.5) * s - e, g));
    return (x) => cells.forEach((c, i) => c.material.color.copy(shade(x[i] === "." ? "#f6f7f9" : COLORS[x[i]], S.mini.hills[i] * RISE_STEP)));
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
      const ring = mesh(new THREE.CircleGeometry(r, 32), mat("#d8291f", { transparent: true, opacity: 0.2 }), 0, peak(x, z, r * 0.8) + 0.04, 0, m);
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
    return ([x, z, r], dt, now) => { zone.scale.set(r / 2.8, 1, r / 2.8); zone.position.set(x, 2, z); flag.position.set(x, 4, z); flag.rotation.y = Math.sin(now * 2) * 0.4; zone.material.opacity = 0.38 + Math.sin(now * 6) * 0.1; };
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
    floorSlab(g, 22, 22, -0.02);
    buildHills(g);
    return () => {}; // đàn bò vẽ ở buildHazards
  },
  storm(g) {
    floorCyl(g, 10.5, 9.4);
    buildTiers(g);
    const arrow = new THREE.Group(); // mũi tên chỉ hướng gió, dài theo sức gió
    arrow.position.y = 0.93;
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
    const balls = row(g, (i) => mesh(ball(0.7), mat(["#ff4d6d", "#7cf29c", "#ffd43b", "#4dabf7"][i % 4], { roughness: 0.25 })));
    return (x) => balls(x.length).forEach((m, i) => {
      if (!x[i]) return;
      const [bx, bz, age] = x[i];
      const y = groundAt(bx, bz) + 0.7 * age;
      m.position.set(bx, age < 1 ? y : THREE.MathUtils.lerp(m.position.y, y, 0.35), bz);
      m.scale.setScalar(Math.max(0.05, age));
    });
  },
  redlight(g) {
    square(g);
    for (let k = 0; k < 28; k++) mesh(box(0.8, 0.04, 0.8), k % 2 ? "#5b4636" : "#ffffff", ((k % 14) - 6.5) * 1.6 + ((k / 14) | 0) * 0.8 - 0.4, peak(0, -10.4, 0.6) + 0.02, -10.2 - ((k / 14) | 0) * 0.8, g);
    mesh(box(23, 0.04, 0.15), "#ffffff", 0, peak(0, 9.7, 0.2) + 0.02, 9.7, g);
    placeKit("flag", [[-11, 0, -10.6, 3], [10.2, 0, -10.6, 3]], g); // cờ ở vạch đích
    const glow = mesh(box(23, 0.02, 19.4), mat("#e5484d", { transparent: true, opacity: 0.35, depthWrite: false }), 0, 2 * RISE_STEP + 0.06, 0, g);
    glow.castShadow = false;
    mesh(box(5.4, 1.7, 0.6), "#5b4636", 0, 1.3, -12.4, g);
    for (const x of [-2, 2]) mesh(cyl(0.16, 0.16, 4, 10), "#5b4636", x, -0.8, -12.5, g);
    const lamps = ["red", "yellow", "green"].map((c, k) => [c, mesh(ball(0.62), "#333", (k - 1) * 1.6, 1.35, -12, g)]);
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
  const y = peak(x, z, r * 0.7), m = mesh(cyl(r, r, 0.06, 40), mat(color, { transparent: true, opacity: 0.75 }), x, y + 0.02, z, g);
  m.castShadow = false;
  mesh(new THREE.TorusGeometry(r, 0.09, 8, 44), color, x, y + 0.06, z, g).rotation.x = Math.PI / 2;
  return m;
}
const CALLS = [["ĐỎ", "#ff6f6f"], ["XANH", "#5aa9f0"], ["VÀNG", "#ffd04d"], ["TÍM", "#a97be8"]]; // màu được gọi trong game Đúng màu
/** Sàn N x N ô màu, mỗi ô rộng s; màu 4 là ô đã tắt đèn. */
const colorFloor = (N, s) => (g) => {
  const at = (i) => [((i % N) - (N - 1) / 2) * s, (((i / N) | 0) - (N - 1) / 2) * s], y = new Float32Array(N * N), M = new THREE.Matrix4();
  const tiles = batch(pad(s * 0.95, 2.2, 0.5, 0.16), "#ffffff", [...Array(N * N).keys()], (o, i) => { const [x, z] = at(i); o.position.set(x, 0, z); return "#ffffff"; }, g);
  tiles.frustumCulled = false;
  const call = mesh(pad(2.6, 2.6, 0.6, 0.25), "#ffffff", 0, 4.2, -13, g);
  let seen = "";
  return ([cells, target, drop, left, rise], dt, now) => {
    if (cells !== seen) { seen = cells; if (!drop) { y.fill(1.2); sfx("turn"); } [...cells].forEach((c, i) => tiles.setColorAt(i, _c.set(CALLS[c]?.[1] ?? "#8d86a8"))); tiles.instanceColor.needsUpdate = true; }
    call.material.color.set(CALLS[target]?.[1] ?? "#ffffff"); // sàn trí nhớ: lúc còn cho nhìn màu thì chưa gọi
    for (let i = 0; i < N * N; i++) {
      y[i] = drop && +cells[i] !== target ? y[i] - dt * 14 : Math.max(0, y[i] - dt * 5);
      const [x, z] = at(i);
      tiles.setMatrixAt(i, M.makeTranslation(x, y[i] + rise[i] * RISE_STEP, z));
    }
    tiles.instanceMatrix.needsUpdate = true;
    call.rotation.set(0.3, now * 1.2, 0);
    return target < 0 ? `Nhớ màu từng ô! ${left}s` : `Về ô ${CALLS[target][0]}!`;
  };
};
const ORDERS = { up: "LÊN", down: "XUỐNG", left: "TRÁI", right: "PHẢI", jump: "SPACE", stop: "ĐỪNG BẤM" };
Object.assign(ARENAS, {
  snowball(g) {
    square(g);
    const sync = pool(g, () => mesh(ball(0.36), "#ffffff", 0, 0, 0));
    return (x, dt, now) => sync(x, (m, [, px, py, pz]) => { m.position.set(px, py, pz); m.rotation.x = now * 9; });
  },
  colors: colorFloor(6, 3.6),
  recall: colorFloor(4, 5.2),
  walls(g) {
    floorSlab(g, 22, 15);
    const sync = pool(g, ([, , top, gaps, wide]) => {
      const m = new THREE.Group(), cuts = [...gaps].sort((a, b) => a - b).flatMap((c) => [c - wide, c + wide]);
      let from = -11;
      for (const [a, b] of [...Array(gaps.length + 1)].map((_, k) => [k ? cuts[2 * k - 1] : -11, k < gaps.length ? cuts[2 * k] : 11])) {
        from = Math.max(from, a);
        if (b - from > 0.3) fillBox(top < 1 ? "crate" : "brick", [(from + b) / 2, 0, (b - from) / 2, 0.45, 0, top], m, true);
      }
      return m;
    });
    return (x) => sync(x, (m, [, z]) => (m.position.z = z));
  },
  goals(g) {
    floorSlab(g, 23.6, 23.6);
    const e = 11.7, turns = [-Math.PI / 2, Math.PI / 2, Math.PI, 0];
    const doors = turns.map((turn, k) => {
      const side = new THREE.Group(), door = new THREE.Group(), u = 1.55;
      side.rotation.y = turn;
      g.add(side);
      side.add(door);
      const put = (xs, parent) => placeKit("hedge", xs.map((x) => [x, -0.1, e - 0.35 * u, [u, 2, u]]), parent, theme.land === 0);
      put([-11, -9.45, -7.9, -6.35, -4.85, 4.85, 6.35, 7.9, 9.45, 11], side);
      put([-3.3, -1.75, -0.2, 1.35, 2.9, 3.3], door);
      if (k < S.players.length) {
        for (const x of [-4, 4]) mesh(cyl(0.16, 0.16, 2.2, 12), COLORS[k], x, 1, e, side);
        mesh(cyl(0.16, 0.16, 8.2, 12), COLORS[k], 0, 2.1, e, side).rotation.z = Math.PI / 2;
        const net = mesh(box(8, 0.05, 1.9), mat(COLORS[k], { transparent: true, opacity: 0.55 }), 0, 0, e - 1, side);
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
    S.players.forEach((_, i) => { const [x, z] = [[9, 9], [9, -9], [-9, 9], [-9, -9]][i]; zoneMark(g, x, z, 1.9, COLORS[i]); placeKit("flag", [[x + Math.sign(x) * 1.2, 0, z - 1.2, 2.6]], g); });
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
    for (const x of [-7, 0, 7]) for (const z of [-7, 0, 7]) { const y = groundAt(x, z); mesh(cyl(1.05, 1.05, 0.05, 28), "#5a3a2c", x, y + 0.01, z, g).castShadow = false; mesh(new THREE.TorusGeometry(1.1, 0.24, 8, 26), "#c98a5c", x, y + 0.02, z, g).rotation.x = Math.PI / 2; }
    const sync = pool(g, ([, x, z, kind]) => {
      const m = new THREE.Group();
      if (kind === "bad") placeKit("bomb", [[0, 0, 0, 3]], m); else m.add(buildAnimal(ANIMALS.findIndex(([id]) => id === (kind === "gold" ? "lion" : "beaver"))));
      if (kind === "gold") mesh(new THREE.TorusGeometry(1.1, 0.08, 8, 28), mat("#ffd04d", { emissive: "#ffb000", emissiveIntensity: 0.6 }), 0, 0.1, 0, m).rotation.x = Math.PI / 2;
      m.position.set(x, -2, z);
      return m;
    });
    return (x, dt, now) => sync(x, (m, [id, mx, mz, , left, all]) => { m.position.y = groundAt(mx, mz) - 1.9 + 1.8 * Math.min(1, (all - left) * 6, left * 6); m.rotation.y = Math.sin(now * 5 + id) * 0.3; });
  },
  chicks(g) {
    square(g);
    const h = S.mini.half, p = 4.8, pens = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    S.players.forEach((_, i) => {
      const [sx, sz] = pens[i], x = sx * (h - p / 2 + 0.4), z = sz * (h - p / 2 + 0.4);
      mesh(box(p + 0.6, 0.05, p + 0.6), mat(COLORS[i], { transparent: true, opacity: 0.5 }), x, 0.02, z, g).castShadow = false;
      placeKit("flag", [[sx * h, 0, sz * h, 3]], g);
      placeKit("fence-straight", [[sx * (h - p) , 0, z + sz * 1.2 - 0.42 * 1.6, [1.6, 1.5, 1.6], 0]].concat([[x + sx * 1.2, 0, sz * (h - p) - 0.42 * 1.6, [1.6, 1.5, 1.6], 0]]), g);
    });
    const chick = ANIMALS.findIndex(([id]) => id === "chick");
    const flock = row(g, () => { const m = buildAnimal(chick); m.scale.setScalar(0.45); return m; });
    return (x, dt) => flock(x.length).forEach((m, i) => {
      const [px, pz, vx, vz] = x[i], moving = Math.hypot(vx, vz) > 0.2;
      m.position.lerp(_o.position.set(px, groundAt(px, pz), pz), Math.min(1, dt * 18));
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
    return ([cmd, marks, worth]) => {
      if (cmd !== shown) { shown = cmd; screen.material.map = faces[cmd] ?? null; screen.material.color.copy(cmd ? _c.set(worth > 1 && cmd !== "stop" ? "#ffe680" : "#ffffff") : blank); screen.material.needsUpdate = true; if (cmd) sfx("beep"); }
      lamps.forEach((l, i) => { const p = avatars[i]?.group.position; l.visible = !!marks[i] && !!p; if (p) l.position.set(p.x + 0.9, p.y + 2, p.z); l.material.color.set(marks[i] > 0 ? "#34d058" : "#ff3b30"); });
      return cmd ? `${ORDERS[cmd]}!${worth > 1 && cmd !== "stop" ? " LƯỢT VÀNG" : ""}` : "Chuẩn bị…";
    };
  },
});
const propAt = (key, size, x, y, z, parent) => { const m = mesh(propGeometry(key), propMat(), x, y, z, parent); m.scale.setScalar(size); return m; };
Object.assign(ARENAS, {
  chop(g) {
    square(g);
    const n = S.players.length, W = 1.9; // nửa bề ngang thanh canh nhịp
    const bays = S.players.map((_, i) => {
      const bay = new THREE.Group();
      bay.position.set((i - (n - 1) / 2) * 4.6, 0, 1);
      g.add(bay);
      mesh(cyl(0.6, 0.72, 0.5, 20), "#a8754a", 0, 0.25, 1.9, bay);
      const log = propAt("log", 0.95, 0, 0.5, 1.9, bay), halves = [-1, 1].map((s) => { const h = propAt("log", 0.95, 0, 0.5, 1.9, bay); h.scale.x = 0.45; h.visible = false; h.userData.s = s; return h; });
      const bar = new THREE.Group();
      bar.position.set(0, 0.35, 4.1);
      bar.rotation.x = -0.75;
      bay.add(bar);
      mesh(box(2 * W + 0.5, 0.8, 0.12), COLORS[i], 0, 0, 0, bar);
      mesh(box(2 * W + 0.2, 0.52, 0.06), "#fff6e6", 0, 0, 0.08, bar);
      const zone = new THREE.Group(); // rộng đúng bằng WIDE và MID của máy chủ
      mesh(box(2 * W * 0.26, 0.52, 0.05), "#7ddc8a", 0, 0, 0.1, zone);
      mesh(box(2 * W * 0.09, 0.52, 0.06), "#ffb300", 0, 0, 0.11, zone);
      bar.add(zone);
      return { bay, log, halves, zone, pin: mesh(box(0.1, 0.95, 0.12), "#4a3a31", 0, 0, 0.2, bar), cuts: 0, t: 9, gain: 0 };
    });
    return ([needle, spots, cuts], dt) => {
      bays.forEach((b, i) => {
        b.bay.visible = !!snap.b[i][3];
        b.pin.position.x = needle * W;
        b.zone.position.x = spots[i] * W;
        if (cuts[i][0] !== b.cuts) {
          Object.assign(b, { cuts: cuts[i][0], gain: cuts[i][1], t: 0 });
          if (b.cuts) {
            if (i === S.you) sfx(b.gain ? "chop" : "bonk");
            if (b.gain !== 1) shout(avatars[i].group, b.gain ? "Chuẩn!" : "Trật!", !!b.gain);
          }
        }
        b.t += dt;
        const fly = b.t < 0.45 && b.gain > 0;
        b.log.visible = !fly;
        b.log.rotation.z = b.t < 0.5 && !b.gain ? Math.sin(b.t * 40) * 0.4 : 0;
        b.halves.forEach((h) => { h.visible = fly; h.position.set(h.userData.s * (0.2 + b.t * 3), 0.5 + Math.sin((b.t / 0.45) * Math.PI) * 0.7, 1.9); h.rotation.z = -h.userData.s * b.t * 5; });
      });
      return "Canh kim vào vạch rồi bấm Space";
    };
  },
  shells(g) {
    square(g);
    const cups = Array.from({ length: 5 }, () => {
      const c = new THREE.Group();
      mesh(cyl(0.85, 1.15, 2, 28), "#ff7a6b", 0, 1, 0, c);
      mesh(cyl(1.19, 1.19, 0.28, 28), "#fff6e6", 0, 0.14, 0, c);
      mesh(cyl(0.98, 1.04, 0.4, 28), "#ffd04d", 0, 1.15, 0, c);
      g.add(c);
      return c;
    });
    const gift = propAt("gift", 1.25, 0, 0, 0, g), pads = row(g, () => { const m = mesh(cyl(1.5, 1.5, 0.05, 36), mat("#ffffff", { transparent: true, opacity: 0.6 })); m.castShadow = false; return m; });
    let was = "", up = 0;
    return ([state, spots, seen], dt) => {
      if (state !== was) { was = state; if (state === "mix") sfx("swap"); if (state === "pick") sfx("turn"); }
      const lift = state === "show" || state === "open";
      up += (lift - up) * Math.min(1, dt * 9);
      spots.forEach(([x, z], k) => { cups[k].position.set(x, up * 2, z); cups[k].rotation.x = -up * 0.35; });
      gift.visible = seen >= 0;
      if (seen >= 0) gift.position.set(spots[seen][0], 0.02, spots[seen][1]);
      pads(state === "pick" || state === "open" ? 5 : 0).forEach((m, k) => { m.position.set(spots[k][0], 0.03, spots[k][1] + 2.6); m.material.color.set(state === "open" ? (k === seen ? "#7ddc8a" : "#ff8a7a") : "#ffffff"); });
      return { show: "Nhớ quà nằm dưới ly nào!", mix: "Nhìn cho kỹ…", pick: "Đứng trước ly có quà!", open: "Mở ly!" }[state];
    };
  },
  dizzy(g) {
    const slab = (w, d, x, z) => { const m = floorSlab(g, w, d); m.position.x = x; m.position.z = z; };
    slab(22, 4, 0, 9); slab(22, 3.4, 0, 0); slab(22, 4, 0, -9);
    for (const [x, z] of [[-5, 4.35], [5, 4.35], [-8.5, -4.35], [0, -4.35], [8.5, -4.35]]) fillBox("platform", [x, z, 1.5, 2.75, -0.4, 0], g);
    for (const x of [-7, 7]) propAt("hut", 3, x, 0, -10.4, g);
    placeKit("flag", [[-3.2, 0, -8.4, 2.6], [3.2, 0, -8.4, 2.6]], g);
    mesh(box(21.6, 0.03, 0.3), "#ffffff", 0, 0.02, -8.2, g).castShadow = false;
    const stars = S.players.map(() => batch(ball(0.13), mat("#ffe14d", { emissive: "#ffb300" }), [0, 1, 2], (o, k) => { o.position.set(Math.cos(k * 2.09) * 0.75, 0, Math.sin(k * 2.09) * 0.75); }, g));
    return (x, dt, now) => {
      stars.forEach((s, i) => { const p = avatars[i]?.group.position; s.visible = !!snap.b[i][3]; if (p) s.position.set(p.x, p.y + 1.95, p.z); s.rotation.y = now * 4; });
      const tilt = x[S.you] ?? 0;
      return Math.abs(tilt) < 0.25 ? "Đang tỉnh, chạy mau!" : `Chóng mặt, bị lệch sang ${tilt > 0 ? "phải" : "trái"}`;
    };
  },
  snowroll(g) {
    square(g);
    const skin = canvasTexture(256, 256, (c) => { c.fillStyle = "#f6faff"; c.fillRect(0, 0, 256, 256); for (let k = 0; k < 40; k++) { c.fillStyle = k % 3 ? "#d7e5f6" : "#b9a08a"; c.beginPath(); c.arc(Math.random() * 256, Math.random() * 256, k % 3 ? 12 : 4, 0, 7); c.fill(); } });
    const balls = S.players.map((_, i) => { const m = mesh(ball(1), mat("#ffffff", { map: skin }), 0, 0, 0, g), rim = mesh(new THREE.TorusGeometry(1, 0.06, 8, 36), COLORS[i], 0, 0, 0, g); rim.rotation.x = Math.PI / 2; return { m, rim }; });
    return (x, dt) => balls.forEach(({ m, rim }, i) => {
      m.visible = rim.visible = !!snap.b[i][3];
      const [px, pz, r] = x[i], y = groundAt(px, pz), ox = m.position.x, oz = m.position.z;
      m.position.lerp(_o.position.set(px, y + r, pz), Math.min(1, dt * 20));
      m.scale.setScalar(r);
      m.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), (m.position.z - oz) / r);
      m.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), (ox - m.position.x) / r);
      rim.position.set(m.position.x, y + 0.08, m.position.z);
      rim.scale.set(r, r, 1);
    });
  },
  gifts(g) {
    square(g);
    const homes = [[9, 9], [9, -9], [-9, 9], [-9, -9]].slice(0, S.players.length), piles = homes.map(() => row(g, () => propAt("gift", 0.85, 0, 0, 0)));
    homes.forEach(([x, z], i) => zoneMark(g, x, z, 2, COLORS[i]));
    const held = S.players.map(() => propAt("gift", 0.95, 0, 0, 0, g)), loose = pool(g, () => propAt("gift", 1, 0, 0, 0));
    return ([stash, hands, items], dt, now) => {
      homes.forEach(([x, z], i) => piles[i](Math.min(12, stash[i])).forEach((m, k) => { m.position.set(x + ((k & 1) - 0.5) * 1.05, groundAt(x, z) + 0.05 + ((k / 4) | 0) * 0.75, z + (((k >> 1) & 1) - 0.5) * 1.05); m.rotation.y = k * 0.4; }));
      held.forEach((m, i) => { const p = avatars[i]?.group.position; m.visible = !!hands[i] && !!p; if (p) m.position.set(p.x, p.y + 1.75 + Math.sin(now * 8) * 0.05, p.z); });
      loose(items, (m, [id, x, z]) => { m.position.set(x, groundAt(x, z) + 0.08 + Math.abs(Math.sin(now * 3 + id)) * 0.2, z); m.rotation.y = now + id; });
      return hands[S.you] ? "Mang quà về góc của bạn!" : "Nhặt quà, hoặc đi trộm nhà khác";
    };
  },
  lava(g) {
    square(g);
    const skin = canvasTexture(512, 512, (c) => {
      c.fillStyle = "#ff7a1f"; c.fillRect(0, 0, 512, 512);
      for (let k = 0; k < 70; k++) { c.fillStyle = ["#ffb02e", "#ff5a14", "#ffd24a"][k % 3]; c.beginPath(); c.ellipse(Math.random() * 512, Math.random() * 512, 14 + Math.random() * 40, 8 + Math.random() * 18, Math.random() * 3, 0, 7); c.fill(); }
    });
    skin.wrapS = skin.wrapT = THREE.RepeatWrapping;
    const pool = mesh(new THREE.PlaneGeometry(2 * S.mini.half + 1.6, 2 * S.mini.half + 1.6), new THREE.MeshBasicMaterial({ map: skin, transparent: true, opacity: 0 }), 0, 0.05, 0, g);
    pool.rotation.x = -Math.PI / 2;
    pool.castShadow = pool.receiveShadow = false;
    let was = "";
    return ([state, left], dt, now) => {
      if (state !== was) { was = state; if (state === "warn") sfx("red"); if (state === "lava") sfx("boom"); }
      const high = state === "lava" ? 0.5 : 0.05, glow = state === "lava" ? 0.95 : state === "warn" ? 0.3 + Math.abs(Math.sin(now * (left < 0.8 ? 16 : 8))) * 0.4 : 0;
      pool.position.y += (high - pool.position.y) * Math.min(1, dt * 9);
      pool.material.opacity += (glow - pool.material.opacity) * Math.min(1, dt * 14);
      pool.visible = pool.material.opacity > 0.02;
      skin.offset.set(now * 0.03, Math.sin(now * 0.7) * 0.04);
      return { safe: "An toàn, chuẩn bị tinh thần…", warn: "LEO LÊN CAO MAU!", lava: "SÀN LÀ DUNG NHAM!" }[state];
    };
  },
  draw(g) {
    square(g);
    const WORDS = ["BẮN!", "BÁNH MÌ!", "BẮP RANG!", "BẠN ƠI!", "BẮT TAY!", "BÁN VÉ SỐ!"].map(tr); // chữ đầu là lệnh thật
    const faces = WORDS.map((w, k) => canvasTexture(640, 320, (c) => { c.fillStyle = "#fff6e6"; c.fillRect(0, 0, 640, 320); c.font = "800 130px 'Baloo 2', sans-serif"; c.fillStyle = "#d8433b"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(w, 320, 172, 590); }));
    mesh(box(10.8, 5.8, 0.4), "#c9744c", 0, 3.5, -5.6, g);
    for (const x of [-4.4, 4.4]) mesh(cyl(0.22, 0.26, 4, 10), "#a85c3a", x, 1.2, -5.9, g);
    const board = mesh(new THREE.PlaneGeometry(10, 5), mat("#fff6e6"), 0, 3.5, -5.38, g);
    g.addEventListener("removed", () => faces.forEach((t) => t.dispose()));
    for (const [i] of S.players.entries()) { const x = (i - (S.players.length - 1) / 2) * 3.8; mesh(cyl(0.95, 1.05, 0.16, 26), COLORS[i], x, 0.08, 3, g); }
    let shown = null, was = [];
    return ([word, marks]) => {
      if (word !== shown) { shown = word; board.material.map = faces[word] ?? null; board.material.needsUpdate = true; if (word === 0) sfx("go"); else if (word > 0) sfx("beep"); }
      marks.forEach((m, i) => {
        if (m && m !== was[i] && avatars[i]) { shout(avatars[i].group, m < 0 ? "Cướp cò!" : m === 1 ? "Nhanh nhất!" : `Thứ ${m}`, m > 0); sfx(m < 0 ? "bonk" : "chop"); }
      });
      was = marks;
      return word === 0 ? "BẮN!" : word > 0 ? "Coi chừng chữ giả…" : "Chờ lệnh…";
    };
  },
  glass(g) {
    const ROWS = 5, LANES = 3, GAP = 2.6, LANE = 4; // khớp lớp Glass của máy chủ
    for (const z of [8.75, -8.75]) { const m = floorSlab(g, 16, 4.5); m.position.z = z; }
    placeKit("flag", [[-7, 0, -8.4, 2.6], [6.4, 0, -8.4, 2.6]], g);
    mesh(box(15.6, 0.03, 0.3), "#ffffff", 0, 0.02, -8, g).castShadow = false;
    const panes = Array.from({ length: ROWS * LANES }, (_, k) => { const m = mesh(box(3.3, 0.22, 2.3), mat("#bfeaff", { transparent: true, opacity: 0.62, roughness: 0.08, metalness: 0.2, emissive: "#6fd0ff", emissiveIntensity: 0.25 }), ((k % LANES) - 1) * LANE, -0.11, (2 - ((k / LANES) | 0)) * GAP, g); return m; });
    for (const x of [-6, -2, 2, 6]) mesh(cyl(0.09, 0.09, ROWS * GAP, 8), "#5a4a9c", x, -0.3, 0, g).rotation.x = Math.PI / 2;
    const shards = panes.map(() => 9);
    let was = "0".repeat(panes.length), lap = 0;
    return ([holes, change], dt) => {
      if (change !== lap) { lap = change; sfx("swap"); }
      panes.forEach((m, k) => {
        if (holes[k] === "2" && was[k] === "0") { shards[k] = 0; sfx("clink"); }
        shards[k] += dt;
        const gone = holes[k] === "2", t = shards[k];
        m.visible = !gone || t < 0.7;
        m.position.y = gone ? -0.11 - t * t * 12 : -0.11;
        m.rotation.set(gone ? t * 2.4 : 0, 0, gone ? t * 1.6 : 0);
      });
      was = holes;
      return "Nhớ ô thật, nhảy chéo được";
    };
  },
  tug(g) {
    square(g);
    const n = S.players.length, LINE = 4.2, SEAT = 7.5, dirs = S.players.map((_, k) => [Math.sin((2 * Math.PI * k) / n + Math.PI / 4), Math.cos((2 * Math.PI * k) / n + Math.PI / 4)]); // khớp lớp Tug
    const knot = mesh(new THREE.SphereGeometry(0.55, 18, 12), "#c9744c", 0, 1, 0, g);
    const ropes = dirs.map(() => { const m = mesh(cyl(0.09, 0.09, 1, 8), "#e9d3a6", 0, 1, 0, g); m.castShadow = false; return m; });
    dirs.forEach(([dx, dz], i) => { // vạch thắng trước mặt mỗi người
      const m = mesh(box(3.2, 0.03, 0.22), COLORS[i], dx * LINE, 0.03, dz * LINE, g);
      m.rotation.y = Math.atan2(dx, dz);
      m.castShadow = false;
    });
    const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
    return ([kx, kz], dt, now) => {
      knot.position.set(kx, 1 + Math.sin(now * 9) * 0.05, kz);
      ropes.forEach((m, i) => {
        const [dx, dz] = dirs[i], hx = dx * (SEAT - 0.6), hz = dz * (SEAT - 0.6);
        dir.set(hx - kx, 0, hz - kz);
        const len = dir.length();
        m.position.set((hx + kx) / 2, 1, (hz + kz) / 2);
        m.scale.set(1, len, 1);
        m.quaternion.setFromUnitVectors(up, dir.normalize());
        m.visible = !!snap.b[i]?.[3];
      });
      return "Bấm Space thật nhanh để kéo!";
    };
  },
  lights(g) {
    square(g);
    const dark = mesh(new THREE.PlaneGeometry(2 * S.mini.half + 1.6, 2 * S.mini.half + 1.6), new THREE.MeshBasicMaterial({ color: "#0b1024", transparent: true, opacity: 0.55, depthWrite: false }), 0, 0.06, 0, g);
    dark.rotation.x = -Math.PI / 2;
    dark.castShadow = dark.receiveShadow = false;
    const pool = [], warn = [];
    const beam = () => {
      const grp = new THREE.Group();
      const disc = mesh(new THREE.CircleGeometry(1, 36), new THREE.MeshBasicMaterial({ color: "#fff3a8", transparent: true, opacity: 0.75, depthWrite: false }), 0, 0.09, 0, grp);
      disc.rotation.x = -Math.PI / 2;
      const cone = mesh(new THREE.ConeGeometry(1, 9, 28, 1, true), new THREE.MeshBasicMaterial({ color: "#fff6c8", transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), 0, 4.5, 0, grp);
      cone.rotation.x = Math.PI;
      for (const m of [disc, cone]) m.castShadow = m.receiveShadow = false;
      g.add(grp);
      return grp;
    };
    let lives = [];
    return (x, dt, now) => {
      const seen = x.at(-1), beams = x.slice(0, -1);
      while (pool.length < beams.length) pool.push(beam());
      pool.forEach((grp, k) => {
        const b = beams[k];
        grp.visible = !!b;
        if (!b) return;
        grp.position.set(b[0], 0, b[1]);
        grp.children[0].scale.setScalar(b[2]);
        grp.children[1].scale.set(b[2], 1, b[2]);
      });
      snap.b.forEach((q, i) => {
        if (lives[i] != null && q[4] < lives[i] && avatars[i]) { shout(avatars[i].group, "BỊ BẮT!", false); sfx("bonk"); }
        lives[i] = q[4];
        if (i === S.you && seen[i] > 0.5 && !warn[i]) sfx("red");
        warn[i] = seen[i] > 0.5;
      });
      return seen[S.you] > 0.5 ? "RA KHỎI VÙNG SÁNG!" : "Né đèn pha, ở trong bóng tối";
    };
  },
  spicy(g) {
    square(g);
    const n = S.players.length, W = 1.7;
    const bays = S.players.map((_, i) => {
      const bay = new THREE.Group();
      bay.position.set((i - (n - 1) / 2) * 4.6, 0, 1);
      g.add(bay);
      mesh(box(2.6, 0.7, 1.5), "#b27c50", 0, 0.35, 2, bay);
      mesh(cyl(0.85, 0.5, 0.55, 28), "#ffffff", 0, 0.98, 2, bay);
      mesh(cyl(0.76, 0.76, 0.05, 28), "#e8432a", 0, 1.24, 2, bay);
      for (let k = 0; k < 5; k++) { const t = mesh(new THREE.TorusGeometry(0.2 + k * 0.08, 0.045, 6, 22), "#ffd873", (k % 2 ? 0.1 : -0.1), 1.28, 2, bay); t.rotation.x = Math.PI / 2; }
      for (const x of [-0.3, 0.35]) mesh(new THREE.ConeGeometry(0.08, 0.4, 8), "#d81f1f", x, 1.34, 1.8, bay).rotation.z = 1.3;
      const bar = new THREE.Group();
      bar.position.set(0, 0.4, 4);
      bar.rotation.x = -0.75;
      bay.add(bar);
      mesh(box(2 * W + 0.4, 0.8, 0.12), COLORS[i], 0, 0, 0, bar);
      mesh(box(2 * W, 0.5, 0.06), "#fff6e6", 0, 0, 0.08, bar);
      mesh(box(2 * W * 0.38, 0.5, 0.05), "#ffb3a6", W * 0.62, 0, 0.1, bar); // vùng đỏ, khớp Spicy.RED
      const fill = mesh(box(1, 0.36, 0.06), mat("#ffa62b"), 0, 0, 0.15, bar);
      const fire = mesh(new THREE.ConeGeometry(0.6, 2, 14), mat("#ff8a1f", { emissive: "#ff4a00", emissiveIntensity: 0.8, transparent: true, opacity: 0.9 }), 0, 1.3, 1.2, bay);
      fire.rotation.x = -Math.PI / 2.4;
      return { bay, fill, fire, eaten: 0, bite: 9 };
    });
    let stunned = [];
    return (hot, dt, now) => {
      bays.forEach((b, i) => {
        const q = snap.b[i], len = Math.max(0.01, Math.min(1, hot[i])) * 2 * W;
        b.bay.visible = !!q[3];
        b.fill.scale.x = len;
        b.fill.position.x = -W + len / 2;
        b.fill.material.color.set(hot[i] >= 0.62 ? "#e8261a" : "#ffa62b");
        if (q[4] > b.eaten && i === S.you) sfx("pump");
        b.eaten = q[4];
        b.fire.visible = !!q[5];
        b.fire.scale.setScalar(0.85 + Math.sin(now * 30 + i) * 0.15);
        if (q[5] && !stunned[i]) { shout(avatars[i].group, "CAY QUÁ!!!", false); sfx("fire"); }
        stunned[i] = !!q[5];
      });
      const me = hot[S.you] ?? 0;
      return me >= 0.85 ? "SẮP PHUN LỬA!" : me >= 0.62 ? "Vùng đỏ: 2 điểm mỗi miếng" : "Húp nhanh lên!";
    };
  },
  toilet(g) {
    square(g);
    const seats = row(g, () => { const m = new THREE.Group(); propAt("toilet", 1.7, 0, 0, 0, m); m.userData.ring = mesh(new THREE.TorusGeometry(1.25, 0.09, 8, 36), "#ffffff", 0, 0.06, 0.1, m); m.userData.ring.rotation.x = Math.PI / 2; return m; });
    let was = "", drop = 0, lives = null;
    return ([state, list], dt, now) => {
      if (state !== was) { was = state; if (state === "rush") { sfx("red"); drop = 7; } if (state === "flush") sfx("flush"); }
      const left = snap.b.map((b) => b[4]);
      if (lives) left.forEach((n, i) => { if (n < lives[i]) { sfx("fart"); shout(avatars[i].group, "Không kịp rồi!", false); } });
      lives = left;
      drop = Math.max(0, drop - dt * 26); // toilet rơi từ trên trời xuống
      seats(list.length).forEach((m, k) => {
        if (!list[k]) return;
        const [x, z, who] = list[k];
        m.position.set(x, drop, z - 0.25);
        m.userData.ring.material.color.set(who >= 0 ? COLORS[who] : (now * 4) % 2 < 1 ? "#ffffff" : "#ffd04d");
      });
      return { walk: "Ôm bụng đợi chuông…", rush: "CHẠY! Thiếu một cái toilet!", flush: "Xả nước…" }[state];
    };
  },
});
function square(g) {
  const half = S.mini.half, e = half + 0.9, n = 12, len = (2 * e + 0.4) / n;
  floorBox(g, 2 * half + 1.4, 0.6, -0.32);
  if (S.mini.hills) buildHills(g);
  const size = len, off = kitOff[theme.wall] * size, spots = [];
  for (let k = 0; k < n; k++) for (let q = 0; q < 4; q++) { // hàng rào bốn phía
    const at = (k + 0.5) * len - e - 0.2, out = e - off, turn = (q * Math.PI) / 2, c = Math.cos(turn), s = Math.sin(turn);
    spots.push([at * c + out * s, -0.1, out * c - at * s, [size, 1.9, size], turn]);
  }
  placeKit(theme.wall, spots, g, theme.wall === "hedge" && theme.land === 0 && !theme.old);
}
const kitOff = { hedge: 0.35, "fence-straight": 0.42 }; // món gốc nằm lệch tâm về phía trước
/* ---- trò riêng của bàn Trung Cổ, luật ở castlegames.py ---- */
const flatDisc = (g, geo, color, opacity, y = 0.05) => { const m = mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }), 0, y, 0, g); m.rotation.x = -Math.PI / 2; m.castShadow = false; return m; };
Object.assign(ARENAS, {
  dragon(g) {
    square(g);
    const R = 5.6, zone = zoneMark(g, 0, 0, R, "#e0b03a"), beast = new THREE.Group(), told = [];
    for (let k = 0; k < 7; k++) propAt("hoard", 1.5, Math.cos(k * 0.9) * 1.9, 0.05, Math.sin(k * 0.9) * 1.9, g).rotation.y = k;
    g.add(beast);
    let mixer = null, state = "";
    if (castReady) {
      const body = castBody("dragon");
      body.scale.multiplyScalar(0.014);
      beast.add(body);
      mixer = new THREE.AnimationMixer(body);
      mixer.clipAction(moves.find((c) => c.name === "fly")).play();
    } else propAt("hoard", 3, 0, 0, 0, beast);
    const fire = mesh(ball(1), new THREE.MeshBasicMaterial({ color: "#ff6a1f", transparent: true, opacity: 0.6, depthWrite: false }), 0, 0.2, 0, g);
    fire.castShadow = false;
    const bags = S.players.map(() => propAt("bag", 0.5, 0, 0, 0, g));
    return ([now_, purse, says], dt, now) => {
      if (now_ !== state && state) sfx(now_ === "stir" ? "red" : now_ === "fire" ? "fire" : "go");
      state = now_;
      const calm = state === "sleep";
      mixer?.update(dt * (calm ? 0.12 : state === "stir" ? 1.2 : 2)); // ngủ thì cánh chỉ phập phồng
      beast.position.y = THREE.MathUtils.lerp(beast.position.y, calm ? 0.7 : 2, Math.min(1, dt * 6));
      beast.rotation.y = calm ? beast.rotation.y : beast.rotation.y + dt * (state === "fire" ? 7 : 0);
      zone.material.color.set(calm ? "#e0b03a" : state === "stir" && now * 8 % 2 < 1 ? "#ffe14d" : "#e5341f");
      fire.visible = state === "fire";
      fire.scale.set(R, 1.6 + Math.sin(now * 40) * 0.3, R);
      bags.forEach((m, i) => { const p = avatars[i]?.group.position; m.visible = purse[i] > 0 && !!p; if (p) { m.position.set(p.x, p.y + 2.6, p.z); m.scale.setScalar(0.45 + Math.min(1, purse[i] / 25) * 0.75); } });
      says.forEach(([n, gold], i) => {
        if (told[i] != null && n > told[i] && avatars[i]) { shout(avatars[i].group, gold > 0 ? `+${gold} vàng` : `Cháy ${-gold} vàng!`, gold > 0); if (gold < 0) sfx("bonk"); }
        told[i] = n;
      });
      return state === "stir" ? "Rồng mở mắt, chạy ra!" : purse[S.you] ? `Đang ôm ${purse[S.you]} vàng, ra khỏi vòng mới tính` : "Vào vòng vàng để nhặt";
    };
  },
  maze(g) {
    square(g);
    const N = 7, s = 3.2, at = (k) => (k - (N - 1) / 2) * s, H = 1.25; // vẽ thấp hơn thật để nhìn thấy người trong mê cung
    const rose = propAt("roseGold", 1.7, 0, 0, 0, g), glow = flatDisc(g, new THREE.CircleGeometry(1.1, 28), "#ffd04d", 0.45);
    let built = "", got = 0;
    return ([open, x, z, count], dt, now) => {
      if (open !== built) {
        const walls = [];
        [...open].forEach((d, c) => {
          const cx = at(c % N), cz = at((c / N) | 0);
          if (c % N < N - 1 && !(d & 1)) walls.push([cx + s / 2, cz, 0.4, s + 0.4]);
          if (((c / N) | 0) < N - 1 && !(d & 2)) walls.push([cx, cz + s / 2, s + 0.4, 0.4]);
        });
        batch(box(1, 1, 1), "#ffffff", walls, (o, [a, b, w, d]) => { o.position.set(a, H / 2, b); o.scale.set(w, H, d); return "#3f6b3c"; }, g);
        batch(box(1, 1, 1), "#ffffff", walls, (o, [a, b, w, d]) => { o.position.set(a, H + 0.04, b); o.scale.set(w + 0.1, 0.16, d + 0.1); return "#5f9150"; }, g);
        built = open;
      }
      if (count > got) { sfx("pop"); got = count; }
      rose.position.set(x, 0.1 + Math.abs(Math.sin(now * 3)) * 0.3, z);
      rose.rotation.y = now;
      glow.position.set(x, 0.05, z);
      return "Chạy tới bông hồng vàng!";
    };
  },
  tarts(g) {
    square(g);
    const SIGHT = 5.4, CONE = 0.5; // khớp lớp Tarts
    const guards = row(g, () => {
      const m = new THREE.Group(), body = castReady ? buildHero("lich") : propAt("sheriff", 1.6, 0, 0, 0);
      m.userData.body = body;
      m.userData.cone = flatDisc(m, new THREE.CircleGeometry(SIGHT, 24, -CONE, 2 * CONE), "#ffdf4d", 0.45, 0.06);
      m.userData.tip = new THREE.Group();
      m.add(m.userData.tip);
      m.userData.tip.add(m.userData.cone, body);
      body.rotation.y = Math.PI / 2; // hình gốc nhìn về +z, góc của máy chủ tính từ +x
      return m;
    });
    const tarts = pool(g, (t) => propAt(t[3] ? "tartGold" : "tart", t[3] ? 1.15 : 0.95, 0, 0, 0)), was = [];
    return ([list, watch, caught], dt, now) => {
      tarts(list, (m, [id, x, z]) => { m.position.set(x, 0.1 + Math.abs(Math.sin(now * 2.5 + id)) * 0.18, z); m.rotation.y = now + id; });
      guards(watch.length).forEach((m, k) => {
        const [x, z, a] = watch[k], moving = Math.hypot(m.position.x - x, m.position.z - z) > 0.03;
        m.position.lerp(new THREE.Vector3(x, 0, z), Math.min(1, dt * 14));
        m.userData.tip.rotation.y = -a;
        m.userData.body.userData.act?.(moving ? "Walking_A" : "idle", dt);
      });
      caught.forEach((n, i) => { if (was[i] != null && n > was[i] && avatars[i]) { shout(avatars[i].group, "Chém đầu nó!", false); if (i === S.you) sfx("bonk"); } was[i] = n; });
      return "Nhặt bánh, tránh vệt đèn!";
    };
  },
  volley(g) {
    square(g);
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], half = S.mini.half, piles = pool(g, ([, x, z]) => {
      const m = new THREE.Group();
      fillBox("crate", [0, 0, 1.1, 1.1, 0, 2.2], m, true);
      m.position.set(x, 0, z);
      return m;
    }, (m) => boom(m.position.x, m.position.z, 1.4));
    const signs = Array.from({ length: 5 }, (_, k) => { // năm mũi tên đỏ ở mép sân phía tên bay tới
      const m = new THREE.Group();
      mesh(box(0.55, 0.06, 1.6), mat("#e5341f", { emissive: "#e5341f", emissiveIntensity: 0.5 }), 0, 0.1, 0, m);
      mesh(new THREE.ConeGeometry(0.75, 1.1, 3), mat("#e5341f", { emissive: "#e5341f", emissiveIntensity: 0.5 }), 0, 0.1, 1.2, m).rotation.set(Math.PI / 2, 0, 0);
      m.userData.k = k - 2;
      g.add(m);
      return m;
    });
    const seeds = Array.from({ length: 110 }, () => [Math.random() * 2 - 1, Math.random(), Math.random()]);
    const rain = batch(propGeometry("dart", true), propMat(), seeds, () => {}, g);
    rain.frustumCulled = false;
    let state = "", fell = 0;
    return ([now_, dir, spots_], dt, now) => {
      if (now_ !== state) { if (now_ === "aim") sfx("red"); if (now_ === "rain") { sfx("boost"); fell = 0; } state = now_; }
      piles(spots_.map(([x, z]) => [`${x}:${z}`, x, z]), () => {});
      const [dx, dz] = DIRS[dir], turn = Math.atan2(dx, dz);
      signs.forEach((m) => { m.visible = state === "aim"; const side = m.userData.k * half * 0.4, back = -half + 1 + (now * 5 % 2.4); m.position.set(dx * back + dz * side, 0, dz * back + dx * side); m.rotation.y = turn; });
      rain.visible = state === "rain";
      if (rain.visible) {
        fell += dt;
        seeds.forEach(([side, late, high], i) => {
          const far = -half - 5 + (fell - late * 0.25) * 48;
          _o.position.set(dx * far + dz * side * half, 0.5 + high * 1.5, dz * far + dx * side * half);
          _o.rotation.set(0, turn + Math.PI, 0);
          _o.scale.setScalar(1.5);
          _o.updateMatrix();
          rain.setMatrixAt(i, _o.matrix);
        });
        rain.instanceMatrix.needsUpdate = true;
      }
      return state === "aim" ? "Núp sau ụ gỗ, phía khuất tên!" : "";
    };
  },
  plague(g) {
    square(g);
    const clouds = S.players.map(() => { const m = new THREE.Group(); for (let k = 0; k < 6; k++) mesh(ball(0.22), mat("#7fb53a", { transparent: true, opacity: 0.75, emissive: "#4d7a1a", emissiveIntensity: 0.5 }), Math.cos(k * 1.05) * 0.75, (k % 3) * 0.35, Math.sin(k * 1.05) * 0.75, m); flatDisc(m, new THREE.CircleGeometry(1.1, 24), "#7fb53a", 0.55, -0.45); g.add(m); return m; });
    for (const [x, z] of [[-9.6, -9.6], [9.6, -9.6]]) propAt("tomb", 1.6, x, 0, z, g);
    let was = [];
    return ([state, sick, left], dt, now) => {
      clouds.forEach((m, i) => { const p = avatars[i]?.group.position; m.visible = !!sick[i] && !!p; if (p) m.position.set(p.x, p.y + 0.5, p.z); m.rotation.y = now * 2.5; });
      sick.forEach((s, i) => { if (s && !was[i] && avatars[i]) { shout(avatars[i].group, "Nhiễm bệnh!", false); sfx("splat"); } });
      was = sick;
      return state === "rest" ? "Thầy thuốc vừa ghé, sắp có người bệnh mới" : sick[S.you] ? `Chạm người khác để lây! ${left}s` : `Tránh xa người bệnh! ${left}s`;
    };
  },
  archery(g) {
    square(g);
    const SIZE = { near: 2.15, mid: 1.87, far: 1.6, apple: 1.7, sheriff: 2.1 }, KEY = { apple: "apple", sheriff: "sheriff" }; // rộng đúng bằng vùng trúng của máy chủ
    for (const z of [1.5, -3.2, -7.8]) mesh(box(22, 0.08, 0.3), "#7a5236", 0, 0.02, z, g);
    mesh(box(22, 0.04, 0.14), "#ffffff", 0, 0.02, 7.7, g);
    const marks = pool(g, ([, x, z, kind]) => { const m = propAt(KEY[kind] ?? "butt", SIZE[kind], x, 0.05, z); return m; }), darts = pool(g, ([, x, z]) => propAt("dart", 1.1, x, 0.9, z)), was = [];
    return ([list, shots, hits], dt, now) => {
      marks(list, (m, [id, x]) => { m.position.x = THREE.MathUtils.lerp(m.position.x, x, 0.4); m.rotation.z = Math.sin(now * 4 + id) * 0.06; });
      darts(shots, (m, [, x, z]) => m.position.set(x, 0.9, Math.abs(m.position.z - z) > 3 ? z : THREE.MathUtils.lerp(m.position.z, z, 0.6)));
      hits.forEach(([n, points], i) => { if (was[i] != null && n > was[i] && avatars[i]) { shout(avatars[i].group, points < 0 ? "Trúng Sheriff! -3" : `+${points}`, points > 0); if (points < 0 && i === S.you) sfx("nope"); } was[i] = n; });
      return "← → ngắm, Space bắn";
    };
  },
  derby(g) {
    square(g);
    const n = S.players.length, W = 9.6, lanes = S.players.map((_, i) => (i - (n - 1) / 2) * 4.2 + 1); // khớp lớp Derby
    lanes.forEach((z, i) => {
      mesh(box(2 * W + 1.6, 0.04, 2.6), mat(COLORS[i], { transparent: true, opacity: 0.4 }), 0, 0.01, z, g).castShadow = false;
      for (let k = 0; k < 6; k++) mesh(box(0.35, 0.05, 0.42), k % 2 ? "#2b2140" : "#ffffff", -W, 0.03, z - 1.08 + k * 0.43, g);
    });
    const bushes = lanes.flatMap((z) => [-3.2, 3.2].map((x) => [x, z]));
    batch(box(0.45, 0.55, 2.5), "#3f6b3c", bushes, (o, [x, z]) => { o.position.set(x, 0.28, z); }, g);
    batch(box(0.55, 0.12, 2.6), "#6a9c58", bushes, (o, [x, z]) => { o.position.set(x, 0.58, z); }, g);
    placeKit("race-flag", [[-W - 0.6, 0, lanes[0] - 2.2, 2.2]], g);
    const horses = S.players.map(() => propAt("hobby", 1.75, 0, 0, 0, g)), was = [];
    return ([pace, laps, trips, foot], dt, now) => {
      horses.forEach((m, i) => {
        const p = avatars[i]?.group.position, b = snap.b[i];
        m.visible = !!p && !!b?.[3];
        if (!m.visible) return;
        m.position.set(p.x + b[6] * 0.35, p.y + 0.05 + Math.abs(Math.sin(now * 2 * (1 + pace[i]))) * 0.04 * pace[i], p.z);
        m.rotation.y = Math.atan2(b[6], b[7]);
      });
      trips.forEach((k, i) => { if (was[i] != null && k > was[i] && avatars[i]) { shout(avatars[i].group, "Vấp rào!", false); if (i === S.you) sfx("bonk"); } was[i] = k; });
      const me = S.you;
      return snap.b[me]?.[4] > 99 ? "Về đích!" : `Chặng ${laps[me] ?? 1}/6 · ${foot[me] === "l" ? "Phải →" : "← Trái"}`;
    };
  },
  table(g) {
    square(g);
    const top = canvasTexture(512, 512, (c) => { // Bàn Tròn ở Winchester: nan quạt xanh trắng, hoa hồng Tudor ở giữa
      for (let k = 0; k < 24; k++) { c.fillStyle = k % 2 ? "#e9e2cc" : "#3f6b4a"; c.beginPath(); c.moveTo(256, 256); c.arc(256, 256, 256, (k * Math.PI) / 12, ((k + 1) * Math.PI) / 12); c.fill(); }
      for (const [r, color] of [[84, "#e9e2cc"], [74, "#c8203c"], [38, "#fff4ea"], [14, "#ffd04d"]]) { c.fillStyle = color; c.beginPath(); c.arc(256, 256, r, 0, 7); c.fill(); }
    });
    mesh(cyl(3.2, 3.2, 0.3, 48), [mat("#7a5236"), mat("#ffffff", { map: top }), mat("#7a5236")], 0, 0.85, 0, g);
    mesh(cyl(0.7, 1.2, 0.75), "#5b4636", 0, 0.37, 0, g);
    const pile = propAt("hoard", 1, 0, 1, 0, g), sealed = S.players.map(() => propAt("scroll", 0.9, 0, 0, 0, g)), share = S.players.map(() => propAt("heart", 0.95, 0, 0, 0, g)), rob = S.players.map(() => propAt("thief", 1.1, 0, 0, 0, g));
    let state = "";
    return ([now_, left, pot, round, ready, picks, gain], dt, now) => {
      if (now_ !== state) {
        if (now_ === "show" && state) { sfx(picks.some(Boolean) ? "steal" : "coin"); gain.forEach((n, i) => { if (avatars[i] && snap.b[i][3]) shout(avatars[i].group, `${picks[i] ? "CƯỚP" : "CHIA"} +${n}`, n > 0); }); }
        state = now_;
      }
      pile.scale.setScalar(0.9 + pot / 24);
      pile.rotation.y = now * 0.4;
      pile.visible = state === "pick";
      S.players.forEach((_, i) => {
        const p = avatars[i]?.group.position, here = !!snap.b[i]?.[3] && !!p;
        sealed[i].visible = here && state === "pick" && !!ready[i];
        share[i].visible = here && state === "show" && !picks[i];
        rob[i].visible = here && state === "show" && !!picks[i];
        if (p) for (const m of [sealed[i], share[i], rob[i]]) { m.position.set(p.x, p.y + 2.65 + Math.sin(now * 4 + i) * 0.08, p.z); m.rotation.y = Math.sin(now * 2) * 0.3; /* cao hơn bảng tên */ }
      });
      return state === "show" ? `Vòng ${round}/6` : ready[S.you] ? `Vòng ${round}/6 · ${pot} vàng · đã giấu tay` : `Vòng ${round}/6 · ${pot} vàng · ← CHIA · CƯỚP → · ${left}s`;
    };
  },
});
/** Bảng chữ trong sân, chỉ vẽ lại khi chữ đổi. */
function placard(g, w, x, y, z, ink = "#3b2a20", paper = "#fff6e6") {
  const cv = Object.assign(document.createElement("canvas"), { width: 512, height: 160 }), map = new THREE.CanvasTexture(cv), c = cv.getContext("2d");
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
  m.scale.set(w, (w * 160) / 512, 1);
  m.position.set(x, y, z);
  m.renderOrder = 7;
  g.add(m);
  let was = null;
  return (text, color = ink) => {
    text = tr(text);
    m.visible = !!text;
    if (!text || was === text + color) return m;
    was = text + color;
    c.clearRect(0, 0, 512, 160);
    c.fillStyle = paper; c.beginPath(); c.roundRect(6, 14, 500, 132, 34); c.fill();
    let px = 92;
    do c.font = `800 ${px}px 'Baloo 2', sans-serif`; while (c.measureText(text).width > 460 && (px -= 4) > 20);
    c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, 256, 86);
    map.needsUpdate = true;
    return m;
  };
}
/** Gia huy: số = kiểu * 5 + màu, khớp lớp Crest. */
const crestOf = (n) => canvasTexture(192, 192, (c) => {
  const kind = (n / 5) | 0, color = ["#c8203c", "#2d5fb8", "#e0a81e", "#2f8a4a", "#3a3444"][n % 5];
  c.beginPath(); c.moveTo(20, 16); c.lineTo(172, 16); c.lineTo(172, 96); c.quadraticCurveTo(168, 152, 96, 184); c.quadraticCurveTo(24, 152, 20, 96); c.closePath();
  c.fillStyle = color; c.fill(); c.lineWidth = 10; c.strokeStyle = "#fff6e6"; c.stroke();
  c.fillStyle = c.strokeStyle = "#ffffff"; c.lineWidth = 20;
  if (kind === 0) { c.fillRect(84, 34, 24, 124); c.fillRect(42, 72, 108, 24); } // thập tự
  if (kind === 1) { c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, r = k % 2 ? 24 : 54; c.lineTo(96 + Math.cos(a) * r, 92 + Math.sin(a) * r); } c.fill(); } // sao
  if (kind === 2) { c.beginPath(); c.arc(96, 92, 48, 0, 7); c.fill(); c.fillStyle = color; c.beginPath(); c.arc(116, 80, 42, 0, 7); c.fill(); } // trăng
  if (kind === 3) for (const y of [70, 112]) { c.beginPath(); c.moveTo(46, y + 26); c.lineTo(96, y - 16); c.lineTo(146, y + 26); c.stroke(); } // hai chữ V ngược
  if (kind === 4) { c.beginPath(); c.moveTo(46, 126); c.lineTo(40, 58); c.lineTo(70, 88); c.lineTo(96, 46); c.lineTo(122, 88); c.lineTo(152, 58); c.lineTo(146, 126); c.fill(); } // vương miện
  if (kind === 5) for (const [x, y] of [[66, 64], [126, 64], [96, 122]]) { c.beginPath(); c.arc(x, y, 22, 0, 7); c.fill(); } // ba đồng tiền
});
const signed = (n) => (n < 0 ? "−$" : "+$") + Math.abs(n);
Object.assign(ARENAS, {
  auction(g) {
    square(g);
    const spots = [-5.1, -1.7, 1.7, 5.1], NOTE = { gift: "Món đồ" };
    const big = placard(g, 8, 0, 4.4, -4), tags = spots.map((x) => placard(g, 2.8, x, 3.1, 0.6)), paddles = S.players.map(() => placard(g, 2.6, 0, 0, 0));
    const chests = spots.map((x) => { mesh(box(2.2, 0.8, 2), "#7a5236", x, 0.4, -0.4, g); return propAt("bag", 1.7, x, 0.85, -0.4, g); });
    const items = spots.map(() => null);
    const show = (k, key) => { // bày món thứ k lên bục, key rỗng là còn đậy kín
      if (items[k]?.userData.key === key) return;
      if (items[k]) dispose(items[k]);
      items[k] = key ? propAt(key, 1.7, spots[k], 0.85, -0.4, g) : null;
      if (key) items[k].userData.key = key;
      chests[k].visible = !key;
    };
    let state = "", price = 0;
    return ([now_, left, chest, paid, leader, ask, goods, gain], dt, now) => {
      if (now_ !== state) {
        if (now_ === "show" && state) { sfx(leader == null ? "nope" : gain >= 0 ? "treasure" : "lose"); if (leader != null && avatars[leader]) shout(avatars[leader].group, signed(gain), gain >= 0); }
        if (now_ === "bid") sfx("go");
        state = now_;
      }
      if (paid > price) sfx("clink");
      price = paid;
      const own = snap.own, mine = S.you >= 0 ? S.you % 4 : -1;
      spots.forEach((_, k) => {
        const it = goods ? goods[k] : k === mine ? own : null;
        show(k, it?.[0] ?? "");
        if (items[k]) items[k].rotation.y = now;
        tags[k](it ? NOTE[it[0]] ?? signed(it[1]) : "?", it && it[1] < 0 ? "#b3261e" : "#1d7a3c");
      });
      big(state === "show" ? (leader == null ? "Không ai mua" : `${S.players[leader].name}: ${signed(gain)}`) : leader == null ? `Rương ${chest || 1}/4 · từ $${ask}` : `$${paid} · ${S.players[leader].name}`);
      paddles.forEach((put, i) => { const p = avatars[i]?.group.position, m = put(state === "bid" && leader === i ? `$${paid}` : ""); if (p) m.position.set(p.x, p.y + 3.4, p.z); });
      if (state === "peek") return "Món bạn hé thấy đang nằm trên bục, đừng để ai biết!";
      if (state === "show") return "";
      return `Chốt sau ${Math.ceil(left)}s · ${leader === S.you ? "Bạn đang trả cao nhất" : `Space: trả $${ask}`}`;
    };
  },
  bell(g) {
    square(g);
    propAt("London", 8, 0, 0, -6.5, g);
    const big = placard(g, 8, 0, 4.2, -2.5), tags = S.players.map(() => placard(g, 3.4, 0, 0, 0));
    let state = "", rang = [];
    return ([now_, target, round, pulled, times, gain], dt, now) => {
      if (now_ !== state) { if (now_ === "count") sfx("go"); if (now_ === "show") sfx("era"); state = now_; }
      if (pulled[S.you] && !rang[S.you]) sfx("ready");
      rang = pulled;
      big(state === "count" ? `Đếm thầm ${target} giây…` : `Vòng ${round}/4: ${target} giây`);
      tags.forEach((put, i) => {
        const p = avatars[i]?.group.position, there = snap.b[i]?.[3];
        const m = put(!there ? "" : state === "show" ? (times[i] == null ? "Quên kéo!" : `${times[i].toFixed(2)}s  +${gain[i]}`) : state === "count" && pulled[S.you] && pulled[i] ? "Đã kéo" : "", gain[i] ? "#1d7a3c" : "#b3261e"); // chưa kéo thì không biết ai kéo rồi
        if (p) m.position.set(p.x, p.y + 3.3, p.z);
      });
      return state === "read" ? "Nhớ số giây, sắp bắt đầu đếm" : state === "show" ? "" : pulled[S.you] ? "Đã kéo, chờ mọi người" : "Space đúng lúc!";
    };
  },
  tower(g) {
    square(g);
    const BRICKS = ["#d9533f", "#f2a93b", "#3f9d6b", "#3c7fc0", "#8a5bb8", "#f08bb0", "#35b5ad"]; // mỗi tầng một màu cho nổi trên sàn đá xám
    const n = S.players.length, H = 0.75, lanes = S.players.map((_, i) => {
      const m = new THREE.Group();
      m.position.set((i - (n - 1) / 2) * 5.6, 0, 0);
      g.add(m);
      mesh(box(2.7, 0.12, 2.1), COLORS[i], 0, 0.06, 0, m);
      const walls = Array.from({ length: 7 }, (_, k) => mesh(box(1, H, 1.7), mat("#ffffff"), 0, 0, 0, m)), next = mesh(box(1, H, 1.7), mat("#ffffff"), 0, 0, 0, m);
      const rope = mesh(cyl(0.04, 0.04, 6), "#5b4636", 0, 0, 0, m);
      return { m, walls, next, rope, tag: placard(m, 2, 0, 0.7, 1.7) };
    }), was = [];
    return ([swing, towers, told], dt) => {
      lanes.forEach(({ m, walls, next, rope, tag }, i) => {
        m.visible = !!snap.b[i]?.[3];
        const [tall, tail] = towers[i], top = Math.min(tall, 6) - 1;
        walls.forEach((w, k) => {
          w.visible = k < tail.length;
          if (!w.visible) return;
          const level = tall - tail.length + k, y = top - (tail.length - 1 - k);
          w.position.set(tail[k][0], y * H + H / 2 + 0.12, 0);
          w.scale.x = tail[k][1];
          w.material.color.set(BRICKS[level % BRICKS.length]);
          if (y < 0) w.visible = false;
        });
        const y = (top + 1) * H + H / 2 + 0.75;
        next.position.set(THREE.MathUtils.lerp(next.position.x, swing[i], 0.6), y, 0);
        next.scale.x = tail.at(-1)[1];
        next.material.color.set(BRICKS[tall % BRICKS.length]);
        rope.position.set(next.position.x, y + 3.3, 0);
        tag(`${tall - 1} tầng`);
        const [k, word] = told[i];
        if (was[i] != null && k > was[i] && avatars[i]) {
          if (word !== "ok") shout(avatars[i].group, word === "fit" ? "Khít!" : "Sập 2 tầng!", word === "fit");
          if (i === S.you) sfx(word === "fit" ? "ready" : word === "ok" ? "chop" : "lose");
        }
        was[i] = k;
      });
      return "Space thả đá khi nó ở ngay trên tháp";
    };
  },
  siege(g) {
    square(g);
    const n = S.players.length, at = (k) => 5.5 - k * 0.72, lanes = S.players.map((_, i) => {
      const m = new THREE.Group();
      m.position.set((i - (n - 1) / 2) * 5.2, 0, 0);
      g.add(m);
      mesh(box(3.4, 0.04, 16.6), mat("#c9b98a", { transparent: true, opacity: 0.6 }), 0, 0.01, -1.7, m).castShadow = false;
      batch(box(1, 0.05, 0.1), "#ffffff", Array.from({ length: 24 }, (_, k) => k - 1), (o, k) => { o.position.set(0, 0.04, at(k)); o.scale.x = k % 4 ? 1.1 : 3; return k % 4 ? "#8b7a55" : "#5b4636"; }, m);
      const aim_ = mesh(new THREE.TorusGeometry(0.55, 0.12, 8, 28), mat(COLORS[i], { emissive: COLORS[i], emissiveIntensity: 0.4 }), 0, 0.12, 0, m), mark = flatDisc(m, new THREE.CircleGeometry(0.4, 20), "#2b2140", 0.6, 0.07);
      aim_.rotation.x = Math.PI / 2;
      mesh(box(1.5, 0.3, 1.5), "#7a5236", 0, 0.3, 7.1, m);
      const arm = mesh(box(0.2, 0.2, 2.4), "#a8754a", 0, 1, 7.1, m);
      return { m, aim_, mark, arm, keep: propAt("keep", 1.7, 0, 0, 0, m), rock: mesh(ball(0.38), "#6d6675", 0, 0, 0, m), wind: placard(m, 3.3, 0, 4.1, 8.4) };
    }), was = [];
    return ([power, wind, keeps, shots_, last, told], dt) => {
      lanes.forEach((q, i) => {
        q.m.visible = !!snap.b[i]?.[3];
        q.aim_.position.z = THREE.MathUtils.lerp(q.aim_.position.z, at(power[i]), 0.5);
        q.keep.position.z = at(keeps[i]);
        q.mark.visible = last[i] != null;
        if (q.mark.visible) q.mark.position.z = at(last[i]);
        const s = shots_[i];
        q.rock.visible = !!s;
        q.arm.rotation.x = THREE.MathUtils.lerp(q.arm.rotation.x, s ? -0.7 : 0.6, 0.4);
        if (s) q.rock.position.set(0, 1 + Math.sin(Math.PI * s[0]) * 5 - s[0], 7.1 + (at(s[1]) - 7.1) * s[0]);
        q.wind(wind[i] ? `Gió ${wind[i] > 0 ? "đẩy xa" : "thổi lùi"} ${Math.abs(wind[i])}` : "Lặng gió", wind[i] ? "#2d5fb8" : "#3b2a20");
        const [k, points] = told[i];
        if (was[i] != null && k > was[i] && avatars[i]) {
          boom(q.m.position.x, at(last[i]), points ? 1.8 : 1);
          shout(avatars[i].group, points ? `+${points}` : "Hụt!", points > 0);
          if (i === S.you) sfx(points ? "boom" : "hit");
        }
        was[i] = k;
      });
      const w = wind[S.you];
      return w == null ? "" : w ? `Đá rơi ${w > 0 ? "xa hơn" : "gần hơn"} vòng ngắm ${Math.abs(w)} nấc` : "Lặng gió: đá rơi đúng vòng ngắm";
    };
  },
  crest(g) {
    square(g);
    const maps = Array.from({ length: 30 }, (_, k) => crestOf(k)), spot = (k) => [(k % 6 - 2.5) * 3.6, (((k / 6) | 0) - 2) * 4.2]; // khớp lớp Crest
    const tiles_ = maps.map((_, k) => { const [x, z] = spot(k), m = mesh(new THREE.PlaneGeometry(2.7, 2.7), new THREE.MeshBasicMaterial({ map: maps[k], transparent: true }), x, 0.05, z, g); m.rotation.x = -Math.PI / 2; m.castShadow = false; return m; });
    const heads = S.players.map(() => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: maps[0], depthTest: false })); m.renderOrder = 7; g.add(m); return m; }), was = [];
    return ([signs, want, told], dt, now) => {
      tiles_.forEach((m, k) => (m.material.map = maps[signs[k]]));
      heads.forEach((m, i) => {
        const p = avatars[i]?.group.position;
        m.visible = !!p && !!snap.b[i]?.[3];
        if (!m.visible) return;
        m.material.map = maps[want[i]];
        m.scale.setScalar(i === S.you ? 2.5 + Math.sin(now * 4) * 0.1 : 1.3);
        m.position.set(p.x, p.y + (i === S.you ? 3.7 : 3), p.z);
      });
      told.forEach(([k, good], i) => { if (was[i] != null && k > was[i] && avatars[i]) { shout(avatars[i].group, good ? "Đúng nhà!" : "Nhầm nhà!", !!good); if (!good && i === S.you) sfx("nope"); } was[i] = k; });
      return "Tìm tấm khiên giống hình trên đầu, đứng lên rồi bấm Space";
    };
  },
  pilgrims(g) {
    square(g);
    const MAX = 160, blank = Array.from({ length: MAX }, () => 0), robe = batch(cyl(0.14, 0.42, 0.95, 10), "#ffffff", blank, () => "#ffffff", g), face = batch(ball(0.24), "#f2cfa6", blank, () => {}, g);
    robe.frustumCulled = face.frustumCulled = false;
    const lost = pool(g, () => { const m = new THREE.Group(); mesh(cyl(0.14, 0.42, 0.95, 10), "#b7a98f", 0, 0.5, 0, m); mesh(ball(0.24), "#f2cfa6", 0, 1.1, 0, m); flatDisc(m, new THREE.RingGeometry(0.55, 0.75, 24), "#ffd04d", 0.9, 0.05); return m; });
    const seen = S.players.map(() => []), was = [];
    return ([tails, free, told], dt, now) => {
      let n = 0;
      tails.forEach((spots, i) => {
        seen[i].length = Math.min(seen[i].length, spots.length);
        spots.forEach(([x, z], k) => {
          const q = (seen[i][k] ??= [x, z]);
          q[0] += (x - q[0]) * 0.35; q[1] += (z - q[1]) * 0.35;
          if (n >= MAX) return;
          const y = Math.abs(Math.sin(now * 9 + k)) * 0.12;
          _o.rotation.set(0, 0, 0); _o.scale.setScalar(1);
          _o.position.set(q[0], 0.5 + y, q[1]); _o.updateMatrix(); robe.setMatrixAt(n, _o.matrix); robe.setColorAt(n, _c.set(COLORS[i]));
          _o.position.y = 1.1 + y; _o.updateMatrix(); face.setMatrixAt(n++, _o.matrix);
        });
      });
      robe.count = face.count = n;
      robe.instanceMatrix.needsUpdate = face.instanceMatrix.needsUpdate = true;
      if (robe.instanceColor) robe.instanceColor.needsUpdate = true;
      lost(free, (m, [id, x, z]) => m.position.set(x, Math.abs(Math.sin(now * 4 + id)) * 0.2, z));
      told.forEach(([k, gone], i) => { if (was[i] != null && k > was[i] && avatars[i]) { shout(avatars[i].group, gone ? `Tan hàng! −${gone}` : "Đâm vào đoàn!", false); if (i === S.you) sfx("bonk"); } was[i] = k; });
      return "Gom người lạc đường, đừng đâm vào đuôi đoàn khác";
    };
  },
  thames(g) {
    const ROWS = [5.3, 1.8, -1.8, -5.3], half = S.mini.half; // khớp lớp Thames
    const water = mesh(new THREE.PlaneGeometry(60, 14.8), mat("#4f7f96", { roughness: 0.25 }), 0, -0.75, 0, g);
    water.rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) {
      mesh(box(2 * half + 2.4, THICK, half - 6.5), [earth(5), earth(5), mat(theme.floor[0]), mat("#8a4a36"), earth(24), earth(24)], 0, -THICK / 2, s * (7.3 + (half - 6.5) / 2), g);
      mesh(box(2 * half + 2.4, 0.06, 0.35), "#fff6e6", 0, 0.02, s * 7.5, g);
    }
    const goals = [-1, 1].map((s) => { const m = flatDisc(g, new THREE.PlaneGeometry(2 * half, 2.6), "#ffd04d", 0.4, 0.05); m.position.z = s * 9.4; return m; });
    const boats = pool(g, ([, , row, long, way]) => {
      const m = new THREE.Group();
      mesh(box(2 * long, 0.55, 2.3), "#8a5a36", 0, -0.3, 0, m);
      mesh(box(2 * long - 0.3, 0.06, 2), "#c9965f", 0, 0, 0, m);
      for (const s of [-1, 1]) mesh(box(2 * long, 0.2, 0.14), COLORS[row] ?? "#7a5236", 0, 0.05, s * 1.12, m);
      const bow = mesh(new THREE.ConeGeometry(1.15, 1.1, 4), "#8a5a36", way * (long + 0.45), -0.3, 0, m);
      bow.rotation.set(0, 0, -way * Math.PI / 2);
      bow.scale.z = 0.8;
      return m;
    });
    let falls = [];
    return ([list, side, fell], dt, now) => {
      boats(list, (m, [, x, row]) => m.position.set(Math.abs(m.position.x - x) > 5 ? x : THREE.MathUtils.lerp(m.position.x, x, 0.45), Math.sin(now * 2 + row) * 0.03, ROWS[row]));
      const me = side[S.you];
      goals.forEach((m, k) => (m.visible = me === (k ? 1 : -1)));
      fell.forEach((k, i) => { if (falls[i] != null && k > falls[i] && avatars[i]) { shout(avatars[i].group, "Tõm!", false); sfx("splat"); } });
      falls = fell;
      return me == null ? "" : me < 0 ? "Nhảy sang bờ bên kia!" : "Nhảy ngược về bờ bên này!";
    };
  },
  blaze(g) {
    square(g);
    const HOUSES = [-6, 0, 6].flatMap((z) => [-5.4, -1.8, 1.8, 5.4].map((x) => [x, z])); // khớp lớp Blaze
    for (const [x, z] of [[-9.6, -3], [9.6, 3]]) { propAt("well", 2, x, 0, z, g); flatDisc(g, new THREE.RingGeometry(1.4, 1.7, 32), "#5cc8ea", 0.8).position.set(x, 0.05, z); }
    const homes = HOUSES.map(([x, z], k) => {
      const flame = new THREE.Group();
      flame.position.set(x, 1.5, z);
      for (const [dx, dz, s] of [[0, 0, 1], [-0.45, 0.35, 0.7], [0.45, 0.3, 0.75], [0.1, 0.7, 0.55]]) mesh(new THREE.ConeGeometry(0.5 * s, 1.7 * s, 8), mat(s > 0.9 ? "#ff5a1f" : "#ffb02e", { emissive: s > 0.9 ? "#ff3a00" : "#ff9a00", emissiveIntensity: 0.9 }), dx, 0.6 * s, dz, flame).castShadow = false;
      g.add(flame);
      return { house: propAt(["cottage", "tailor", "bakery", "lodge"][k % 4], 2.1, x, 0, z, g), ash: mesh(box(1.8, 0.25, 1.8), "#3a3438", x, 0.12, z, g), flame };
    });
    const pails = S.players.map(() => { const m = new THREE.Group(); for (let k = 0; k < 3; k++) mesh(ball(0.2), mat("#4db8ea", { emissive: "#1d7fb8", emissiveIntensity: 0.5 }), (k - 1) * 0.5, 0, 0, m); g.add(m); return m; }), was = [];
    let fell = [];
    return ([fire, water, told], dt, now) => {
      homes.forEach((h, k) => {
        const f = fire[k];
        h.house.visible = f >= 0;
        h.ash.visible = f < 0;
        h.flame.visible = f > 0;
        h.flame.scale.setScalar(0.45 + f * 0.65 + Math.sin(now * 17 + k) * 0.06);
        if (f < 0 && fell[k] > 0) { boom(HOUSES[k][0], HOUSES[k][1], 2); sfx("boom"); }
      });
      fell = fire;
      pails.forEach((m, i) => { const p = avatars[i]?.group.position; m.visible = !!p && !!snap.b[i]?.[3]; if (p) m.position.set(p.x, p.y + 2.65, p.z); m.children.forEach((q, k) => (q.visible = k < water[i])); });
      told.forEach(([k, points], i) => { if (was[i] != null && k > was[i] && avatars[i]) { shout(avatars[i].group, `Xèo! +${points}`, true); if (i === S.you) sfx("ice"); } was[i] = k; });
      return S.you < 0 ? "" : water[S.you] ? `Còn ${water[S.you]} xô, chạy sát nhà cháy để dập` : "Hết nước! Chạy ra giếng";
    };
  },
});
/** Một chỗ cố định cho shout, khi không có nhân vật nào để bám theo. */
const at3 = (x, y, z) => ({ position: new THREE.Vector3(x, y, z) });
Object.assign(ARENAS, {
  powder(g) {
    square(g);
    const N = 9, s = 2.4, spot = (c) => [(c % N - 4) * s, (((c / N) | 0) - 4) * s]; // khớp lớp Powder
    const cells = Array.from({ length: N * N }, (_, c) => c), pillars = cells.filter((c) => c % N % 2 && ((c / N) | 0) % 2);
    batch(box(1.9, 1.5, 1.9), "#8d8690", pillars, (o, c) => { const [x, z] = spot(c); o.position.set(x, 0.75, z); }, g);
    batch(box(2.05, 0.25, 2.05), "#b3acb8", pillars, (o, c) => { const [x, z] = spot(c); o.position.set(x, 1.55, z); }, g);
    const body = box(1.75, 1.35, 1.75), band = box(1.85, 0.2, 1.85), wood = mat("#a8754a"), dark = mat("#7a5236");
    const crates = cells.map((c) => { if (pillars.includes(c)) return null; const m = new THREE.Group(), [x, z] = spot(c); m.position.set(x, 0, z); mesh(body, wood, 0, 0.68, 0, m); for (const y of [0.25, 1.15]) mesh(band, dark, 0, y, 0, m); g.add(m); return m; });
    const kegs = pool(g, ([, c, , i]) => { const m = new THREE.Group(), [x, z] = spot(c); m.position.set(x, 0, z); propAt("kegs", 1.5, 0, 0, 0, m); flatDisc(m, new THREE.RingGeometry(0.85, 1.05, 28), COLORS[i], 0.9, 0.06); m.userData.spark = mesh(ball(0.14), mat("#ffd04d", { emissive: "#ff7a00", emissiveIntensity: 1 }), 0, 1.5, 0, m); return m; });
    const fires = pool(g, ([, list]) => { const m = new THREE.Group(); for (const c of list) { const [x, z] = spot(c); mesh(box(2, 1.3, 2), mat("#ffb02e", { emissive: "#ff5a00", emissiveIntensity: 0.9, transparent: true, opacity: 0.85 }), x, 0.65, z, m).castShadow = false; } sfx("boom"); return m; });
    const was = [];
    return ([map, bombs, flames, told], dt, now) => {
      crates.forEach((m, c) => { if (m) m.visible = map[c] === "x"; });
      kegs(bombs, (m, [, , left]) => { m.scale.setScalar(1 + Math.sin(now * (left < 0.8 ? 30 : 12)) * 0.07); m.userData.spark.visible = Math.sin(now * 40) > 0; });
      fires(flames, (m) => (m.scale.y = 0.8 + Math.sin(now * 50) * 0.2));
      told.forEach(([k, by], i) => { if (was[i] != null && k > was[i] && avatars[i]) { shout(avatars[i].group, by === i ? "Tự nổ mình! −2" : "Dính thuốc nổ!", false); if (by !== i && avatars[by]) shout(avatars[by].group, "+3", true); } was[i] = k; });
      return "Space đặt thùng rồi chạy khỏi hình chữ thập";
    };
  },
  tin(g) {
    square(g);
    const TOP = 8.6, n = S.players.length; // khớp lớp Tin
    mesh(box(22, 0.5, 0.5), "#7a5236", 0, 0.25, TOP - 0.1, g);
    const LOOK = {
      gem: (m) => mesh(new THREE.OctahedronGeometry(0.6), mat("#4fd6e8", { emissive: "#1d8fb8", emissiveIntensity: 0.5, flatShading: true }), 0, 0.65, 0, m),
      nugget: (m) => mesh(new THREE.IcosahedronGeometry(0.55), mat("#ffc93c", { emissive: "#a86a00", emissiveIntensity: 0.3, flatShading: true }), 0, 0.45, 0, m),
      lump: (m) => mesh(new THREE.IcosahedronGeometry(1.05), mat("#ffc93c", { emissive: "#a86a00", emissiveIntensity: 0.3, flatShading: true }), 0, 0.8, 0, m),
      stone: (m) => mesh(new THREE.IcosahedronGeometry(0.9), mat("#77707f", { flatShading: true }), 0, 0.65, 0, m),
      keg: (m) => { propAt("kegs", 1.4, 0, 0, 0, m); flatDisc(m, new THREE.RingGeometry(0.75, 0.95, 28), "#e23b3b", 0.9, 0.05); },
    };
    const make = (kind) => { const m = new THREE.Group(); LOOK[kind](m); return m; };
    const lode = pool(g, ([, kind, x, z]) => { const m = make(kind); m.position.set(x, 0, z); return m; });
    const hooks = S.players.map((_, i) => {
      const x = (i - (n - 1) / 2) * 4.8, claw = new THREE.Group(), rope = mesh(box(0.12, 0.12, 1), COLORS[i], x, 0.7, 0, g);
      mesh(new THREE.TorusGeometry(0.4, 0.11, 8, 20, 4.2), mat(COLORS[i], { emissive: COLORS[i], emissiveIntensity: 0.3 }), 0, 0, 0, claw).rotation.x = Math.PI / 2;
      g.add(claw);
      mesh(cyl(0.45, 0.45, 0.9), "#5b4636", x, 0.6, TOP, g).rotation.z = Math.PI / 2;
      const load = Object.fromEntries(Object.keys(LOOK).map((k) => { const m = make(k); g.add(m); return [k, m]; }));
      return { x, claw, rope, load };
    }), was = [];
    return ([list, items, told], dt) => {
      lode(items, () => {});
      hooks.forEach((h, i) => {
        const [a, len, load] = list[i], there = !!snap.b[i]?.[3], x = h.x + Math.sin(a) * len, z = TOP - Math.cos(a) * len;
        h.rope.visible = h.claw.visible = there;
        const p = h.claw.position;
        p.x += (x - p.x) * 0.6; p.z += (z - p.z) * 0.6; p.y = 0.7;
        h.claw.rotation.y = -a;
        const dx = p.x - h.x, dz = p.z - TOP;
        h.rope.position.set(h.x + dx / 2, 0.7, TOP + dz / 2);
        h.rope.scale.z = Math.hypot(dx, dz) || 0.01;
        h.rope.rotation.y = Math.atan2(dx, dz);
        for (const k in h.load) { h.load[k].visible = there && k === load; h.load[k].position.set(p.x, 0.1, p.z); }
        const [k, points] = told[i];
        if (was[i] != null && k > was[i] && avatars[i]) {
          shout(avatars[i].group, points < 0 ? "Bùm! −2" : `+${points}`, points > 0);
          if (points < 0) boom(h.x, TOP, 1.6); else if (i === S.you) sfx(points > 4 ? "treasure" : "coin");
        }
        was[i] = k;
      });
      return "Space thả móc · ngọc 6, vàng to 5, vàng nhỏ 2, đá 1";
    };
  },
  bowls(g) {
    square(g);
    const n = S.players.length, big = placard(g, 7, 0, 3.4, -9), tags = S.players.map(() => placard(g, 2.6, 0, 0, 0));
    const lanes = S.players.map((_, i) => {
      const m = new THREE.Group(), aim_ = new THREE.Group();
      m.position.set((i - (n - 1) / 2) * 3.6, 0, 9);
      g.add(m); m.add(aim_);
      for (let k = 0; k < 9; k++) mesh(box(0.16, 0.05, 0.5), mat(COLORS[i], { transparent: true, opacity: 0.85 - k * 0.07 }), 0, 0.06, -1.6 - k * 0.9, aim_).castShadow = false;
      mesh(box(0.55, 0.06, 2.3), "#3b2a20", 1.25, 0.08, -0.6, m);
      const bar = mesh(box(0.4, 0.1, 1), mat("#ffb02e", { emissive: "#ff7a00", emissiveIntensity: 0.5 }), 1.25, 0.13, 0, m);
      const spare = [0, 1].map((k) => mesh(ball(0.32), COLORS[i], -1.1, 0.32, -0.3 + k * 0.75, m));
      return { m, aim_, bar, spare };
    });
    const balls = pool(g, ([, who, x, z]) => { const m = new THREE.Group(); m.position.set(x, 0, z); mesh(ball(0.55), who < 0 ? mat("#ffffff", { emissive: "#ffffff", emissiveIntensity: 0.25 }) : COLORS[who], 0, 0.55, 0, m); if (who < 0) flatDisc(m, new THREE.RingGeometry(1.38, 1.5, 40), "#ffd04d", 0.9, 0.05); return m; });
    let state = "", many = 0;
    return ([now_, left, round, aims, force, bag, list, gain], dt) => {
      if (now_ !== state) { if (now_ === "show") sfx("era"); state = now_; }
      if (list.length > many && many) sfx("drop");
      many = list.length;
      big(state === "aim" ? `Vòng ${round}/3 · ${Math.ceil(left)}s` : `Vòng ${round}/3 xong`);
      balls(list, (m, [, , x, z]) => { m.position.x += (x - m.position.x) * 0.5; m.position.z += (z - m.position.z) * 0.5; });
      lanes.forEach((q, i) => {
        q.m.visible = !!snap.b[i]?.[3];
        const on = state === "aim" && bag[i] > 0;
        q.aim_.visible = q.bar.visible = on;
        q.aim_.rotation.y = -aims[i];
        q.bar.scale.z = Math.max(0.03, force[i] * 2.2);
        q.bar.position.z = 0.5 - (force[i] * 2.2) / 2;
        q.spare.forEach((m, k) => (m.visible = k < bag[i]));
        const p = avatars[i]?.group.position, m = tags[i](state === "show" && q.m.visible ? `+${gain[i]}` : "", gain[i] ? "#1d7a3c" : "#b3261e");
        if (p) m.position.set(p.x, p.y + 3.2, p.z);
      });
      return state === "show" ? "" : bag[S.you] ? "Trái, Phải để ngắm · Space để ném theo thanh lực" : "Chờ mọi người ném xong";
    };
  },
  barrow(g) {
    square(g);
    const OMEN = { ghost: "Hồn ma", bat: "Đàn dơi", tomb: "Quan tài mở", meteor: "Đá rơi" }; // khớp lớp Barrow
    mesh(box(17, 0.08, 14), "#4a3d38", 0, 0.03, -3, g).castShadow = false;
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const m = mesh(box(0.45, 3.2 - Math.abs(k - 2.5) * 0.35, 0.5), "#6a4a34", s * 8.6, 1.3, 3 - k * 2.4, g); m.rotation.z = s * 0.35; }
    flatDisc(g, new THREE.PlaneGeometry(19, 2.8), "#7fb069", 0.5, 0.05).position.z = 8.8;
    const big = placard(g, 8, 0, 3.2, -8.5), tags = S.players.map(() => placard(g, 2.2, 0, 0, 0)), cards = [];
    const wipe = () => cards.splice(0).forEach(dispose);
    let state = "", trip = 0;
    return ([now_, left, round, path, rest, purse, inside, told], dt, now) => {
      if (round !== trip || path.length < cards.length) { wipe(); trip = round; }
      while (cards.length < path.length) {
        const k = cards.length, card = path[k], m = new THREE.Group(), omen = OMEN[card];
        m.position.set((k % 7 - 3) * 2.3, 0, -7.2 + ((k / 7) | 0) * 2.7);
        mesh(box(2, 0.12, 2), omen ? "#a8323a" : "#d9b25a", 0, 0.12, 0, m);
        propAt(omen ? card : "hoard", omen ? 1.5 : 0.9 + card / 28, 0, 0.2, 0, m);
        const tag = placard(m, omen ? 2.2 : 1.7, 0, 2.3, 0.5);
        tag(omen ?? `${card} vàng`, omen ? "#b3261e" : "#8a5a00");
        g.add(m); cards.push(m);
        if (k || snap.time > 1) sfx(omen ? "red" : "coin");
      }
      if (now_ !== state) { if (now_ === "bust") { boom(0, 0, 4); sfx("lose"); } state = now_; }
      const last = path.at(-1);
      big(state === "walk" ? `Chuyến ${round || 1}/3` : state === "bust" ? `Lại ${OMEN[last]?.toLowerCase()}! Mộ sập` : state === "home" ? "Ai cũng ra ngoài rồi" : state === "think" ? `Ở hay rút? ${Math.ceil(left)}` : OMEN[last] ? `Điềm xấu: ${OMEN[last]}` : `Gặp ${last} vàng`);
      S.players.forEach((_, i) => {
        const p = avatars[i]?.group.position, there = !!snap.b[i]?.[3], home = inside.includes(i);
        const m = tags[i](!there ? "" : home ? `Ôm ${purse[i]}` : told[i] ? `+${told[i]}` : "", home ? "#8a5a00" : "#1d7a3c");
        if (p) m.position.set(p.x, p.y + 3.2, p.z);
      });
      if (!inside.includes(S.you)) return S.you < 0 ? "" : "Bạn đang ở ngoài an toàn";
      return state === "think" || state === "show" ? (snap.own ? "Đã chọn RÚT, bấm Space nữa để ở lại" : `Space để rút · vàng rơi: ${rest}`) : `Đang ôm ${purse[S.you]} vàng`;
    };
  },
  fence(g) {
    square(g);
    const N = 22, s = (2 * S.mini.half) / N, e = S.mini.half, ids = Array.from({ length: N * N }, (_, c) => c), spot = (c) => [(c % N + 0.5) * s - e, (((c / N) | 0) + 0.5) * s - e]; // khớp lớp Fence
    const floor = batch(box(s * 0.96, 0.08, s * 0.96), "#ffffff", ids, (o, c) => { const [x, z] = spot(c); o.position.set(x, 0.02, z); return "#a9bd84"; }, g);
    floor.castShadow = false;
    const posts = batch(box(s * 0.7, 0.55, s * 0.7), "#ffffff", ids, () => "#ffffff", g);
    posts.frustumCulled = false;
    const was = [], WHITE = new THREE.Color("#ffffff");
    let key = "";
    return ([land, trails, told]) => {
      if (land !== key) {
        key = land;
        ids.forEach((c) => floor.setColorAt(c, _c.set(land[c] === "." ? ((c % N) + ((c / N) | 0)) % 2 ? "#a9bd84" : "#a1b57d" : COLORS[land[c]])));
        floor.instanceColor.needsUpdate = true;
      }
      let n = 0;
      trails.forEach((list, i) => list.forEach((c) => {
        const [x, z] = spot(c);
        _o.position.set(x, 0.3, z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix();
        posts.setMatrixAt(n, _o.matrix); posts.setColorAt(n++, _c.set(COLORS[i]).lerp(WHITE, 0.35));
      }));
      posts.count = n;
      posts.instanceMatrix.needsUpdate = posts.instanceColor.needsUpdate = true;
      told.forEach(([k, got], i) => {
        if (was[i] != null && k > was[i] && avatars[i]) { if (got < 0) shout(avatars[i].group, "Đứt rào!", false); else if (got > 5) shout(avatars[i].group, `+${got} ô`, true); if (i === S.you) sfx(got < 0 ? "lose" : got > 5 ? "treasure" : "coin"); }
        was[i] = k;
      });
      return trails[S.you]?.length ? "Chạy về đất nhà để khép rào!" : "Chạy ra ngoài để bắt đầu kéo rào";
    };
  },
  masque(g) {
    square(g);
    const RINGS = [[0, 0], [-7, -7], [7, -7], [7, 7], [-7, 7]]; // khớp lớp Masque
    for (const [x, z] of RINGS) { zoneMark(g, x, z, 1.6, "#e8b6d0"); for (let k = 0; k < 8; k++) mesh(ball(0.17), k % 2 ? "#c8203c" : "#fff4ea", x + Math.cos(k * 0.785) * 1.6, 0.2, z + Math.sin(k * 0.785) * 1.6, g); }
    const MAX = 32, all = Array.from({ length: MAX }, (_, k) => k), TINT = ["#5a4a78", "#4a5f7d", "#7d4a5c", "#4f6b56"];
    const parts = [ // [hình, màu, cao, ra trước, áo có màu riêng]
      [cyl(0.2, 0.62, 1.25, 12), "#ffffff", 0.63, 0, 1], [ball(0.36), "#f2cfa6", 1.5, 0], [box(0.6, 0.24, 0.2), "#ffd04d", 1.56, 0.29], [cyl(0.56, 0.56, 0.07, 18), "#2b2430", 1.76, 0], [cyl(0.3, 0.36, 0.42, 14), "#2b2430", 1.98, 0],
    ].map(([geo, color, y, out, dyed]) => { const m = batch(geo, color, all, (o, k) => (dyed ? TINT[k % 4] : null), g); m.frustumCulled = false; return { m, y, out }; });
    const arrow = mesh(new THREE.ConeGeometry(0.6, 1.2, 4), mat("#ffd04d", { emissive: "#ff9a00", emissiveIntensity: 0.7 }), 0, 0, 0, g), mark = flatDisc(g, new THREE.RingGeometry(0.75, 0.98, 32), "#e23b3b", 0.95, 0.09);
    arrow.rotation.x = Math.PI;
    const seen = [];
    let last = null;
    return ([list, told], dt, now) => {
      const own = snap.own;
      avatars.forEach((a) => (a.group.visible = false)); // ai cũng thành khách đeo mặt nạ
      list.forEach(([k, x, z, fx, fz]) => {
        const q = (seen[k] ??= { x, z, a: 0 }), far = Math.hypot(x - q.x, z - q.z), turn = Math.atan2(fx, fz) - q.a;
        const hop = far > 0.03 ? Math.abs(Math.sin(now * 11 + k)) * 0.1 : 0;
        q.x += (x - q.x) * 0.4; q.z += (z - q.z) * 0.4; q.a += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.3;
        for (const { m, y, out } of parts) {
          _o.position.set(q.x + Math.sin(q.a) * out, y + hop, q.z + Math.cos(q.a) * out); _o.rotation.set(0, q.a, 0); _o.scale.setScalar(1); _o.updateMatrix();
          m.setMatrixAt(k, _o.matrix);
        }
      });
      for (const { m } of parts) { m.count = list.length; m.instanceMatrix.needsUpdate = true; }
      const me = own != null ? list[own] : null;
      arrow.visible = !!me; mark.visible = false;
      if (me) {
        arrow.position.set(seen[own].x, 3 + Math.sin(now * 5) * 0.15, seen[own].z);
        let far = 1.7, hit = null; // giống hàm suspect của máy chủ
        for (const [k, x, z] of list) { const d = Math.hypot(x - me[1] - me[3] * 0.8, z - me[2] - me[4] * 0.8); if (k !== own && d < far) { far = d; hit = k; } }
        if (hit !== null) { mark.visible = true; mark.position.set(seen[hit].x, 0.09, seen[hit].z); }
      }
      const [n, who, good, x, z, victim] = told;
      if (last != null && n > last) {
        shout(at3(x, 0, z), good ? `${S.players[who].name} lột trúng ${S.players[victim].name}!` : `${S.players[who].name} nhầm người!`, !!good);
        sfx(who === S.you ? (good ? "treasure" : "nope") : victim === S.you ? "lose" : "pop");
      }
      last = n;
      return "Đi như khách, ghé các vòng hoa · Space lột mặt nạ người có vòng đỏ";
    };
  },
  dover(g) {
    const EDGE = -6.5, n = S.players.length, half = S.mini.half, w = 2 * half + 2.4, deep = half + 1.2 - EDGE; // khớp lớp Dover
    mesh(box(w, 5, deep), [mat("#f1ede2"), mat("#f1ede2"), mat(theme.floor[0]), mat("#d8d2c2"), mat("#f1ede2"), mat("#fffaf0")], 0, -2.5, EDGE + deep / 2, g);
    const sea = mesh(new THREE.PlaneGeometry(60, 6.4), mat("#4f7f96", { roughness: 0.25 }), 0, -0.75, EDGE - 3.2, g);
    sea.rotation.x = -Math.PI / 2;
    mesh(box(w, 0.06, 0.28), "#fffaf0", 0, 0.03, EDGE + 0.14, g);
    mesh(box(w, 0.05, 0.12), "#e23b3b", 0, 0.05, EDGE + 0.6, g);
    const lanes = S.players.map((_, i) => { const x = (i - (n - 1) / 2) * 4.6; mesh(box(2.8, 0.04, 10 - EDGE), mat(COLORS[i], { transparent: true, opacity: 0.3 }), x, 0.01, (10 + EDGE) / 2, g).castShadow = false; return x; });
    const horses = S.players.map(() => propAt("hobby", 2.6, 0, 0, 0, g)), big = placard(g, 8.5, 0, 4.2, -9), tags = S.players.map(() => placard(g, 2.9, 0, 0, 0)), was = [];
    let state = "";
    return ([now_, round, turf, gait, gap, gain], dt, now) => {
      if (now_ !== state) { if (now_ === "run") sfx("go"); if (now_ === "show") sfx("era"); state = now_; }
      big(`Vòng ${round}/5 · ${turf}`);
      horses.forEach((m, i) => {
        const p = avatars[i]?.group.position, there = !!p && !!snap.b[i]?.[3];
        m.visible = there;
        const t = tags[i](there && state === "show" ? (gap[i] == null ? "Tõm!" : `${gap[i].toFixed(2)}m +${gain[i]}`) : "", gap[i] == null ? "#b3261e" : "#1d7a3c");
        if (!there) return;
        m.position.set(p.x, p.y + 0.05 + (gait[i] === "run" && state === "run" ? Math.abs(Math.sin(now * 14)) * 0.14 : 0), p.z - 0.9);
        m.rotation.y = Math.PI;
        t.position.set(p.x, Math.max(0, p.y) + 3.2, p.z);
        if (was[i] && was[i] !== gait[i]) { if (gait[i] === "fall") { shout(avatars[i].group, "Tõm!", false); sfx("splat"); } else if (gait[i] === "slide" && i === S.you) sfx("ready"); }
        was[i] = gait[i];
      });
      return state === "read" ? "Xem mặt cỏ mà canh" : state === "show" ? "" : gait[S.you] === "run" ? "Space để ghìm cương!" : "";
    };
  },
});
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
  shots.push({ s, a, b, key, t: 0, self: from === to, loud: hit || ["rocket", "punch", "hammer"].includes(key), blocked });
  sfx(hit ? "boom" : key === "rocket" ? "fire" : ["punch", "hammer"].includes(key) ? "dash" : key); // đấm và búa kêu lúc trúng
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
    else if (k.loud) { boom(k.b.x, k.b.z, 1.6, k.b.y); if (k.key !== "rocket") sfx(k.key); }
    else if (!k.self) sfx("hit");
  }
  shots.splice(0, shots.length, ...shots.filter((k) => k.t < 1));
}
const mineMarks = new THREE.Group(), litterMarks = new THREE.Group();
board.add(mineMarks, litterMarks);
/** Nhân vật khổng lồ của tình huống: vịt dẫm nhà, đĩa bay, nam châm. Hiện trên ô đang có chuyện lúc lật thẻ. */
const GIANTS = { kaiju: ["duck", 7], ufo: ["ufo", 6], gather: ["magnet", 5] }, CASTLE_GIANTS = { ...GIANTS, gather: ["glasshall", 5] };
let giant = null;
function showGiant(s) {
  const key = s.phase === "show" && s.icon === "twist" && s.spot >= 0 && GIANTS[s.twist[0]] ? `${s.round},${s.twist[0]},${s.spot}` : "";
  if ((giant?.key ?? "") === key) return;
  if (giant) dispose(giant.m);
  giant = null;
  if (!key) return;
  const [art, size] = (s.castle ? CASTLE_GIANTS : GIANTS)[s.twist[0]], [x, y, z] = spots[s.spot];
  giant = { key, m: prop(art, size, x, y, z, board), y, at: performance.now() / 1000, floats: art !== "duck" };
}
function moveGiant(now) {
  if (!giant) return;
  const t = now - giant.at, fall = Math.max(0, 1 - t / 0.7);
  giant.m.position.y = giant.y + fall * fall * 26 + (giant.floats ? 4 + Math.sin(now * 2.5) * 0.6 : Math.abs(Math.sin(Math.max(0, t - 0.7) * 5)) * 2.2); // vịt thì nhảy dẫm, đĩa bay thì lơ lửng
  giant.m.rotation.y = giant.floats ? now * 1.5 : Math.sin(now * 2.5) * 0.5;
}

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

/* ---- các trò bấm phím: sàn nhảy 3D, còn dãy phím vẽ phẳng trên #pad để ở góc máy nào cũng rõ ---- */
const ARROW = { u: "#ff7a6b", d: "#5aa9f0", l: "#4fc27a", r: "#f2a71b" }, GRADES = ["Trượt!", "Tạm!", "Đẹp!", "Tuyệt đỉnh!"], INK = "#4a3a31";
let typed = ""; // các phím mình vừa bấm trong trò nhại lại
/** Ô mũi tên bo góc; key viết hoa là mũi tên ngược, x là đầu lâu, trống là ô chưa biết. */
function arrowTile(c, x, y, size, key, look = {}) {
  const k = key.toLowerCase(), s = size / 2, red = key && key !== k;
  c.save();
  c.translate(x, y);
  c.globalAlpha = look.alpha ?? 1;
  c.fillStyle = look.fill ?? (red ? "#e5383b" : k === "x" ? "#2b2140" : ARROW[k] ?? "#8d86a8");
  c.strokeStyle = look.edge ?? "#ffffff";
  c.lineWidth = size * 0.07;
  c.beginPath(); c.roundRect(-s, -s, size, size, size * 0.24); c.fill(); c.stroke();
  c.fillStyle = "#ffffff";
  c.textAlign = "center"; c.textBaseline = "middle";
  if (ARROW[k]) {
    c.rotate({ u: 0, r: 1, d: 2, l: 3 }[k] * Math.PI / 2);
    c.beginPath(); c.moveTo(0, -s * 0.66); c.lineTo(s * 0.6, 0); c.lineTo(s * 0.24, 0); c.lineTo(s * 0.24, s * 0.64); c.lineTo(-s * 0.24, s * 0.64); c.lineTo(-s * 0.24, 0); c.lineTo(-s * 0.6, 0); c.fill();
    if (red) { c.rotate(-{ u: 0, r: 1, d: 2, l: 3 }[k] * Math.PI / 2); c.font = `800 ${size * 0.24}px 'Baloo 2', sans-serif`; c.fillStyle = "#ffe14d"; c.fillText(tr("NGƯỢC"), 0, s * 1.34); }
  } else { c.font = `800 ${size * 0.62}px 'Baloo 2', sans-serif`; c.fillText(k === "x" ? "☠" : "?", 0, size * 0.06); }
  c.restore();
}
/** Sàn nhảy đổi màu và bảng phím. draw(c, x, me, now, dt) vẽ trên khung 760 x 190; said nằm ở x[at]. Trả về hàm cập nhật. */
function danceFloor(g, at, draw, loud = true) {
  square(g);
  const spots = Array.from({ length: 40 }, (_, k) => [(k % 8) - 3.5, ((k / 8) | 0) - 2]);
  const lit = batch(box(2, 0.06, 2), "#ffffff", spots, (o, [x, z]) => { o.position.set(x * 2.1, 0.02, z * 2.1 + 1.5); return "#ffffff"; }, g);
  lit.castShadow = false;
  const panel = $("#pad"), c = panel.getContext("2d"), tints = ["#7b5cc4", "#4f7fc9", "#3f9c8f", "#c4608f"];
  panel.hidden = false;
  g.addEventListener("removed", () => { panel.hidden = true; });
  let heard = null, step = -1, word = { text: "", t: 9, good: true };
  return (x, dt, now) => {
    const beat = (now * 2) | 0, said = x[at], streak = x[at + 1], me = S.you;
    if (beat !== step) { step = beat; spots.forEach(([a, b], k) => lit.setColorAt(k, _c.set(tints[(Math.abs(a * 2 + b * 3 + beat) | 0) % 4]))); lit.instanceColor.needsUpdate = true; }
    said.forEach(([n, grade], i) => {
      if (heard && n !== heard[i]) {
        if (i === me) { word = { text: GRADES[grade], t: 0, good: grade > 0 }; sfx(grade ? "coin" : "bonk"); }
        if (loud || i === me && streak[i] && streak[i] % 10 === 0) shout(avatars[i].group, loud ? GRADES[grade] : `${streak[i]} liên tiếp!`, grade > 0);
      }
      if (streak[i] > 1 && avatars[i]) avatars[i].groove = now + 0.25;
    });
    heard = said.map(([n]) => n);
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, 760, 190);
    c.fillStyle = "#2b2140e0"; c.beginPath(); c.roundRect(2, 2, 756, 186, 24); c.fill();
    const hint = draw(c, x, me, now, dt);
    word.t += dt;
    if (word.t < 0.7) { c.globalAlpha = Math.min(1, (0.7 - word.t) * 4); c.font = "800 34px 'Baloo 2', sans-serif"; c.textAlign = "center"; c.lineWidth = 8; c.lineJoin = "round"; c.strokeStyle = word.good ? "#1d8a3e" : "#b3261e"; c.fillStyle = "#ffffff"; c.strokeText(tr(word.text), 380, 34 - word.t * 12); c.fillText(tr(word.text), 380, 34 - word.t * 12); c.globalAlpha = 1; }
    return hint;
  };
}
/** Trôi mượt giữa hai lần máy chủ báo: tự chạy theo speed mỗi giây, lệch nhiều thì nhảy hẳn tới. */
function glide() {
  let v = null, last;
  return (target, stamp, dt, speed) => {
    if (v === null || Math.abs(target - v) > Math.abs(speed) * 0.35) v = target;
    else { v += speed * dt; if (stamp !== last) v += (target - v) * 0.15; }
    last = stamp;
    return v;
  };
}
Object.assign(ARENAS, {
  dance(g) {
    const flow = glide();
    let was = 0, song = "";
    return danceFloor(g, 5, (c, x, me, now, dt) => {
      const [seq, at, goal, spot, over, , , span] = x, k = spot[me] ?? 0, done = k >= seq.length, t = flow(at, x, dt, 1 / span), size = Math.min(62, 700 / seq.length - 12);
      if (seq === song && k < was && !over[me]) sfx("nope");
      if (seq !== song) sfx("turn");
      was = k; song = seq;
      [...seq].forEach((d, i) => arrowTile(c, 380 + (i - (seq.length - 1) / 2) * (size + 12), 78, size * (i === k && !over[me] ? 1.1 : 1), d, i < k ? { fill: "#4a4166", edge: "#7cf29c", alpha: 0.7 } : { alpha: over[me] ? 0.35 : 1 }));
      const X = (f) => 50 + f * 660;
      c.fillStyle = "#5a4f80"; c.beginPath(); c.roundRect(50, 142, 660, 20, 10); c.fill();
      for (const [w, color] of [[0.36, "#6f8f5a"], [0.2, "#7ddc8a"], [0.09, "#ffd04d"]]) { c.fillStyle = color; c.fillRect(X(goal - w / span), 142, (2 * w * 660) / span, 20); } // rộng đúng bằng khung chấm của máy chủ
      c.fillStyle = done && !over[me] ? "#ffffff" : "#b9b0d8"; c.beginPath(); c.arc(X(Math.min(1, t)), 152, 15, 0, 7); c.fill();
      return over[me] ? "Chờ dãy sau…" : done ? "Space khi bóng vào vạch vàng!" : "Bấm theo dãy, mũi tên đỏ bấm ngược!";
    });
  },
  beat(g) {
    const flows = new Map();
    return danceFloor(g, 2, (c, x, me, now, dt) => {
      const [notes, lead, , streak] = x, X = (t) => 110 + (t / lead) * 600;
      c.fillStyle = "#5a4f80"; c.fillRect(110, 104, 630, 6);
      c.strokeStyle = "#ffd04d"; c.lineWidth = 7; c.beginPath(); c.arc(110, 107, 44, 0, 7); c.stroke();
      for (const id of flows.keys()) if (!notes.some((n) => n[0] === id)) flows.delete(id);
      for (const [id, key, t, hit] of [...notes].reverse()) {
        if (!flows.has(id)) flows.set(id, glide());
        const left = flows.get(id)(t, x, dt, -1);
        if (!hit.includes(me)) arrowTile(c, X(left), 107, 58, key, { alpha: left < -0.1 ? 0.4 : 1 });
      }
      if (streak[me] > 2) { c.font = "800 26px 'Baloo 2', sans-serif"; c.textAlign = "right"; c.fillStyle = "#ffe14d"; c.fillText(tr(`Liên tiếp ${streak[me]}`), 736, 172); }
      return "Bấm đúng lúc phím chạm vòng tròn, đầu lâu thì đừng bấm";
    }, false);
  },
  echo(g) {
    let was = "", shown = "";
    return danceFloor(g, 8, (c, x, me) => {
      const [state, n, k, on, spot, marks, answer, left] = x, mine = spot[me] ?? 0, size = Math.min(58, 700 / n - 10), row = (at) => 380 + (at - (n - 1) / 2) * (size + 10);
      if (state !== was) { was = state; if (state === "show") typed = ""; if (state === "play") sfx("go"); }
      if (`${k}${on}` !== shown) { shown = `${k}${on}`; if (on) sfx("beep"); }
      if (state === "show") {
        if (on) arrowTile(c, 380, 92, 112, on);
        for (let i = 0; i < n; i++) { c.fillStyle = i <= k ? "#ffd04d" : "#5a4f80"; c.beginPath(); c.arc(380 + (i - (n - 1) / 2) * 24, 170, 7, 0, 7); c.fill(); }
        return "Nhớ cho kỹ, chưa bấm vội!";
      }
      for (let i = 0; i < n; i++) arrowTile(c, row(i), 92, size, state === "open" ? answer[i] : i < mine ? typed[i] ?? "" : "", { edge: i < mine ? "#7cf29c" : marks[me] < 0 && i === mine ? "#ff5a4d" : "#ffffff", ...(state === "play" && i >= mine ? { fill: "#5a4f80" } : {}) });
      if (state === "play") { c.fillStyle = "#ffd04d"; c.fillRect(50, 164, (660 * left) / (2.2 + 0.6 * n), 8); }
      return state === "open" ? "Đáp án đây" : marks[me] > 0 ? "Đúng hết rồi!" : marks[me] < 0 ? "Sai mất rồi, chờ dãy sau" : "Bấm lại theo trí nhớ!";
    });
  },
  cook(g) {
    square(g);
    const FOOD = [["tomato", "cà chua"], ["carrot", "cà rốt"], ["cheese", "phô mai"], ["egg", "trứng"], ["eggplant", "cà tím"], ["shroom", "nấm xanh"]], BURN = 4.6, W = 1.7;
    const words = ["Nổ vạc!", "Còn sống nhăn!", "Hơi khét!", "Vừa chín!", "Bỏ nhầm đồ!", "Bưng trộm!"];
    FOOD.forEach(([key], k) => {
      const x = 3.6 * Math.cos((k * Math.PI) / 3), z = 3.6 * Math.sin((k * Math.PI) / 3), y = groundAt(x, z);
      mesh(cyl(1.1, 1.2, 0.35, 24), "#a8754a", x, y + 0.17, z, g);
      propAt(key, 1.5, x, y + 0.35, z, g);
    });
    const homes = [[8.6, 8.6], [8.6, -8.6], [-8.6, 8.6], [-8.6, -8.6]].slice(0, S.players.length), held = S.players.map(() => propAt("egg", 0.85, 0, 0, 0, g));
    const pots = homes.map(([x, z], i) => {
      const y = groundAt(x, z), menu = [0, 1, 2, 3].map(() => propAt("egg", 0.95, x, y + 2.3, z, g)), bar = new THREE.Group();
      zoneMark(g, x, z, 2.1, COLORS[i]);
      bar.position.set(x, y + 2.7, z); bar.rotation.x = -0.6; g.add(bar);
      const cell = (from, to, color) => mesh(box((2 * W * (to - from)) / BURN, 0.45, 0.08), color, W * ((from + to) / BURN - 1), 0, 0, bar);
      cell(0, 2, "#bfd4ea"); cell(2, 3.4, "#4fc27a"); cell(3.4, BURN, "#e5533d"); // khớp RAW, DONE, BURN của máy chủ
      return { pot: propAt("cauldron", 1.9, x, y, z, g), menu, bar, pin: mesh(box(0.12, 0.85, 0.14), "#2b2140", 0, 0, 0.08, bar), x, y, z };
    });
    let heard = null;
    return ([need, hands, fire, said], dt, now) => {
      pots.forEach((p, i) => {
        const on = fire[i] >= 0;
        p.menu.forEach((m, k) => { m.visible = need[i][k] !== undefined; if (m.visible) { m.geometry = propGeometry(FOOD[need[i][k]][0]); m.position.x = p.x + (k - (need[i].length - 1) / 2) * 1.15; m.rotation.y = now; } });
        p.bar.visible = on;
        p.pin.position.x = W * ((2 * Math.max(0, fire[i])) / BURN - 1);
        p.pot.rotation.z = on ? Math.sin(now * 30) * 0.02 * fire[i] : 0;
      });
      held.forEach((m, i) => { const at = avatars[i]?.group.position; m.visible = hands[i] >= 0 && !!at; if (m.visible) { m.geometry = propGeometry(FOOD[hands[i]][0]); m.position.set(at.x, at.y + 1.8, at.z); } });
      said.forEach(([n, grade], i) => {
        if (!heard || n === heard[i]) return;
        shout(avatars[i].group, words[grade], [2, 3, 5].includes(grade));
        if (!grade) boom(pots[i].x, pots[i].z, 2.4, pots[i].y);
        else if (i === S.you) sfx(grade === 4 ? "bonk" : grade === 5 ? "steal" : "salary");
      });
      heard = said.map(([n]) => n);
      const me = S.you;
      if (!need[me]) return "";
      if (fire[me] >= 0) return fire[me] < 2 ? "Chưa chín, canh vạc đi…" : fire[me] < 3.4 ? "Chín rồi, Space bưng ra!" : "Sắp nổ, bưng mau!";
      return hands[me] >= 0 ? `Mang ${FOOD[hands[me]][1]} về vạc của bạn!` : `Cần: ${need[me].map((k) => FOOD[k][1]).join(", ")}`;
    };
  },
  pairs(g) {
    square(g);
    const faces = ["duck", "crown", "mine", "rocket", "cactus", "snowman", "gift", "London", "magnet", "sailboat", "hut", "ghost"], at = (k) => [((k % 6) - 2.5) * 3.1, (((k / 6) | 0) - 1.5) * 3.1];
    const cards = Array.from({ length: 24 }, (_, k) => {
      const card = new THREE.Group(), [x, z] = at(k);
      card.position.set(x, 0.12, z);
      g.add(card);
      const plate = mesh(box(2.6, 0.16, 2.6), mat("#6b55a8"), 0, 0, 0, card), mark = mesh(new THREE.TorusGeometry(0.62, 0.13, 8, 28), mat("#d9ccff"), 0, 0.09, 0, card), toy = propAt("gift", 1.7, 0, 0.08, 0, card);
      mark.rotation.x = Math.PI / 2;
      return { card, plate, mark, toy, kind: -1, up: 0 };
    });
    return ([kinds, who], dt, now) => {
      const mine = who.filter((w) => w === S.you).length;
      cards.forEach((c, k) => {
        const kind = kinds[k];
        if (kind !== c.kind) {
          if (kind >= 0) { c.toy.geometry = propGeometry(faces[kind]); sfx(faces[kind] === "ghost" ? "tw_ghost" : "swap"); }
          if (kind === -2 && c.kind !== -2) sfx("ready");
          c.kind = kind;
        }
        c.up += ((kind >= 0 ? 1 : 0) - c.up) * Math.min(1, dt * 14);
        c.card.visible = kind !== -2;
        c.card.position.y = 0.12 + Math.sin(c.up * Math.PI) * 0.7;
        c.card.rotation.x = Math.sin(c.up * Math.PI) * 0.6;
        c.toy.visible = c.up > 0.4; c.toy.scale.setScalar(1.7 * c.up); c.toy.rotation.y = Math.sin(now * 2) * 0.4;
        c.mark.visible = c.up < 0.4;
        c.plate.material.color.set(kind >= 0 ? COLORS[who[k]] : "#6b55a8");
      });
      return mine === 1 ? "Tìm thẻ giống nó!" : mine === 2 ? "Không khớp rồi…" : "Đứng lên thẻ, bấm Space để lật";
    };
  },
  ghosts(g) {
    square(g);
    const X = [-7.2, -2.4, 2.4, 7.2], marks = X.map((x, i) => zoneMark(g, x, 3.5, 2.1, ["#8f7bd8", "#5aa9f0", "#4fc27a", "#f2a71b"][i]));
    const tag = (text) => canvasTexture(256, 256, (c) => { c.font = "800 210px 'Baloo 2', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 30; c.lineJoin = "round"; c.strokeStyle = INK; c.fillStyle = "#ffffff"; c.strokeText(text, 128, 142); c.fillText(text, 128, 142); });
    const tags = X.map((x) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false })); s.position.set(x, 0.7, 5.1); s.scale.setScalar(2.4); s.renderOrder = 7; g.add(s); return s; });
    const sync = pool(g, ([, x, y, z, real, right]) => { const m = propAt(real ? "ghost" : "bat", real ? 1.9 : 1.7, x, y, z); m.rotation.y = right ? 0.9 : -0.9; return m; });
    let was = "", nums = "";
    return ([state, flock, options, count, left], dt, now) => {
      sync(flock, (m, [id, x, y, z, real]) => { m.position.x += (x - m.position.x) * Math.min(1, dt * 18); m.position.y = y + Math.sin(now * (real ? 3 : 9) + id) * 0.3; m.position.z = z; m.rotation.z = Math.sin(now * (real ? 2 : 14) + id) * 0.2; });
      if (state !== was) { was = state; sfx(state === "fly" ? "tw_ghost" : state === "pick" ? "turn" : "ready"); }
      if (String(options) !== nums) { nums = String(options); options.forEach((n, k) => { tags[k].material.map?.dispose(); tags[k].material.map = tag(n); tags[k].material.needsUpdate = true; }); }
      X.forEach((_, k) => { tags[k].visible = marks[k].visible = options.length > 0; marks[k].material.opacity = state === "open" && options[k] !== count ? 0.15 : 0.75; });
      return state === "fly" ? "Đếm MA, đừng đếm dơi!" : state === "pick" ? `Có mấy con ma? ${left}s` : `Có ${count} con ma!`;
    };
  },
});

/* Bụi, lấp lánh và vòng sáng: một mẻ hạt dùng chung, hết đời thì nhường chỗ cho hạt mới. Mỗi hạt: [x, y, z, vx, vy, vz, tuổi, đời, cỡ, sức rơi] */
const specks = Array.from({ length: 260 }, () => null), hoops = [];
const speckMesh = batch(new THREE.OctahedronGeometry(1), mat("#ffffff", { roughness: 0.6 }), specks, (o) => { o.scale.setScalar(0); return "#ffffff"; }, scene);
speckMesh.castShadow = speckMesh.receiveShadow = speckMesh.frustumCulled = false;
let speckAt = 0;
/** Bắn n hạt từ một chỗ. push: văng ngang, lift: văng lên, pull: sức rơi. */
function sprinkle([x, y, z], n, colors, { push = 2, lift = 4, pull = 9, size = 0.09, life = 0.8 } = {}) {
  if (!fancy()) return;
  for (let k = 0; k < n; k++) {
    const a = Math.random() * 6.28, r = push * (0.4 + Math.random() * 0.6), i = speckAt++ % specks.length;
    specks[i] = [x + Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3, Math.cos(a) * r, lift * (0.5 + Math.random() * 0.5), Math.sin(a) * r, 0, life * (0.6 + Math.random() * 0.4), size * (0.6 + Math.random() * 0.8), pull];
    speckMesh.setColorAt(i, _c.set(colors[k % colors.length]));
  }
  speckMesh.instanceColor.needsUpdate = true;
}
/** Vòng sáng loang ra trên một ô. */
function hoop([x, y, z], color, size = 2.4) {
  if (!fancy()) return;
  const m = mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }), x, y + 0.2, z, scene);
  m.castShadow = false;
  hoops.push({ m, t: 0, size });
}
function moveSpecks(dt) {
  let any = false;
  specks.forEach((p, i) => {
    if (!p) return;
    any = true;
    p[6] += dt; p[4] -= p[9] * dt;
    for (let k = 0; k < 3; k++) p[k] += p[k + 3] * dt;
    const left = 1 - p[6] / p[7];
    _o.position.set(p[0], p[1], p[2]); _o.rotation.set(p[6] * 5, i, 0); _o.scale.setScalar(Math.max(0, left) ** 0.6 * p[8]); _o.updateMatrix();
    speckMesh.setMatrixAt(i, _o.matrix);
    if (left <= 0) specks[i] = null;
  });
  speckMesh.visible = any;
  if (any) speckMesh.instanceMatrix.needsUpdate = true;
  for (const k of hoops) {
    k.t += dt / 0.8;
    k.m.scale.setScalar(0.5 + (k.size - 0.5) * (1 - (1 - Math.min(1, k.t)) ** 3));
    k.m.material.opacity = Math.max(0, 1 - k.t) * 0.9;
    if (k.t >= 1) dispose(k.m);
  }
  hoops.splice(0, hoops.length, ...hoops.filter((k) => k.t < 1));
}
/** So hai trạng thái liền nhau để bắn hiệu ứng: đất đổi chủ, lên nhà, có tiền. */
function celebrate(prev, s) {
  if (prev.tiles !== s.tiles && prev.tiles.length !== s.tiles.length) return;
  const got = s.owner.map((o, i) => i).filter((i) => s.owner[i] !== prev.owner[i] && s.owner[i] >= 0), built = s.level.map((l, i) => i).filter((i) => s.level[i] > prev.level[i]);
  if (got.length < 5) for (const i of got) { hoop(spots[i], COLORS[s.owner[i]]); sprinkle(spots[i], 14, [COLORS[s.owner[i]], "#fff3c4"]); } // tráo cả bàn thì thôi, kẻo rối
  if (built.length < 5) for (const i of built) { hoop(spots[i], "#ffd04d", 2); sprinkle(spots[i], s.level[i] > 4 ? 34 : 12, ["#ffd04d", "#fff3c4", "#ff9d5c"], { lift: s.level[i] > 4 ? 7 : 4.5 }); }
  s.players.forEach((p, i) => {
    const gain = p.money - (prev.players[i]?.money ?? p.money), at = avatars[i]?.group.position;
    if (gain >= 200 && at) sprinkle([at.x, at.y + 1.6, at.z], Math.min(16, 5 + (gain / 250) | 0), ["#ffc933", "#ffe27a"], { push: 1.6, lift: 5, pull: 12, size: 0.13, life: 0.9 });
  });
}

/** Chữ to bay lên từ đầu nhân vật. */
const shouts = [];
function shout(group, text, good) {
  text = tr(text);
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, map: canvasTexture(512, 96, (c) => {
    let px = 66;
    do c.font = `800 ${(px -= 4)}px 'Baloo 2', sans-serif`; while (px > 24 && c.measureText(text).width > 480);
    c.textAlign = "center"; c.lineJoin = "round"; c.lineWidth = 14;
    c.strokeStyle = good ? "#1d8a3e" : "#b3261e"; c.fillStyle = "#ffffff";
    c.strokeText(text, 256, 68); c.fillText(text, 256, 68);
  }) }));
  m.scale.set(6, 1.12, 1);
  m.renderOrder = 8;
  scene.add(m);
  shouts.push({ m, group, t: 0 });
}
function moveShouts(dt) {
  for (const k of shouts) {
    k.t += dt / 1.6;
    k.m.position.copy(k.group.position).setY(k.group.position.y + 3 + k.t * 1.6);
    k.m.material.opacity = Math.min(1, (1 - k.t) * 3);
    if (k.t >= 1) dispose(k.m);
  }
  shouts.splice(0, shouts.length, ...shouts.filter((k) => k.t < 1));
}

function boom(x, z, r, y = 0) {
  sfx("boom");
  const m = mesh(ball(1), mat("#ffb000", { emissive: "#ff5a00", transparent: true }), x, y + 0.5, z, scene);
  booms.push({ m, r, t: 0 });
}

/* ---------- mạng ---------- */
const bagShut = () => S.locked === S.you || S.twist?.[0] === "puritan"; // về bét mini game, hoặc Trung Cổ đang cấm Giáng sinh
const itemOf = (key) => ITEMS[S?.castle ? 1 : 0][key]; // bàn Trung Cổ gọi tên món đồ kiểu khác
let ITEMS = [{}, {}], MINIS = [], MEDALS = {}, TAGS = {}, inviteUrl = "", phoneUrl = "", S = null, stateAt = 0, ws, portraits = {}, cards = {}, avatars = [], entered = false;
const send = (o) => ws?.readyState === 1 && ws.send(JSON.stringify(o));
function connect() {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
  ws.onopen = () => {
    if (location.hash.startsWith("#qua=")) { // vừa từ trang http sang để dùng micro, xem goSafe
      try {
        const { local, seat, guest } = JSON.parse(decodeURIComponent(location.hash.slice(5)));
        for (const k of ["settings", "pass", "name", "char", "color", "skin", "hat", "gear", "dice", "econ"]) if (typeof local[k] === "string") localStorage[k] = local[k];
        if (typeof seat === "string") { sessionStorage.token = seat; sessionStorage.moved = 1; }
        if (guest) sessionStorage.guest = guest;
      } catch { /* link hỏng thì vào như người mới */ }
      history.replaceState(null, "", location.pathname);
      return location.reload(); // cài đặt và ngoại hình chỉ đọc lúc mở trang
    }
    const ticket = location.hash.match(/^#ve=(\w+)$/)?.[1]; // vé vào hồ sơ Admin, xem ticket trong hoso.py
    if (ticket) { history.replaceState(null, "", location.pathname); delete localStorage.pass; send({ t: "ticket", token: ticket }); }
    else if (localStorage.pass) send({ t: "resume", token: localStorage.pass });
    const token = sessionStorage.token;
    if (token) send({ t: "rejoin", token });
    else showJoin(true);
  };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === "mini") { miniSounds(snap, m); m.was = snap?.b; m.at = performance.now() / 1000; snap = m; }
    else if (m.t === "hello") { ITEMS = m.items; MINIS = m.minis; MEDALS = Object.fromEntries((m.medals ?? []).map(([k, ...v]) => [k, v])); TAGS = m.tags ?? {}; setShared(m.songs); setTune(m.tune); inviteUrl = ["localhost", "127.0.0.1"].includes(location.hostname) ? m.url : location.origin; phoneUrl = m.wifi ?? ""; safePort = m.safe ?? 0; }
    else if (m.t === "state") { m.tiles ??= S.tiles; onState(m); } // bàn cờ không đổi thì máy chủ không gửi lại
    else if (m.t === "avatars") { portraits = m.photo; cards = m.card; renderProfile(); if (S?.phase === "over") renderHud(); }
    else if (m.t === "joined") { sessionStorage.token = m.token; showJoin(false); $("#chat ol").replaceChildren(); backlog = m.talk; resumeVoice(); }
    else if (m.t === "rejoin_failed") { delete sessionStorage.token; showJoin(true); if (sessionStorage.moved) $("#join").requestSubmit(); delete sessionStorage.moved; } // moved: sang trang https lúc còn ở phòng chờ, ghế cũ đã bỏ nên ngồi lại luôn
    else if (m.t === "say") hearSay(m);
    else if (m.t === "rtc") onRtc(m.from, m.d);
    else if (m.t === "tune") { setTune(m.url); tuneNote = m.bad ? "Link này không dùng được. Mở playlist trên soundcloud.com rồi chép link ở thanh địa chỉ." : ""; if (!$("#setup").hidden) drawSettings(); }
    else if (m.t === "me") onMe(m);
    else if (m.t === "denied") $("#denied").textContent = m.text;
    else if (m.t === "error") $("#error").textContent = m.text;
  };
  ws.onclose = () => { banner("Mất kết nối, đang thử lại…"); setTimeout(connect, 1500); };
}

const SCORE_SOUND = { coins: "coin", snowball: "splat", balloon: "pump", moles: "bonk", simon: "coin", chicks: "chirp", redlight: "coin", shells: "coin", dizzy: "ready", gifts: "coin", glass: "ready", draw: "coin", pairs: "coin", ghosts: "coin", dragon: "coin", maze: "coin", tarts: "coin", archery: "coin", table: "coin", bell: "coin", crest: "coin", pilgrims: "pop", thames: "treasure", powder: "coin", dover: "coin", bowls: "coin" };
function miniSounds(old, m) {
  if (!old || S?.phase !== "mini") return;
  const me = m.b[S.you], was = old.b[S.you], id = S.mini.id;
  if (me && me[5] > was[5]) sfx("hit");
  if (me && SCORE_SOUND[id] && me[4] > was[4]) sfx(SCORE_SOUND[id]);
  if (me && me[9] && !was[9] && me[3]) sfx("land");
  if (m.bulls.some((k) => !old.bulls.some((o) => o[0] === k[0]))) sfx("gallop");
  if (m.boxes?.some((k) => !old.boxes?.some((o) => o[0] === k[0]))) sfx("drop");
  if (me && (id === "goals" || id === "gifts") && me[4] < was[4]) sfx("lose");
  if (m.b.some((b, i) => !b[3] && old.b[i][3])) sfx("out");
  if ((id === "crown" || id === "bomb") && m.x[0] !== old.x[0] && m.x[0] >= 0) sfx("steal");
  if (id === "redlight" && m.x !== old.x && m.x !== "yellow") sfx(m.x === "red" ? "red" : "go");
}
function stateSounds(old, s) {
  if (!old || s.you < 0) return;
  if (s.phase === "lobby" && old.phase === "lobby" && s.players.length !== old.players.length) sfx(s.players.length > old.players.length ? "join" : "leave");
  if (s.phase === "intro" && old.phase === "intro" && s.players.filter((p) => p.ready).length > old.players.filter((p) => p.ready).length) sfx("ready");
  if (s.players.some((p, i) => old.players[i]?.out && !p.out)) sfx("box_shield"); // hồi sinh
  if (s.players.some((p, i) => old.players[i] && ((p.out && !old.players[i].out) || p.debt > old.players[i].debt))) sfx("bankrupt");
  const me = s.players[s.you], was = old.players[s.you], changed = s.phase !== old.phase;
  if (s.thrown > old.thrown) sfx("dice");
  if (changed && s.phase === "roll" && s.turn === s.you) { sfx("turn"); document.body.classList.remove("bare"); } // tới lượt mình thì hiện lại giao diện
  if (changed && s.phase === "fork" && s.turn === s.you) sfx("fork");
  if (s.phase === "show" && s.icon && (changed || s.icon !== old.icon || s.again !== old.again) && old.phase !== "roll") sfx(s.icon === "twist" ? `tw_${s.twist[0]}` : s.icon === "gojail" ? "jail" : s.icon);
  if (dealing(s) && changed) sfx("turn");
  if (s.offer?.bids?.length > (old.offer?.bids?.length ?? 0)) sfx("coin");
  if (["buy", "price", "bid", "ask"].includes(old.phase) && s.owner.some((o, i) => o !== old.owner[i])) sfx("buy");
  else if (["buy", "roll"].includes(old.phase) && s.turn === old.turn && s.level.some((v, i) => v > old.level[i])) sfx("build");
  else if (me && was && s.phase !== "lobby" && old.phase !== "lobby" && me.money !== was.money) sfx(me.money > was.money ? "coin" : "lose");
  if (changed && s.phase === "result") sfx(s.result.find((r) => r.i === s.you)?.place === 1 ? "win" : "end");
  if (changed && s.phase === "over") sfx("victory");
  if (s.stake?.[0] === s.you && old.stake && old.stake[0] !== s.you) sfx("hit"); // lời tố hay cướp biển vừa chuyển sang mình
  if (s.icon === "award" && s.icon === old.icon && s.msg !== old.msg) sfx("win");
  if (s.phase !== "lobby" && old.phase !== "lobby" && s.treasure[0] !== old.treasure[0]) sfx("treasure");
}

/* ---------- cảnh ghé nhà: cả bàn cùng thấy ai vừa vào đất của ai ---------- */
const VISIT_LINES = [
  "Khách tới! Khách tới!", "Mời vào, tiền để ngoài cửa", "Đi đâu mà vội mà vàng", "Nhà nghỉ này không cho ở chùa", "Chờ mãi mới có người ghé", "Quẹt thẻ hay tiền mặt?", "Ủa, bạn thân! Vẫn tính tiền nha", "Wifi miễn phí, còn lại tính tiền",
  "Nhìn ví là biết khách quý", "Đừng sợ, đau một chút thôi", "Nhớ để dép ngay ngắn", "Bạn bè gì tầm này", "Giá này là giá người nhà rồi đó", "Vào dễ lắm, ra mới khó", "Hên quá, đang thiếu tiền điện", "Có check-in thì có trả tiền",
  "Nhà em chó không cắn, chủ mới cắn", "Ngồi chơi, tiền tự chạy", "Tưởng ai, hóa ra cây ATM", "Trả bằng nụ cười không nhận nha", "Đừng giả vờ đi nhầm", "Hôm nay không giảm giá", "Ghé hoài vậy, nhớ tui hả?", "Xin chào và tạm biệt ví bạn",
];
const PAID_LINES = ["Lần sau nhớ ghé nữa nha", "Cảm ơn nhà tài trợ", "Tiền thối hả? Không có đâu", "Đánh giá 5 sao giùm nha", "Ví nhẹ đi cho dễ bay", "Tối nay có lẩu rồi!", "Khách sộp quá", "Đi đường cẩn thận, hết tiền rồi mà"];
const SOLD_LINES = ["Nhà tui mà! Nhà tui mà!", "Cho tui xin lại cái rèm", "Ủa khoan, nồi cơm còn trong đó", "Cầm tiền mà lòng đau như cắt", "Tui mới lau nhà xong", "Nhớ cho con mèo ăn giùm", "Bán nhà chứ không bán kỷ niệm", "Vậy tối nay ngủ đâu?"];
const OLD_VISIT = [ // bàn Trung Cổ
  "Mở cổng! Có khách!", "Hạ cầu xuống. Hạ giá thì không", "Kẻ nào dám tới gần tòa nhà này?", "Ngựa để ngoài, tiền để trong", "Nộp vàng, hoặc trả lời ba câu đố", "Ngài có hẹn trước với lãnh chúa không?", "Trà miễn phí, chỗ ngồi thì tính tiền", "Trông kìa, một túi tiền biết đi",
  "Lau ủng trước khi vào", "Nhà này có ma, ma cũng thu tiền", "Xin lỗi vì phải thu tiền, nhưng vẫn thu", "Đi lạc à? Đi lạc cũng tính tiền", "Thời tiết tệ nhỉ? Tiền thuê cũng vậy", "Chó săn không cắn, chủ mới cắn", "Camelot đi lối này, qua quầy thu tiền", "Rồng đang ngủ, trả tiền khẽ thôi",
  "Hiệp sĩ gì mà đi bộ thế?", "Vua đi qua đây còn phải trả", "Tiếng vó ngựa đâu? À, hai vỏ dừa", "Mời vào, coi chừng cái hào",
];
const OLD_PAID = ["Trời phù hộ cái ví của ngài", "Đa tạ nhà tài trợ hoàng gia", "Tiền thối à? Hẹn kiếp sau", "Nhớ khen nhà này ở quán rượu nhé", "Nhẹ túi thì ngựa chạy nhanh", "Tối nay có heo quay rồi!", "Chỉ là vết xước ở túi tiền thôi", "Đi cẩn thận, ngoài kia còn thuế nữa"];
const OLD_SOLD = ["Đổi vương quốc này lấy một con ngựa!", "Cho xin lại tấm thảm thêu", "Khoan, nồi súp còn trên bếp", "Bán đất mà đau như trúng tên", "Vừa mới đuổi hết chuột xong", "Nhớ cho con rồng ăn giùm", "Bán nhà chứ không bán con ma", "Vậy tối nay ngủ chuồng ngựa à?"];
const lineOf = (lines, tile) => lines[(tile * 5 + S.round * 3 + S.turn) % lines.length]; // tính từ trạng thái chung nên máy nào cũng thấy cùng một câu
let visitKey = "", visitEnd = 0;
/** Tấm bưu thiếp: khách a ở đất tile của chủ b. deal: "rent" trả thuê, "buy" mua đứt, bỏ trống là vừa tới. */
function playVisit(a, b, tile, price, deal) {
  const box = $("#visit"), t = tiles[tile], owner = deal === "buy" ? a : b, secs = deal ? 2.6 : 3.2; // khớp với thời lượng trong index.html
  const tag = (i) => { const c = el("span", { className: "tag", textContent: S.players[i].name }); c.style.setProperty("--c", COLORS[i]); return c; };
  const who = (i, side) => el("div", { className: `who ${side}` }, faceOf(i, true), tag(i));
  const sign = el("div", { className: "sign", textContent: `Nhà ${S.players[owner].name}` });
  const scene = el("div", { className: "scene" }, el("div", { className: "rays" }), el("div", { className: "hill" }), el("div", { className: "city" }, pic(artOf(t)), sign), who(a, "guest"), who(b, "host"));
  if (deal) {
    for (let k = 0; k < 4; k++) { const m = pic(deal === "buy" ? "hut" : "salary"); m.classList.add("fly", deal); m.style.animationDelay = `${0.15 + k * 0.18}s`; scene.append(m); }
    scene.append(el("div", { className: `stamp ${deal}` }, deal === "buy" ? (S.castle ? "Chiếm đất!" : "Mua đứt!") : "Đã trả thuê", el("b", { textContent: `$${price}` })));
  } else scene.append(el("div", { className: "bubble", textContent: lineOf(S.castle ? OLD_VISIT : VISIT_LINES, tile) }));
  box.className = deal ?? "";
  box.style.setProperty("--h", COLORS[owner]);
  box.replaceChildren(el("div", { className: "post" }, scene, el("h2", {}, tag(a), deal === "buy" ? " lấy nhà của " : deal ? " trả tiền cho " : " vào đất của ", tag(b)),
    el("p", {}, deal ? `${S.players[b].name}: "${lineOf(deal === "buy" ? (S.castle ? OLD_SOLD : SOLD_LINES) : S.castle ? OLD_PAID : PAID_LINES, tile)}"` : t.name, deal || !price ? "" : el("b", { textContent: `Thuê $${price}` }))));
  box.hidden = false;
  visitEnd = performance.now() + secs * 1000;
  document.body.classList.add("visiting"); // thẻ chờ cảnh này xong mới hiện
  setTimeout(() => performance.now() < visitEnd - 30 || endVisit(), secs * 1000);
}
const endVisit = () => { $("#visit").hidden = true; document.body.classList.remove("visiting"); };
function watchVisit(old, s) {
  const i = s.at, o = s.owner[i], t = s.tiles[i], key = `${s.round},${s.turn},${s.path?.n},${i}`;
  if (((["buy", "price", "bid"].includes(old.phase) && old.offer?.no) || (old.phase === "ask" && old.offer?.fee && s.owner[old.offer.tile] !== old.owner[old.offer.tile])) && s.phase === "show") {
    const { tile, rent } = old.offer, host = old.owner[tile], bought = s.owner[tile] !== host;
    if (bought || rent) playVisit(bought ? s.owner[tile] : s.turn, host, tile, bought ? +/với giá \$(\d+)/.exec(s.msg)[1] : rent, bought ? "buy" : "rent");
  } else if (t?.type === "land" && o >= 0 && o !== s.turn && key !== visitKey && !s.icon && (s.offer?.no ? s.phase === "buy" : s.phase === "show" && /tiền thuê|miễn phí/.test(s.msg) && !/ để giữ /.test(s.msg))) {
    visitKey = key;
    sfx("meet");
    playVisit(s.turn, o, i, s.offer?.rent ?? +(/trả \$(\d+)/.exec(s.msg)?.[1] ?? 0));
  }
}

/** Dựng lại bàn nếu ô đổi, và nhân vật nào đổi hình. Gọi lại khi nhân vật Trung Cổ tải xong. */
function dress(s) {
  const key = s.tiles === tiles ? mapKey : JSON.stringify(s.tiles);
  if (key !== mapKey || (heroic() && !cast.length)) { mapKey = key; tiles = s.tiles; buildBoard(); avatars.forEach((a) => (a.route = [])); }
  s.players.forEach((p, i) => {
    const key = `${p.av}:${i}:${booOf(p) ? p.boo : heroic() ? p.hero : ""}`;
    if (avatars[i]?.key !== key) {
      if (avatars[i]) dispose(avatars[i].group);
      avatars[i] = new Avatar(key, p, i);
    }
    avatars[i].rename(p.name, mateOf(p), ["lobby", "over"].includes(s.phase) || (!s.mini && s.turn === i) ? p.title : ""); // trên bàn cờ chỉ người tới lượt hiện tag, đứng chung ô khỏi che nhau
  });
  avatars.splice(s.players.length).forEach((a) => dispose(a.group));
}
let gloomy = false;
function onState(s) {
  const prev = S;
  S = s;
  keepNames(s.players.flatMap((p) => [p.name, p.name + mateOf(p)]));
  s.players.forEach((p, i) => (COLORS[i] = TEAM[p.color ?? i][1]));
  stateAt = performance.now() / 1000;
  const threw = prev && s.thrown > prev.thrown;
  if (threw) diceStart = stateAt;
  if (s.phase === "order") thrower = threw ? Math.max(0, s.first.findIndex((d, i) => d && !prev.first[i])) : s.you >= 0 && !s.first[s.you] ? s.you : thrower;
  else if (threw || s.phase === "roll") thrower = s.turn; // hết lượt thì giữ nguyên xúc xắc của người vừa đổ cho tới lượt sau
  if (threw) rolledBy = thrower;
  if (thrower >= s.players.length) thrower = 0;
  const prevMap = mapKey;
  dress(s);
  const key = mapKey;
  const id = ["intro", "mini", "result"].includes(s.phase) ? s.mini.id : null;
  const gloom = !id && !!s.castle;
  if (arena?.id !== id || gloom !== gloomy) {
    if (arena) dispose(arena.group);
    arena = null;
    theme = THEMES[id] ?? theme;
    gloomy = gloom;
    if (id) {
      const group = new THREE.Group();
      scene.add(group);
      snap = null;
      arena = { id, group, live: decorate(group, s.mini.half), update: ARENAS[id](group), terrain: s.mini.map && buildTerrain(group, s.mini.map), hazards: buildHazards(group) };
    }
  }
  setAir();
  if (s.phase === "jobs") { drilling = false; freshTitles = []; }
  if (s.phase === "over" && prev && prev.phase !== "over") overAt = stateAt;
  if (!entered && s.you >= 0 && s.phase !== "lobby") showJoin(false); // đang đổi nhân vật thì chủ phòng bắt đầu
  if (!entered) renderRoom();
  if (prev && s.phase !== "lobby" && (s.turn !== prev.turn || (s.phase !== prev.phase && [s.phase, prev.phase].includes("roll")))) resetView(); // sang lượt ai thì về nhìn người đó
  else if (eye === "free" && ((WHOLE.includes(s.phase) && s.phase !== prev?.phase) || (s.icon === "twist" && prev?.icon !== "twist"))) resetView();
  updateBoard();
  markFork();
  if (prev && s.path && s.path.n !== prev.path?.n) {
    const a = avatars[s.path.who];
    a.route.push(...s.path.tiles);
    if (prev.phase === "roll") a.hold = stateAt + ROLL; // chờ xúc xắc dừng
  }
  if (String(s.mines) !== String(prev?.mines)) {
    [...mineMarks.children].forEach(dispose);
    for (const i of s.mines) { prop("mine", 0.6, spots[i][0] + 0.8, spots[i][1] + 0.12, spots[i][2] + 0.75, mineMarks); }
  }
  if (key !== prevMap || String(s.litter) !== String(prev?.litter)) {
    [...litterMarks.children].forEach(dispose);
    for (const [i, kind] of s.litter) prop(kind === "cash" ? "salary" : "banana", kind === "cash" ? 0.68 : 0.8, spots[i][0] - 0.78, spots[i][1] + 0.12, spots[i][2] + 0.72, litterMarks).rotation.y = i;
  }
  showGiant(s);
  if (key !== prevMap || String(s.treasure) !== String(prev?.treasure)) placeChest(s.treasure);
  if (prev && s.fx && s.fx.n !== prev.fx?.n) shoot(s.fx);
  if (s.phase !== "show" || s.icon !== "twist" || s.again) endIsle();
  else if (s.twist[5] != null && prev && (prev.phase !== "show" || prev.icon !== "twist")) startIsle(s.twist[0], s.twist[5]);
  if (s.phase !== "roll" || s.turn !== s.you || s.used) picked = null;
  if (s.phase !== "roll" || !(wishing === -1 ? s.wish.length : s.wish.some(([i]) => i === wishing))) wishing = null; // -1: đang chọn xem hỏi mua ô nào
  if (!s.sites.length || s.turn !== s.you) building = false;
  stateSounds(prev, s);
  if (prev && entered && s.phase !== "lobby") watchVisit(prev, s);
  if (s.phase === "lobby") diary.length = 0;
  else if (s.msg && s.msg !== prev?.msg) { diary.push([s.turn, s.msg, s.icon === "twist"]); if (diary.length > 30) diary.shift(); renderDiary(); }
  const call = s.you >= 0 && !s.paused && (["roll", "buy", "fork"].includes(s.phase) && s.turn === s.you ? "Đến lượt bạn!" : dealing(s) ? (s.offer.plea ? "Có người cần bạn quyết!" : "Mua bán đất!") : s.phase === "intro" && !s.players[s.you].ready ? "Sắp vào mini game!" : "");
  document.title = call ? `● ${tr(call)}` : TITLE; // đang ở tab khác vẫn biết
  renderHud();
  if (prev && prev !== s && board.visible && ![s.phase, prev.phase].includes("lobby")) celebrate(prev, s);
  if (prev && prev.phase !== "lobby" && s.phase !== "lobby") s.players.forEach((p, i) => floatMoney(i, p.money - (prev.players[i]?.money ?? p.money)));
}

const TITLE = document.title, diary = []; // diary: những chuyện vừa xảy ra, [lượt của ai, nội dung, có phải thẻ tình huống không]
/* ---------- HUD ---------- */
const CAP = / ⏎$| \([A-Z]\)$/; // phím tắt ghi ở cuối chữ của nút
function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  if (TOUCH && tag === "button" && props.textContent) e.textContent = props.textContent.replace(CAP, "");
  else if (tag === "button" && CAP.test(props.textContent ?? "")) e.replaceChildren(props.textContent.replace(CAP, ""), el("kbd", { className: "cap", textContent: CAP.exec(props.textContent)[0].replace(/[ ()]/g, "") })); // không có bàn phím thì khỏi nhắc phím tắt
  e.append(...kids);
  return e;
}
/** Lồng ảnh vào vòng tròn: ảnh cá nhân thì phủ kín, có danh hiệu thì thêm khung. */
function framed(body, photo, frame, color) {
  const f = el("span", { className: `face${photo ? " shot" : ""}${frame != null ? " framed" : ""}`, ariaHidden: true }, photo ? el("img", { src: photo, alt: "" }) : body, frame != null ? el("img", { className: "frame", src: FRAMES[frame], alt: "" }) : "");
  f.style.setProperty("--c", color);
  return f;
}
/** Ảnh đại diện tròn nền màu người chơi. body: chỉ lấy hình nhân vật, bỏ ảnh cá nhân và khung. */
function faceOf(i, body) {
  const p = S.players[i], pet = booOf(p) ? booPic(p.boo) : heroic() ? heroPic(p.hero) : facePic(p.char, p);
  return framed(pet, body ? null : portraits[p.av], body ? null : p.frame, COLORS[i]);
}
const dot = (i) => { const d = el("span", { className: "dot" }); d.style.background = COLORS[i]; return d; };
function banner(text) {
  const b = $("#top .panel");
  b.hidden = !text;
  b.textContent = text;
}
const btn = (text, msg, main) => el("button", { textContent: text, className: main ? "main" : "", onclick: () => send(typeof msg === "function" ? msg() : msg) });

/* Mỗi tin từ máy chủ dựng lại các nút. Nếu dựng lại đúng lúc tay đang đè thì cú bấm bị mất, nên chờ nhả tay rồi mới dựng. */
let holding = false, stale = false, letGo = 0;
function release(ms = 0) {
  clearTimeout(letGo);
  letGo = setTimeout(() => { holding = false; if (stale) { stale = false; renderHud(); } }, ms);
}
/** Bấm nút hộ bàn phím, giữ nút lún một nhịp để người chơi thấy. */
function tap(b) {
  if (!b || b.disabled) return;
  holding = true;
  b.classList.add("down");
  b.click();
  setTimeout(() => b.classList.remove("down"), 90);
  release(90);
}
const dead = (b) => b.disabled || b.ariaDisabled === "true";
document.addEventListener("pointerdown", (e) => {
  const b = e.target.closest?.("button");
  if (!b || dead(b)) return;
  clearTimeout(letGo);
  holding = true;
  sfx("click"); // kêu ngay lúc đè, không đợi nhả tay
});
for (const t of ["pointerup", "pointercancel", "blur"]) addEventListener(t, () => holding && release());

let tuning = false, drilling = false; // bảng tùy chỉnh ván, danh sách mini game để tập có đang mở không
const RULES = { // luật chủ phòng chỉnh được: tên và cách đọc giá trị; các mức nằm ở RULES trong game.py
  rounds: ["Số vòng", (v) => (v ? `${v} vòng` : "Không giới hạn")],
  money: ["Vốn đầu ván", (v) => `$${v}`],
  time: ["Mỗi lượt", (v) => `${v} giây`],
  mini: ["Mini game", (v) => (v > 1 ? `${v} vòng một lần` : v ? "Mỗi vòng" : "Không có")],
  sets: ["Bộ để thắng", (v) => `${v} bộ`],
  eras: ["Thời loạn", (v) => (v ? "Có" : "Không có")],
  quests: ["Mật lệnh", (v) => (v ? "Có" : "Không có")],
  items: ["Túi đồ", (v) => (v ? "Có" : "Không có")],
  tax: ["Thuế người giàu", (v) => (v ? "Có" : "Không có")],
};
const GENTLE = ["mini", "items", "tax"]; // các luật Trung Cổ thong thả tắt, giống GENTLE trong game.py
/** Cách thắng và các luật đang chọn, để cả phòng cùng thấy trước khi vào ván. */
function rulesHint() {
  const n = S.rules.rounds;
  const goal = S.castle ? `Thắng bằng ${S.rules.sets} bộ màu hoặc Gia đình hạnh phúc${n ? `, hết ${n} vòng thì ai giàu nhất thắng` : ""}` : n ? `Ai giàu nhất sau ${n} vòng thì thắng` : "Không giới hạn vòng: thắng bằng phá sản cả bàn hoặc Cuộc đời viên mãn";
  return el("p", { className: "hint" }, goal, el("br"), Object.entries(S.rules).filter(([k]) => k !== "rounds" && k !== "sets").map(([k, v]) => `${RULES[k][0]}: ${RULES[k][1](v).toLowerCase()}`).join(" · "));
}
/** Bảng chỉnh luật của chủ phòng: mỗi luật một hàng, hai nút lùi và tiến một mức; mức khác mặc định thì tô vàng. */
function rulesPanel() {
  const rows = Object.entries(S.rules).map(([k, v]) => {
    const [base, ...levels] = S.levels[k], [name, read] = RULES[k], at = levels.indexOf(v);
    const step = (d, sign, word) => el("button", { type: "button", textContent: sign, ariaLabel: `${name}: ${word}`, disabled: !(at + d in levels), onclick: () => send({ t: "rule", k, v: levels[at + d] }) });
    return el("div", { className: `rule${v === base ? "" : " new"}` }, el("span", { textContent: name }), step(-1, "‹", "giảm"), el("b", { textContent: read(v) }), step(1, "›", "tăng"));
  });
  return el("div", { className: "rules" }, ...rows);
}
let reading = null; // ô đồ đang mở lời giải thích trên màn cảm ứng
let picked = null; // ô đồ đang chờ chọn mục tiêu
let building = false; // đang mở danh sách ô xây được nhà
let wishing = null; // ô đất đang chọn giá để hỏi mua
function useSlot(i) {
  const key = S.players[S.you]?.items[i], usable = canRoll() && !S.used && !bagShut() && key !== "shield";
  if (TOUCH && key && reading !== i && !(usable && itemOf(key)[2])) { reading = i; picked = null; return renderHud(); } // chạm lần đầu để đọc, chạm nữa mới dùng
  reading = null;
  if (!canRoll() || S.used || bagShut() || !key || key === "shield") {
    $("#bag").children[i]?.animate({ translate: ["0", "-5px", "5px", "-3px", "0"] }, 220); // lắc đầu: chưa dùng được
    return sfx("nope");
  }
  if (itemOf(key)[2]) { picked = picked === i ? null : i; renderHud(); }
  else send({ t: "item", slot: i });
}
function renderBag(show) {
  const items = S.players[S.you]?.items ?? [], locked = bagShut(), ready = canRoll() && !S.used && !locked;
  const usable = ready && items.some((k) => k !== "shield");
  $("#bag").hidden = !show || !S.rules.items;
  document.body.classList.toggle("nobag", !S.rules.items);
  $("#bag").classList.toggle("remind", usable && picked === null); // nhắc dùng đồ trước khi đổ xúc xắc
  $("#bag").dataset.hint = tr("Dùng đồ trước khi đổ nhé!"); // chữ do css vẽ nên phải dịch sẵn
  $("#bag").replaceChildren(...[0, 1, 2, 3, 4].map((i) => {
    const key = items[i], b = el("button", { className: `slot${picked === i || (key && reading === i) ? " picked" : ""}`, onclick: () => useSlot(i) });
    if (!key) { b.disabled = true; b.ariaLabel = "Ô trống"; return b; }
    const [name, text] = itemOf(key);
    b.ariaDisabled = !ready || key === "shield";
    b.ariaLabel = `${name}: ${text}`;
    b.append(pic(key), el("kbd", { textContent: key === "shield" ? "tự động" : locked ? "khóa" : !TOUCH ? i + 1 : ready && reading === i ? "dùng" : "" }), el("span", { className: "tip" }, el("b", { textContent: name }), text + (locked && key !== "shield" ? `. Đang khóa vì ${S.twist?.[0] === "puritan" ? "cấm Giáng sinh" : "về bét"}, mở lại ${S.castle ? "ở vòng sau" : "sau mini game tới"}.` : "")));
    return b;
  }));
}

let recentKey = "";
/** Bảng Vừa xong: năm việc mới nhất của người chơi. Bỏ tình huống, câu lặp và câu chỉ báo số vừa đổ, vì đã thấy trên bàn. */
function renderRecent() {
  const doer = ([i, msg]) => (S.players[i] && msg.includes(S.players[i].name) ? i : S.players.findIndex((p) => msg.includes(p.name)));
  const last = diary.filter((d, k) => doer(d) >= 0 && !d[2] && !/ đổ được \d+$/.test(d[1]) && !diary.slice(k + 1, k + 4).some((e) => e[1] === d[1])).slice(-5), key = last.map((d) => d[1]).join();
  if (key === recentKey) return; // không có gì mới thì đừng chạy lại hiệu ứng
  recentKey = key;
  $("#recent").classList.toggle("none", !last.length);
  $("#recent ol").replaceChildren(...last.map((d) => {
    const i = doer(d), li = el("li", {}, faceOf(i), el("span", { textContent: d[1] }));
    li.style.setProperty("--c", COLORS[i]);
    return li;
  }));
}
function renderDiary() {
  if ($("#log").hidden) return;
  $("#log ol").replaceChildren(...diary.slice(-14).map(([i, msg]) => el("li", {}, S.players[i] ? dot(i) : "", msg)));
  $("#log").scrollTop = 1e6;
}
/** Rê chuột hoặc chạm vào bảng tên: các ô đất của người đó phát sáng và hiện chi tiết. */
let watching = -1;
const landMarks = new THREE.Group();
board.add(landMarks);
function watch(i) {
  if (i === watching) return;
  watching = i;
  [...landMarks.children].forEach(dispose);
  const p = S?.players[i], box = $("#deeds");
  box.hidden = !p || !board.visible;
  if (box.hidden) return;
  $("#tip").hidden = true;
  for (const k of landsOf(i).flat()) { // ô đã có: vòng màu người đó; ô còn thiếu trong bộ: vòng trắng mảnh hơn
    const mine = S.owner[k] === i, c = mine ? COLORS[i] : "#ffffff";
    mesh(new THREE.TorusGeometry(mine ? 1.35 : 1.2, mine ? 0.14 : 0.08, 8, 32), mat(c, { emissive: c, emissiveIntensity: 0.7 }), spots[k][0], spots[k][1] + 0.22, spots[k][2], landMarks).rotation.x = Math.PI / 2;
  }
  const stat = (key, text, title) => el("span", { title, ariaLabel: `${title}: ${text}` }, pic(key), text), sum = wealth(i), sets = landsOf(i);
  box.style.setProperty("--c", COLORS[i]);
  box.replaceChildren(
    el("div", { className: "stats" }, stat("salary", cash(p.money), "Tiền mặt"), stat("hut", cash(sum[1]), "Giá trị đất"), stat("job", `${cash(p.salary)}/vòng`, p.job), p.married ? pic("heart") : "", p.shop ? stat("chef", `+${cash(p.shop)}/vòng`, "Quán cà phê") : "", p.kids ? stat("bottle", `×${p.kids}`, "Con") : "", p.debt ? stat("tax", cash(-p.debt), "Nợ cứu trợ") : ""),
    el("p", { className: "hint" }, el("b", { textContent: p.job }), p.perk ? `: ${p.perk}` : ""),
    stackBar(sum, 1),
    sets.length ? el("div", { className: "sets" }, ...sets.map((set) => {
      const own = set.filter((k) => S.owner[k] === i), d = el("div", { className: `set${own.length === set.length ? " full" : ""}` },
        el("div", { className: "head" }, el("b", { textContent: `${own.length}/${set.length}` }), S.castle ? "" : ISLE_NAMES[tiles[set[0]].tier], el("span", { textContent: `thuê tới ${cash(Math.max(...own.map((k) => S.rent[k])))}` })),
        ...setRows(set, i));
      d.style.setProperty("--g", GROUPS[tiles[set[0]].group]);
      return d;
    })) : el("p", { className: "hint", textContent: "Chưa có ô đất nào" }));
  const r = $("#players").children[i].getBoundingClientRect(), thin = slim(), [w, h] = [box.offsetWidth, box.offsetHeight];
  const x = thin ? r.left : r.right + 14, y = thin ? r.bottom + 8 : r.top;
  box.style.transform = `translate(${Math.max(8, Math.min(x, innerWidth - w - 8))}px, ${Math.max(8, Math.min(y, innerHeight - h - 8))}px)`;
}
/** Từng ô của một bộ màu: ô vuông (số trong ô là số nhà), tên thành phố, ai đang giữ. me: người đang xem, ô của họ không ghi tên chủ. */
function setRows(set, me) {
  return set.map((k) => {
    const o = S.owner[k];
    return el("div", { className: "row" }, el("i", { className: o === me ? "own" : "", textContent: o === me && S.level[k] ? (tiles[k].build && S.level[k] > 4 ? "★" : S.level[k]) : "" }), tiles[k].name,
      o === me ? "" : o >= 0 ? el("small", {}, dot(o), S.players[o].name) : el("small", { textContent: `trống · $${S.price[k]}` }));
  });
}
/** Các bộ màu mà người này có ít nhất một ô; mỗi bộ là đủ ba ô của nó. */
function landsOf(i) {
  const sets = {};
  tiles.forEach((t, k) => t.type === "land" && (sets[t.group] ??= []).push(k));
  return Object.values(sets).filter((set) => set.some((k) => S.owner[k] === i));
}
const WEALTH = [["Tiền", "#6fc47c"], ["Đất", "#ffb84d"], ["Gia đình", "#ff8fb0"]];
/** Tài sản tách làm ba: tiền mặt, đất, gia đình. Cách tính đất giống value() của máy chủ. */
function wealth(i) {
  const p = S.players[i], land = tiles.reduce((sum, t, k) => sum + (S.owner[k] === i ? landValue(k) : 0), 0);
  return [p.money, land, p.worth + p.debt - p.money - land];
}
function stackBar(parts, share) {
  const bar = el("div", { className: "stack", title: WEALTH.map(([name], k) => `${name} ${cash(parts[k])}`).join(" · ") }, ...WEALTH.map(([, c], k) => { const s = el("i"); s.style.cssText = `--s:${c};flex:${Math.max(0, parts[k])}`; return s; }));
  bar.style.width = `${share * 100}%`;
  return bar;
}

/** Số tiền vừa cộng hoặc trừ, bay ra cạnh bảng tên. */
/** Nền emoji của một người: ảnh chụp thẳng mặt nhân vật họ đang dùng. Chụp một lần cho mỗi kiểu ăn mặc. */
const bases = {}, GLASSES = new Set(["shades", "glasses", "pixel"]);
const SHOT = 256, SPAN = 1.6, FLOOR = -0.08; // khung 200 x 200 trong stickers.js ứng với ô vuông cạnh SPAN, đáy ở độ cao FLOOR
function baseOf(p) {
  const fluffy = heroic() || !!p.boo, key = fluffy ? "fluffy" : `${p.char}-${p.skin}-${p.hat}-${p.gear}`;
  if (bases[key]) return bases[key];
  if (fluffy) return (bases[key] = stickerBase());
  const pet = buildAnimal(p.char, { skin: p.skin, hat: p.hat, gear: GLASSES.has(GEARS[p.gear]?.[1]) ? 0 : p.gear }); // kính che mất mắt nên bỏ ra
  const { min, max } = new THREE.Box3().setFromObject(pet), tall = Math.max(SPAN, max.y - FLOOR + 0.04, Math.min(2, max.x - min.x + 0.04)); // đội mũ cao, tai hay càng rộng thì lùi ra cho đủ khung
  const s = new THREE.Scene(), sunny = new THREE.DirectionalLight("#fff3d6", 1.6), cam = new THREE.OrthographicCamera(-tall / 2, tall / 2, tall / 2, -tall / 2, 0.1, 20);
  sunny.position.set(1, 3, 5);
  s.add(new THREE.HemisphereLight("#ffffff", "#e0c3a8", 2.4), sunny, pet);
  cam.position.set(0, FLOOR + tall / 2, 6);
  const { r } = openStudio(), size = r.getSize(new THREE.Vector2());
  r.setSize(SHOT, SHOT);
  r.render(s, cam);
  const image = Object.assign(document.createElement("canvas"), { width: SHOT, height: SHOT });
  image.getContext("2d", { willReadFrequently: true }).drawImage(r.domElement, 0, 0, SHOT, SHOT);
  r.setSize(size.x, size.y);
  dispose(pet);
  const zoom = SPAN / tall;
  return (bases[key] = stickerBase({ image, zoom, drop: 200 * (1 - zoom) }, p.char));
}

/* ---- chat: gõ chữ, emoji và câu có sẵn (mã nhỏ hơn số emoji là emoji, còn lại là câu) ---- */
const bubbles = []; // bong bóng trên đầu nhân vật: { m, i, t, secs }
const SAY_GAP = 1200, TEXT_GAP = 600; // không ngắn hơn SAY_GAP và TEXT_GAP của máy chủ
const ICONS = {
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3",
  mute: "M9 9v3a3 3 0 0 0 4.6 2.5M15 11V6a3 3 0 0 0-5.7-1.3M5.5 11.5a6.5 6.5 0 0 0 10 5.5M18.3 13a6 6 0 0 0 .2-1.5M12 18v3M4 4l16 16",
  ear: "M4 13v-1a8 8 0 0 1 16 0v1M4 13h3v6H5.5A1.5 1.5 0 0 1 4 17.5ZM20 13h-3v6h1.5A1.5 1.5 0 0 0 20 17.5Z",
  send: "M4 12 20 4l-5 16-3.5-6.5ZM11.5 13.5 20 4",
  smile: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5v.2M15 9.5v.2",
  leave: "M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M14 8l4 4-4 4M18 12H9",
  shut: "M6 6l12 12M18 6 6 18",
  lock: "M6 11h12v9H6ZM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  view: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7",
  log: "M5 7h14M5 12h14M5 17h9",
  pause: "M9 6v12M15 6v12",
  help: "M8.8 9.2a3.2 3.2 0 1 1 4.6 2.9c-.9.5-1.4 1.1-1.4 2.1M12 17.6v.1",
  gear: "M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM12 3v3M12 18v3M3 12h3M18 12h3M5.7 5.7l2 2M16.3 16.3l2 2M18.3 5.7l-2 2M7.7 16.3l-2 2",
};
function icon(k) {
  const s = el("span", { className: "ico", ariaHidden: true });
  s.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICONS[k]}"/></svg>`;
  return s;
}
const lineOfSay = (k) => (S?.castle ? OLD_PHRASES : PHRASES)[k - STICKERS.length];
let saidAt = -SAY_GAP, unread = 0;
function say(k) {
  const now = performance.now();
  if (now - saidAt < SAY_GAP) return;
  saidAt = now;
  send({ t: "say", k });
  $("#chat").classList.remove("tray");
  $("#chatBtn").classList.add("wait");
  setTimeout(() => $("#chatBtn").classList.remove("wait"), SAY_GAP);
}
/** Gửi câu đang gõ rồi trả bàn phím lại cho game; ô trống thì chỉ trả bàn phím. */
function sayText() {
  const box = $("#chat input"), now = performance.now();
  if (box.value.trim()) {
    if (now - saidAt < TEXT_GAP) return;
    saidAt = now;
    send({ t: "say", text: box.value });
    box.value = "";
    if (TOUCH) return;
  }
  box.blur();
}
function toggleChat(on = $("#chat").hidden) {
  const box = $("#chat");
  if (box.hidden === !on) return;
  box.hidden = !on || $("#chatBtn").hidden;
  $("#chatBtn").ariaExpanded = !box.hidden;
  document.querySelectorAll("#chat .lines button").forEach((b, k) => (b.textContent = lineOfSay(STICKERS.length + k)));
  if (box.hidden) return void (box.contains(document.activeElement) && document.activeElement.blur());
  markUnread(0);
  $("#chat ol").scrollTop = 1e6;
  if (!TOUCH) $("#chat input").focus({ preventScroll: true });
}
function markUnread(n) {
  unread = n;
  $("#chatBtn i").textContent = n > 9 ? "9+" : n || "";
}
/** Ghi một câu vào khung chat. Người nói liền nhiều câu thì chỉ hiện mặt và tên ở câu đầu. */
function logSay({ i, name, color, k, text }) {
  const list = $("#chat ol"), low = list.scrollHeight - list.scrollTop - list.clientHeight < 40, last = list.lastElementChild;
  const p = S?.players[i]?.name === name ? S.players[i] : null, line = text ?? lineOfSay(k);
  const face = p ? faceOf(i) : el("span", { className: "face" });
  face.style.setProperty("--c", TEAM[color]?.[1] ?? "");
  const li = el("li", { className: `${last?.dataset.name === name ? "more" : ""}${p && i === S.you ? " mine" : ""}` }, face, el("div", {}, el("b", { textContent: name, translate: false }), line ? el("span", { textContent: line, translate: text == null }) : el("img", { src: stickerUrl(k, p ? baseOf(p) : stickerBase()), alt: STICKERS[k] })));
  li.dataset.name = name;
  li.style.setProperty("--c", TEAM[color]?.[1] ?? "");
  list.append(li);
  while (list.children.length > 60) list.firstElementChild.remove();
  if (low) list.scrollTop = 1e6;
}
function hearSay(m) {
  logSay(m);
  showSay(m.i, m.k, m.text);
  if (m.text && m.i !== S.you && $("#chat").hidden && settings.chat) markUnread(unread + 1);
}
/** Cắt câu thành nhiều dòng vừa bề ngang, nhiều nhất ba dòng. */
function wrap(c, text, width) {
  const out = [""];
  for (let word of text.split(" ")) {
    while (c.measureText(word).width > width && word.length > 1) { // từ dài không có dấu cách
      let n = word.length;
      while (c.measureText(word.slice(0, n)).width > width) n--;
      if (out.at(-1)) out.push("");
      out[out.length - 1] = word.slice(0, n);
      out.push("");
      word = word.slice(n);
    }
    const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (c.measureText(next).width > width) out.push(word); else out[out.length - 1] = next;
  }
  const lines = out.filter(Boolean);
  return lines.length > 3 ? [lines[0], lines[1], `${lines[2].slice(0, -1)}…`] : lines;
}
const bubbleFont = "800 62px 'Baloo 2', sans-serif", ruler = document.createElement("canvas").getContext("2d");
function showSay(i, k, text) {
  const a = avatars[i], line = text ?? tr(lineOfSay(k));
  if (!settings.chat || !entered || !a || (!line && !STICKERS[k])) return;
  sfx("pop");
  sfx("voice", S.players[i].char);
  bubbles.filter((b) => b.i === i).forEach((b) => (b.t = 9)); // câu mới thay câu cũ
  ruler.font = bubbleFont;
  const rows = line ? wrap(ruler, line, 700) : [], secs = 2.6 + Math.min(5, (text?.length ?? 0) * 0.06);
  const w = line ? Math.max(300, ...rows.map((r) => ruler.measureText(r).width + 76)) : 256, tall = line ? 146 + rows.length * 66 : 256;
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, map: canvasTexture(Math.ceil(w), tall, (c) => {
    const top = 8, h = tall - 44;
    c.fillStyle = "#ffffff"; c.strokeStyle = COLORS[i]; c.lineWidth = 10; c.lineJoin = "round";
    c.beginPath(); c.roundRect(10, top, w - 20, h, 54); c.stroke(); c.fill();
    c.beginPath(); c.moveTo(w / 2 - 20, top + h - 3); c.lineTo(w / 2, top + h + 27); c.lineTo(w / 2 + 20, top + h - 3); c.stroke(); c.fill();
    c.fillRect(w / 2 - 24, top + h - 12, 48, 10);
    if (!line) return drawSticker(c, k, 24, 10, 208, baseOf(S.players[i]));
    c.font = bubbleFont; c.fillStyle = "#4a3a31"; c.textAlign = "center"; c.textBaseline = "middle";
    rows.forEach((r, n) => c.fillText(r, w / 2, top + h / 2 + 5 + (n - (rows.length - 1) / 2) * 66));
  }) }));
  m.center.set(0.5, 0);
  m.renderOrder = 9;
  m.userData = { wide: w / 256, tall: tall / 256 };
  scene.add(m);
  bubbles.push({ m, i, t: 0, secs });
  // cạnh bảng tên: nhân vật có thể đang ở ngoài khung hình
  document.querySelector(`.say[data-i="${i}"]`)?.remove();
  const card = $("#players").children[i], r = card?.getBoundingClientRect();
  if (!r?.width) return;
  const d = el("div", { className: `say${line ? " line" : ""}`, translate: text == null }, line ?? el("img", { src: stickerUrl(k, baseOf(S.players[i])), alt: STICKERS[k] }));
  d.dataset.i = i;
  d.style.setProperty("--c", COLORS[i]);
  d.style.animationDuration = `${secs}s`;
  document.body.append(d);
  setTimeout(() => d.remove(), secs * 1000);
  d.style.left = `${Math.min(r.right + 8, innerWidth - d.offsetWidth - 8)}px`;
  d.style.top = `${r.top + (r.height - d.offsetHeight) / 2}px`;
}
function moveBubbles(dt) {
  for (const [n, b] of bubbles.entries()) {
    b.t += dt / b.secs;
    const g = avatars[b.i]?.group, close = stage.visible, size = (close ? 1.25 : board.visible ? 2 : 2.5) * Math.min(1, b.t * b.secs * 4.6) * (1 + Math.max(0, 0.12 - b.t * b.secs / 2.6) * 2.5);
    if (!g || b.t >= 1) { b.t = 1; dispose(b.m); continue; }
    const crowd = bubbles.slice(n + 1).filter((o) => avatars[o.i]?.group.position.distanceTo(g.position) < 1.6).length; // đứng chung ô thì câu cũ xếp lên trên câu mới
    b.lift = THREE.MathUtils.lerp(b.lift ?? 0, crowd * 1.7, Math.min(1, dt * 10));
    b.m.visible = g.visible; // núp trong bụi thì bong bóng không làm lộ chỗ
    b.m.position.copy(g.position).setY(g.position.y + (close ? 1.75 : 2.75) * g.scale.y + (close ? 0 : b.lift)); // phòng chờ và bục: máy quay gần nên bong bóng nhỏ và thấp hơn
    b.m.scale.set(size * b.m.userData.wide, size * b.m.userData.tall, 1);
    b.m.material.opacity = Math.min(1, (1 - b.t) * 7);
  }
  bubbles.splice(0, bubbles.length, ...bubbles.filter((b) => b.t < 1));
}
$("#chatBtn").append(el("img", { alt: "" }), el("i"), el("kbd"));
let myFaces = null; // nền emoji đang hiện trong bảng chat
/** Bảng chat dùng mặt nhân vật của mình; đổi nhân vật thì vẽ lại. */
function refreshFaces() {
  const base = baseOf(S.players[S.you]);
  if (base === myFaces) return;
  myFaces = base;
  $("#chatBtn img").src = stickerUrl(0, base);
  document.querySelectorAll("#chat .faces img").forEach((img, k) => (img.src = stickerUrl(k, base)));
}
$("#chatBtn").onclick = () => toggleChat();
$("#chat").append(
  el("div", { className: "head" }, el("b", { textContent: "Trò chuyện" }), el("button", { type: "button", className: "round", ariaLabel: "Đóng khung chat", onclick: () => toggleChat(false) }, icon("shut"))),
  el("div", { className: "voice" }),
  el("ol", { role: "log", ariaLabel: "Các câu đã nói" }),
  el("div", { className: "faces" }, ...STICKERS.map((name, k) => el("button", { type: "button", title: k < 10 ? `${name} (Alt+${(k + 1) % 10})` : name, ariaLabel: name, onclick: () => say(k) }, el("img", { alt: "" })))),
  el("div", { className: "lines" }, ...PHRASES.map((text, k) => el("button", { type: "button", textContent: text, onclick: () => say(STICKERS.length + k) }))),
  el("form", { onsubmit: (e) => { e.preventDefault(); sayText(); } },
    el("button", { type: "button", className: "round", ariaLabel: "Emoji và câu có sẵn", title: "Emoji và câu có sẵn", onclick: () => $("#chat").classList.toggle("tray") }, icon("smile")),
    el("input", { type: "text", maxLength: 160, autocomplete: "off", placeholder: "Nhắn cả phòng…", ariaLabel: "Tin nhắn", onkeydown: (e) => { if (e.key === "Escape") toggleChat(false); } }) /* có ngoặc nhọn: trả về false là trình duyệt chặn luôn chữ đang gõ */,
    el("button", { className: "round main", ariaLabel: "Gửi" }, icon("send"))));

/* ---- kênh nói ---- */
setVoiceSend((m) => send(m));
let backlog = null; // các câu đã nói trước khi mình vào, chờ có mặt mọi người rồi mới ghi
let safePort = 0, moving = false; // cổng https của máy chủ; đang hỏi có mở trang https không
/** Sang trang https của cùng máy chủ, mang theo chỗ ngồi, hồ sơ và cài đặt vì trình duyệt coi đó là một trang khác hẳn. */
function goSafe() {
  const bag = { local: { ...localStorage }, seat: sessionStorage.token, guest: sessionStorage.guest };
  location.href = `https://${location.hostname}:${safePort}/#qua=${encodeURIComponent(JSON.stringify(bag))}`;
}
/** Nút giữ để nói, dùng được bằng chuột và ngón tay. */
let pressed = false; // đang giữ nút nói bằng chuột hoặc ngón tay
const talkBtn = (...kids) => el("button", { type: "button", disabled: voice.mode !== "mic", ariaLabel: "Giữ để nói", title: `Giữ để nói (${keyName(settings.keys.talk)})`, onpointerdown: () => pressTalk(pressed = true), oncontextmenu: (e) => e.preventDefault() }, ...kids);
function chooseHold(on) {
  settings.hold = on;
  saveSettings();
  setHold(on);
  renderVoice();
}
async function enterVoice() {
  setHold(settings.hold);
  await joinVoice(audio.ctx);
  renderHud();
}
function renderVoice() {
  backlog?.forEach(logSay);
  backlog = null;
  const others = S.players.flatMap((p, i) => (p.voice && i !== S.you ? [i] : [])), mine = S.players[S.you]?.voice, inside = voice.mode ? [S.you, ...others] : others;
  syncVoice(mine, others.map((i) => S.players[i].voice));
  const key = JSON.stringify([voice, moving, settings.keys.mic, settings.keys.talk, inside.map((i) => [S.players[i]?.name, S.players[i]?.av, S.players[i]?.voice])]), box = $("#chat .voice");
  const speaks = ["mic", "mute"].includes(voice.mode);
  $("#mics").hidden = !speaks || !settings.chat;
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const label = voice.mode === "mic" ? "Tắt mic" : "Bật mic", flipMic = () => { toggleMic(); renderVoice(); };
  const faces = el("div", { className: "who" }, ...inside.map((i) => { const f = faceOf(i); f.dataset.i = i; f.title = S.players[i].name; f.append(icon({ mute: "mute", ear: "ear" }[S.players[i].voice?.[1]] ?? "mic")); return f; }));
  $("#micBtn").className = voice.mode;
  $("#micBtn").ariaLabel = label;
  $("#micBtn").replaceChildren(icon(voice.mode === "mic" ? "mic" : "mute"));
  $("#micBtn").onclick = flipMic;
  $("#micBtn").title = `${label} (${keyName(settings.keys.mic)})`;
  $("#mics").replaceChildren($("#micBtn"), voice.hold ? talkBtn("Giữ", el("br"), "để nói") : "");
  box.replaceChildren(
    voice.mode ? el("div", { className: "row" }, faces, voice.mode === "ear" ? el("small", { textContent: "Chỉ nghe" }) : el("button", { type: "button", className: `round ${voice.mode}`, ariaLabel: label, title: `${label} (${keyName(settings.keys.mic)})`, onclick: flipMic }, icon(voice.mode)), el("button", { type: "button", className: "round", ariaLabel: "Rời kênh nói", title: "Rời kênh nói", onclick: () => { leaveVoice(); renderVoice(); } }, icon("leave")))
      : el("div", { className: "row" }, others.length ? faces : "", el("button", { type: "button", className: "talk", onclick: enterVoice }, icon(canTalk() ? "mic" : "ear"), canTalk() ? "Vào nói chuyện" : "Vào nghe")),
    speaks ? el("div", { className: "rounds", role: "group", ariaLabel: "Cách nói" }, ...[["Luôn mở mic", false], ["Giữ để nói", true]].map(([textContent, on]) => el("button", { type: "button", textContent, ariaPressed: voice.hold === on, onclick: () => chooseHold(on) }))) : "",
    speaks && voice.hold ? talkBtn(icon("mic"), TOUCH ? "Giữ nút này để nói" : `Giữ nút này hoặc phím ${keyName(settings.keys.talk)}`) : "",
    voice.note ? el("p", { className: "hint", textContent: voice.note }) : "",
    canTalk() || !safePort ? "" : moving ? el("div", { className: "move" }, el("p", { textContent: "Trình duyệt chỉ cho dùng micro ở trang được mã hóa. Trang đó dùng chứng chỉ do máy chủ phòng tự tạo nên trình duyệt sẽ báo không an toàn. Nếu bạn tin chủ phòng thì bấm Nâng cao rồi Tiếp tục, bạn sẽ về đúng chỗ đang ngồi." }), btns(el("button", { type: "button", className: "main", textContent: "Mở trang có micro", onclick: goSafe }), el("button", { type: "button", textContent: "Thôi", onclick: () => { moving = false; renderVoice(); } })))
      : el("button", { type: "button", className: "more", textContent: "Muốn nói bằng micro?", onclick: () => { moving = true; renderVoice(); } }));
}
setInterval(() => { // viền sáng quanh ai đang nói
  if (!S || !voice.mode) return;
  S.players.forEach((p, i) => {
    const on = !!p.voice && talking(p.voice[0]);
    $("#players").children[i]?.classList.toggle("talking", on);
    for (const f of document.querySelectorAll(`#chat .who [data-i="${i}"]`)) { f.classList.toggle("talking", on); f.classList.toggle("wait", !!p.voice && !linked(p.voice[0]) && !(voice.mode === "ear" && p.voice[1] === "ear")); }
  });
}, 150);

function floatMoney(i, delta) {
  const card = $("#players").children[i];
  if (!delta || !card) return;
  const r = card.getBoundingClientRect();
  const f = el("div", { className: `float ${delta > 0 ? "up" : "down"}`, textContent: `${delta > 0 ? "+" : "−"}$${Math.abs(delta)}`, onanimationend: () => f.remove() });
  f.style.left = `${r.right + 10}px`;
  f.style.top = `${r.top + 6}px`;
  document.body.append(f);
}

const purse = []; // số tiền đang hiện ở thẻ của từng người
/** Số tiền chạy dần tới số mới thay vì nhảy phắt. */
function rollMoney(dt) {
  if (!S || S.mini || S.phase === "lobby") return void (purse.length = 0);
  S.players.forEach((p, i) => {
    const was = purse[i] ?? p.money, gap = p.money - was;
    if (purse[i] === p.money) return;
    purse[i] = Math.abs(gap) < 3 ? p.money : was + gap * (1 - Math.exp(-7 * dt));
    const m = $(`#m${i}`);
    if (m) m.textContent = "$" + Math.round(purse[i]);
  });
}

const bar = () => el("div", { id: "bar" }, el("i"));
const btns = (...b) => el("div", { className: "btns" }, ...b);
/** Đầu bảng trong khung nút: tên việc, một dòng giải thích và nút đóng. */
const head = (title, note, close) => el("div", { className: "ptop" }, el("div", {}, el("b", { textContent: title }), el("small", { textContent: note })), el("button", { type: "button", ariaLabel: "Đóng", title: "Đóng", onclick: () => { close(); renderHud(); } }, icon("shut")));
/** Một dòng đất để chọn: hình, tên, chú thích, giá. level: cấp nhà sau khi xây, để vẽ các nấc. */
function lot(i, k, note, price, onclick, level = 0) {
  const t = tiles[i], b = el("button", { type: "button", className: "wish lot", onclick }, pic(artOf(t)), el("div", {}, el("b", { textContent: t.name }), el("small", { textContent: note }),
    level ? el("span", { className: "steps", ariaLabel: S.castle && level > 4 ? "khách sạn" : `nhà ${level}` }, ...Array.from({ length: S.castle ? 5 : 3 }, (_, n) => el("i", { className: n < level - 1 ? "on" : n === level - 1 ? "new" : "" }))) : ""), el("em", { textContent: cash(price) }), k < 9 && !TOUCH ? el("kbd", { textContent: k + 1 }) : "");
  b.style.setProperty("--c", GROUPS[t.group]);
  return b;
}
/** Thẻ mua đất kiểu giấy chủ quyền: tiền thuê từng cấp nhà, cấp sẽ có thì tô đậm. */
function deedCard(o) {
  const t = tiles[o.tile], owner = S.owner[o.tile], mine = S.turn === S.you, set = tiles.map((u, i) => i).filter((i) => tiles[i].group === t.group), own = set.filter((i) => S.owner[i] === S.turn).length, top = Math.max(1, ...(o.rents ?? []));
  const names = t.kind === "coach" ? ["1 bến", "2 bến", "3 bến", "4 bến"] : ["Đất trống", "1 nhà", "2 nhà", "3 nhà", ...(S.castle ? ["4 nhà", "Khách sạn"] : [])];
  return [el("div", { className: "dtop" }, pic(artOf(t)), el("div", {}, el("h2", { textContent: t.name }), el("span", { textContent: owner < 0 ? `Giá $${S.price[o.tile]}${trendText(o.tile)}` : owner === S.turn ? "Đất của bạn" : `Đất của ${S.players[owner].name}` })), mine ? "" : faceOf(S.turn)),
    o.rents ? el("div", { className: "rents", ariaLabel: "Tiền thuê" }, ...o.rents.map((r, k) => {
      const d = el("div", { className: k === o.step ? "now" : "" }, el("b", { textContent: cash(r) }), el("i"), el("small", { textContent: names[k] }));
      d.style.setProperty("--h", Math.sqrt(r / top));
      return d;
    })) : "",
    owner < 0 || owner === S.turn ? el("div", { className: "set" }, el("span", { textContent: "Cùng màu" }), ...set.map((i) => { const s = el("i", { title: tiles[i].name, className: i === o.tile ? "this" : "" }); if (S.owner[i] >= 0) s.style.setProperty("--o", COLORS[S.owner[i]]); return s; }), el("b", { textContent: `${own}/${set.length}` })) : "",
    o.rents && (owner < 0 || owner === S.turn) ? "" : el("p", { textContent: o.text }),
    mine && o.rent === undefined ? el("p", { className: "hint", textContent: `Trả xong còn ${cash(S.players[S.turn].money - o.cost)}` }) : ""];
}
const bets = (line) => el("p", { className: "bet" }, el("b", { textContent: S.castle ? "Luật Robin Hood" : "Vặt lông đại gia" }), ...S.bets.map((b) => el("span", { textContent: line(b) })));

/** Danh sách nghề để chọn: phím số, tên, lương, tài riêng. null là nghề bí mật. */
const jobList = (jobs, disabled = false) => el("div", { className: "jobs" }, ...jobs.map((j, pick) => {
  const b = btn("", { t: "job", pick });
  b.append(el("kbd", { textContent: pick + 1 }), el("span", {}, j ? j[0] : "Nghề bí mật", el("small", { textContent: j ? j[2] : "Chọn rồi mới biết" })), el("b", { textContent: j ? `$${j[1]}` : "?" }));
  b.disabled = disabled;
  return b;
}));

/** Thẻ bài lật ra khi ai đó dừng ở một ô hoặc gặp sự kiện; mua đất và chuyện Cuộc đời cũng bấm ngay trên thẻ. Trả về true nếu đang hiện. */
/** Nhịp ván do máy chủ tính: đầu ván êm đềm, giữa ván nóng dần, cuối ván hỗn loạn. */
/** Chế độ Vô hạn: năm mốc Cuộc đời viên mãn, cùng thứ tự với máy chủ. */
const LIFE_GOALS = [["heart", "Kết hôn"], ["pacifier", "Có con"], ["chef", "Từng mở quán"], ["hut", "Có nhà"], ["salary", "Dư dả $5000"]];
/** Bàn Trung Cổ: năm mốc Gia đình hạnh phúc. */
const HOME_GOALS = [["heart", "Kết hôn"], ["pacifier", "Hai con"], ["chef", "Quán đang mở"], ["hut", "Khách sạn"], ["salary", "Có $10000 tiền mặt"]];
const HEAT_NAMES = ["Êm đềm", "Nóng dần", "Hỗn loạn!"], pace = () => (S.castle ? S.era?.[1] ?? "Thái bình" : HEAT_NAMES[S.heat]);
const CARD_TITLE = { champ: "Chiến thắng!", sale: "Bán tháo!", jail: "Ngồi tù", freeze: "Đóng băng", gojail: "Vào tù", salary: "Lĩnh lương", crown: "Sắp thắng!", award: "Lễ trao danh hiệu", meet: "Chạm mặt" };
/** Bảng kinh tế ở góc màn hình: chỉ số giá đất qua các vòng, nơi lên xuống mạnh nhất, luật đang có hiệu lực, ai đang giữ bao nhiêu phần tài sản. */
let econOpen = localStorage.econ ? localStorage.econ === "1" : innerWidth > 800 && innerHeight > 500, econKey = "";
function renderEcon(playing) {
  const box = $("#econ"), on = playing && !S.mini && !["jobs", "over"].includes(S.phase) && S.you >= 0;
  box.hidden = !on;
  if (!on) return;
  const idx = S.index, now = idx.at(-1), was = idx.at(-2) ?? 100, move = now - was, lasting = S.twist?.[4] ? S.twist[2] : "";
  const key = JSON.stringify([econOpen, idx, S.trend, S.owner, S.players.map((p) => [p.worth, p.out]), S.treasure, lasting, S.threats, S.era, S.stake, S.quest]);
  if (key === econKey) return;
  econKey = key;
  const mood = move >= 5 ? ["Sốt đất", "hot"] : move <= -5 ? ["Ảm đạm", "cold"] : ["Ổn định", ""];
  const head = el("button", { type: "button", className: "head", ariaExpanded: econOpen, onclick: () => { econOpen = !econOpen; localStorage.econ = econOpen ? "1" : "0"; renderHud(); } },
    el("span", { textContent: "Kinh tế" }), el("b", { textContent: `${now}` }), el("i", { className: move > 0 ? "up" : move < 0 ? "down" : "", textContent: move ? `${move > 0 ? "▲" : "▼"}${Math.abs(move)}` : "–" }), el("small", { textContent: econOpen ? "▾" : "▸" }));
  box.classList.toggle("alarm", S.threats.length > 0); // có người sắp viên mãn thì bảng nháy đỏ, kể cả khi thu gọn
  const era = S.era ? el("div", { className: `law${S.stake ? " hot" : ""}`, title: S.era[2] }, S.era[1], S.stake ? el("span", { textContent: S.stake[1] }) : "") : ""; // Trung Cổ: đang ở thời loạn nào, thu gọn bảng vẫn thấy
  const q = S.quest, order = q ? el("button", { type: "button", className: "order", title: "Bấm để xem nghi vấn về mọi người", onclick: () => toggleOrders() }, // mật lệnh của mình, máy chủ không gửi cho ai khác
    pic(q.art), el("span", {}, el("small", { textContent: "Mật lệnh" }), q.text, el("small", { textContent: `${q.have}/${q.need} · thưởng ${cash(q.prize)} · tới hết vòng ${q.till}` }))) : "";
  if (!econOpen) return box.replaceChildren(head, era, order);
  const lo = Math.min(...idx, 90), hi = Math.max(...idx, 110), w = 200, h = 44, pts = idx.map((v, k) => `${idx.length > 1 ? (k * w) / (idx.length - 1) : w},${h - ((v - lo) / (hi - lo)) * h}`).join(" ");
  const line = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  line.setAttribute("viewBox", `-2 -4 ${w + 4} ${h + 8}`);
  line.innerHTML = `<line x1="0" x2="${w}" y1="${h - ((100 - lo) / (hi - lo)) * h}" y2="${h - ((100 - lo) / (hi - lo)) * h}" class="base"/><polyline points="${pts}" class="${move < 0 ? "down" : "up"}"/>`;
  const lands = tiles.map((_, i) => i).filter((i) => tiles[i].type === "land"), best = [...lands].sort((a, b) => S.trend[b] - S.trend[a]);
  const move1 = (i, word) => (i == null || !S.trend[i] ? "" : el("div", { className: "row" }, el("span", { textContent: word }), el("b", { textContent: tiles[i].name }), el("i", { className: S.trend[i] > 0 ? "up" : "down", textContent: `${S.trend[i] > 0 ? "▲" : "▼"}${Math.abs(S.trend[i])}%` })));
  const worth = S.players.map((p, i) => [i, p.out ? 0 : Math.max(0, p.worth)]), total = worth.reduce((s, [, v]) => s + v, 0) || 1;
  const bar = el("div", { className: "share" }, ...worth.filter(([, v]) => v).map(([i, v]) => { const seg = el("span", { title: `${S.players[i].name}: ${Math.round((100 * v) / total)}%` }); seg.style.cssText = `flex: ${v}; background: ${COLORS[i]}`; return seg; }));
  const top = worth.reduce((a, b) => (b[1] > a[1] ? b : a));
  box.replaceChildren(head, era, order,
    el("div", { className: `mood ${mood[1]}` }, mood[0], el("span", { className: "hint", textContent: " · so với đầu ván" })),
    line,
    S.trend[best[0]] > 0 ? move1(best[0], "Tăng mạnh") : "", S.trend[best.at(-1)] < 0 ? move1(best.at(-1), "Giảm mạnh") : "",
    el("div", { className: "row" }, el("span", { textContent: S.castle ? "Kho báu vua John" : "Rương" }), el("b", { className: "fit", textContent: cash(S.treasure[1]) }), S.castle ? "" : el("span", { textContent: `Nhập cảnh ${S.twist?.[0] === "customs" ? 50 : 10}%` })),
    lasting ? el("div", { className: "law", textContent: lasting }) : "",
    ...S.threats.map(([i, text]) => { const d = el("div", { className: "threat" }, el("b", { textContent: S.players[i].name }), ` ${text}!`); d.style.setProperty("--c", COLORS[i]); return d; }),
    el("div", { className: "row" }, el("span", { textContent: "Tài sản" }), el("b", { textContent: `${S.players[top[0]].name} giữ ${Math.round((100 * top[1]) / total)}%` })), bar);
}

/** Trung Cổ: các dòng nghi vấn về từng người, đúng một dòng là mật lệnh thật. Tới lượt mình thì bấm vào một dòng để tố giác. */
function toggleOrders(on = $("#orders").hidden) { $("#orders").hidden = !on; if (on) renderOrders(); }
function renderOrders() {
  const box = $("#orders");
  if (box.hidden) return;
  if (!S?.rules?.quests || ["lobby", "over"].includes(S.phase) || S.mini) return void (box.hidden = true);
  const can = canRoll() && !S.told && S.players[S.you].money >= S.fine;
  const why = can ? `Bấm vào dòng bạn nghi. Đúng thì lấy luôn tiền thưởng của họ, sai thì đền họ ${cash(S.fine)}.` : canRoll() ? (S.told ? "Vòng này bạn tố giác rồi, vòng sau mới được tố tiếp." : `Cần ${cash(S.fine)} để đền nếu tố sai.`) : `Mỗi người giữ một việc bí mật, là một trong các dòng dưới đây. Tới lượt bạn, trước khi đổ xúc xắc, thì tố giác được; tố sai đền ${cash(S.fine)}.`;
  box.replaceChildren(el("h2", { textContent: "Ai đang giữ mật lệnh gì?" }), el("p", { className: "hint", textContent: why }),
    ...S.players.map((p, i) => {
      if (p.out) return "";
      const d = el("section", {}, el("b", {}, faceOf(i), ` ${i === S.you ? "Người khác nghi bạn" : p.name}`, p.orders ? el("small", { textContent: ` · đã xong ${p.orders} lệnh` }) : ""),
        ...(p.hints.length ? p.hints.map(([text, no], k) => i === S.you
          ? el("span", { className: no ? "no" : text === S.quest?.text ? "me" : "", textContent: text })
          : el("button", { type: "button", className: no ? "no" : "", textContent: text, disabled: no || !can, onclick: () => { send({ t: "accuse", who: i, k }); toggleOrders(false); } })) : [el("span", { className: "hint", textContent: "Đầu vòng sau nhận lệnh mới" })]));
      d.style.setProperty("--c", COLORS[i]);
      return d;
    }), el("button", { type: "button", className: "main", textContent: "Đóng", onclick: () => toggleOrders(false) }));
}

/** Bảng tin sàn nhà đất chạy ngang lúc đầu vòng: những nơi lên xuống mạnh nhất. */
let tickerKey = "";
function renderTicker(playing) {
  const box = $("#ticker"), moved = tiles.map((_, i) => i).filter((i) => S.trend[i]).sort((a, b) => Math.abs(S.trend[b]) - Math.abs(S.trend[a])).slice(0, 10);
  box.hidden = !(playing && !S.mini && S.phase === "show" && S.icon === "twist" && moved.length);
  const key = `${S.round},${moved.map((i) => S.trend[i])}`;
  if (box.hidden || key === tickerKey) return;
  tickerKey = key;
  const row = () => moved.map((i) => {
    const chip = el("span", { className: S.trend[i] > 0 ? "up" : "down" }, el("b", { textContent: tiles[i].name }), ` $${S.price[i]} ${S.trend[i] > 0 ? "▲" : "▼"}${Math.abs(S.trend[i])}%`);
    if (S.owner[i] >= 0) chip.style.setProperty("--c", COLORS[S.owner[i]]);
    return chip;
  });
  box.replaceChildren(el("strong", { textContent: "Sàn nhà đất" }), el("div", {}, el("div", { className: "run" }, ...row(), ...row()))); // lặp hai lần để chạy nối đuôi
}

/** Giá trị đất và nhà ở ô i, giống value() của máy chủ. */
const landValue = (i) => S.price[i] + S.level[i] * (tiles[i].build ?? Math.floor(S.price[i] / 2));
/** Phần ra giá trên thẻ. Phím số bấm các nút này; Enter thì không, để khỏi lỡ tay mua. */
function saleBox(o) {
  const name = (i) => S.players[i].name, me = S.players[S.you], mine = dealing(S);
  const pick = (kids) => el("div", { className: "btns two" }, ...kids.map(([text, msg], k) => btn(`${k + 1}. ${text}`, msg)));
  if (S.phase === "price") {
    return mine
      ? [el("b", { textContent: `${name(S.turn)} đòi mua đất của bạn!` }), el("p", { textContent: "Cộng thêm vào giá? Không ai mua thì nộp 1/4 phần cộng thêm." }), pick(o.marks.map(([add, sum]) => [`+${add}% $${sum}`, { t: "price", add }]))]
      : [el("b", { textContent: `${name(S.turn)} đòi mua đất!` }), el("p", { textContent: `${name(o.host)} đang ra giá, từ $${o.cost}` })];
  }
  if (S.phase === "ask" && o.plea) { // Trung Cổ: chuyện buồn của nhà người đang đi, mình hoặc người khác quyết
    return [el("b", { textContent: o.title }), el("p", { textContent: o.text }), mine ? pick([[o.yes, { t: "reply", yes: true }], [o.no, { t: "reply", yes: false }]]) : el("p", { className: "hint", textContent: `Chờ ${name(o.host)} quyết định` })];
  }
  if (S.phase === "ask" && o.fee) { // Trung Cổ: có người đòi chiếm đất
    return mine
      ? [el("b", { textContent: `${name(S.turn)} đòi chiếm đất của bạn!` }), el("p", { textContent: `Bán thì nhận $${o.cost}. Giữ thì nộp $${o.fee} vào Kho báu vua John, ô này được yên 2 vòng.` }), pick([[`Bán, nhận $${o.cost}`, { t: "reply", yes: true }], [`Giữ, nộp $${o.fee}`, { t: "reply", yes: false }]])]
      : [el("b", { textContent: `${name(S.turn)} đòi chiếm đất!` }), el("p", { textContent: `Chờ ${name(o.host)} trả lời: bán $${o.cost} hay nộp $${o.fee} để giữ?` })];
  }
  if (S.phase === "ask") {
    return mine
      ? [el("b", { textContent: `${name(S.turn)} trả $${o.price} mua đất của bạn` }), el("p", { textContent: `Đất đáng $${landValue(o.tile)}. Bán thì ${name(S.turn)} đủ bộ màu, thuê gấp đôi. Giữ thì không mất gì.` }), pick([[`Bán $${o.price}`, { t: "reply", yes: true }], ["Giữ đất", { t: "reply", yes: false }]])]
      : [el("b", { textContent: `${name(S.turn)} trả $${o.price}` }), el("p", { textContent: `Chờ ${name(o.host)} trả lời: bán hay giữ?` })];
  }
  const step = Math.max(10, Math.floor(o.ask / 10)), sums = [0, 2, 5].map((k) => o.need + k * step).filter((v) => v <= me?.money);
  const why = S.you === o.host ? "Đất của bạn, chờ xem ai trả cao nhất" : o.top?.[0] === S.you ? "Bạn đang trả cao nhất!" : o.fold.includes(S.you) ? "Bạn đã bỏ cuộc" : me && !me.out ? "Không đủ tiền ra giá tiếp" : "";
  const lot = o.fire && el("p", { textContent: `${o.fire.slice(0, 4).map((i) => tiles[i].name).join(", ")}${o.fire.length > 4 ? ` và ${o.fire.length - 4} ô nữa` : ""}. Tổng giá trị $${o.fire.reduce((s, i) => s + landValue(i), 0)}. Không ai mua thì ngân hàng trả $${o.bank}.` });
  return [
    ...(lot ? [lot] : []),
    el("b", { className: "top", textContent: o.top ? `$${o.top[1]} · ${name(o.top[0])}` : `Giá từ $${o.ask}` }),
    el("ul", { className: "bids" }, ...o.bids.slice(-4, -1).reverse().map(([i, v]) => el("li", { textContent: `${name(i)}: $${v}` })), ...o.fold.map((i) => el("li", { textContent: `${name(i)}: bỏ` }))),
    ...(mine ? [pick([...sums.map((amount) => [`$${amount}`, { t: "bid", amount }]), ["Bỏ", { t: "fold" }]])] : [el("p", { className: "hint", textContent: why })]),
  ];
}

const ROSES = [["rose", "Hồng đỏ"], ["roseWhite", "Hồng trắng"]];
let myVote = -1; // luật mình vừa bỏ phiếu ở Nghị viện
let myRose = -1; // hoa mình vừa giấu tay chọn, máy chủ chỉ cho người khác biết mình đã chọn chứ không nói hoa nào
let cardKey = "", peek = false; // peek: tạm ẩn thẻ để nhìn bàn, thẻ mới thì lại hiện
function renderCard() {
  const c = $("#card"), buy = S.phase === "buy", sale = ["price", "bid", "ask"].includes(S.phase), fire = sale ? S.offer.fire : S.icon === "sale", t = tiles[S.at], o = S.offer;
  const on = !S.mini && (buy || sale || S.phase === "rose" || S.phase === "vote" || (S.phase === "show" && (S.icon || t)));
  c.classList.remove("deed");
  if (!on) { cardKey = ""; peek = false; c.hidden = true; return false; }
  const hide = el("button", { type: "button", className: "peek", textContent: `Tạm ẩn (${keyName(settings.keys.peek)})`, onclick: togglePeek });
  if (S.phase === "vote") {
    if (cardKey !== `vote${S.round}`) { peek = false; myVote = -1; c.classList.remove("flip"); void c.offsetWidth; c.classList.add("flip"); cardKey = `vote${S.round}`; sfx("card"); }
    const { laws, done } = S.motion, wait = S.players.filter((p, i) => p.on && !p.out && !done.includes(i)).map((p) => p.name), can = S.you >= 0 && !S.players[S.you].out && !done.includes(S.you);
    c.style.setProperty("--c", "#6b4a8f");
    c.replaceChildren(el("div", { className: "who all heat2" }, "Nghị viện họp"),
      el("div", { className: "roses laws" }, ...laws.map(([art, name, text], k) => { const b = btn("", () => { myVote = k; return { t: "vote", k }; }); b.append(pic(art), name, el("span", { textContent: text })); b.disabled = !can; b.ariaPressed = !can && myVote === k; return b; })),
      el("p", { textContent: "Chọn chuyện xảy ra vòng này. Phiếu kín, bên nhiều phiếu hơn thắng, bằng phiếu thì bốc thăm." }),
      el("p", { className: "hint", textContent: wait.length ? `Đang chờ ${wait.join(", ")}` : "" }), bar(), hide);
    c.hidden = peek;
    return true;
  }
  if (S.phase === "rose") {
    if (cardKey !== `rose${S.round}`) { peek = false; myRose = -1; c.classList.remove("flip"); void c.offsetWidth; c.classList.add("flip"); cardKey = `rose${S.round}`; sfx("card"); }
    const { bet, done } = S.rose, wait = S.players.filter((p, i) => p.on && !p.out && !done.includes(i)).map((p) => p.name), can = S.you >= 0 && !S.players[S.you].out && !done.includes(S.you);
    c.style.setProperty("--c", "#8f2f45");
    c.replaceChildren(el("div", { className: "who all heat2" }, "Giấu tay chọn hoa"),
      el("div", { className: "roses" }, ...ROSES.map(([art, name], k) => { const b = btn("", () => { myRose = k; return { t: "rose", k }; }); b.append(pic(art), name); b.disabled = !can; b.ariaPressed = !can && myRose === k; return b; })),
      el("h2", { textContent: S.era[1] }),
      el("p", { textContent: `Mỗi người cược ${cash(bet)}. Phe ít người hơn ăn hết, bằng nhau thì lần sau cược gấp đôi, cả bàn cùng phe thì tiền vào Kho báu vua John.` }),
      el("p", { className: "hint", textContent: wait.length ? `Đang chờ ${wait.join(", ")}` : "" }), bar(), hide);
    c.hidden = peek;
    return true;
  }
  if (S.icon === "quest" && S.phase === "show") { // có người xong mật lệnh, hoặc vừa có một vụ tố giác
    c.style.setProperty("--c", "#6b4a8f");
    c.replaceChildren(el("div", { className: "who all heat2" }, "Mật lệnh"), cardArt("scroll", "chaos"), el("h2", { textContent: "Lộ mật lệnh!" }), el("b", { textContent: S.msg }), hide);
    if (cardKey !== `quest${S.msg}`) { peek = false; c.classList.remove("flip"); void c.offsetWidth; c.classList.add("flip"); cardKey = `quest${S.msg}`; }
    c.hidden = peek;
    return true;
  }
  if (S.icon === "era" || S.icon === "verdict") { // Trung Cổ đổi thời loạn: báo cho cả bàn biết sắp bị phá kiểu gì; cuối vòng của thời căng thì báo ai lãnh đủ
    const [art, title, text] = S.era;
    c.style.setProperty("--c", "#c9583f");
    c.replaceChildren(el("div", { className: "who all heat2" }, S.icon === "era" ? "Thời loạn mới" : "Phán quyết cuối vòng"), S.icon === "verdict" && S.rose?.shown ? el("div", { className: "bloom" }, ...S.players.map((p, i) => (S.rose.shown[i] == null ? "" : el("span", {}, pic(ROSES[S.rose.shown[i]][0]), p.name)))) : cardArt(art, "chaos"), el("h2", { textContent: title }), S.icon === "era" ? el("p", { textContent: text }) : "", el("b", { textContent: S.msg }), hide);
    if (cardKey !== `${S.icon}${S.round}`) { peek = false; c.classList.remove("flip"); void c.offsetWidth; c.classList.add("flip"); cardKey = `${S.icon}${S.round}`; }
    c.hidden = peek;
    return true;
  }
  if (S.icon === "twist") {
    const [key, icon, title, text, , tier] = S.twist;
    c.style.setProperty("--c", "#ffb84d");
    c.replaceChildren(el("div", { className: `who all heat${S.heat}` }, S.again ? "Thêm chuyện nữa" : ISLE_NAMES[tier] ?? "Cả bàn", el("b", { textContent: ` · ${pace()}` })), cardArt(icon, "chaos"), S.year ? el("span", { className: "year", textContent: `Nước Anh, năm ${S.year}` }) : "", el("h2", { textContent: title }), el("p", { className: "hint", textContent: text }), el("b", { textContent: S.msg === text ? "" : S.msg }), S.motion?.shown && !S.again ? el("p", { className: "bet" }, el("b", { textContent: "Nghị viện" }), S.motion.shown) : "", S.tribute && !S.again ? el("p", { className: "bet" }, el("b", { textContent: "Thuế người giàu" }), `${S.players[S.tribute[0]].name} nộp $${S.tribute[2]} cho ${S.players[S.tribute[1]].name}`) : "", hide);
    if (cardKey !== `twist${S.round}${S.again}`) { peek = false; c.classList.remove("flip"); void c.offsetWidth; c.classList.add("flip"); cardKey = `twist${S.round}${S.again}`; }
    c.hidden = peek;
    return true;
  }
  if (S.icon === "award" && S.prize) {
    const [name, why, kind] = medalOf(S.prize), p = S.players[S.turn], had = cards[p.av]?.awards;
    c.style.setProperty("--c", ["#ffd98a", "#8fc7ff", "#ff9a7d"][kind]);
    c.replaceChildren(el("div", { className: "who" }, faceOf(S.turn), p.name), tagOf(p.title), cardArt(MEDAL_ART[S.prize], kind ? "chaos" : "win"), kind ? el("span", { className: `kind k${kind}`, textContent: KINDS[kind] }) : "",
      el("h2", { textContent: name }), el("p", { textContent: why[0].toUpperCase() + why.slice(1) }), had ? el("b", { textContent: had[S.prize] ? `Lần thứ ${had[S.prize] + 1}` : "Lần đầu tiên!" }) : "", canSkip() ? btn("Tiếp ⏎", { t: "skip" }) : "", hide);
    if (cardKey !== `award${S.prize}`) { peek = false; c.classList.remove("flip"); void c.offsetWidth; c.classList.add("flip"); cardKey = `award${S.prize}`; }
    c.hidden = peek;
    return true;
  }
  const item = itemOf(S.icon), meeting = S.icon === "meet" && S.meet != null, slip = S.icon === "peel", land = t?.type === "land" && !item && !meeting && !slip, owner = land ? S.owner[S.at] : -1;
  const info = meeting ? "Đi ngang mặt nhau, và thế là…" : slip ? "Ai vứt ra đây vậy?" : item ? item[1] : land ? (owner < 0 ? `Giá $${S.price[S.at]}${trendText(S.at)}` : `Đất của ${S.players[owner].name}, thuê ${rentText(S.at)}`) : t ? infoOf(t) : "";
  const deed = buy && o.rents !== undefined;
  c.classList.toggle("deed", deed);
  const kids = deed ? deedCard(o) : [
    (fire && !sale) || S.icon === "crown" ? "" : el("div", { className: "who" }, faceOf(fire ? o.host : S.turn), S.players[fire ? o.host : S.turn].name, ...(meeting ? [" ×", faceOf(S.meet), S.players[S.meet].name] : [])),
    meeting || S.icon === "crown" ? "" : tagOf(S.players[fire ? o.host : S.turn].title),
    cardArt(S.art || (t && !item ? artOf(t) : S.icon), meeting ? "chaos" : slip ? "bad" : item ? "item" : S.icon === "champ" ? "win" : land ? GROUPS[t.group] : undefined),
    el("h2", { textContent: (meeting ? CARD_TITLE.meet : slip ? "Vỏ chuối!" : ["life", "chance"].includes(t?.type) && !item && !S.offer && S.tale ? S.tale : null) ?? item?.[0] ?? t?.name ?? CARD_TITLE[S.icon] ?? "" }),
  ];
  if (buy) {
    if (o.life) kids.push(el("b", { textContent: o.title }));
    if (!deed) kids.push(el("p", { textContent: o.text }));
    if (o.jobs) kids.push(jobList(o.jobs, S.turn !== S.you)); // người khác chỉ xem
    else if (S.turn === S.you) kids.push(btns(...(o.no && !o.life // đất người khác: Enter là trả thuê, không lỡ tay mua đắt
      ? [btn(`${o.no} ⏎`, { t: "buy", yes: false }, true), btn(o.yes, { t: "buy", yes: true })]
      : [btn(`${o.yes} ⏎`, { t: "buy", yes: true }, true), btn(o.no ?? "Bỏ qua", { t: "buy", yes: false })])));
    kids.push(bar());
  } else if (sale) kids.push(...saleBox(o), bar());
  else {
    kids.push(el("p", { className: "hint", textContent: info }), el("b", { textContent: S.msg }));
    if (canSkip() && t) kids.push(btn("Tiếp ⏎", { t: "skip" }));
  }
  kids.push(hide);
  c.style.setProperty("--c", item ? TILE_BG.event : t ? tileColor(t) : TILE_BG.chance);
  c.replaceChildren(...kids);
  const key = `${S.art}${S.round},${S.turn},${S.at},${item ? S.icon : ""}${t ? "" : S.msg}${sale ? S.phase : ""}`;
  if (key !== cardKey) { peek = false; c.classList.remove("flip"); void c.offsetWidth; c.classList.add("flip"); cardKey = key; sfx("card"); } // chỉ lật khi sang thẻ mới
  c.hidden = peek;
  return true;
}

/** Thứ hạng chung cuộc: số thứ tự người chơi, từ nhất tới chót. */
const ranking = () => S.players.map((_, i) => i).sort((a, b) => (b === S.champ?.[0]) - (a === S.champ?.[0]) || S.players[a].out - S.players[b].out || S.players[b].worth - S.players[a].worth); // người viên mãn thì đứng nhất dù chưa giàu nhất
const REVEAL = 0.8; // giây giữa hai người lần lượt lên bục
let overAt = -99; // lúc ván kết thúc
/** Trung Cổ mà cưới rồi thì tên kèm tên bạn đời. Thiếu chỗ thì cắt tên người chơi trước bằng dấu ba chấm, rê chuột vào đọc được đủ. */
const mateOf = (p) => (typeof p.married === "string" ? ` - ${p.married}` : "");
const nameTag = (p) => [p.name, mateOf(p)].filter(Boolean).map((text) => el("span", { className: "nm", textContent: text, title: p.name + mateOf(p) }));
function renderHud() {
  if (holding) return void (stale = true);
  renderProfile();
  const playing = S.phase !== "lobby", cur = S.players[S.turn], mine = S.turn === S.you, mini = S.phase === "mini";
  const best = Math.max(...S.players.map((p) => (p.out ? -1 : p.worth))); // vương miện: người giàu nhất
  $("#players").hidden = !playing;
  if (playing) $("#players").replaceChildren(...S.players.map((p, i) => {
    const status = p.out ? (p.back && (!S.limit || p.back <= S.limit) && S.players.filter((q) => !q.out).length > 2 ? `Phá sản, trở lại vòng ${p.back}` : "Phá sản") : !p.on ? "Mất mạng" : p.skip === "jail" ? "Trong tù" : p.skip ? "Đóng băng" : "";
    const info = el("div", { className: "info" }, el("div", { className: "row" }, el("b", {}, ...nameTag(p), p.worth === best && S.round > 1 ? pic("crown") : "", !mini && S.stake?.[0] === i ? Object.assign(pic(S.era[0]), { className: "pic mark", title: S.stake[1], alt: S.stake[1] }) : "", !mini && p.immune && !p.out ? Object.assign(pic("shield"), { title: "Đang được miễn vật phẩm", alt: "Miễn vật phẩm" }) : "", p.voice ? icon({ mute: "mute", ear: "ear" }[p.voice[1]] ?? "mic") : ""), el("span", { className: "money", id: `m${i}`, textContent: mini ? "" : "$" + Math.round(purse[i] ?? p.money) })), mini ? "" : tagOf(p.title));
    const d = el("div", { className: `pl${!S.mini && i === S.turn ? " turn" : ""}${p.on && !p.out ? "" : " off"}`, }, faceOf(i), info);
    d.style.setProperty("--c", COLORS[i]);
    const sets = mini ? [] : landsOf(i);
    if (sets.length) info.append(el("div", { className: "pips", ariaHidden: true }, ...sets.map((set) => {
      const own = set.filter((k) => S.owner[k] === i), s = el("span", { className: own.length === set.length ? "full" : "" }, ...own.map(() => el("i")));
      s.style.setProperty("--g", GROUPS[tiles[set[0]].group]);
      return s;
    })));
    if (!mini && p.goals) info.append(el("div", { className: "goals", title: S.castle ? "Gia đình hạnh phúc" : "Cuộc đời viên mãn" }, ...(S.castle ? HOME_GOALS : LIFE_GOALS).map(([icon, what], k) => Object.assign(pic(icon), { className: `pic${p.goals[k] ? " on" : ""}`, title: `${what}${p.goals[k] ? " ✓" : ""}`, alt: what })), el("span", { textContent: S.castle ? `${p.life}%` : `${p.goals.filter(Boolean).length}/5` }), S.castle && !mini && p.solid ? el("span", { className: `lord${p.solid >= S.rules.sets ? " hot" : ""}`, title: "Số bộ màu đang đủ", textContent: `${p.solid}/${S.rules.sets} bộ` }) : ""));
    if (!mini) info.append(el("div", { className: "row hint" },
      el("span", { textContent: status || `Tổng ${cash(p.worth)}` }),
      el("span", {}, ...p.items.map(pic))));
    if (!mini && p.debt && !p.out) { // mốc gần nhất: bị phạt thêm, hoặc bị loại; tới vòng chót để trả thì nổi bật lên
      const end = Math.min(p.due, p.lose);
      info.append(el("div", { className: `owe${S.round >= end ? " late" : ""}`, textContent: `Nợ ${cash(p.debt)} · ${p.lose <= p.due ? "thua" : "phạt"} sau vòng ${end}` }));
    }
    return d;
  }));
  const me = S.players[S.you], [gold, pot] = S.treasure, on = playing && me;
  const far = !on ? "" : tiles[gold].tier !== tiles[me.pos].tier ? ` ở tầng ${tiles[gold].tier + 1}` : ` cách ${dist(me.pos, gold)} ô`;
  $("#round").textContent = !playing ? "" : S.drill ? "Đang tập" : !S.limit ? `Vòng ${S.round}${S.castle ? "" : " · Vô hạn"}` : S.round === S.limit ? "Vòng cuối!" : `Vòng ${S.round}/${S.limit}`;
  $("#round").title = playing ? (S.era ? `${S.era[1]}: ${S.era[2]}` : `Nhịp ván: ${pace()}`) : "";
  $("#round").className = playing ? `heat${S.heat}` : "";
  const lasting = playing && !S.mini && S.phase !== "over" && S.twist?.[4];
  $("#twist").hidden = !lasting;
  $("#twist").replaceChildren(...(lasting ? [pic(S.twist[1]), ` ${S.twist[2]}`] : []));
  $("#twist").title = lasting ? S.twist[3] : "";
  $("#viewBtn").hidden = !playing || !!S.mini || S.phase === "over";
  $("#gold").replaceChildren(...(playing && !S.mini && S.phase !== "over" ? [pic("bag"), ` $${pot}${far}`] : []));
  const held = watching;
  watch(-1);
  $("#tip").hidden = true; // camera sắp đổi chỗ, chú thích cũ sẽ chỉ nhầm ô
  renderBag(playing && !S.mini && !["jobs", "over"].includes(S.phase) && S.you >= 0 && !S.players[S.you].out);
  const carded = renderCard();
  renderTicker(playing);
  renderEcon(playing);
  renderOrders();
  banner(playing && !S.mini && !carded && !["jobs", "order", "count", "over"].includes(S.phase) ? S.msg : "");

  const a = $("#action"), kids = [];
  let dock = ""; // dáng của khung nút trong lượt: dock là hàng ô không nền, calm là nhãn nhỏ khi chờ người khác
  const name = (i) => S.players[i].name;
  if (S.phase === "lobby" && S.you >= 0) {
    const host = S.host === S.you;
    kids.push(el("div", { className: "seats" }, ...[0, 1, 2, 3].map((i) => {
      if (!S.players[i]) return host ? Object.assign(btn("+ Thêm máy", { t: "bot" }), { type: "button", className: "seat empty", title: "Máy ngồi vào ghế này và chơi cả ván; bạn bè tới thì máy nhường ghế" }) : el("div", { className: "seat empty", textContent: "Ghế trống" });
      const p = S.players[i], role = p.bot ? "Máy chơi" : i === S.host ? (i === S.you ? "Bạn là chủ" : "Chủ phòng") : i === S.you ? "Bạn" : "";
      const s = el("div", { className: "seat" }, el("button", { type: "button", className: "peek", title: `Xem hồ sơ của ${p.name}`, onclick: () => showProfile(p.av) }, faceOf(i), el("span", {}, el("b", { textContent: name(i) }), role ? el("span", { className: "hint", textContent: role }) : "", tagOf(p.title))), p.bot && host ? Object.assign(btn("✕", { t: "bot", kick: i }), { type: "button", className: "kick", ariaLabel: `Mời ${p.name} ra`, title: "Mời máy này ra" }) : "");
      s.style.setProperty("--c", COLORS[i]);
      return s;
    })));
    const edit = el("button", { type: "button", textContent: "Đổi nhân vật", onclick: () => showJoin(true) });
    if (S.castle && !(host && tuning)) kids.push(el("div", { className: "heroes", role: "group", ariaLabel: "Chọn nhân vật" }, ...HEROES.map(([, title], k) => {
      const owner = S.players.findIndex((p) => p.hero === k && !p.bot), b = el("button", { type: "button", ariaPressed: owner === S.you, disabled: owner >= 0 && owner !== S.you, title: owner >= 0 && owner !== S.you ? `${name(owner)} đã chọn` : title, onclick: () => send({ t: "hero", k }) }, castReady ? heroPic(k) : "", title);
      if (owner >= 0) b.style.setProperty("--c", COLORS[owner]);
      return b;
    })));
    if (host) {
      const go = btn("Bắt đầu", { t: "start" }, true);
      const calm = S.castle && GENTLE.every((k) => !S.rules[k]);
      const mode = (castle, gentle, name, title) => el("button", { type: "button", textContent: name, title, ariaPressed: S.castle === castle && calm === gentle, onclick: () => send({ t: "mode", castle, calm: gentle }) });
      go.disabled = S.players.length < 2;
      kids.push(el("div", { className: "rounds modes", role: "group", ariaLabel: "Bàn cờ" }, mode(false, false, "Ba đảo", "Ba tầng đảo nối nhau, giàu nhất thì thắng"), mode(true, false, "Trung Cổ", "Một vòng khép kín quanh lâu đài, thắng bằng bộ màu hoặc gia đình"), mode(true, true, "Trung Cổ thong thả", "Trung Cổ không có mini game, túi đồ và thuế người giàu: chỉ đổ xúc xắc và tính toán, chơi được bằng điện thoại")));
      kids.push(tuning ? rulesPanel() : rulesHint(), btns(go, ...(tuning ? [el("button", { type: "button", textContent: "Về mặc định", disabled: Object.entries(S.rules).every(([k, v]) => v === S.levels[k][0] || (calm && GENTLE.includes(k))), onclick: () => { send({ t: "rule" }); if (calm) send({ t: "mode", castle: true, calm: true }); } })] : [])));
      kids.push(btns(el("button", { type: "button", textContent: tuning ? "Đóng tùy chỉnh" : "Tùy chỉnh ván", ariaExpanded: tuning, onclick: () => { tuning = !tuning; renderHud(); } }), edit, TOUCH ? "" : el("button", { type: "button", textContent: drilling ? "Đóng danh sách" : "Tập mini game", ariaExpanded: drilling, onclick: () => { drilling = !drilling; renderHud(); } })));
      if (drilling) kids.push(el("div", { className: "drills" }, ...(MINIS[S.castle ? 1 : 0] ?? []).map(([id, title]) => { const b = btn(title, { t: "practice", id }); b.style.setProperty("--c", THEMES[id].floor[0]); return b; })));
      if (go.disabled) kids.push(el("p", { className: "hint", textContent: "Chơi một mình thì thêm máy vào ghế trống, hoặc chờ bạn bè vào" }));
    } else kids.push(rulesHint(), el("p", { textContent: `Chờ ${name(S.host)} bắt đầu…` }), btns(edit));
    if (TOUCH && S.rules.mini) kids.push(el("p", { className: "hint", textContent: "Mini game cần bàn phím. Chơi bằng điện thoại thì chủ phòng nên chọn Trung Cổ thong thả." }));
    if (S.players.length < 4) for (const [label, url] of [["Mời bạn bè:", inviteUrl], ["Điện thoại cùng Wi-Fi:", phoneUrl]]) {
      if (!url) continue;
      const box = el("input", { type: "text", readOnly: true, value: url, ariaLabel: label, onfocus: () => box.select() });
      const copy = el("button", { type: "button", textContent: "Chép" });
      copy.onclick = async () => {
        box.select();
        // trang http ngoài localhost không có clipboard API nên phải có cách cũ
        const ok = await (navigator.clipboard?.writeText(url).then(() => true, () => false) ?? document.execCommand("copy"));
        copy.textContent = ok ? "Đã chép" : "Bấm Ctrl+C";
      };
      kids.push(el("div", { className: "invite" }, el("span", { className: "hint", textContent: label }), box, copy));
    }
  } else if (S.phase === "jobs") {
    const me = S.players[S.you], busy = S.players.filter((p) => p.pick.length && p.on);
    kids.push(el("h2", { textContent: "Chọn nghề của bạn" }));
    if (me?.pick.length) kids.push(el("p", { className: "hint", textContent: "Lương nhận cuối mỗi vòng. Mỗi nghề có một tài riêng, ai cũng chọn cùng lúc." }), jobList(me.pick));
    else kids.push(el("p", {}, ...(me ? ["Bạn làm ", el("b", { textContent: me.job }), `. ${me.perk}.`] : [])), el("p", { className: "hint", textContent: `Đang chờ ${busy.map((p) => p.name).join(", ")}…` }));
    kids.push(el("div", { className: "btns" }, ...S.players.map((p, i) => { const f = faceOf(i); f.classList.toggle("wait", p.pick.length > 0 && p.on); f.title = `${p.name}${p.pick.length ? " đang chọn" : `: ${p.job}`}`; return f; })), bar());
  } else if (S.phase === "order") {
    const total = (i) => (S.first[i] ? S.first[i][0] + S.first[i][1] : 0), done = S.first.every(Boolean);
    const list = S.players.map((_, i) => i).sort((a, b) => (done ? total(b) - total(a) : 0));
    kids.push(el("h2", { textContent: done ? S.msg : "Đổ xúc xắc chọn thứ tự" }), el("p", { className: "hint", textContent: done ? "Thứ tự đi vòng đầu, từ trên xuống" : "Tổng cao nhất đi trước" }),
      el("table", {}, ...list.map((i, k) => el("tr", {}, el("td", { textContent: done ? `#${k + 1}` : "" }), el("td", {}, faceOf(i), ` ${name(i)}`),
        el("td", { className: "pips", }, ...(S.first[i] ?? []).map((d) => el("img", { src: faceUrl(S.players[i].dice ?? 0, d), alt: d }))), el("td", { textContent: total(i) || "đang chờ…" })))));
    if (S.you >= 0 && !S.first[S.you]) kids.push(btns(btn("Đổ xúc xắc ⏎", { t: "roll" }, true)));
    kids.push(bar());
  } else if (S.phase === "roll") {
    if (mine && picked !== null) {
      const [title, text] = itemOf(cur.items[picked]), slot = picked;
      kids.push(el("p", {}, el("b", { textContent: `${title}: ` }), text));
      if (S.players.some((p, i) => p.immune && !p.out && i !== S.you)) kids.push(el("p", { className: "hint", textContent: "Người có khiên đang được miễn đòn, cố đánh là mất trắng món đồ" }));
      kids.push(btns(...S.players.flatMap((p, i) => {
        if (i === S.you || p.out) return [];
        const b = btn(p.name, { t: "item", slot, target: i });
        b.className = "target";
        b.style.setProperty("--c", COLORS[i]);
        if (p.immune) { b.prepend(pic("shield"), " "); b.title = "Đang được miễn đòn: đánh vào là mất trắng món đồ"; }
        return [b];
      }), el("button", { textContent: "Hủy", onclick: () => { picked = null; renderHud(); } })));
    } else if (mine && wishing === -1) {
      kids.push(head("Hỏi mua ô nào?", "Mảnh cuối của một bộ màu bạn đang gom", () => (wishing = null)), el("div", { className: "lots" }, ...S.wish.map(([i], k) => lot(i, k, `Của ${name(S.owner[i])}`, landValue(i), () => { wishing = i; renderHud(); }))));
    } else if (mine && wishing !== null) {
      const floor = S.wish.find(([i]) => i === wishing)[1], sums = [1, 1.25, 1.5, 2].map((k) => Math.floor(floor * k)).filter((v) => v <= cur.money);
      kids.push(head(`Trả giá ${tiles[wishing].name}`, `Của ${name(S.owner[wishing])}, đất đáng $${landValue(wishing)}`, () => (wishing = null)));
      kids.push(btns(...sums.map((amount, k) => { const b = btn(`${k + 1}. $${amount}`, { t: "ask", tile: wishing, amount }); b.classList.add("wish"); return b; })));
    } else if (mine && building) {
      kids.push(head("Xây ở đâu?", S.castle ? "Bốn nhà rồi tới khách sạn" : "Mỗi lượt một căn, xây từ xa được tới nhà 2", () => (building = false)));
      kids.push(el("div", { className: "lots" }, ...S.sites.map(([i, cost, now, next], k) => lot(i, k, `Thuê ${cash(now)} → ${cash(next)}`, cost, () => send({ t: "build", tile: i }), S.level[i] + 1))));
    } else if (mine) {
      const pay = Math.min(cur.debt, Math.floor(cur.money / 100) * 100); // giống repay() của máy chủ
      const tool = (art, label, title, onclick, key, n) => el("button", { type: "button", className: "tool", title, onclick }, pic(art), el("span", { textContent: label }), key && !TOUCH ? el("kbd", { textContent: key }) : "", n > 1 ? el("i", { textContent: n }) : "");
      const go = btn("", { t: "roll" }, true);
      go.classList.add("roll");
      go.append(...[3, 6].map((n) => el("img", { src: faceUrl(cur.dice ?? 0, n), alt: "" })), el("span", { textContent: "Đổ xúc xắc" }), TOUCH ? "" : el("kbd", { textContent: "⏎" }), bar());
      dock = "dock";
      kids.push(go,
        ...(S.sites.length ? [tool("landswap", "Xây nhà", "Xây thêm nhà trên đất của bạn", () => { building = true; renderHud(); }, "B", S.sites.length)] : []),
        ...(S.wish.length ? [tool(artOf(tiles[S.wish[0][0]]), "Hỏi mua", S.wish.map(([i]) => tiles[i].name).join(", "), () => { wishing = S.wish.length > 1 ? -1 : S.wish[0][0]; renderHud(); }, "", S.wish.length)] : []),
        ...(pay > 0 ? [tool("wallet", `Trả nợ ${cash(pay)}`, "", () => send({ t: "repay" }))] : []),
        ...(S.rules.quests && !S.told && cur.money >= S.fine ? [tool("scroll", "Tố giác", "Đoán mật lệnh của một người", () => toggleOrders(true))] : []));
    }
    else { dock = "calm"; kids.push(el("p", {}, faceOf(S.turn), `Lượt của ${cur.name}`)); }
    if (dock !== "dock") kids.push(bar());
  } else if (S.phase === "fork") {
    const { steps, ways } = S.offer;
    kids.push(el("h2", { textContent: mine ? `Rẽ lối nào? Còn ${steps} ô` : `${cur.name} đang chọn đường…` }));
    if (mine) kids.push(btns(...ways.map(({ end }, way) => {
      const b = btn(`${way ? "Lối tắt" : "Đường chính"}${end < 0 ? " → ngã rẽ nữa" : ` → ${tiles[end].name} ${tileTag(end)}`}`, { t: "fork", way }, !way);
      b.classList.add("way");
      b.style.setProperty("--c", WAYS[way]);
      if (end >= 0) b.prepend(pic(artOf(tiles[end])));
      b.append(el("kbd", { textContent: way ? "2" : "1 ⏎" }));
      return b;
    })));
    kids.push(bar());
  } else if (S.phase === "intro") {
    const { name: title, desc, goal, mut, act, dash, fixed } = S.mini;
    kids.push(el("h2", { textContent: title }), el("p", { textContent: desc }), el("p", { className: "goal" }, pic("crown"), ` Thắng: ${goal}`));
    if (mut) kids.push(el("div", { className: "mut" }, el("small", { textContent: "BIẾN TẤU" }), el("strong", { textContent: mut[1] }), mut[2]));
    if (S.bets.length) kids.push(bets(([a, b, part]) => `${name(a)} hạng cao hơn ${name(b)}: ẵm ${part * 100}% ${!S.castle ? "chênh lệch tiền mặt" : "tiền mặt"}`));
    const cap = (id) => el("kbd", { id: `key-${id}`, textContent: keyName(settings.keys[id]) });
    kids.push(el("div", { className: "keys" },
      ["chop", "draw", "spicy", "tug"].includes(S.mini.id) ? "" : el("div", {}, el("div", { className: `wasd${mut?.[0] === "reverse" ? " flip" : ""}` }, cap("up"), cap("left"), cap("down"), cap("right")), fixed ? "Bấm theo lệnh" : "Chạy"),
      act ? el("div", {}, cap("act"), act) : "",
      dash ? el("div", {}, cap("dash"), "Lao") : ""));
    if (S.players[S.you]?.out) kids.push(el("p", { textContent: "Bạn đang phá sản nên chỉ xem trận này" }));
    else if (S.you >= 0) kids.push(S.players[S.you].ready ? el("p", { textContent: "Đang chờ người khác…" }) : btns(btn("Sẵn sàng ⏎", { t: "ready" }, true)));
    kids.push(el("div", { className: "btns" }, ...S.players.flatMap((p, i) => { if (p.out) return []; const f = faceOf(i); f.classList.toggle("wait", !p.ready && p.on); f.title = `${p.name}${p.ready ? " đã sẵn sàng" : ""}`; return f; })), bar());
  } else if (S.phase === "result") {
    kids.push(el("h2", { textContent: "Kết quả" }), el("table", {}, ...S.result.map((r) =>
      el("tr", {}, el("td", { textContent: `#${r.place}` }), el("td", {}, faceOf(r.i), ` ${name(r.i)} `, tagOf(S.players[r.i].title)), el("td", { className: "hint", textContent: (S.drill ? [] : [r.first && "đi trước, khỏi trả tiền thuê", r.locked && "khóa túi đồ", r.gift]).filter(Boolean).join(" · ") }), el("td", { textContent: S.drill ? "" : signed(r.gain) })))),
      S.bets.length ? bets(([a, b, , got]) => (got ? `${name(a)} vặt được $${got} của ${name(b)}!` : `${name(a)} vặt hụt, ${name(b)} còn nguyên bộ lông`)) : "", bar());
  } else if (S.phase === "over") {
    const rank = ranking(), top = Math.max(1, ...S.players.map((p) => p.worth)), late = performance.now() / 1000 - overAt;
    const honors = rank.flatMap((i) => S.players[i].titles.map((k) => [k, i])).sort((a, b) => medalOf(b[0])[2] - medalOf(a[0])[2]);
    kids.push(el("div", { className: "king" }, pic("crown"), el("h2", { textContent: S.castle ? `${name(rank[0])} lên ngôi vua!` : S.champ ? `${name(rank[0])} thắng sớm!` : `${name(rank[0])} là tỷ phú!` }), S.champ ? el("p", { textContent: S.champ[1] }) : ""), ...rank.map((i, k) => {
      const p = S.players[i], prize = (key, text) => el("span", {}, pic(key), ` ${text}`);
      const d = el("div", { className: `rank${k ? "" : " first"}` }, el("strong", { textContent: k + 1 }), faceOf(i), el("div", {},
        el("div", { className: "row" }, el("span", { className: "duo" }, ...nameTag(p)), el("span", { textContent: p.out ? "Phá sản" : (p.worth < 0 ? "−$" : "$") + Math.abs(p.worth) })),
        p.out ? "" : stackBar(wealth(i), Math.max(0, p.worth / top)),
        el("div", { className: "prizes" }, ...(p.title ? [tagOf(p.title)] : []), ...(p.wins ? [prize("colosseum", `${p.wins} mini game`)] : []))));
      d.style.animationDelay = `${(rank.length - 1 - k) * REVEAL - late}s`; // hiện từ người cuối lên người nhất, khớp với bục
      return d;
    }), el("div", { className: "legend" }, ...WEALTH.map(([title, c]) => { const s = el("i"); s.style.setProperty("--s", c); return el("span", {}, s, title); })));
    if (honors.length) kids.push(el("h3", { textContent: "Danh hiệu ván này" }), el("div", { className: "honors" }, ...honors.map(([k, i], n) => {
      const [title, why] = medalOf(k), had = cards[S.players[i].av]?.awards?.[k], d = el("div", { title: why }, medal(k, had), el("div", {}, el("b", { textContent: title }), el("span", {}, faceOf(i), name(i))));
      d.style.setProperty("--p", COLORS[i]);
      d.style.animationDelay = `${rank.length * REVEAL + n * 0.18 - late}s`; // lên bục xong mới tới danh hiệu
      return d;
    })));
    if (freshTitles.length) kids.push(el("p", { className: "champ" }, pic("award"), ` Vừa mở: ${freshTitles.join(", ")}`));
    kids.push(S.host === S.you ? btns(btn("Chơi ván mới", { t: "again" }, true)) : el("p", { className: "hint", textContent: `Chờ ${name(S.host)} mở ván mới…` }));
  }
  if (held >= 0 && (TOUCH || $("#players").matches(":hover"))) watch(held); // đang rê chuột thì giữ nguyên thông tin, cập nhật số mới
  $("#pause").hidden = !S.paused;
  $("#pause p").textContent = S.host === S.you ? "Bấm P hoặc nút bên dưới để chơi tiếp" : `Chờ ${S.players[S.host]?.name} cho chơi tiếp`;
  $("#pause button").hidden = S.host !== S.you;
  $("#pauseBtn").hidden = !playing || S.phase === "over" || S.host !== S.you;
  $("#logBtn").hidden = !playing;
  $("#chatBtn").hidden = S.you < 0 || !settings.chat;
  if ($("#chatBtn").hidden) toggleChat(false); else refreshFaces();
  renderVoice();
  if (!playing) $("#log").hidden = true;
  renderRecent();
  $("#recent").hidden = !playing || S.phase === "over" || !!S.mini;
  for (const name of ["intro", "lobby", "over"]) a.classList.toggle(name, S.phase === name);
  a.classList.toggle("career", S.phase === "jobs");
  for (const name of ["dock", "calm"]) a.classList.toggle(name, dock === name && !(carded && peek));
  document.body.dataset.phase = S.phase;
  document.body.classList.toggle("prizing", S.phase === "show" && S.icon === "award");
  if (carded && peek) kids.push(btns(el("button", { type: "button", className: "main", textContent: `Hiện lại thẻ (${keyName(settings.keys.peek)})`, onclick: togglePeek })), bar());
  a.hidden = !kids.length;
  a.replaceChildren(...kids);
}

/* ---------- màn hình vào phòng ---------- */
const look = { skin: +(localStorage.skin ?? 0) % SKINS.length, hat: +(localStorage.hat ?? 0) % HATS.length, gear: +(localStorage.gear ?? 0) % GEARS.length };
let myChar = +(localStorage.char ?? 0) % ANIMALS.length, myColor = +(localStorage.color ?? 0) % TEAM.length, myDice = +(localStorage.dice ?? 0) % DICE.length, myBoo = null, preview = null;
let myHero = 0; // vai đang chọn khi phòng để bàn Trung Cổ, thay cho con vật
let spin = 0.35, spinning = false, danceUntil = 0; // góc xoay của nhân vật trên bục
let me = null, freshTitles = []; // me: hồ sơ đang đăng nhập, null là chơi khách
/** Máy chủ báo hồ sơ của mình: vừa đăng nhập, vừa đăng xuất, đổi danh hiệu hoặc xong một ván. */
function onMe(m) {
  const first = !me && m.me;
  me = m.me;
  if (m.token) localStorage.pass = m.token;
  if (!me) delete localStorage.pass;
  renderProfile();
  if (m.new?.length) { freshTitles = m.new; renderHud(); }
  if (first) {
    const { char, skin, hat, gear, color, dice, hero } = me.look;
    if (char != null) { Object.assign(look, { skin, hat, gear }); myChar = char; myColor = color; myDice = dice ?? 0; myBoo = me.look.boo ?? null; if (S?.players[S.you]?.hero == null) myHero = hero ?? myHero; }
    $("#name").value = me.name;
    $("#word").value = "";
    turnGate(false); // đăng xuất ra thì gặp trang đăng nhập
  }
  if (!entered) { gate(); renderRoom(); if (first) pick(); }
}
let joining = false; // bảng đăng nhập đang ở trang đăng ký
function turnGate(on) {
  joining = on;
  $("#gatename").textContent = $("#gatego").textContent = on ? "Đăng ký" : "Đăng nhập";
  $("#gatewhy").textContent = on ? "Tạo hồ sơ mới để giữ nhân vật, bộ xúc xắc, danh hiệu và số trận thắng." : "Vào lại hồ sơ của bạn.";
  $("#swap").textContent = on ? "Đã có hồ sơ? Đăng nhập" : "Chưa có hồ sơ? Đăng ký";
  $("#word").autocomplete = on ? "new-password" : "current-password";
  $("#denied").textContent = "";
}
turnGate(false);
$("#tongue").onclick = () => { settings.lang = settings.lang === "en" ? "vi" : "en"; changed(); };
$("#swap").onclick = () => { turnGate(!joining); $("#user").focus(); };
/** Chưa đăng nhập và chưa chọn chơi khách thì hiện bảng đăng nhập trước. */
function gate() {
  const open = !entered && !me && !localStorage.pass && !sessionStorage.guest && !(S?.you >= 0);
  $("#gate").hidden = !open;
  $("#join").classList.toggle("gated", open);
}
const STAT = { games: "ván chơi", wins: "thắng bạn bè", solo: "thắng máy", minis: "mini game", orders: "mật lệnh" };
/* Danh hiệu cuối ván. MEDALS do máy chủ gửi: {khóa: [tên, lý do, loại]}, loại 1 hiếm, 2 độc quyền của chủ máy. */
const KINDS = ["", "Hiếm", "Độc quyền"], medalOf = (k) => MEDALS[k] ?? [k, "", 0];
const MEDAL_ART = { steps: "go", jail: "jail", rent: "salary", used: "hammer", hits: "punch", doubles: "boost", events: "magnet", kids: "pacifier", arena: "colosseum", comeback: "rocket", empire: "castle", spy: "scroll", blitz: "meteor", bare: "shield", proxy: "crown", commission: "award", night: "lamp" };
/** Huy hiệu tròn, n là số lần đã đạt: 0 thì mờ đi, từ 2 mới ghi số. */
const medal = (k, n = 1) => el("span", { className: `medal k${medalOf(k)[2]}${n ? "" : " none"}` }, pic(MEDAL_ART[k] ?? "award"), n > 1 ? el("i", { textContent: `×${n}` }) : "");
/** Tag cạnh tên: tag sang và danh hiệu hiếm nền tím viền vàng, độc quyền nền đỏ. */
const tagKind = (text) => (text in TAGS ? (TAGS[text] === null ? 2 : +(TAGS[text] > 0)) : Object.values(MEDALS).find(([name]) => name === text)?.[2] ?? 0);
const TAG_INK = [["#efe3cd", "#fff8e8", "#c9ad7c", "#6b4a2b"], ["#3a2466", "#7a4bc4", "#e9bd55", "#ffe9b0"], ["#7d1420", "#e0523a", "#ffd34d", "#fff3c9"]]; // tối, sáng, viền, chữ; cùng màu với .tag trong index.html
const tagOf = (text) => (text ? el("span", { className: `tag t${tagKind(text)}`, title: text, textContent: text }) : "");
/** Tủ danh hiệu trong hồ sơ. Loại độc quyền chưa có thì chỉ chủ máy thấy ô trống, người khác không thấy gì. */
function shelf(awards = {}, boss = false, worn = null) { // worn: tag đang đeo; có thì bấm vào danh hiệu đã đạt để đeo
  const all = Object.entries(MEDALS).filter(([k, [, , kind]]) => kind < 2 || boss || awards[k]).sort((a, b) => b[1][2] - a[1][2]), got = all.filter(([k]) => awards[k]);
  if (!all.length) return "";
  return el("div", { className: "shelf" }, el("p", {}, el("b", { textContent: "Tủ danh hiệu" }), ` ${got.length}/${all.length} loại · ${got.reduce((n, [k]) => n + awards[k], 0)} lần`),
    ...all.map(([k, [title, why, kind]]) => {
      const about = `${title}${kind ? ` (${KINDS[kind]})` : ""}: ${why}`, kids = [medal(k, awards[k] ?? 0), title];
      return worn !== null && awards[k] ? el("button", { type: "button", title: `${about}. Bấm để đeo cạnh tên`, ariaPressed: worn === k, onclick: () => send({ t: "tag", k }) }, ...kids) : el("div", { title: about }, ...kids);
    }));
}
let shelfOpen = false;
let shown = ""; // av của người đang được xem hồ sơ
function showProfile(av) {
  const last = shown;
  shown = av;
  renderProfile();
  if (av) $("#profile .main").focus({ preventScroll: true });
  else [...document.querySelectorAll(".seat .peek")][S.players.findIndex((p) => p.av === last)]?.focus();
}
/** Thẻ hồ sơ mở từ ghế, nhân vật ở phòng chờ hoặc mặt người trong màn chọn nhân vật. Người đó ra khỏi phòng, đổi nhân vật hoặc ván bắt đầu thì tự đóng. */
function renderProfile() {
  const i = S && S.phase === "lobby" ? S.players.findIndex((p) => p.av === shown) : -1, box = $("#profile"), body = box.querySelector(".body");
  box.hidden = i < 0;
  if (i < 0) return void (shown = "");
  if (document.activeElement?.matches("#profile input")) return; // đang gõ châm ngôn thì đừng vẽ đè lên
  const held = [...body.querySelectorAll(".covers button")].indexOf(document.activeElement);
  const p = S.players[i], c = cards[p.av], mine = i === S.you;
  box.style.setProperty("--c", COLORS[i]);
  const top = el("div", { className: "cover" });
  if (c?.cover) top.style.backgroundImage = coverUrl(c.cover);
  body.replaceChildren(top, el("div", { className: "id" }, faceOf(i), el("div", {}, el("h2", { textContent: p.name }), p.title ? tagOf(p.title) : el("span", { className: "rankname", textContent: p.bot ? "Máy chơi" : "Khách" }))),
    mine && c ? el("input", { type: "text", maxLength: 60, value: c.motto, placeholder: "Viết châm ngôn của bạn", ariaLabel: "Châm ngôn",
      onkeydown: (e) => { if (e.key === "Enter" || e.key === "Escape") $("#profile .main").focus(); }, onchange: (e) => send({ t: "motto", text: e.target.value }) }) : c?.motto ? el("q", { textContent: c.motto, translate: false }) : "",
    c ? el("div", { className: "tiles" }, ...Object.entries(STAT).map(([k, text]) => el("div", {}, el("b", { textContent: c.stats[k] }), text))) : el("p", { className: "hint", textContent: p.bot ? "Máy không có thành tích, nhưng rất chịu khó mua đất." : "Chơi khách nên thành tích không được lưu." }),
    c && mine && me ? coverRow() : "",
    c ? shelf(c.awards, mine && isBoss()) : "",
    el("p", { className: "with" }, ...[5, 6].map((n) => el("img", { src: faceUrl(p.dice ?? 0, n), alt: "" })), `Xúc xắc ${DICE[p.dice ?? 0][0]}`));
  if (held >= 0) body.querySelectorAll(".covers button")[held]?.focus({ preventScroll: true });
}
const coverUrl = (k, still = "") => `url("nen/${k}.svg${still}")`; // still: "#still" thì hình đứng yên, dùng cho hàng ảnh nhỏ
/** Hàng ảnh nền: cái chưa mở thì mờ đi, chỉ vào hoặc bấm là biết còn thiếu gì. Bấm lại cái đang dùng là bỏ. */
function coverRow() {
  const note = el("p", { className: "hint", textContent: me.covers.find(([k]) => k === me.cover)?.[1] ?? "Ảnh nền: chơi càng nhiều mở càng nhiều" });
  return el("div", { className: "covers" }, el("div", { role: "group", ariaLabel: "Ảnh nền hồ sơ" }, ...me.covers.map(([k, name, stat, need, got]) => {
    const how = got ? name : `${name}: ${me.stats[stat]}/${need} ${tr(STAT[stat])}`;
    const b = el("button", { type: "button", title: how, ariaLabel: how, ariaPressed: k === me.cover, ariaDisabled: !got, onclick: () => (got ? send({ t: "cover", k }) : (note.textContent = `Chưa mở. ${how}`)) }, got ? "" : icon("lock"));
    b.style.backgroundImage = coverUrl(k, "#still");
    return b;
  })), note);
}
$("#profile .main").onclick = () => showProfile("");
addEventListener("pointerdown", (e) => { if (shown && !e.target.closest("#profile, .seat, #room")) showProfile(""); });
const isBoss = () => !!me?.titles.some(([, stat]) => stat === "admin"); // hồ sơ chủ máy
function renderMe() {
  const inside = S?.you >= 0, box = $("#me");
  $("#name").disabled = !!me;
  $("#name").title = me ? "Tên đi theo hồ sơ" : "";
  box.style.setProperty("--cover", me?.cover ? coverUrl(me.cover) : "none");
  const row = $("#covers"), at = [...row.querySelectorAll("button")].indexOf(document.activeElement);
  row.parentElement.hidden = !me; // chơi khách thì không có hồ sơ để đặt ảnh nền
  row.replaceChildren(me ? coverRow() : "");
  if (at >= 0) row.querySelectorAll("button")[at]?.focus({ preventScroll: true });
  if (!me) return box.replaceChildren(el("span", { className: "hint", textContent: "Đang chơi khách, thành tích không được lưu" }), inside ? "" : el("button", { type: "button", textContent: "Đăng nhập", onclick: () => { delete sessionStorage.guest; gate(); $("#user").focus(); } }));
  const pet = () => (booOf({ boo: myBoo }) ? booPic(myBoo) : heroic() ? heroPic(myHero) : facePic(myChar, look)), held = box.contains(document.activeElement) ? [...box.querySelectorAll("button")].indexOf(document.activeElement) : -1;
  const note = el("span", { className: "hint" }, tagOf(me.called));
  const frames = el("div", { className: "frames", role: "group", ariaLabel: "Khung và danh hiệu" }, ...me.titles.map(([title, stat, need, got], k) => {
    const how = got ? title : `${title}: ${me.stats[stat]}/${need} ${STAT[stat]}`;
    return el("button", { type: "button", title: how, ariaLabel: how, ariaPressed: k === me.title, ariaDisabled: !got, onclick: () => (got ? send({ t: "title", k }) : (note.textContent = `Chưa mở. ${how}`)) }, el("img", { src: FRAMES[k], alt: "" }));
  }));
  const change = el("button", { type: "button", className: "shoot", title: "Đổi ảnh đại diện", ariaLabel: "Đổi ảnh đại diện", onclick: () => $("#photo").click() }, framed(pet(), me.photo, me.title, TEAM[myColor][1]), el("span", { textContent: "Đổi ảnh" }));
  box.replaceChildren(change, el("div", { className: "who" }, el("b", { textContent: me.name }), note, me.photo ? el("button", { type: "button", textContent: "Xóa ảnh", onclick: () => send({ t: "photo", data: null }) }) : ""), inside ? "" : el("button", { type: "button", textContent: "Đăng xuất", onclick: () => { send({ t: "signout", token: localStorage.pass }); delete sessionStorage.guest; } }), frames, booRow(),
    el("div", { className: "stats" }, ...Object.entries(STAT).map(([k, text]) => el("span", {}, el("b", { textContent: me.stats[k] }), ` ${text}`))),
    el("details", { open: shelfOpen, ontoggle: (e) => { shelfOpen = e.target.open; } }, el("summary", { textContent: "Tag và tủ danh hiệu" }),
      el("div", { className: "tags", role: "group", ariaLabel: "Tag đeo cạnh tên" }, ...me.tags.map(([tag, need, got]) => {
        const b = el("button", { type: "button", ariaPressed: tag === me.tag, ariaDisabled: !got, title: got ? "Bấm để đeo cạnh tên, bấm lần nữa để tháo" : `Gom đủ ${need} danh hiệu cuối ván để mở`, onclick: () => (got ? send({ t: "tag", k: tag }) : (note.textContent = `${tag}: gom đủ ${need} danh hiệu cuối ván để mở`)) }, tagOf(tag));
        return b;
      })), shelf(me.awards, isBoss(), me.tag)));
  if (held >= 0) box.querySelectorAll("button")[held]?.focus(); // vẽ lại thì con trỏ bàn phím vẫn ở nút cũ
}
/** Hàng Bangboo trong hồ sơ: con đã mở thì bấm để dùng ở cả hai bàn, bấm lần nữa thì thôi. */
function booRow() {
  if (!me.boos.length) return "";
  const note = el("p", { className: "hint" }, myBoo ? BOOS[myBoo].name : "Bangboo: bấm để dùng thay nhân vật.");
  return el("div", { className: "boos" }, el("div", { role: "group", ariaLabel: "Bangboo" }, ...me.boos.map(([id, need, got]) => {
    const how = got ? BOOS[id].name : `${BOOS[id].name}: đã chơi ${me.stats.games}/${need} ván`;
    return el("button", { type: "button", title: how, ariaLabel: how, ariaPressed: id === myBoo, ariaDisabled: !got, onclick: () => { if (!got) return void (note.textContent = how); myBoo = id === myBoo ? null : id; pick(true); } }, got && booOf({ boo: id }) ? booPic(id) : got ? "…" : "?");
  })), note);
}
const loadImage = (src) => new Promise((ok, fail) => {
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = () => fail(new Error("Không đọc được ảnh này"));
  im.src = src;
});
/** Cắt vuông ở giữa rồi thu còn 160 x 160; vẽ lại nên tọa độ chụp ảnh và mọi thông tin kèm theo đều mất. */
async function preparePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await loadImage(url), side = Math.min(im.width, im.height), c = Object.assign(document.createElement("canvas"), { width: 160, height: 160 }), g = c.getContext("2d");
    g.fillStyle = "#fff6e0"; g.fillRect(0, 0, 160, 160); // ảnh nền trong suốt
    g.imageSmoothingQuality = "high";
    g.drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, 160, 160);
    for (const q of [0.88, 0.7, 0.5]) { const data = c.toDataURL("image/jpeg", q); if (data.length <= 30000) return data; }
    throw new Error("Ảnh này nhiều chi tiết quá, thử ảnh khác");
  } finally { URL.revokeObjectURL(url); }
}
$("#photo").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  $("#error").textContent = "";
  try { send({ t: "photo", data: await preparePhoto(f) }); } catch (err) { $("#error").textContent = err.message; }
};
$("#gate").onsubmit = (e) => {
  e.preventDefault();
  $("#denied").textContent = "";
  send({ t: joining ? "signup" : "signin", name: $("#user").value, word: $("#word").value });
};
$("#guest").onclick = () => { sessionStorage.guest = 1; $("#denied").textContent = ""; gate(); renderRoom(); };
function showJoin(on) {
  entered = !on;
  $("#join").hidden = !on;
  gate();
  if (preview) { dispose(preview.group); preview = null; }
  if (on) { if (S?.you >= 0) myBoo = S.players[S.you].boo; myHero = S?.players[S.you]?.hero ?? myHero; renderRoom(); pick(); }
}
const heroTaken = (k) => !!S?.players.some((p, i) => i !== S.you && !p.bot && p.hero === k);
/** Ai đang ở trong phòng, màu nào, vai nào đã có chủ. */
function renderRoom() {
  const inside = S?.players ?? [], editing = S?.you >= 0, taken = new Set(inside.flatMap((p, i) => (i === S.you ? [] : [p.color]))), late = S && S.phase !== "lobby";
  if (taken.has(myColor) && !late) { myColor = TEAM.findIndex((_, i) => !taken.has(i)); if (preview) pick(); }
  const castle = !!S?.castle, lost = castle && !late && heroTaken(myHero), flip = castle !== $("#join").classList.contains("castle"); // chủ phòng vừa đổi bàn thì đổi cả màn chọn
  if (lost) myHero = HEROES.findIndex((_, k) => !heroTaken(k));
  $("#join").classList.toggle("castle", castle);
  if (castle) $("#cast").replaceChildren(...HEROES.map(([, title], k) => el("button", { type: "button", disabled: heroTaken(k), ariaPressed: k === myHero, title: heroTaken(k) ? "Đã có người chọn" : title, onclick: () => { myHero = k; myBoo = null; renderRoom(); pick(true); } }, castReady ? heroPic(k) : "", title)));
  if (preview && (lost || flip)) pick();
  $("#enter").textContent = editing ? "Xong" : me ? "Vào phòng" : "Vào phòng (khách)";
  renderMe();
  $("#room").replaceChildren(...(late ? ["Ván đang chơi. Vừa rớt mạng thì nhập đúng tên cũ để vào lại."] : inside.length ? ["Đang ở phòng:", ...inside.map((p, i) => el("button", { type: "button", title: `Xem hồ sơ của ${p.name}`, ariaLabel: `Xem hồ sơ của ${p.name}`, onclick: () => showProfile(p.av) }, faceOf(i)))] : ["Bạn là người đầu tiên vào phòng"]));
  [...$("#colors").children].forEach((b, i) => { b.disabled = taken.has(i); b.title = TEAM[i][0] + (b.disabled ? " (đã có người chọn)" : ""); });
}
function pick(happy) {
  if (me) renderMe(); // chưa có ảnh riêng thì hồ sơ hiện mặt nhân vật đang chọn
  if (preview) dispose(preview.group);
  preview = new Avatar("preview", { char: myChar, hero: myHero, boo: myBoo, ...look }, -1);
  mesh(cyl(1.25, 1.4, 0.3, 48), TEAM[myColor][1], 0, -0.15, 0, preview.group);
  mesh(cyl(1.1, 1.1, 0.04, 48), "#fff6e0", 0, 0.005, 0, preview.group);
  [5, 6].forEach((n, k) => { // bộ xúc xắc của mình nằm trên sàn trước bục: nhân vật xoay tròn, vũ khí và vây quét xa tới 1,34
    const box = new THREE.Group(), die = buildDie(myDice);
    setFace(die, n, 0.4 - k * 0.7);
    box.add(die); box.scale.setScalar(0.4); box.position.set(k ? 1.24 : -1.16, -0.12, k ? 1.18 : 1.26);
    preview.group.add(box);
  });
  if (happy) { danceUntil = performance.now() / 1000 + 1.5; sfx("voice", myChar); }
  const press = (box, k) => [...$(box).children].forEach((b, i) => b.setAttribute("aria-pressed", i === k));
  press("#chars", myBoo ? -1 : myChar);
  $("#chars").children[myChar]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  for (const k in look) { press(`#${k}s`, myBoo ? -1 : look[k]); $(`#${k}s`).classList.toggle("off", !!myBoo); }
  press("#colors", myColor);
  press("#dices", myDice);
  if (myBoo) { $("#who").textContent = BOOS[myBoo].name; $("#look").textContent = `Bangboo · đội ${TEAM[myColor][0]}`; return; }
  if (S?.castle) { $("#who").textContent = HEROES[myHero][1]; $("#look").textContent = `đội ${TEAM[myColor][0]}`; return; }
  $("#who").textContent = ANIMALS[myChar][1];
  $("#look").textContent = [SKINS[look.skin][0], ...[HATS[look.hat], GEARS[look.gear]].filter((x) => x[1]).map((x) => x[0]), `đội ${TEAM[myColor][0]}`].join(" · ");
}
const step = (d) => {
  myBoo = null;
  if (S?.castle) { do myHero = (myHero + d) % HEROES.length; while (heroTaken(myHero)); renderRoom(); return pick(true); }
  myChar = (myChar + d + ANIMALS.length) % ANIMALS.length; pick(true);
};
$("#prevPet").onclick = () => step(S?.castle ? HEROES.length - 1 : -1);
$("#nextPet").onclick = () => step(1);
$("#luck").onclick = () => {
  const free = TEAM.map((_, i) => i).filter((i) => !$("#colors").children[i].disabled), any = (n) => (Math.random() * n) | 0;
  Object.assign(look, { skin: any(SKINS.length), hat: any(HATS.length), gear: any(GEARS.length) });
  myColor = free[any(free.length)];
  myDice = any(DICE.length);
  step(1 + any(ANIMALS.length - 1));
};
$("#colors").append(...TEAM.map(([name, c], i) => { const b = el("button", { type: "button", ariaLabel: `Màu ${name}`, onclick: () => { myColor = i; pick(); } }); b.style.setProperty("--c", c); return b; }));
$("#dices").append(...DICE.map(([name], i) => el("button", { type: "button", title: name, ariaLabel: `Xúc xắc ${name}`, onclick: () => { myDice = i; pick(); sfx("dice"); } }, el("img", { src: faceUrl(i, 5), alt: "" }))));
const option = (k, i, name, ...kids) => el("button", { type: "button", title: name, ariaLabel: name, onclick: () => { look[k] = i; myBoo = null; pick(true); } }, ...kids);
$("#skins").append(...SKINS.map(([name, c], i) => { const b = option("skin", i, `Lông ${name}`); b.style.setProperty("--c", c ?? "conic-gradient(#f0a35e, #fff3df, #8b6b55, #f7c6d0, #f0a35e)"); return b; }));
for (const [k, list] of [["hat", HATS], ["gear", GEARS]]) $(`#${k}s`).append(...list.map(([name, key], i) => option(k, i, name, key ? pic(key) : "✕")));
view.addEventListener("pointerdown", (e) => { if (!entered) { spinning = true; view.setPointerCapture(e.pointerId); } });
view.addEventListener("pointermove", (e) => { if (spinning) spin += e.movementX * 0.012; });
for (const t of ["pointerup", "pointercancel"]) view.addEventListener(t, () => (spinning = false));
$("#name").value = localStorage.name ?? "";
$("#join").onsubmit = (e) => {
  e.preventDefault();
  $("#error").textContent = "";
  Object.assign(localStorage, { name: $("#name").value, char: myChar, ...look, color: myColor, dice: myDice });
  const editing = S?.you >= 0;
  send({ t: editing ? "look" : "join", name: $("#name").value, char: myChar, ...look, color: myColor, dice: myDice, boo: myBoo, hero: S?.castle ? myHero : null });
  if (editing) { showJoin(false); renderHud(); }
};

/* ---------- phím ---------- */
const keys = new Set();
let KEYMAP = {}; // phím -> hướng chạy; mũi tên luôn dùng được, kể cả khi đã đổi phím
function bindKeys() {
  const k = settings.keys;
  KEYMAP = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], [k.up]: [0, -1], [k.down]: [0, 1], [k.left]: [-1, 0], [k.right]: [1, 0] };
  keys.clear();
  $("#chatBtn kbd").textContent = TOUCH ? "" : keyName(k.chat);
  for (const b of document.querySelectorAll("button[data-key]")) b.title = `${b.ariaLabel} (phím ${keyName(k[b.dataset.key])})`;
}
const keyName = (code) => code.replace(/^(Key|Digit)/, "").replace(/(Left|Right)$/, "").replace("Numpad", "Num ");
const sameKey = (code) => code.replace(/^(Shift|Control|Alt)Right$/, "$1Left"); // Shift trái phải như nhau
let lastIn = "0,0", aim = [0, 0]; // aim: hướng đang bấm
function sendInput() {
  let x = 0, z = 0;
  for (const k of keys) { x += KEYMAP[k][0]; z += KEYMAP[k][1]; }
  x = Math.sign(x); z = Math.sign(z);
  aim = [x, z];
  if (lastIn !== (lastIn = `${x},${z}`)) send({ t: "in", x, z });
}
/** Tên tác giả các Bangboo ở cuối bảng luật, giấy phép CC BY đòi ghi. Con mua riêng thì chỉ ai có mới thấy. */
function drawCredits() {
  const link = (href, textContent) => el("a", { href, target: "_blank", rel: "noopener", textContent }), list = (own) => Object.entries(BOOS).filter(([id, b]) => !!b.own === own && (!own || me?.boos.some(([k]) => k === id)));
  const names = (all) => all.flatMap(([, b], i) => [i ? ", " : "", `${b.name} của `, link(b.url, b.by)]), bought = names(list(true));
  $("#credits").replaceChildren("Nguồn hình Bangboo: ", ...names(list(false)), " (", link("https://creativecommons.org/licenses/by/4.0/deed.vi", "CC BY 4.0"), ", có chỉnh sửa)", ...(bought.length ? ["; ", ...bought] : []), ".");
}
const toggleHelp = (on = $("#help").hidden) => { if (on) drawCredits(); $("#help").hidden = !on; $("#help").scrollTop = 0; (on ? $("#help .main") : $("#helpBtn")).focus({ preventScroll: true }); };
document.querySelectorAll("[data-ico]").forEach((b) => b.append(icon(b.dataset.ico)));
$("#helpBtn").onclick = () => toggleHelp();
$("#help .main").onclick = () => toggleHelp(false);
const toggleLog = () => { if (S?.phase === "lobby") return; $("#log").hidden = !$("#log").hidden; renderDiary(); };
const togglePause = () => send({ t: "pause" });
const toggleView = () => resetView({ auto: "isle", isle: "all" }[eye]); // gần -> cả đảo -> cả bàn -> gần
const toggleMute = () => { settings.mute = !settings.mute; changed(); };
let wantFull = false, escHeld = false; // người chơi đang muốn toàn màn hình; trình duyệt đã nhường phím Esc cho game
/** Xin trình duyệt đừng thoát toàn màn hình khi bấm Esc. Chỉ xin được ở localhost hoặc https, và Brave thì không cho; những lúc đó backFull lo. */
async function holdEsc() {
  escHeld = false;
  if (settings.escFull) return void navigator.keyboard?.unlock();
  try { await navigator.keyboard.lock(["Escape"]); escHeld = !settings.escFull; } catch { /* không có hoặc bị từ chối */ }
}
const goFull = () => document.documentElement.requestFullscreen().then(holdEsc).catch(() => {});
const toggleFull = () => { wantFull = !document.fullscreenElement; return wantFull ? goFull() : document.exitFullscreen().catch(() => {}); };
/** Lỡ văng ra vì Esc thì phím hoặc cú bấm kế tiếp đưa vào lại, vì trình duyệt không cho trang tự vào khi chưa ai bấm gì. */
const backFull = (e) => { if (e.key === "F11") wantFull = false; if (wantFull && !document.fullscreenElement && e.key !== "Escape") goFull(); };
addEventListener("keydown", backFull, true);
addEventListener("pointerdown", backFull, true);
const toggleSetup = (on = $("#setup").hidden) => { $("#setup").hidden = !on; waiting = null; if (on) drawSettings(); $("#setup .body").scrollTop = 0; (on ? $("#setup .main") : $("#setupBtn")).focus({ preventScroll: true }); };
const togglePeek = () => { if (!cardKey) return; peek = !peek; renderHud(); };
const SHORTCUT = { hide: () => document.body.classList.toggle("bare"), peek: togglePeek, chat: () => ($("#chat").hidden ? toggleChat(true) : $("#chat input").focus()), mic: () => (["mic", "mute"].includes(voice.mode) ? (toggleMic(), renderVoice()) : toggleChat(true)), talk: () => pressTalk(true), log: toggleLog, pause: togglePause, view: toggleView, mute: toggleMute, full: toggleFull };
$("#logBtn").onclick = toggleLog;
$("#viewBtn").onclick = toggleView;
$("#pauseBtn").onclick = $("#pause button").onclick = togglePause;
$("#players").addEventListener("click", (e) => { // bấm thẻ của ai thì nhìn tới chỗ người đó
  const a = avatars[[...$("#players").children].indexOf(e.target.closest(".pl"))];
  if (!a || !board.visible) return;
  keepView(); zoom = 1.2;
  moved.copy(a.group.position).sub(aimed);
});
view.addEventListener("dblclick", (e) => { if (board.visible && entered && !onDice(e)) resetView(); }); // bấm đúp vào bàn thì máy quay về đi theo lượt
$("#players").addEventListener("pointerover", (e) => watch([...$("#players").children].indexOf(e.target.closest(".pl"))));
$("#players").addEventListener("pointerleave", (e) => e.pointerType !== "touch" && watch(-1)); // nhấc ngón tay cũng tính là rời đi
/* ---- bảng cài đặt ---- */
const TONGUES = [["Tiếng Việt", "vi"], ["English", "en"]];
/** Đổi ngôn ngữ, rồi vẽ lại chữ nằm trên bàn cờ và trên đầu nhân vật. */
async function setTongue() {
  $("#tongue").textContent = TONGUES.find(([, k]) => k !== settings.lang)[0];
  if (!(await speak(settings.lang)) || !S) return;
  mapKey = ""; tiles = [];
  avatars.forEach((a) => (a.name = ""));
  const at = stateAt;
  onState(S);
  stateAt = at;
}
const KEY_LABELS = { up: "Lên", down: "Xuống", left: "Trái", right: "Phải", act: "Nhảy / hành động", dash: "Lao", view: "Đổi góc nhìn", log: "Nhật ký", pause: "Tạm dừng", help: "Luật chơi", mute: "Tắt tiếng", full: "Toàn màn hình", setup: "Cài đặt", chat: "Chat", mic: "Bật / tắt mic", talk: "Giữ để nói", peek: "Ẩn / hiện thẻ", hide: "Ẩn giao diện để ngắm cảnh" };
let waiting = null; // hành động đang chờ bấm phím mới
let worst = 0; // khung hình lâu nhất trong nhịp đo: khựng một phát vì đang dựng cảnh thì không tính là máy yếu
let strain = 0, slow = 0; // máy đang đuối tới mức nào (0 tới 3), và đã chậm mấy nhịp đo liền
/** Chế độ nhẹ cho máy yếu: bỏ bóng đổ, vẽ đúng độ phân giải màn hình và bớt hạt bay. Máy đuối thì tự hạ dần dù đang để Đẹp. */
function applyLook() {
  document.documentElement.toggleAttribute("data-dark", settings.dark === "dark" || (settings.dark === "auto" && matchMedia("(prefers-color-scheme: dark)").matches));
  setAir();
  sun.castShadow = !settings.light && strain < 2;
  const rich = settings.rich && !settings.light && !strain, grain = rich ? 4096 : 2048;
  document.body.classList.toggle("rich", rich);
  if (sun.shadow.mapSize.x !== grain) { sun.shadow.mapSize.set(grain, grain); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  if (!rich) { film?.stop(); film = null; }
  else if (!film && !filming) {
    filming = true;
    makeFilm(renderer, scene, camera).then((made) => (film = made), () => { settings.rich = false; }).finally(() => { filming = false; applyLook(); }); // không tải được thì chơi ở mức Đẹp
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, strain > 2 ? 0.75 : settings.light || strain ? (TOUCH ? 1.5 : 1) : 2));
  film?.resize();
}
/* Ba mức đồ họa: tên, cài đặt, mô tả */
const LOOKS = [["Nhẹ máy", { light: true, rich: false }, "Bỏ bóng đổ, hạt bay, ngày đêm và thời tiết"], ["Đẹp", { light: false, rich: false }, "Đủ bóng đổ, ngày đêm và thời tiết"], ["Rực rỡ", { light: false, rich: true }, "Thêm ánh sáng tỏa, bóng mềm và phản chiếu, cho máy có card rời"]];
const tierOf = () => (settings.light ? 0 : settings.rich ? 2 : 1);
/** Đo mỗi nửa giây: dưới 40 hình/giây suốt 2 giây thì hạ một nấc, tới khi tải lại trang. */
function easeOff(fps) {
  slow = fps < Math.min(40, settings.fps ? settings.fps * 0.8 : 40) ? slow + 1 : 0;
  if (slow < 4 || strain > 2) return;
  slow = 0; strain++;
  applyLook();
}
/** Áp dụng và lưu cài đặt hiện tại. */
function changed() {
  saveSettings();
  setTongue();
  applyVolume();
  setVoiceVolume(settings.voice / 100);
  applyLook();
  $("#fps").hidden = !settings.meter;
  bindKeys();
  if (!$("#setup").hidden) drawSettings();
}
/** Nhạc tự chọn: file cất trong IndexedDB của trình duyệt này để lần sau khỏi chọn lại, không bao giờ gửi lên máy chủ. */
const musicStore = (mode, act) => new Promise((done, fail) => {
  const open = indexedDB.open("nhac", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("files");
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction("files", mode), req = act(tx.objectStore("files"));
    tx.oncomplete = () => { open.result.close(); done(req.result); };
    tx.onerror = tx.onabort = () => { open.result.close(); fail(tx.error); };
  };
});
for (const kind in own) musicStore("readonly", (s) => s.get(kind)).then((files) => files?.length && setOwn(kind, files)).catch(() => {});
let musicNote = "";
async function saveMusic(kind, files) {
  setOwn(kind, files);
  musicNote = "";
  try { await musicStore("readwrite", (s) => s.put(files, kind)); } catch { musicNote = "Không lưu được (trình duyệt hết chỗ hoặc đang ẩn danh), lần sau mở game phải chọn lại."; }
  drawSettings();
}
function pickMusic(kind) {
  const input = el("input", { type: "file", accept: "audio/*", multiple: true });
  input.onchange = () => input.files.length && saveMusic(kind, [...input.files]);
  input.click();
}
const TABS = [["sound", "Âm thanh"], ["look", "Hình ảnh"], ["keys", "Phím"]], KEY_GROUPS = [["Chạy", ["up", "down", "left", "right"]], ["Mini game", ["act", "dash"]], ["Bàn cờ", ["view", "peek", "hide", "log", "pause"]], ["Trò chuyện", ["chat", "mic", "talk"]], ["Chung", ["setup", "help", "mute", "full"]]];
let tab = "sound"; // trang cài đặt đang mở
function drawSettings() {
  const buttons = () => [...$("#setup .body").querySelectorAll("button, input, select")], focused = buttons().indexOf(document.activeElement);
  const row = (label, note, ...kids) => el("div", { className: "opt" }, el("span", {}, label, note ? el("small", { textContent: note }) : ""), ...kids);
  const slider = (key, label) => {
    const paint = (v) => { out.textContent = v; bar.style.setProperty("--v", `${v}%`); };
    const out = el("output"), bar = el("input", { type: "range", min: 0, max: 100, step: 5, value: settings[key], ariaLabel: label,
      oninput: () => { settings[key] = +bar.value; paint(bar.value); applyVolume(); setVoiceVolume(settings.voice / 100); }, // kéo tới đâu nghe tới đó
      onchange: () => { saveSettings(); sfx("coin"); } });
    paint(settings[key]);
    return row(label, "", bar, out);
  };
  const toggle = (label, note, on, act) => { const b = el("button", { type: "button", className: "switch", role: "switch", ariaLabel: label, onclick: act }); b.ariaChecked = on; return row(label, note, b); };
  const flip = (key) => () => { settings[key] = !settings[key]; changed(); };
  const group = (title, ...kids) => el("section", {}, el("h3", { textContent: title }), ...kids);
  const tip = (text) => (text ? el("p", { className: "hint", textContent: text }) : ""); // chỉ báo lỗi hoặc việc phải làm ngay, không giảng giải
  const pages = {
    sound() {
      const host = entered && S && S.host === S.you, play = () => link.value.trim() && send({ t: "tune", url: link.value });
      const link = el("input", { type: "text", value: tune, placeholder: "https://soundcloud.com/…", ariaLabel: "Link SoundCloud", onkeydown: (e) => { if (e.key === "Enter") play(); } });
      return [
        group("Âm lượng", toggle("Bật tiếng", "", !settings.mute, toggleMute), slider("master", "Tất cả"), slider("music", "Nhạc nền"), slider("sfx", "Hiệu ứng"), slider("ambient", "Tiếng môi trường"), slider("voice", "Giọng nói của bạn bè")),
        group("Nhạc SoundCloud của phòng", tip(tuneNote), host ? el("div", { className: "opt" }, link, el("button", { type: "button", textContent: "Phát", onclick: play }), tune ? el("button", { type: "button", textContent: "Bỏ", ariaLabel: "Bỏ nhạc SoundCloud", onclick: () => send({ t: "tune", url: "" }) }) : "") : tip("Chủ phòng chọn cho cả phòng.")),
        group("Nhạc của tôi", tip(musicNote), ...[["board", "Bàn cờ"], ["mini", "Mini game"]].map(([kind, label]) => {
          const n = own[kind].length;
          return row(label, n ? `${n} bài` : "", el("button", { type: "button", textContent: n ? "Chọn lại…" : "Chọn file…", title: own[kind].map((f) => f.name).join("\n"), ariaLabel: `Chọn nhạc cho ${label}`, onclick: () => pickMusic(kind) }),
            n ? el("button", { type: "button", textContent: "Bỏ", ariaLabel: `Bỏ nhạc tự chọn cho ${label}`, onclick: () => saveMusic(kind, []) }) : "");
        }))];
    },
    look() {
      const fps = el("select", { ariaLabel: "Giới hạn khung hình", onchange: (e) => { settings.fps = +e.target.value; changed(); } },
        ...[0, 30, 60, 75, 120, 144, 165, 240].map((n) => el("option", { value: n, textContent: n ? `${n} hình/giây` : "Theo màn hình", selected: n === settings.fps })));
      const choose = (key, label, list) => el("div", { className: "rounds", role: "group", ariaLabel: label }, ...list.map(([textContent, v]) => el("button", { type: "button", textContent, ariaPressed: settings[key] === v, onclick: () => { settings[key] = v; changed(); } })));
      return [
        group("Giao diện", row("Ngôn ngữ", "", choose("lang", "Ngôn ngữ", TONGUES)), row("Màu nền", "", choose("dark", "Màu nền", [["Sáng", "light"], ["Tối", "dark"], ["Theo máy", "auto"]]))),
        group("Đồ họa", row("Chất lượng", LOOKS[tierOf()][2], el("div", { className: "rounds", role: "group", ariaLabel: "Chất lượng" }, ...LOOKS.map(([textContent, set], k) => el("button", { type: "button", textContent, ariaPressed: k === tierOf(), onclick: () => { Object.assign(settings, set); strain = slow = 0; changed(); } })))), tip(tierOf() === 2 && /intel|uhd|iris/i.test(card) && "Trình duyệt đang chạy bằng card tích hợp. Vào Windows Settings, Display, Graphics, chọn trình duyệt này rồi đặt High performance."),
          ...(settings.light ? [] : [row("Bầu trời", "", choose("sky", "Bầu trời", [["Tự đổi", "auto"], ["Ngày", "day"], ["Đêm", "night"]])), toggle("Thời tiết", "Mưa, giông, tuyết, sương và gió", settings.weather, flip("weather"))]), row("Giới hạn khung hình", "", fps), toggle("Hiện số khung hình", "", settings.meter, flip("meter"))),
        group("Màn hình", toggle("Toàn màn hình", "", !!document.fullscreenElement, toggleFull), TOUCH ? "" : toggle("Esc thoát toàn màn hình", "", settings.escFull, () => { flip("escFull")(); if (document.fullscreenElement) holdEsc(); }), tip(!TOUCH && !settings.escFull && !navigator.keyboard?.lock && "Vào toàn màn hình bằng F11 thì Esc mới không làm thoát."),
          toggle("Hiện chat", "Khung chat, nút mic và bong bóng trên đầu nhân vật", settings.chat, () => { flip("chat")(); if (S) renderHud(); }))];
    },
    keys: () => [tip(waiting ? `Bấm phím mới cho "${KEY_LABELS[waiting]}", Esc để thôi` : "Bấm vào một ô để đổi phím."),
      ...KEY_GROUPS.map(([title, ids]) => group(title, el("div", { className: "binds" }, ...ids.map((id) => el("button", { type: "button", className: waiting === id ? "wait" : "", onclick: () => { waiting = waiting === id ? null : id; drawSettings(); } }, KEY_LABELS[id], el("kbd", { textContent: waiting === id ? "…" : keyName(settings.keys[id]) }))))))],
  };
  $("#setup nav").replaceChildren(...TABS.filter(([k]) => !TOUCH || k !== "keys").map(([k, textContent]) => el("button", { type: "button", role: "tab", textContent, ariaSelected: k === tab, onclick: () => { tab = k; waiting = null; drawSettings(); $("#setup .body").scrollTop = 0; } })));
  $("#setup .body").replaceChildren(...pages[tab]());
  buttons()[focused]?.focus({ preventScroll: true });
}
$("#setup .reset").onclick = () => { Object.assign(settings, DEFAULTS, { keys: { ...KEYS } }); waiting = null; changed(); };
/** Nhận phím mới cho hành động đang chờ. Phím dùng cố định thì không nhận. */
function rebind(code) {
  if (code !== "Escape") {
    if (/^(Enter|NumpadEnter|Arrow|Digit\d$|Numpad\d$|F\d|Meta|Tab)/.test(code)) return;
    const k = settings.keys, other = Object.keys(k).find((id) => k[id] === code);
    if (other) k[other] = k[waiting];
    k[waiting] = code;
  }
  waiting = null;
  changed();
}
changed();
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && (settings.escFull || escHeld)) wantFull = false; // giữ được Esc mà vẫn ra tức là giữ lì phím để thoát thật
  $("#setup").hidden || drawSettings();
});
$("#setupBtn").onclick = () => toggleSetup();
$("#setup .main").onclick = () => toggleSetup(false);
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (!e.detail) dead(b) || sfx("click"); // bấm bằng phím; bấm chuột đã kêu lúc đè xuống
  else if (!b.closest("[role=dialog]")) b.blur(); // không giữ focus, để Enter sau đó vẫn là nút chính
});
const dashSound = () => sfx(snap?.b[S.you]?.[11] > 0.15 ? "nope" : "dash"); // còn đang hồi thì kêu khác để biết chưa lao được
addEventListener("keydown", (e) => {
  const code = sameKey(e.code), k = settings.keys;
  if (waiting) { e.preventDefault(); return void (e.repeat || rebind(code)); }
  const face = e.altKey && /^Digit(\d)$/.exec(e.code); // Alt với số: ném emoji ngay, không cần mở khung chat
  if (face && entered && S && !$("#chatBtn").hidden) { e.preventDefault(); return void (e.repeat || say((+face[1] + 9) % 10)); }
  if (e.target.matches("input[type=text]")) return;
  if (e.code === "Escape") for (const [id, close] of [["#setup", toggleSetup], ["#help", toggleHelp], ["#orders", toggleOrders], ["#profile", () => showProfile("")]]) if (!$(id).hidden) return close(false);
  if (!e.repeat && code === k.setup) return toggleSetup();
  if (!e.repeat && code === k.help) return toggleHelp();
  if (!e.repeat && code === k.mute) return toggleMute();
  if (!e.repeat && code === k.full) return void toggleFull();
  if (!entered || !S || !$("#setup").hidden || !$("#help").hidden || e.target.tagName === "SELECT") return;
  const shortcut = !e.repeat && Object.keys(SHORTCUT).find((id) => k[id] === code);
  if (shortcut && !KEYMAP[code]) { e.preventDefault(); return SHORTCUT[shortcut](); }
  if (e.code === "Escape" && !$("#chat").hidden) return toggleChat(false);
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
  if (digit && canRoll() && !e.repeat) {
    const k = digit[1] - 1;
    if (wishing !== null || building) return tap($("#action").querySelectorAll(".wish")[k]);
    return tap(picked === null ? $("#bag").children[k] : $("#action").querySelectorAll(".target")[k]);
  }
  if (digit && S.phase === "fork" && S.turn === S.you && !e.repeat) return tap($("#action").querySelectorAll(".way")[digit[1] - 1]);
  if (digit && ["rose", "vote"].includes(S.phase) && !e.repeat) return tap($("#card").querySelectorAll(".roses button")[digit[1] - 1]);
  if (digit && S.phase === "jobs" && !e.repeat) return tap($("#action").querySelectorAll(".jobs button")[digit[1] - 1]);
  if (digit && !peek && S.phase === "buy" && S.turn === S.you && !e.repeat) return tap($("#card").querySelectorAll(".jobs button")[digit[1] - 1]);
  if (digit && !peek && dealing(S) && !e.repeat) return tap($("#card").querySelectorAll(".btns button")[digit[1] - 1]);
  if (code === "KeyB" && !e.repeat && canRoll() && S.sites.length) { building = !building; wishing = picked = null; return renderHud(); }
  if (e.code === "Escape" && building) { building = false; return renderHud(); }
  if (e.code === "Escape" && wishing !== null) { wishing = null; return renderHud(); }
  if (e.code === "Escape" && picked !== null) { picked = null; return renderHud(); }
  if (KEYMAP[code]) {
    if (!e.repeat && S.phase === "mini" && S.mini.taps && !S.players[S.you]?.out) {
      const [x, z] = KEYMAP[code], k = x ? (x < 0 ? "l" : "r") : z < 0 ? "u" : "d";
      if (snap?.x?.[0] === "play") typed += k; // chỉ trò nhại lại cần nhớ phím đã bấm
      send({ t: "tap", k });
    }
    keys.add(code); sendInput(); e.preventDefault();
  }
  else if (code === k.act) {
    if (S.phase !== "mini" || S.players[S.you]?.out) return;
    e.preventDefault();
    if (!e.repeat && S.mini.act) { send({ t: "act" }); S.mini.act === "Lao" ? dashSound() : sfx("jump"); }
  } else if (code === k.dash) {
    if (S.phase === "mini" && S.mini.dash && !e.repeat && !S.players[S.you]?.out) { send({ t: "dash" }); dashSound(); }
  } else if (e.code === "Enter" || e.code === "NumpadEnter") {
    if (document.body.classList.contains("visiting")) { e.preventDefault(); return e.repeat || endVisit(); } // thẻ chưa hiện thì Enter chỉ tắt cảnh ghé nhà, không lỡ tay chọn
    if (!e.repeat && S.phase === "show" && canSkip() && performance.now() / 1000 - stateAt > 0.7) {
      e.preventDefault();
      if (peek) return togglePeek();
      const b = $("#card:not([hidden]) button:not(.peek)");
      return b ? tap(b) : send({ t: "skip" });
    } // chờ chút để Enter của bước trước không lỡ tay bỏ qua thẻ
    if (e.repeat || e.target.tagName === "BUTTON" || !["order", "roll", "buy", "fork", "intro"].includes(S.phase)) return;
    e.preventDefault();
    tap($("#card:not([hidden]) .main, #action .main"));
  }
});
addEventListener("keyup", (e) => { if (sameKey(e.code) === settings.keys.talk) pressTalk(false); if (keys.delete(sameKey(e.code))) sendInput(); });
addEventListener("blur", () => { keys.clear(); sendInput(); pressTalk(false); });
for (const k of ["pointerup", "pointercancel"]) addEventListener(k, () => { if (pressed) pressTalk(pressed = false); }); // đang giữ phím nói mà bấm chuột việc khác thì không bị ngắt

/* ---------- vòng vẽ ---------- */
const camPos = new THREE.Vector3(0, 8, 14), camLook = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
const SPOT = [[-0.5, 0.15], [0.5, 0.15], [-0.5, 0.75], [0.5, 0.75]];
let prevT = performance.now() / 1000, meterAt = 0, frames = 0, nextT = 0;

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
    if (a.hop === 1) { a.hop = 0; a.shown = to; a.route.shift(); sprinkle(end.toArray(), a.route.length ? 4 : 10, ["#efe3cf", "#d9c7a8"], { push: 1.7, lift: 1.1, pull: 2.5, size: 0.075, life: 0.5 }); if (!a.route.length) hoop(end.toArray(), COLORS[i], 1.5); sfx("hop", (a.steps = (a.steps ?? 0) + 1)); }
  }
  a.bob(now, to !== null && !link);
  if (link && !link.ladder) a.model.rotation.x = -0.75; // ngả người ra sau khi trượt
}

const here = mesh(new THREE.ConeGeometry(0.55, 1, 4).rotateX(Math.PI), mat("#ffd04d", { emissive: "#ff9d00", emissiveIntensity: 0.6 }), 0, 0, 0, scene);
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now() / 1000;
  if (settings.fps) { // canh theo lịch cố định chứ không theo khung trước, để màn 144 Hz vẫn ra đúng 60
    if (now < nextT - 0.001) return;
    nextT = Math.max(nextT + 1 / settings.fps, now - 0.1);
  }
  const dt = Math.min(0.1, now - prevT);
  frames++;
  worst = Math.max(worst, now - prevT);
  if (now - meterAt >= 0.5) { if (worst < 0.25) easeOff(frames / (now - meterAt)); worst = 0; if (settings.meter) $("#fps").textContent = `${Math.round(frames / (now - meterAt))} hình/giây`; frames = 0; meterAt = now; }
  prevT = now;
  const ended = entered && S?.phase === "over", lobby = !S || S.phase === "lobby" || !entered || ended, inMini = !!arena && entered;
  board.visible = !inMini && !lobby;
  stage.visible = !inMini && lobby;
  podium.visible = ended;
  if (stage.visible) haunt?.(now);
  if (ended) movePodium(now);
  const ranks = ended ? ranking() : [];
  if (arena) arena.group.visible = inMini;

  if (preview) {
    preview.group.position.set(0, 0.25, 0);
    preview.bob(now, false);
    if (now < danceUntil) preview.act?.("dance", dt);
    if (!spinning) spin += dt * 0.35;
    preview.model.rotation.y = spin;
  }
  avatars.forEach((a, i) => {
    a.group.visible = entered;
    a.group.scale.setScalar(inMini && S.mini ? S.mini.radius / 0.6 : 1); // hình to đúng bằng vùng va chạm
    if (!entered) return;
    if (inMini) {
      const b = snap?.b[i];
      if (!b) return void a.group.position.set(5 * Math.cos((2 * Math.PI * i) / avatars.length + Math.PI / 4), 0, 5 * Math.sin((2 * Math.PI * i) / avatars.length + Math.PI / 4));
      a.group.visible = !!b[3] && (!b[8] || i === S.you); // người khác núp trong bụi thì không thấy
      a.target.set(b[0], b[1], b[2]);
      const mine = i === S.you && S.phase === "mini" && snap.time > 0 && !b[5] && !S.mini.fixed, was = snap.was?.[i];
      if (mine && was && Math.hypot(b[0] - was[0], b[2] - was[2]) < 1) { // nhân vật của mình: đoán tiếp đường chạy giữa hai gói tin cho đỡ trễ
        const k = Math.min(1.5, (now - snap.at) * 30);
        a.target.x += (b[0] - was[0]) * k;
        a.target.z += (b[2] - was[2]) * k;
      }
      const go = mine && (aim[0] || aim[1]), turn = S.mini?.mut?.[0] === "reverse" ? -1 : 1;
      const moving = go || Math.hypot(a.target.x - a.group.position.x, a.target.z - a.group.position.z) > 0.06;
      a.group.position.lerp(a.target, 1 - Math.exp(-(mine ? 30 : 18) * dt));
      a.ring?.scale.setScalar(1 - 0.6 * Math.min(1, b[11] / 1.2)); // vừa lao xong thì vòng dưới chân co lại, đầy lại là lao được tiếp
      if (b[5]) a.model.rotation.y = now * 12;
      else if (go) a.face(aim[0] * turn, aim[1] * turn, dt * 2); // quay mặt ngay khi bấm, không chờ máy chủ
      else a.face(b[6], b[7], dt);
      a.bob(now, moving && !!b[9]);
    } else if (ended) {
      const k = ranks.indexOf(i), [x, h] = PLACES[k], t = now - overAt - (ranks.length - 1 - k) * REVEAL, won = !k && t > 0.5;
      a.group.visible = t > 0;
      a.group.position.set(x, h - 0.07 + Math.max(0, 1 - t / 0.45) * 6, 0);
      a.face(0, 1, dt);
      a.bob(now, false);
      if (won) a.act?.("dance", dt);
    } else if (lobby) {
      a.shown = 0;
      a.group.position.set((i - (avatars.length - 1) / 2) * 2, 0, 0);
      a.face(0, 1, dt);
      a.bob(now + i, false);
    } else moveOnBoard(a, i, now, dt);
  });

  if (inMini && !settings.light) arena.live(now, dt);
  if (inMini && snap) {
    arena.hint = arena.update(snap.x, dt, now);
    arena.terrain?.(now);
    arena.hazards(now);
  }
  // còn bao nhiêu giây nữa thì bắt đầu: hơn 3 giây thì báo chuẩn bị, sau đó đếm 3, 2, 1
  const racing = entered && S?.phase === "mini" && snap && !snap.keys, opening = entered && S?.phase === "count";
  const wait = racing ? -snap.time : opening ? Math.max(0.01, S.left - (S.paused ? 0 : now - stateAt)) : -9;
  const sudden = racing && snap.zone != null && snap.time < snap.dur * 0.6 + 1.6;
  const cd = sudden ? "Sinh tử!" : wait > 3 ? "Chuẩn bị!" : wait > 0 ? Math.ceil(wait) : racing && wait > -0.7 ? "Chạy!" : "";
  if ($("#count").textContent !== String(cd)) {
    $("#count").textContent = cd;
    $("#count").dataset.sub = tr(sudden ? "Vào trong vòng lửa, đứng ngoài là cháy" : wait > 0 ? (racing ? `${S.mini.name}: ${S.mini.goal}` : S.msg) : "");
    if (racing && wait > 0 && S.mini.mut) $("#count").dataset.mut = tr(S.mini.mut[1]); else delete $("#count").dataset.mut;
    $("#count").classList.toggle("word", typeof cd === "string");
    if (cd) sfx(sudden ? "sudden" : cd === "Chạy!" ? "go" : cd === "Chuẩn bị!" ? "getready" : "beep");
  }
  const mine = racing && wait > 0 && !S.players[S.you]?.out && avatars[S.you]?.group; // mũi tên chỉ nhân vật của mình
  here.visible = !!mine;
  if (mine) here.position.copy(mine.position).setY(mine.position.y + 3.5 + Math.sin(now * 7) * 0.25);
  chooseMusic(now);
  clockTicks(now);
  moveShots(dt);
  moveShouts(dt);
  moveSpecks(dt);
  rollMoney(dt);
  moveBubbles(dt);
  if (board.visible) {
    moveLinks(dt);
    moveSea(now);
    moveWeather(now);
    moveCast(now, dt);
    if (isle) { const t = now - isle.at; t < SHOW ? isle.update(t, dt) : endIsle(); }
    moveToys(now, dt);
    redrawTiles(4);
    moveGates(now);
    moveGiant(now);
    for (const m of forkMarks.children) if (m.userData.y) m.position.y = m.userData.y + Math.abs(Math.sin(now * 5)) * 0.4;
  }
  if (chest) { chest.position.y = chest.userData.y + Math.sin(now * 3) * 0.12; chest.rotation.y = Math.sin(now * 1.5) * 0.35; }
  if (S?.phase === "intro" && snap?.keys) {
    banner("Đang diễn mẫu: nhìn phím sáng lên");
    const [x, z, act, dash] = snap.keys[Math.max(0, S.you)] ?? [];
    for (const [id, on] of Object.entries({ up: z < 0, down: z > 0, left: x < 0, right: x > 0, act, dash })) {
      const k = $(`#key-${id}`);
      if (!k) continue;
      if (on) k.dataset.till = now + 0.18; // bấm một nhịp quá ngắn để kịp thấy, nên giữ sáng thêm chút
      k.classList.toggle("on", now < (k.dataset.till ?? 0));
    }
  }
  const odd = S?.phase === "mini" && snap?.time > 0 && S.mini.mut?.[1];
  const flipped = S?.phase === "mini" && S.mini.mut?.[0] === "reverse" && !S.mini.fixed && !S.players[S.you]?.out && S.you >= 0, flip = $("#flip"); // bảng phím: bấm phím nào thì chạy hướng nào
  if (flip.hidden === !!flipped) {
    flip.hidden = !flipped;
    flip.replaceChildren(...(flipped ? [["up", "↓"], ["left", "→"], ["down", "↑"], ["right", "←"]].map(([id, arrow]) => el("div", {}, el("kbd", { textContent: keyName(settings.keys[id]) }), el("b", { textContent: arrow }))) : []));
  }
  if (flipped) [aim[1] < 0, aim[0] < 0, aim[1] > 0, aim[0] > 0].forEach((on, k) => flip.children[k].classList.toggle("on", on));
  if (($("#twistNow").dataset.mut || false) !== (odd || false)) { // biến tấu hiện to suốt trận
    $("#twistNow").dataset.mut = odd || "";
    $("#twistNow").hidden = !odd;
    $("#twistNow").classList.toggle("low", S.mini?.id === "redlight"); // cây đèn ở mép trên màn hình: dời bảng xuống dưới
    $("#twistNow").replaceChildren(...(odd ? [odd, el("small", { textContent: S.mini.mut[2] })] : []));
  }
  if (S?.phase === "mini" && snap) {
    banner(S.mini.id === "bell" ? [S.mini.name, arena?.hint].filter(Boolean).join(" · ") : `${S.mini.name} · ${Math.max(0, Math.ceil(snap.dur - Math.max(0, snap.time)))}s${snap.zone != null ? " · Sinh tử!" : snap.time > snap.dur * 0.6 ? " · Tăng tốc!" : ""}${typeof arena?.hint === "string" && arena.hint ? ` · ${arena.hint}` : ""}`);
    const unit = { coins: " xu", paint: " ô", hill: " điểm", crown: " điểm", redlight: "%", snowball: " điểm", goals: " mạng", balloon: " điểm", moles: " điểm", chicks: " gà", simon: " điểm", chop: " điểm", shells: " điểm", dizzy: " lần", snowroll: " cm", gifts: " quà", toilet: " mạng", lava: " mạng", lights: " mạng", tug: " sức", draw: " điểm", glass: " lần", spicy: " điểm", dance: " điểm", beat: " điểm", echo: " điểm", pairs: " điểm", ghosts: " điểm", cook: " điểm", dragon: " vàng", maze: " hoa", tarts: " bánh", volley: " mạng", plague: " điểm", archery: " điểm", derby: "%", table: " vàng", auction: "$", bell: " điểm", tower: " tầng", siege: " điểm", crest: " điểm", pilgrims: " người", thames: " lượt", blaze: " điểm", powder: " điểm", tin: " điểm", bowls: " điểm", barrow: " vàng", fence: " ô", masque: " điểm", dover: " điểm" }[S.mini.id];
    snap.b.forEach((b, i) => { const m = $(`#m${i}`); if (m) m.textContent = S.players[i]?.out ? "Phá sản" : unit ? (unit === "%" && b[4] > 99 ? "Về đích" : unit === "$" ? signed(b[4]) : b[4] + unit) : b[3] ? "Còn sống" : "Bị loại"; });
  }
  $("#burn").style.opacity = (racing && snap.b[S.you]?.[3] && snap.b[S.you][12]) || 0; // càng sắp cháy viền màn hình càng đỏ
  const bar = $("#bar i");
  if (bar && S.left != null) bar.style.transform = `scaleX(${Math.max(0, (S.left - (S.paused ? 0 : now - stateAt)) / S.total)})`;

  for (const b of booms) {
    b.t += dt * 3;
    b.m.scale.setScalar(b.r * Math.min(1, b.t * 1.5));
    b.m.material.opacity = Math.max(0, 1 - b.t);
    if (b.t >= 1) dispose(b.m);
  }
  booms.splice(0, booms.length, ...booms.filter((b) => b.t < 1));

  tray.visible = !lobby && !inMini && !(slim() && S?.phase === "order"); // màn dọc: bảng thứ tự đã có xúc xắc và nút đổ
  const small = slim(); // cầm dọc: khay nhỏ lại, đứng trên hàng túi đồ
  tray.scale.setScalar(small ? 0.28 : 0.38);
  dicer.place(3.28 * camera.aspect - (small ? 0.84 : 1.12), small ? -2.42 + ((barHeight + 84) / innerHeight) * 6.56 : -2.28, -9, shaking && canThrow(), now);
  if (S?.phase === "order" && now - diceStart > ROLL + 0.8 && S.first[S.you] === null) thrower = S.you; // xem người khác đổ xong thì khay lại chờ mình
  if (tray.visible && S?.dice) {
    const p = S.players[thrower], rolling = now - diceStart < ROLL, mine = canThrow() && thrower === S.you;
    dicer.theme(!!S.castle);
    dicer.owner(p?.dice ?? 0, COLORS[thrower] ?? "#fff", now);
    dicer.update(now, diceStart, S.dice, shaking && mine, mine);
    showRoll(p, rolling, mine);
  } else $("#rolled").hidden = true;

  const far = Math.max(1, 1.5 / camera.aspect); // màn hình hẹp thì lùi xa hơn
  if (inMini) {
    const q = ((S.mini?.half ?? 11) / 9.3) * far; // sân to thì lùi xa hơn
    const intro = S.phase === "intro", side = intro && !slim() ? 4.5 * q : intro ? 0 : -1.8, down = intro && slim() ? 7 * q : 0; // chừa chỗ cho bảng giới thiệu
    const me = S.phase === "mini" && snap?.b[S.you]?.[3] ? avatars[S.you]?.group.position : null, px = me ? me.x * 0.3 : 0, pz = me ? me.z * 0.22 : 0; // máy quay nghiêng theo mình để cảnh gần xa trôi lệch nhau
    wantPos.set(side + px * 1.5, 18.5 * q, 21 * q + down + pz); // đủ thấp để thấy thành sân và độ cao
    wantLook.set(side + px * 0.6, -0.3, 1.8 + down + pz * 0.8);
  }
  else if (!entered) { // dời tâm nhìn để nhân vật nằm giữa khoảng trống mà hai bảng chừa lại
    const side = !slim(), gated = !$("#gate").hidden, box = $("#looks").getBoundingClientRect(), list = $("#roster").getBoundingClientRect();
    const top = side ? 0 : $("#menu").getBoundingClientRect().bottom, bottom = gated ? innerHeight : side ? box.top : list.top;
    frameStage([side ? list.right : 0, top, innerWidth, bottom], 0, 1.05, 0, 4.3); // vừa đủ lọt cả con vật lẫn bục
  }
  else if (lobby) { // chừa chỗ cho bảng bên dưới, hoặc bên phải khi kết thúc ván
    const box = $("#action").getBoundingClientRect(), n = S?.players.length ?? 1, right = ended && !slim() ? box.left : innerWidth;
    frameStage([0, !slim() ? 0 : $("#menu").getBoundingClientRect().bottom, right, right < innerWidth ? innerHeight : box.top || innerHeight], ended && n > 3 ? 0.95 : 0, ended ? 1.9 : 1.35, ended ? (n > 3 ? 10.4 : 8) : n * 2 + 1, ended ? 5 : 4.3);
  }
  else {
    const p = avatars[S.turn]?.group.position ?? wantLook.set(0, 0, 0);
    const twisting = S.phase === "show" && S.icon === "twist", wide = Math.min(far, 1.5), free = eye === "free", all = !free && (WHOLE.includes(S.phase) || twisting || eye === "all");
    const isle = free ? null : twisting ? S.twist[5] : eye === "isle" && !all ? tiles[S.players[S.turn].pos].tier : null;
    const aim = (x, y, z, q) => { autoZoom = q; aimed.set(x, y, z); };
    if (isle != null) { // nhìn gọn vào một đảo
      const { cx, cz, w, d } = isleArea(isle);
      aim(cx + (twisting ? w * 0.15 : 0), isle * RISE, cz + 0.8, Math.max(w / 7.4, d / 5.6, 1.6) * 0.95); // lệch chút vì thẻ nằm bên phải
    } else if (all) aim(-0.5, 0, 0.8, wideZoom * (heroic() ? 0.9 : 1)); // bàn vuông của Trung Cổ còn dư chỗ nên đứng gần hơn
    else if (eye === "auto") {
      // trong lượt thì giữ nguyên khung, không sà lại sát từng ô; chỉ dời khi người đi sắp ra khỏi khung hoặc bị thẻ che
      const goal = S.phase === "fork" ? S.offer.ways.flatMap((w) => [w.to, w.end]).filter((i) => i >= 0) : S.phase === "roll" ? reachable() : [];
      const deep = 14.6 * wide, broad = 12 * camera.aspect * wide, card = cardKey && !slim(); // ở mức lùi 1 màn hình thấy chừng này đơn vị bề dọc, bề ngang
      let x = aimed.x, z = aimed.z, q = Math.min(1.8, Math.max(1.2, autoZoom));
      if (goal.length) { // lùi vừa đủ thấy mọi ô có thể tới
        const on = [[p.x, p.y, p.z], ...goal.map((i) => spots[i])], [x0, x1, z0, z1] = [[0, 0], [0, 1], [2, 0], [2, 1]].map(([k, top]) => Math[top ? "max" : "min"](...on.map((s) => s[k])));
        q = Math.min(1.8, Math.max(1.2, (x1 - x0 + 3) / broad, (z1 - z0 + 4) / (deep * 0.72)));
        x = (x0 + x1) / 2; z = (z0 + z1) / 2 + deep * q * 0.04; // đáy màn hình có nút bấm nên dồn bàn lên một chút
      }
      const w = broad * q, d = deep * q;
      aim(THREE.MathUtils.clamp(x, p.x + w * (card ? 0.08 : -0.36), p.x + w * 0.36), p.y, THREE.MathUtils.clamp(z, p.z - d * 0.22, p.z + d * 0.3), q);
    }
    const z = free ? zoom : autoZoom;
    wantLook.copy(aimed);
    if (free) wantLook.add(moved);
    wantPos.set(wantLook.x, wantLook.y + 13.5 * z * wide, wantLook.z + 9.5 * z * wide);
    if (twisting && S.twist[0] === "quake") { const d = Math.max(0, 2.5 - (now - stateAt)) * 2; wantPos.x += Math.sin(now * 47) * d; wantPos.z += Math.cos(now * 41) * d; } // rung màn hình
  }
  const k = 1 - Math.exp(-4 * dt);
  camera.position.copy(camPos.lerp(wantPos, k));
  camera.lookAt(camLook.lerp(wantLook, k));
  if (air.move(now, dt, camLook, wantPos.distanceTo(wantLook), renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360)), board.visible && fancy())) sfx("thunder"); // màn hẹp thì máy quay lùi xa, sương phải lùi theo
  audio.wet = board.visible && fancy() ? { rain: 0.7, storm: 1 }[air.weather()] ?? 0 : 0;
  // nắng đi theo chỗ đang nhìn vì bàn cờ rộng hơn vùng đổ bóng
  sun.target.position.copy(board.visible ? camLook : sun.target.position.set(0, 0, 0)).round();
  sun.position.copy(sun.target.position).add(board.visible || stage.visible ? SUN : LOW_SUN);
  const reach = board.visible ? 30 : 23, cam = sun.shadow.camera;
  if (cam.right !== reach) { Object.assign(cam, { left: -reach, right: reach, top: reach, bottom: -reach }); cam.updateProjectionMatrix(); }
  renderer.shadowMap.needsUpdate = !board.visible || frames % 2 === 0; // bàn cờ nhiều đồ: hai khung hình vẽ bóng một lần
  if (film) film.draw(board.visible ? air.night : 0.5, inMini ? 0 : board.visible ? 0.45 : 1); else renderer.render(scene, camera);
}
// chờ font để chữ trên ô đất đúng kiểu, tối đa 3 giây
await Promise.all([loadAnimals(), loadKit()]).catch((e) => { banner("Không tải được hình trong game, hãy tải lại trang"); throw e; });
plantStage();
await setTongue();
$("#chars").append(...ANIMALS.map(([, n], i) => el("button", { type: "button", onclick: () => { myChar = i; myBoo = null; pick(true); } }, facePic(i), n)));
await Promise.race([Promise.all([700, 800].map((w) => document.fonts.load(`${w} 42px 'Baloo 2'`, "Aấ$"))).catch(() => {}), new Promise((ok) => setTimeout(ok, 3000))]);
connect();
frame();
loadCast().then(() => { castReady = true; if (S) { dress(S); renderHud(); if (!entered) { renderRoom(); pick(); } } }, () => {}); // tải hỏng thì bàn Trung Cổ vẫn chơi được với con vật
