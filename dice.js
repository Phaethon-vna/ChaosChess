// Xúc xắc và khay đổ. Mỗi người chơi chọn một bộ; tới lượt ai thì khay hiện bộ của người đó.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const PI = Math.PI, SIDE = 1.1;
export const ROLL = 0.9; // giây từ lúc ném tới lúc dừng; nhân vật chờ chừng này rồi mới đi
/** [tên, màu thân, màu nút, màu nút của mặt 1, thêm cho vật liệu, vân]. Thêm bộ mới thì tăng DICE trong server.py. */
export const DICE = [
  ["Ngà voi", "#fff6e4", "#4a3a31", "#d8433b", { roughness: 0.45 }],
  ["Cẩm thạch", "#d9d6d0", "#a8701a", "#a8701a", {}, "marble"], // mô hình của eddex, xem kit/License-dice.txt
  ["Hồng ngọc", "#c01733", "#ffe6a6", "#ffe6a6", { roughness: 0.18, emissive: "#5a0010", emissiveIntensity: 0.5 }, "gem"],
  ["Lục bảo", "#0e8a58", "#fff0b8", "#fff0b8", { roughness: 0.18, emissive: "#00331c", emissiveIntensity: 0.5 }, "gem"],
  ["Đêm sao", "#1b2050", "#9fe0ff", "#ffe27a", { roughness: 0.3, emissive: "#101a5a", emissiveIntensity: 0.6 }, "stars"],
  ["Vàng ròng", "#f0b52e", "#5c3600", "#a31515", { roughness: 0.28, metalness: 0.35, emissive: "#5a3300", emissiveIntensity: 0.45 }, "gem"],
  ["Gỗ sồi", "#a9713f", "#3a2010", "#3a2010", { roughness: 0.8 }, "wood"],
  ["Kẹo dâu", "#ff9ec4", "#ffffff", "#ffffff", { roughness: 0.35, emissive: "#ff5a96", emissiveIntensity: 0.12 }, "swirl"],
];
const PIPS = { 1: [[64, 64]], 2: [[34, 34], [94, 94]], 3: [[32, 32], [64, 64], [96, 96]], 4: [[36, 36], [36, 92], [92, 36], [92, 92]], 5: [[34, 34], [34, 94], [64, 64], [94, 34], [94, 94]], 6: [[36, 30], [36, 64], [36, 98], [92, 30], [92, 64], [92, 98]] };
// xoay thế nào thì mặt số đó ngửa lên; con cẩm thạch đánh số khác và chữ số phải xoay thêm cho đứng
const UP = { 1: [0, 0, PI / 2], 2: [0, 0, 0], 3: [-PI / 2, 0, 0], 4: [PI / 2, 0, 0], 5: [PI, 0, 0], 6: [0, 0, -PI / 2] };
const STONE = { 1: [2, 3], 2: [1, 2], 3: [4, 0], 4: [3, 1], 5: [6, 1], 6: [5, 1] };

function paint(c, style, n) {
  const [, body, pip, one, , grain] = DICE[style];
  c.fillStyle = body; c.fillRect(0, 0, 128, 128);
  if (grain === "wood") for (let i = 0; i < 9; i++) { c.strokeStyle = i % 2 ? "#8a562b66" : "#c98f5a66"; c.lineWidth = 3; c.beginPath(); c.moveTo(0, i * 15 + n * 2); c.bezierCurveTo(40, i * 15 + 9, 80, i * 15 - 9, 128, i * 15 + 5); c.stroke(); }
  if (grain === "gem") { c.fillStyle = "#ffffff26"; c.beginPath(); c.moveTo(0, 0); c.lineTo(128, 0); c.lineTo(0, 128); c.fill(); c.fillStyle = "#00000022"; c.beginPath(); c.moveTo(128, 128); c.lineTo(128, 40); c.lineTo(40, 128); c.fill(); }
  if (grain === "stars") for (let i = 0; i < 34; i++) { c.fillStyle = i % 5 ? "#ffffffb0" : "#c9a8ff"; c.beginPath(); c.arc((i * 47 + n * 31) % 128, (i * 83 + n * 17) % 128, i % 7 ? 0.9 : 1.8, 0, 7); c.fill(); }
  if (grain === "swirl") { c.strokeStyle = "#ffd0e2"; c.lineWidth = 13; for (let i = -1; i < 5; i++) { c.beginPath(); c.moveTo(i * 38, 0); c.lineTo(i * 38 + 60, 128); c.stroke(); } }
  if (grain === "marble") { // chỉ dùng cho hình nhỏ trên nút
    c.strokeStyle = "#8f8b8655"; c.lineWidth = 4;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(0, i * 40); c.bezierCurveTo(50, i * 40 + 40, 70, i * 40 - 40, 128, i * 40 + 20); c.stroke(); }
    c.fillStyle = pip; c.font = "bold 104px Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(n, 64, 72);
    return;
  }
  for (const [x, y] of PIPS[n]) { // nút lõm: viền trên tối, viền dưới sáng
    const r = n === 1 ? 19 : 12.5;
    c.fillStyle = "#ffffff70"; c.beginPath(); c.arc(x, y + 2.5, r + 1, 0, 7); c.fill();
    c.fillStyle = "#00000050"; c.beginPath(); c.arc(x, y - 1.5, r + 1, 0, 7); c.fill();
    c.fillStyle = n === 1 ? one : pip; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  }
}
const canvas = (style, n) => {
  const c = Object.assign(document.createElement("canvas"), { width: 128, height: 128 });
  paint(c.getContext("2d"), style, n);
  return c;
};
const urls = {};
/** Ảnh phẳng một mặt xúc xắc, để đặt trong nút và bảng. */
export const faceUrl = (style, n) => (urls[`${style}${n}`] ??= canvas(style, n).toDataURL());

let stone = null;
export async function loadDice() {
  stone = (await new GLTFLoader().loadAsync("kit/dice-marble.glb")).scene.getObjectByProperty("isMesh", true);
  stone.geometry.userData.shared = true;
}
export function buildDie(style) {
  const [, , , , extra, grain] = DICE[style];
  if (grain === "marble") {
    const die = new THREE.Mesh(stone.geometry, stone.material.clone());
    die.scale.setScalar(SIDE / 2); // mẫu gốc dài 2 mỗi cạnh
    return die;
  }
  const faces = [1, 6, 2, 5, 3, 4].map((n) => {
    const map = new THREE.CanvasTexture(canvas(style, n));
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.5, ...extra });
  });
  return new THREE.Mesh(new RoundedBoxGeometry(SIDE, SIDE, SIDE, 4, 0.17), faces);
}
const _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _e = new THREE.Euler(), Y = new THREE.Vector3(0, 1, 0);
/** Tư thế để mặt n ngửa lên, xoay thêm yaw quanh trục đứng. */
export function setFace(die, style, n, yaw = 0) {
  const [slot, turn] = DICE[style][5] === "marble" ? STONE[n] : [n, 0];
  die.quaternion.setFromAxisAngle(Y, turn * PI / 2 + yaw).multiply(_t.setFromEuler(_e.set(...UP[slot])));
}

/** Khay gỗ lót nỉ, vành mang màu người tới lượt. */
export class Tray {
  constructor(parent) {
    this.group = new THREE.Group();
    parent.add(this.group);
    this.group.scale.setScalar(0.38);
    const add = (geo, extra) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.7, ...extra })); this.group.add(m); return m; };
    const rim = [[0, -0.2], [2.2, -0.2], [2.42, -0.05], [2.44, 0.22], [2.3, 0.4], [2.08, 0.36], [1.98, 0.02], [1.96, -0.05]].map(([x, y]) => new THREE.Vector2(x, y));
    this.wood = add(new THREE.LatheGeometry(rim, 56), { side: THREE.DoubleSide });
    this.felt = add(new THREE.CircleGeometry(2, 48).rotateX(-PI / 2), { roughness: 1 });
    this.felt.position.y = -0.045;
    this.ring = add(new THREE.TorusGeometry(2.24, 0.065, 8, 64).rotateX(PI / 2), { roughness: 0.35, emissiveIntensity: 0.35 });
    this.ring.position.y = 0.4;
    const studs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshStandardMaterial({ color: "#f2c14e", roughness: 0.3, metalness: 0.3 }), 12), m = new THREE.Matrix4();
    for (let k = 0; k < 12; k++) studs.setMatrixAt(k, m.setPosition(Math.cos(k * PI / 6) * 2.45, 0.08, Math.sin(k * PI / 6) * 2.45));
    this.group.add(studs);
    this.dice = [];
    this.style = -1;
  }
  /** Đặt khay trong khung nhìn; nghiêng theo tia nhìn để nằm sát góc màn hình vẫn tròn, không bị kéo xéo. */
  place(x, y, z, shaking, now) {
    this.group.position.set(x, y, z);
    this.group.quaternion.setFromUnitVectors(FRONT, _v.set(x, y, z).normalize()).multiply(_q.setFromEuler(_e.set(0.85, 0, shaking ? Math.sin(now * 30) * 0.03 : 0)));
  }
  /** Đổi theo bàn đang chơi: Trung Cổ gỗ sẫm nỉ đỏ rượu, Ba đảo gỗ sáng nỉ xanh. */
  theme(castle) {
    if (this.castle === castle) return;
    this.castle = castle;
    this.wood.material.color.set(castle ? "#6b4327" : "#d79a5c");
    const c = Object.assign(document.createElement("canvas"), { width: 256, height: 256 }), g = c.getContext("2d");
    const glow = g.createRadialGradient(128, 128, 20, 128, 128, 128);
    glow.addColorStop(0, castle ? "#8f2f3d" : "#36a08a"); glow.addColorStop(1, castle ? "#4a1520" : "#1c6b60");
    g.fillStyle = glow; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = castle ? "#e0b25a70" : "#ffffff50"; g.lineWidth = 3;
    g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke();
    g.beginPath(); for (let k = 0; k <= 16; k++) { const a = k * PI / 8, r = k % 2 ? 44 : 100; g[k ? "lineTo" : "moveTo"](128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.stroke(); // hoa gió
    this.felt.material.map?.dispose();
    this.felt.material.map = new THREE.CanvasTexture(c);
    this.felt.material.map.colorSpace = THREE.SRGBColorSpace;
    this.felt.material.needsUpdate = true;
  }
  /** Bộ xúc xắc và màu của người đang đổ. */
  owner(style, color, now) {
    this.ring.material.color.set(color);
    this.ring.material.emissive.set(color);
    if (style === this.style) return;
    this.style = style;
    this.born = now; // bộ mới nảy lên thay bộ cũ
    for (const d of this.dice) { d.removeFromParent(); if (!d.geometry.userData.shared) d.geometry.dispose(); for (const m of [d.material].flat()) { if (!d.geometry.userData.shared) m.map.dispose(); m.dispose(); } }
    this.dice = [0, 1].map(() => { const d = buildDie(style); this.group.add(d); return d; });
  }
  /** start: lúc ném; values: hai mặt; shaking: đang giữ để lắc; invite: nhún mời bấm. */
  update(now, start, values, shaking, invite) {
    const t = (now - start) / ROLL, pair = values[0] === values[1], after = now - start - ROLL;
    const pop = Math.min(1, (now - (this.born ?? -9)) / 0.25);
    this.dice.forEach((d, k) => {
      const side = k * 2 - 1, luck = Math.sin(start * 91 + k * 37), rest = 0.82 * side, z = luck * 0.22;
      const unit = d.geometry.userData.shared ? SIDE / 2 : 1;
      d.scale.setScalar(unit * (0.6 + 0.4 * pop));
      if (shaking) {
        d.rotation.set(now * 19 + k * 2, now * 23, now * 16);
        d.position.set(rest * 0.8 + Math.sin(now * 31 + k) * 0.12, 1.5 + Math.sin(now * 35 + k * 2) * 0.25, Math.cos(now * 27 + k) * 0.12);
        return;
      }
      setFace(d, this.style, values[k], luck * 0.3);
      if (t < 1) { // bay từ mép khay vào, nảy thấp dần rồi nằm đúng mặt số
        const slow = (1 - t) ** 2, hop = Math.abs(Math.cos(t * PI * 2.5)) * (1 - t) ** 1.4;
        d.position.set(rest + slow * 1.5, SIDE / 2 - 0.045 + hop * 2.7, z + slow * (1.2 + k * 0.6));
        d.quaternion.premultiply(_q.setFromAxisAngle(_v.set(0.5 + k * 0.3, 0.25 * side, -1).normalize(), slow * (15 + k * 4)));
      } else d.position.set(rest, SIDE / 2 - 0.045 + (invite ? Math.abs(Math.sin(now * 4 + k * 0.5)) * 0.28 : pair && after < 1 ? Math.abs(Math.sin(after * PI * 2)) * 0.4 * (1 - after) : 0), z);
    });
    const flash = after > 0 && after < 0.6 ? 1 - after / 0.6 : 0;
    this.ring.scale.setScalar(1 + flash * 0.07);
    this.ring.material.emissiveIntensity = 0.35 + flash + (invite || shaking ? 0.4 + Math.sin(now * 5) * 0.35 : 0);
  }
}
const _v = new THREE.Vector3(), FRONT = new THREE.Vector3(0, 0, -1);
