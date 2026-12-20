/* Đồ vật 3D nhỏ đứng trên ô, trong thẻ và trong túi đồ. Mỗi món gộp thành một khối có màu theo đỉnh để vẽ một lần. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const INK = "#4a3a31", CREAM = "#fff6e6", WHITE = "#ffffff", GOLD = "#ffc83d", RED = "#f0605a", BLUE = "#5a9df0", WOOD = "#b27c50", GREEN = "#6fc47c", PURPLE = "#8f6fe0", STEEL = "#a9b4c4", GLASS = "#bfe6f7";
const PI = Math.PI;
let g; // nhóm đang dựng

const put = (geo, color, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = [], [sx = 1, sy = sx, sz = sx] = []) => {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  g.add(m);
  return m;
};
/** Khối đùn từ hình phẳng, bo mép, tâm ở gốc. */
const slab = (shape, depth, puff) => new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * puff, bevelSize: puff, bevelThickness: puff, bevelOffset: -puff, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, puff - depth / 2);
const R = (w, h, d, color, at, rot) => { // hộp bo góc
  const r = Math.min(w, h, d) * 0.3, s = new THREE.Shape(), [a, b] = [w / 2, h / 2], q = Math.min(a, b) * 0.35;
  s.moveTo(-a + q, -b); s.lineTo(a - q, -b); s.quadraticCurveTo(a, -b, a, -b + q); s.lineTo(a, b - q); s.quadraticCurveTo(a, b, a - q, b);
  s.lineTo(-a + q, b); s.quadraticCurveTo(-a, b, -a, b - q); s.lineTo(-a, -b + q); s.quadraticCurveTo(-a, -b, -a + q, -b);
  return put(slab(s, d, Math.min(r, 0.06)), color, at, rot);
};
const S = (r, color, at, scale, rot) => put(new THREE.SphereGeometry(r, 14, 10), color, at, rot, scale);
const C = (top, bottom, h, color, at, rot, n = 18) => put(new THREE.CylinderGeometry(top, bottom, h, n), color, at, rot);
const T = (r, t, color, at, rot, arc = 2 * PI) => put(new THREE.TorusGeometry(r, t, 7, 20, arc), color, at, rot);
const P = (r, len, color, at, rot) => put(new THREE.CapsuleGeometry(r, len, 4, 10), color, at, rot);
const star = (r, color, at, rot, depth = 0.1) => {
  const s = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = (k * PI) / 5 + PI / 2, q = k % 2 ? r * 0.5 : r; s[k ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q); }
  return put(slab(s, depth, 0.02), color, at, rot);
};
const roof = (w, h, d, color, at, rot) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); return put(slab(s, d, 0.02), color, at, rot); };
const coin = (at, rot = [PI / 2, 0, 0], r = 0.2) => { C(r, r, 0.08, GOLD, at, rot, 22); C(r * 0.72, r * 0.72, 0.1, "#ffe08a", at, rot, 22); };
const house = (x, z, s, wall, top) => { R(0.42 * s, 0.36 * s, 0.4 * s, wall, [x, 0.18 * s, z]); roof(0.56 * s, 0.28 * s, 0.5 * s, top, [x, 0.35 * s, z]); R(0.12 * s, 0.2 * s, 0.04, WOOD, [x, 0.1 * s, z + 0.2 * s]); };
const windows = (x, z, w, y0, y1, color = "#ffe9a8") => { for (let y = y0; y < y1; y += 0.14) for (const k of [-1, 1]) R(w * 0.26, 0.07, 0.03, color, [x + k * w * 0.22, y, z]); };
const tree = (x, z, s) => { C(0.04 * s, 0.06 * s, 0.25 * s, WOOD, [x, 0.12 * s, z]); S(0.18 * s, GREEN, [x, 0.36 * s, z]); };

const THINGS = {
  // ---- ô trên bàn
  go() {
    for (const x of [-0.5, 0.5]) { C(0.06, 0.08, 1, CREAM, [x, 0.5, 0]); S(0.1, RED, [x, 1.05, 0]); }
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) R(0.125, 0.15, 0.08, (i + j) % 2 ? INK : WHITE, [(i - 3.5) * 0.125, 0.72 + j * 0.15, 0]);
    R(1.1, 0.06, 0.3, GREEN, [0, 0.03, 0]);
  },
  chance() {
    R(0.8, 0.8, 0.8, "#ffb938", [0, 0.45, 0], [0, 0.35, 0]);
    const [c, s] = [Math.cos(0.35), Math.sin(0.35)], on = (x, y) => [s * 0.42 + x * c, y, c * 0.42 - x * s];
    put(new THREE.TorusGeometry(0.13, 0.05, 8, 18, PI * 1.35), WHITE, on(0, 0.57), [0, 0.35, -PI * 0.4]);
    P(0.05, 0.08, WHITE, on(0.01, 0.4)); S(0.06, WHITE, on(0, 0.24));
    for (const x of [-0.28, 0.28]) for (const y of [0.17, 0.73]) S(0.04, "#e08a1e", on(x, y));
  },
  tax() {
    R(0.7, 0.9, 0.08, CREAM, [0.05, 0.5, -0.1], [-0.12, 0, 0]);
    R(0.3, 0.12, 0.1, WOOD, [0.05, 0.95, -0.14], [-0.12, 0, 0]);
    for (const [y, w] of [[0.76, 0.46], [0.63, 0.46], [0.5, 0.3]]) R(w, 0.05, 0.03, "#c9b7a4", [(w - 0.46) / 2 + 0.05, y, -0.09], [-0.12, 0, 0]);
    C(0.13, 0.13, 0.04, RED, [0.2, 0.36, -0.03], [PI / 2 - 0.12, 0, 0]);
    for (let k = 0; k < 4; k++) coin([-0.3, 0.04 + k * 0.085, 0.22], [0, 0, 0], 0.18);
    coin([0.1, 0.04, 0.3], [0, 0, 0], 0.16);
  },
  jail() {
    C(0.5, 0.54, 0.12, STEEL, [0, 0.06, 0]); C(0.5, 0.5, 0.1, STEEL, [0, 0.9, 0]);
    put(new THREE.SphereGeometry(0.48, 18, 8, 0, 2 * PI, 0, PI / 2), "#8c97a8", [0, 0.93, 0], [], [1, 0.5, 1]);
    T(0.09, 0.03, GOLD, [0, 1.24, 0]);
    for (let k = 0; k < 10; k++) C(0.03, 0.03, 0.8, "#7c8798", [Math.cos((k * PI) / 5) * 0.43, 0.5, Math.sin((k * PI) / 5) * 0.43]);
    T(0.09, 0.03, "#8c97a8", [0, 0.53, 0.5], [], PI); R(0.26, 0.22, 0.12, GOLD, [0, 0.43, 0.5]); S(0.035, INK, [0, 0.44, 0.57]);
  },
  arena() {
    C(0.48, 0.48, 0.1, RED, [0, 0.55, -0.08], [PI / 2, 0, 0], 28); C(0.36, 0.36, 0.12, CREAM, [0, 0.55, -0.08], [PI / 2, 0, 0], 28); star(0.2, GOLD, [0, 0.55, 0.0]);
    for (const s of [-1, 1]) {
      const at = (d) => [s * d * 0.64, 0.55 + d * 0.77, 0.1 + s * 0.05], tilt = [0, 0, -s * 0.69];
      R(0.11, 0.8, 0.05, "#dfe7f2", at(0.22), tilt); C(0.001, 0.075, 0.12, "#dfe7f2", at(0.68), tilt, 4);
      R(0.34, 0.08, 0.1, GOLD, at(-0.2), tilt); P(0.045, 0.16, WOOD, at(-0.34), tilt); S(0.07, GOLD, at(-0.5));
    }
  },
  gojail() {
    const y = 0.14;
    R(0.62, 0.26, 1.15, BLUE, [0, y + 0.14, 0]); R(0.64, 0.2, 0.42, WHITE, [0, y + 0.14, 0.02]);
    R(0.52, 0.26, 0.56, WHITE, [0, y + 0.38, -0.05]); R(0.46, 0.17, 0.6, "#3d5a80", [0, y + 0.38, -0.05]); R(0.55, 0.15, 0.4, "#3d5a80", [0, y + 0.38, -0.05]);
    R(0.4, 0.06, 0.1, INK, [0, y + 0.54, -0.05]); P(0.055, 0.06, RED, [-0.12, y + 0.6, -0.05], [0, 0, PI / 2]); P(0.055, 0.06, "#4f8dff", [0.12, y + 0.6, -0.05], [0, 0, PI / 2]);
    for (const x of [-0.3, 0.3]) for (const z of [-0.36, 0.36]) { C(0.15, 0.15, 0.12, INK, [x, 0.15, z], [0, 0, PI / 2]); C(0.07, 0.07, 0.14, STEEL, [x, 0.15, z], [0, 0, PI / 2]); }
    for (const x of [-0.2, 0.2]) { S(0.06, "#fff2a8", [x, y + 0.16, 0.57]); S(0.05, RED, [x, y + 0.18, -0.57]); }
    R(0.5, 0.07, 0.06, STEEL, [0, y + 0.03, 0.58]); star(0.08, GOLD, [0, y + 0.29, 0.4], [-PI / 2, 0, 0], 0.05);
    g.rotation.y = 0.7;
  },
  ladder() {
    P(0.03, 1.1, INK, [0, 1.1, 0], [0, 0, PI / 2 - 0.2]); C(0.03, 0.03, 0.25, INK, [0, 0.98, 0]); S(0.07, STEEL, [0, 1.1, 0]);
    R(0.8, 0.62, 0.6, "#ff9d7a", [0, 0.5, 0]); R(0.84, 0.1, 0.64, CREAM, [0, 0.84, 0]); R(0.84, 0.08, 0.64, "#e8744f", [0, 0.2, 0]);
    for (const x of [-0.2, 0.2]) R(0.28, 0.28, 0.04, GLASS, [x, 0.58, 0.3]); R(0.04, 0.28, 0.4, GLASS, [0.4, 0.58, 0]);
  },
  slide() {
    for (const z of [-0.17, 0.17]) { P(0.04, 0.95, CREAM, [-0.42, 0.5, z]); P(0.05, 0.95, "#ff8fa6", [0.06, 0.5, z * 1.15], [0, 0, 0.95]); }
    for (const y of [0.2, 0.4, 0.6]) P(0.03, 0.3, GOLD, [-0.42, y, 0], [PI / 2, 0, 0]);
    R(0.28, 0.06, 0.42, "#ffc95e", [-0.36, 0.83, 0]); R(1.1, 0.05, 0.34, "#ffc3d0", [0.06, 0.46, 0], [0, 0, -0.62]); R(0.32, 0.05, 0.34, "#ffc3d0", [0.56, 0.12, 0]);
  },
  life() {
    for (const s of [-1, 1]) P(0.04, 0.75, CREAM, [s * 0.2, 0.36, 0], [0, 0, s * 0.5]);
    T(0.5, 0.045, "#ff8fb0", [0, 0.72, 0]); T(0.3, 0.025, "#ffc3d6", [0, 0.72, 0]); S(0.09, GOLD, [0, 0.72, 0.04]);
    ["#ffc95e", "#7ec8ee", "#ff9d7a", "#93d49b", "#b9a5f5", "#ff8fb0"].forEach((c, k) => {
      const a = (k * PI) / 3 + 0.3, x = Math.cos(a) * 0.5, y = 0.72 + Math.sin(a) * 0.5;
      P(0.02, 0.45, CREAM, [x / 2, (y + 0.72) / 2, 0], [0, 0, a - PI / 2]); R(0.2, 0.15, 0.2, c, [x, y - 0.1, 0.02]); C(0.02, 0.14, 0.08, CREAM, [x, y + 0.01, 0.02], [], 12);
    });
  },
  gift() {
    R(0.8, 0.55, 0.8, "#ff8fa6", [0, 0.28, 0]); R(0.9, 0.2, 0.9, "#f46f8d", [0, 0.6, 0]);
    R(0.18, 0.6, 0.84, "#fff0b8", [0, 0.29, 0]); R(0.84, 0.6, 0.18, "#fff0b8", [0, 0.29, 0]); R(0.2, 0.22, 0.94, "#fff0b8", [0, 0.61, 0]); R(0.94, 0.22, 0.2, "#fff0b8", [0, 0.61, 0]);
    for (const s of [-1, 1]) T(0.13, 0.055, GOLD, [s * 0.15, 0.83, 0], [0, 0, s * 0.5], 2 * PI).scale.set(1.2, 0.8, 1); S(0.08, "#f2ab1e", [0, 0.78, 0]);
    g.rotation.y = 0.45;
  },
  hole() {
    ["#5a3fb0", "#7c5ad6", "#a684f0", "#cdb4ff"].forEach((c, k) => T(0.2 + k * 0.11, 0.06, c, [0, 0.52 + (k % 2) * 0.02, -k * 0.015], [0, 0, k], 2 * PI - 0.9));
    S(0.19, "#241640", [0, 0.52, 0], [1, 1, 0.5]);
    for (const [x, y, r] of [[0.5, 1, 0.09], [-0.52, 0.86, 0.07], [-0.45, 0.16, 0.06], [0.56, 0.3, 0.06]]) star(r, "#ffe27a", [x, y, 0.1], [], 0.05);
  },
  bag() { money(); C(0.14, 0.14, 0.06, GOLD, [0, 0.42, 0.42], [PI / 2 - 0.1, 0, 0]); C(0.09, 0.09, 0.08, "#ffe08a", [0, 0.42, 0.42], [PI / 2 - 0.1, 0, 0]); },
  thief() { money(); R(0.76, 0.2, 0.2, INK, [0, 0.52, 0.31]); for (const s of [-1, 1]) { S(0.085, WHITE, [s * 0.16, 0.52, 0.4], [1, 0.8, 0.5]); S(0.04, INK, [s * 0.14, 0.52, 0.44]); } },
  swap() {
    for (const [c, a] of [["#ff9d7a", 0], ["#6dbcf0", PI]]) {
      T(0.36, 0.085, c, [0, 0.5, 0], [0, 0, a + 0.35], PI * 0.72);
      const b = a + 0.35 + PI * 0.72; C(0.001, 0.2, 0.3, c, [Math.cos(b) * 0.36 - Math.sin(b) * 0.1, 0.5 + Math.sin(b) * 0.36 + Math.cos(b) * 0.1, 0], [0, 0, b], 16);
    }
  },
  freeze() {
    S(0.36, WHITE, [0, 0.32, 0]); S(0.26, WHITE, [0, 0.8, 0]); T(0.22, 0.06, BLUE, [0, 0.62, 0], [PI / 2, 0, 0]); P(0.05, 0.14, BLUE, [0.14, 0.5, 0.3], [0, 0, 0.3]);
    C(0.001, 0.05, 0.22, "#ff9a3c", [0, 0.8, 0.34], [PI / 2, 0, 0], 10); for (const s of [-1, 1]) { S(0.035, INK, [s * 0.09, 0.88, 0.22]); P(0.025, 0.3, WOOD, [s * 0.42, 0.5, 0], [0, 0, -s * 0.9]); }
    for (const y of [0.22, 0.36]) S(0.035, INK, [0, y, 0.35]); C(0.2, 0.2, 0.04, INK, [0, 1.0, 0]); C(0.14, 0.15, 0.2, INK, [0, 1.1, 0]); C(0.155, 0.155, 0.05, RED, [0, 1.04, 0]);
  },
  meteor() {
    C(0.02, 0.34, 0.95, "#ffd35a", [0.28, 0.75, -0.02], [0, 0, -0.75]); C(0.02, 0.26, 0.8, "#ff8a3c", [0.2, 0.68, 0.1], [0, 0, -0.75]); C(0.01, 0.15, 0.5, "#ffd35a", [0.42, 0.5, 0.05], [0, 0, -1]); C(0.01, 0.15, 0.5, "#ff8a3c", [0.02, 0.85, 0.05], [0, 0, -0.45]);
    put(new THREE.DodecahedronGeometry(0.36), "#96705a", [-0.12, 0.38, 0.08]); for (const [x, y, z, r] of [[-0.2, 0.5, 0.38, 0.09], [0.02, 0.32, 0.4, 0.07], [-0.32, 0.26, 0.32, 0.06]]) S(r, "#6f5040", [x, y, z], [1, 1, 0.5]);
  },
  back() { for (const x of [-0.26, 0.2]) { const s = new THREE.Shape(); s.moveTo(-0.28, 0); s.lineTo(0.2, 0.36); s.lineTo(0.2, -0.36); put(slab(s, 0.24, 0.06), x < 0 ? "#5aa9ee" : "#8cc8f7", [x, 0.5, 0]); } R(1, 0.1, 0.4, CREAM, [0, 0.05, 0]); },
  landswap() { house(-0.32, -0.08, 1.15, CREAM, "#ff8f7a"); house(0.32, 0.12, 1.15, CREAM, "#6dbcf0"); T(0.3, 0.05, GOLD, [0, 0.72, 0], [0, 0, 0.5], PI * 0.68); C(0.001, 0.12, 0.2, GOLD, [-0.27, 0.86, 0], [0, 0, 2.6], 12); },
  rich() { for (const [x, y, z] of [[-0.27, 0.12, 0], [0.27, 0.12, 0], [0, 0.35, 0]]) { const m = put(new THREE.CylinderGeometry(0.24, 0.34, 0.22, 4), GOLD, [x, y, z], [0, PI / 4, 0]); g.remove(m); const b = new THREE.Group(); m.position.set(0, 0, 0); b.add(m); b.position.set(x, y, z); b.scale.set(1, 1, 1.7); g.add(b); R(0.2, 0.03, 0.4, "#ffe9a8", [x, y + 0.11, z]); } g.rotation.y = 0.4; star(0.1, WHITE, [0.42, 0.62, 0.3], [], 0.04); },
  revolution() {
    P(0.045, 1.15, WOOD, [-0.4, 0.6, 0]); S(0.08, GOLD, [-0.4, 1.24, 0]);
    for (let k = 0; k < 6; k++) R(0.17, 0.56, 0.08, k % 2 ? "#f0605a" : "#e34d4a", [-0.28 + k * 0.145, 0.88 + Math.sin(k * 1.1) * 0.035, Math.sin(k * 1.1) * 0.06]);
    star(0.17, GOLD, [0.08, 0.89, 0.1], [], 0.06); C(0.2, 0.26, 0.1, CREAM, [-0.4, 0.05, 0]);
  },
  salary() { for (let k = 0; k < 4; k++) { R(0.95, 0.12, 0.5, k % 2 ? "#7ccf8c" : "#93dda0", [(k % 2) * 0.04, 0.08 + k * 0.13, 0], [0, k * 0.08 - 0.1, 0]); R(0.2, 0.13, 0.52, CREAM, [(k % 2) * 0.04, 0.08 + k * 0.13, 0], [0, k * 0.08 - 0.1, 0]); } coin([0.3, 0.66, 0.1], [0.3, 0, 0.2], 0.2); coin([-0.2, 0.64, 0], [0.1, 0, 0], 0.18); },
  award() { for (const s of [-1, 1]) R(0.2, 0.5, 0.06, s < 0 ? RED : BLUE, [s * 0.14, 0.95, -0.02], [0, 0, -s * 0.35]); C(0.36, 0.36, 0.12, "#f2ab1e", [0, 0.42, 0], [PI / 2, 0, 0], 28); C(0.29, 0.29, 0.15, GOLD, [0, 0.42, 0], [PI / 2, 0, 0], 28); star(0.2, "#fff3c4", [0, 0.42, 0.08]); },
  crown() { C(0.46, 0.4, 0.28, GOLD, [0, 0.16, 0]); C(0.48, 0.48, 0.07, "#f2ab1e", [0, 0.05, 0]); for (let k = 0; k < 6; k++) { const a = (k * PI) / 3 + PI / 2, x = Math.cos(a) * 0.4, z = Math.sin(a) * 0.4; C(0.001, 0.15, 0.4, GOLD, [x, 0.42, z], [], 10); S(0.07, k % 2 ? BLUE : RED, [x, 0.64, z]); } S(0.08, RED, [0, 0.17, 0.43]); },
  // ---- vật phẩm
  rocket() {
    P(0.26, 0.5, CREAM, [0, 0.72, 0]); put(new THREE.SphereGeometry(0.275, 18, 10, 0, 2 * PI, 0, PI / 2.3), RED, [0, 0.97, 0], [], [1, 1.5, 1]); C(0.2, 0.15, 0.12, STEEL, [0, 0.22, 0]);
    T(0.12, 0.035, STEEL, [0, 0.82, 0.24]); S(0.11, "#6dc5f2", [0, 0.82, 0.22], [1, 1, 0.5]); for (let k = 0; k < 3; k++) { const a = (k * 2 * PI) / 3 + PI / 6; R(0.3, 0.34, 0.09, RED, [Math.cos(a) * 0.28, 0.4, -Math.sin(a) * 0.28], [0, a, -0.45]); }
    C(0.15, 0.02, 0.3, "#ff9a3c", [0, 0.04, 0]); C(0.09, 0.01, 0.2, "#ffe27a", [0, 0.07, 0.06]); g.rotation.z = -0.45;
  },
  punch() { S(0.42, RED, [0.06, 0.72, 0], [1.05, 0.95, 0.85]); S(0.2, "#f47a72", [-0.3, 0.6, 0.16], [0.8, 1.2, 0.8], [0, 0, -0.3]); C(0.26, 0.3, 0.3, "#d94a46", [0.06, 0.34, 0]); C(0.31, 0.31, 0.14, WHITE, [0.06, 0.18, 0]); T(0.3, 0.03, "#d94a46", [0.06, 0.18, 0], [PI / 2, 0, 0]); S(0.1, "#ff9a92", [0.22, 0.95, 0.22], [1.3, 0.7, 0.6]); },
  magnet() { T(0.33, 0.14, RED, [0, 0.72, 0], [], PI); for (const s of [-1, 1]) { C(0.14, 0.14, 0.28, RED, [s * 0.33, 0.58, 0]); C(0.142, 0.142, 0.2, "#e6ecf4", [s * 0.33, 0.35, 0]); R(0.05, 0.16, 0.05, GOLD, [s * 0.33 + 0.02, 0.14, 0], [0, 0, 0.6]); } },
  ice() { S(0.4, "#8ed4f7", [0, 0.42, 0]); C(0.12, 0.12, 0.12, STEEL, [0, 0.84, 0]); P(0.03, 0.14, WOOD, [0.06, 0.98, 0], [0, 0, -0.5]); S(0.07, "#e8fbff", [0.13, 1.08, 0]); for (let k = 0; k < 3; k++) P(0.03, 0.38, WHITE, [0, 0.45, 0.4], [-0.05, 0, (k * PI) / 3]); for (let k = 0; k < 6; k++) S(0.045, WHITE, [Math.cos((k * PI) / 3 + PI / 6) * 0.2, 0.45 + Math.sin((k * PI) / 3 + PI / 6) * 0.2, 0.37]); for (const [x, z, a] of [[0.36, -0.1, -1], [-0.36, -0.1, 1], [0.2, -0.35, -0.6]]) C(0.001, 0.1, 0.3, "#d6f3ff", [x * 1.1, 0.6, z], [0, 0, a], 6); },
  hammer() { P(0.07, 0.85, WOOD, [0, 0.46, 0]); C(0.085, 0.085, 0.3, RED, [0, 0.16, 0]); C(0.2, 0.2, 0.6, STEEL, [0, 0.95, 0], [0, 0, PI / 2]); for (const s of [-1, 1]) C(0.24, 0.24, 0.14, "#8794a8", [s * 0.32, 0.95, 0], [0, 0, PI / 2]); R(0.14, 0.44, 0.44, GOLD, [0, 0.95, 0]); g.rotation.z = -0.5; },
  mine() { S(0.36, "#4d5468", [0, 0.42, 0]); T(0.36, 0.045, "#6d7690", [0, 0.42, 0], [PI / 2, 0, 0]); for (let k = 0; k < 8; k++) { const a = (k * PI) / 4; C(0.05, 0.07, 0.16, "#8a93a8", [Math.cos(a) * 0.42, 0.42, Math.sin(a) * 0.42], [0, -a, -PI / 2], 10); } for (let k = 0; k < 4; k++) { const a = (k * PI) / 2 + PI / 4; C(0.05, 0.06, 0.14, "#8a93a8", [Math.cos(a) * 0.28, 0.7, Math.sin(a) * 0.28], [0, -a, -PI / 4], 10); } S(0.13, RED, [0, 0.78, 0]); S(0.05, "#ffd0cc", [0.04, 0.87, 0.06]); },
  boost() { const die = (x, y, z, ry, c) => { const b = new THREE.Group(), old = g; g = b; R(0.5, 0.5, 0.5, c, []); for (const [px, py] of [[-0.12, -0.12], [0.12, 0.12], [0, 0], [-0.12, 0.12], [0.12, -0.12]]) { S(0.05, c === WHITE ? RED : WHITE, [px, py, 0.245], [1, 1, 0.4]); S(0.05, c === WHITE ? INK : WHITE, [0.245, px, py], [0.4, 1, 1]); } for (const p of [-0.12, 0.12]) S(0.05, c === WHITE ? INK : WHITE, [p, 0.245, p], [1, 0.4, 1]); g = old; b.position.set(x, y, z); b.rotation.set(0, ry, 0); g.add(b); }; die(-0.24, 0.26, 0.05, -0.35, WHITE); die(0.26, 0.26, -0.1, -0.75, "#ff8a6b"); die(0, 0.77, 0, -0.55, "#6dbcf0"); },
  shield() {
    const shape = (k) => { const s = new THREE.Shape(); s.moveTo(0, 0.56 * k); s.quadraticCurveTo(0.2 * k, 0.44 * k, 0.45 * k, 0.42 * k); s.quadraticCurveTo(0.5 * k, -0.25 * k, 0, -0.56 * k); s.quadraticCurveTo(-0.5 * k, -0.25 * k, -0.45 * k, 0.42 * k); s.quadraticCurveTo(-0.2 * k, 0.44 * k, 0, 0.56 * k); return s; };
    put(slab(shape(1), 0.16, 0.05), GOLD, [0, 0.58, 0]); put(slab(shape(0.82), 0.2, 0.05), BLUE, [0, 0.58, 0.02]); star(0.2, WHITE, [0, 0.62, 0.13]);
  },
  // ---- phụ kiện của nhân vật, mặt trước là +z
  party() { for (let k = 0; k < 4; k++) C(0.36 - k * 0.09 - 0.088, 0.36 - k * 0.09, 0.22, ["#ff7f9a", "#ffe08a", "#6dbcf0", "#ffe08a"][k], [0, 0.11 + k * 0.22, 0]); S(0.11, WHITE, [0, 0.92, 0]); },
  wizard() { C(0.62, 0.66, 0.06, PURPLE, [0, 0.03, 0], [], 26); C(0.3, 0.4, 0.34, PURPLE, [0, 0.2, 0]); C(0.4, 0.405, 0.1, GOLD, [0, 0.1, 0]); C(0.14, 0.3, 0.32, PURPLE, [-0.04, 0.5, 0], [0, 0, 0.22]); C(0.01, 0.15, 0.3, PURPLE, [-0.17, 0.75, 0], [0, 0, 0.7]); star(0.1, "#ffe27a", [0.02, 0.32, 0.36], [-0.25, 0, 0], 0.05); },
  cowboy() { S(0.62, WOOD, [0, 0.1, 0], [1, 0.1, 0.78]); for (const s of [-1, 1]) P(0.06, 0.6, WOOD, [s * 0.55, 0.17, 0], [PI / 2, 0, 0]); C(0.27, 0.36, 0.36, WOOD, [0, 0.27, 0]); for (const s of [-1, 1]) S(0.16, WOOD, [s * 0.12, 0.43, 0], [1, 0.8, 1.5]); C(0.345, 0.37, 0.09, "#7a4a30", [0, 0.16, 0]); star(0.08, GOLD, [0, 0.17, 0.37], [], 0.05); },
  chef() { C(0.33, 0.31, 0.34, WHITE, [0, 0.17, 0], [], 24); for (let k = 0; k < 6; k++) { const a = (k * PI) / 3; S(0.21, WHITE, [Math.cos(a) * 0.24, 0.45, Math.sin(a) * 0.24]); } S(0.26, WHITE, [0, 0.53, 0]); C(0.34, 0.34, 0.07, "#e3ddd2", [0, 0.06, 0], [], 24); },
  cap() { put(new THREE.SphereGeometry(0.42, 20, 8, 0, 2 * PI, 0, PI / 2), RED, [0, 0.02, 0], [], [1, 0.9, 1]); C(0.425, 0.425, 0.07, "#d04a45", [0, 0.035, 0], [], 24); S(0.36, "#d04a45", [0, 0.05, 0.42], [1, 0.12, 0.95]); S(0.05, WHITE, [0, 0.4, 0]); S(0.13, WHITE, [0, 0.2, 0.33], [1, 1, 0.4], [-0.5, 0, 0]); },
  leafhat() { C(0.01, 0.62, 0.42, "#f0d9a0", [0, 0.21, 0], [], 30); for (let k = 0; k < 5; k++) T(0.6 - k * 0.12, 0.012, "#cfae6a", [0, 0.015 + k * 0.083, 0], [PI / 2, 0, 0]); },
  bow() { for (const s of [-1, 1]) { S(0.26, "#ff7fa8", [s * 0.28, 0.24, 0], [1.05, 0.8, 0.5], [0, 0, s * 0.3]); S(0.13, "#ffb3cb", [s * 0.3, 0.25, 0.08], [1, 0.8, 0.5], [0, 0, s * 0.3]); } S(0.13, "#ef5d8c", [0, 0.22, 0.03]); },
  sprout() { P(0.035, 0.3, GREEN, [0, 0.2, 0]); for (const s of [-1, 1]) S(0.2, s < 0 ? GREEN : "#8fdc8f", [s * 0.19, 0.44, 0], [1.1, 0.3, 0.65], [0, 0, s * 0.45]); },
  shades() { for (const s of [-1, 1]) { R(0.46, 0.3, 0.08, "#2c2a38", [s * 0.26, 0.17, 0]); R(0.16, 0.05, 0.03, "#7d8bb0", [s * 0.26 - 0.07, 0.25, 0.045], [0, 0, 0.5]); } R(0.2, 0.06, 0.07, "#2c2a38", [0, 0.25, 0]); },
  glasses() { for (const s of [-1, 1]) T(0.2, 0.035, "#c9893a", [s * 0.26, 0.24, 0]); P(0.025, 0.08, "#c9893a", [0, 0.27, 0], [0, 0, PI / 2]); },
  bowtie() { for (const s of [-1, 1]) C(0.05, 0.19, 0.3, RED, [s * 0.17, 0.2, 0], [0, 0, s * PI / 2], 4); S(0.08, "#c94640", [0, 0.2, 0.02]); },
  scarf() {
    const loop = new THREE.CatmullRomCurve3([[1, 0.55], [0.86, 0.86], [0.55, 1], [-0.55, 1], [-0.86, 0.86], [-1, 0.55], [-1, -0.55], [-0.86, -0.86], [-0.55, -1], [0.55, -1], [0.86, -0.86], [1, -0.55]].map(([x, z]) => new THREE.Vector3(x * 0.59, 0.3, z * 0.59)), true);
    put(new THREE.TubeGeometry(loop, 60, 0.1, 8, true), "#2fb5a8"); // ôm theo thân vuông bo góc
    S(0.13, "#259a8f", [0.3, 0.29, 0.6], [1, 1, 0.75]);
    R(0.18, 0.3, 0.1, "#2fb5a8", [0.33, 0.14, 0.63], [0, 0, 0.12]); R(0.19, 0.06, 0.11, CREAM, [0.345, 0.06, 0.63], [0, 0, 0.12]);
  },
  // ---- vùng biển
  palmtree() { for (let k = 0; k < 7; k++) C(0.055, 0.07, 0.2, k % 2 ? "#c28e60" : "#a8754a", [Math.sin(k * 0.2) * 0.22 - 0.12, 0.1 + k * 0.17, 0], [0, 0, -k * 0.05], 8); for (let k = 0; k < 8; k++) { const a = (k * PI) / 4; S(0.3, k % 2 ? "#3fae6a" : "#66cc83", [0.1 + Math.cos(a) * 0.27, 1.2, Math.sin(a) * 0.27], [1.15, 0.16, 0.36], [0, -a, -0.35]); } for (const [x, z] of [[0.04, 0.09], [0.14, -0.07], [0.0, -0.06]]) S(0.07, "#7d5233", [x, 1.11, z]); },
  parasol() { C(0.03, 0.03, 1, CREAM, [0, 0.5, 0], [0, 0, 0.12], 8); for (let k = 0; k < 8; k++) put(new THREE.SphereGeometry(0.5, 4, 5, (k * PI) / 4, PI / 4, 0, PI / 2.2), k % 2 ? WHITE : "#ff7a6b", [-0.06, 0.62, 0], [0, 0, 0.12], [1, 0.75, 1]); R(0.36, 0.05, 0.75, "#6dbcf0", [0.42, 0.03, 0.1]); R(0.36, 0.06, 0.12, WHITE, [0.42, 0.035, 0.1]); },
  coral() { for (const [x, z, h, a, c] of [[0, 0, 0.7, 0, "#ff7f9a"], [-0.16, 0.05, 0.5, 0.5, "#ff9db0"], [0.17, -0.03, 0.55, -0.5, "#ff7f9a"]]) { P(0.065, h, c, [x - Math.sin(a) * h * 0.4, h / 2, z], [0, 0, a]); for (const s of [-1, 1]) P(0.045, 0.16, c, [x - Math.sin(a) * h * 0.7 + s * 0.1, h * 0.75, z], [0, 0, a - s * 0.8]); } S(0.2, "#ffb26b", [-0.36, 0.1, 0.16], [1, 0.7, 1]); S(0.15, "#b79bf2", [0.36, 0.08, 0.18], [1, 0.7, 1]); },
  starfish() { star(0.5, "#ff9a5c", [0, 0.06, 0], [-PI / 2, 0, 0.3], 0.12); for (let k = 0; k < 5; k++) S(0.035, "#ffd7a8", [Math.cos(k * 1.257 + 0.3) * 0.2, 0.13, Math.sin(k * 1.257 + 0.3) * 0.2]); },
  shell() { for (let k = -3; k < 4; k++) P(0.07, 0.42, k % 2 ? "#ffd9c7" : "#ffb59c", [Math.sin(k * 0.3) * 0.24, 0.12, -Math.cos(k * 0.3) * 0.24], [PI / 2, 0, k * 0.3]); S(0.1, "#ffb59c", [0, 0.1, 0.06]); },
  beachball() { ["#ff7a6b", WHITE, "#ffd04d", WHITE, "#5aa9f0", WHITE].forEach((c, k) => put(new THREE.SphereGeometry(0.4, 5, 12, (k * PI) / 3, PI / 3), c, [0, 0.4, 0], [0.5, 0, 0.4])); },
  sailboat() { R(0.9, 0.2, 0.36, "#c9744c", [0, 0.14, 0]); R(0.98, 0.06, 0.42, CREAM, [0, 0.26, 0]); C(0.025, 0.025, 1, WOOD, [0, 0.75, 0], [], 8); const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.42, 0.04); s.lineTo(0, 0.78); put(slab(s, 0.04, 0.01), WHITE, [0.05, 0.36, 0]); const j = new THREE.Shape(); j.moveTo(0, 0); j.lineTo(-0.32, 0.04); j.lineTo(0, 0.6); put(slab(j, 0.04, 0.01), "#ff9d7a", [-0.05, 0.36, 0]); },
  buoy() { C(0.3, 0.36, 0.3, "#ff6f5e", [0, 0.15, 0]); C(0.16, 0.28, 0.4, WHITE, [0, 0.48, 0]); C(0.1, 0.16, 0.25, "#ff6f5e", [0, 0.78, 0]); S(0.1, "#ffd04d", [0, 0.98, 0]); },
  // ---- công trình
  tower(c, c2 = c) { for (const x of [-1, 1]) for (const z of [-1, 1]) P(0.05, 0.42, c, [x * 0.21, 0.25, z * 0.21], [z * -0.35, 0, x * 0.35]); R(0.42, 0.07, 0.42, c2, [0, 0.5, 0]); C(0.06, 0.2, 0.48, c, [0, 0.75, 0], [0, PI / 4, 0], 4); R(0.22, 0.06, 0.22, c2, [0, 0.98, 0]); C(0.015, 0.06, 0.34, c, [0, 1.16, 0], [], 8); S(0.04, c2, [0, 1.35, 0]); },
  clock() { R(0.36, 1, 0.36, "#e2b878", [0, 0.5, 0]); R(0.42, 0.34, 0.42, "#f0cf95", [0, 1, 0]); for (const [x, z, r] of [[0, 0.22, 0], [0.22, 0, PI / 2]]) { C(0.13, 0.13, 0.04, WHITE, [x, 1, z], [PI / 2, 0, r]); } R(0.02, 0.1, 0.02, INK, [0, 1.03, 0.25]); R(0.07, 0.02, 0.02, INK, [0.03, 1, 0.25]); C(0.01, 0.3, 0.42, "#6b8f86", [0, 1.38, 0], [0, PI / 4, 0], 4); for (const y of [0.2, 0.45, 0.7]) R(0.2, 0.12, 0.38, "#c79a5c", [0, y, 0]); },
  colosseum() { for (const [y, r] of [[0.14, 0.56], [0.38, 0.54], [0.6, 0.52]]) { C(r, r, 0.21, "#ecd0a2", [0, y, 0], [], 28); C(r + 0.02, r + 0.02, 0.04, "#d9b47e", [0, y + 0.1, 0], [], 28); for (let k = 0; k < 14; k++) { const a = (k * PI) / 7; R(0.11, 0.14, 0.05, "#a87d52", [Math.cos(a) * r, y - 0.01, Math.sin(a) * r], [0, PI / 2 - a, 0]); } } C(0.42, 0.42, 0.04, "#c99f6c", [0, 0.71, 0], [], 28); },
  boat() { C(0.6, 0.6, 0.08, "#7fd0ee", [0, 0.04, 0], [], 28); T(0.5, 0.11, "#3d3552", [0, 0.68, 0], [0, 0, PI + 0.45], PI - 0.9); R(0.5, 0.1, 0.2, "#c7473f", [0, 0.25, 0]); P(0.03, 0.2, GOLD, [0.5, 0.55, 0]); P(0.025, 0.95, WOOD, [-0.22, 0.62, 0.12], [0, 0, 0.35]); S(0.1, "#ffdcb8", [-0.1, 0.72, 0]); C(0.1, 0.14, 0.24, WHITE, [-0.1, 0.5, 0]); C(0.16, 0.16, 0.03, "#f3cf7a", [-0.1, 0.8, 0]); },
  castle(wall, top) { R(0.8, 0.45, 0.5, wall, [0, 0.23, 0]); for (const [x, z, h] of [[-0.42, 0.18, 0.75], [0.42, 0.18, 0.75], [0, -0.15, 1]]) { C(0.15, 0.16, h, wall, [x, h / 2, z]); C(0.01, 0.21, 0.32, top, [x, h + 0.15, z]); S(0.035, GOLD, [x, h + 0.33, z]); R(0.06, 0.12, 0.04, INK, [x, h - 0.2, z + 0.15]); } for (let k = -2; k < 3; k++) R(0.09, 0.1, 0.1, wall, [k * 0.13, 0.48, 0.2]); R(0.2, 0.26, 0.05, WOOD, [0, 0.13, 0.25]); },
  spires() { R(0.7, 0.4, 0.46, "#e8c08c", [0, 0.2, 0]); for (const [x, z, h] of [[-0.3, 0.1, 1], [-0.1, 0.16, 1.25], [0.1, 0.16, 1.25], [0.3, 0.1, 1]]) { C(0.03, 0.12, h, "#dba86c", [x, h / 2, z], [], 12); S(0.05, "#ffd35a", [x, h, z]); for (const y of [0.45, 0.6, 0.75]) S(0.03, "#a3703f", [x, y * h, z + 0.09]); } C(0.13, 0.13, 0.03, "#7ec8ee", [0, 0.34, 0.24], [PI / 2, 0, 0]); R(0.16, 0.2, 0.04, WOOD, [0, 0.1, 0.23]); },
  rows(...colors) { colors.forEach((c, k) => { const x = (k - 1) * 0.36, h = 0.6 + (k % 2) * 0.16; R(0.34, h, 0.4, c, [x, h / 2, 0]); roof(0.38, 0.24, 0.42, "#d9694f", [x, h - 0.01, 0]); windows(x, 0.2, 0.34, 0.34, h - 0.04, WHITE); R(0.09, 0.18, 0.03, WOOD, [x, 0.09, 0.2]); }); },
  needle(c, top) { C(0.05, 0.12, 0.95, c, [0, 0.48, 0]); C(0.24, 0.1, 0.12, c, [0, 0.82, 0]); C(0.24, 0.24, 0.1, top, [0, 0.92, 0]); C(0.1, 0.22, 0.1, c, [0, 1.02, 0]); C(0.01, 0.04, 0.36, top, [0, 1.24, 0], [], 8); C(0.3, 0.34, 0.08, GREEN, [0, 0.04, 0]); tree(0.28, 0.2, 0.8); tree(-0.28, 0.14, 0.9); },
  palace(c, top) { R(1, 0.42, 0.42, c, [0, 0.21, 0]); R(0.36, 0.54, 0.5, c, [0, 0.27, 0]); put(new THREE.SphereGeometry(0.24, 18, 8, 0, 2 * PI, 0, PI / 2), top, [0, 0.53, 0]); S(0.04, GOLD, [0, 0.8, 0]); for (const x of [-0.5, 0.5]) { R(0.16, 0.5, 0.46, c, [x, 0.25, 0]); C(0.01, 0.13, 0.16, top, [x, 0.57, 0], [0, PI / 4, 0], 4); } for (const x of [-0.36, -0.26, 0.26, 0.36]) R(0.05, 0.2, 0.03, GLASS, [x, 0.22, 0.21]); for (const x of [-0.12, 0, 0.12]) C(0.025, 0.025, 0.34, WHITE, [x, 0.17, 0.28]); },
  mill() { C(0.2, 0.32, 0.75, CREAM, [0, 0.38, 0]); C(0.02, 0.26, 0.26, "#d9694f", [0, 0.87, 0]); R(0.14, 0.22, 0.04, WOOD, [0, 0.11, 0.3]); S(0.06, INK, [0, 0.76, 0.28]); for (let k = 0; k < 4; k++) { const a = (k * PI) / 2 + 0.5; R(0.13, 0.46, 0.03, k % 2 ? "#ffd9a0" : "#fff0cf", [Math.cos(a) * 0.27, 0.76 + Math.sin(a) * 0.27, 0.32], [0, 0, a - PI / 2]); } ["#ff8fa6", "#ffc95e", "#f46f8d"].forEach((c, k) => { C(0.015, 0.015, 0.16, GREEN, [0.32 + (k % 2) * 0.1, 0.08, 0.2 - k * 0.14], [], 6); S(0.055, c, [0.32 + (k % 2) * 0.1, 0.19, 0.2 - k * 0.14], [1, 1.3, 1]); }); },
  temple() { R(1.1, 0.08, 0.7, "#e6dcc8", [0, 0.04, 0]); R(1, 0.08, 0.6, "#f3ebda", [0, 0.12, 0]); for (let k = 0; k < 5; k++) for (const z of [-0.2, 0.2]) { const x = (k - 2) * 0.2; C(0.055, 0.065, 0.46, WHITE, [x, 0.39, z], [], 12); R(0.14, 0.05, 0.14, "#f3ebda", [x, 0.62, z]); } R(1, 0.1, 0.6, "#f3ebda", [0, 0.69, 0]); roof(1.06, 0.26, 0.62, "#e6c69a", [0, 0.74, 0]); },
  mosque(wall, top) { R(0.7, 0.4, 0.5, wall, [0, 0.2, 0]); C(0.24, 0.26, 0.12, wall, [0, 0.45, 0]); S(0.27, top, [0, 0.6, 0], [1, 0.95, 1]); C(0.005, 0.03, 0.18, GOLD, [0, 0.92, 0], [], 8); for (const x of [-0.46, 0.46]) { C(0.05, 0.06, 0.95, wall, [x, 0.48, 0.1]); C(0.09, 0.09, 0.05, top, [x, 0.72, 0.1]); C(0.005, 0.075, 0.2, top, [x, 1.05, 0.1]); } for (const x of [-0.22, 0, 0.22]) R(0.12, 0.22, 0.04, "#7a5c48", [x, 0.13, 0.25]); },
  onion() { R(0.66, 0.4, 0.5, "#e0705a", [0, 0.2, 0]); [[0, -0.05, 0.85, "#5fb98a", 0.17], [-0.27, 0.1, 0.6, "#5a9df0", 0.14], [0.27, 0.1, 0.6, "#ffc83d", 0.14]].forEach(([x, z, h, c, r]) => { C(r * 0.75, r * 0.8, h, CREAM, [x, h / 2, z]); S(r, c, [x, h + r * 0.6, z], [1, 1.05, 1]); C(0.005, r * 0.55, r * 1.3, c, [x, h + r * 1.8, z]); S(0.03, GOLD, [x, h + r * 2.45, z]); T(r * 0.98, 0.015, WHITE, [x, h + r * 0.6, z], [PI / 2, 0.4, 0]); }); R(0.14, 0.22, 0.04, WOOD, [0, 0.11, 0.25]); },
  mountain(body, cap, extra) { C(0.01, 0.5, 0.95, body, [-0.1, 0.48, -0.05], [0, 0.3, 0], 7); C(0.01, 0.185, 0.35, cap, [-0.1, 0.8, -0.05], [0, 0.3, 0], 7); C(0.01, 0.34, 0.6, body, [0.3, 0.3, 0.05], [], 7); C(0.01, 0.13, 0.22, cap, [0.3, 0.5, 0.05], [], 7); if (extra === "statue") { P(0.035, 0.12, WHITE, [-0.1, 1.05, -0.05]); P(0.025, 0.26, WHITE, [-0.1, 1.09, -0.05], [0, 0, PI / 2]); S(0.04, WHITE, [-0.1, 1.2, -0.05]); } else house(0.02, 0.4, 0.6, WOOD, RED); tree(-0.42, 0.3, 0.9); tree(0.48, 0.34, 0.7); },
  mesa() { C(0.42, 0.56, 0.5, "#b98a6a", [0, 0.25, -0.08], [], 9); C(0.43, 0.43, 0.08, GREEN, [0, 0.52, -0.08], [], 9); for (const [x, z] of [[-0.25, 0.46], [0.15, 0.5]]) { S(0.11, INK, [x, 0.13, z], [1, 1.3, 0.9]); S(0.08, WHITE, [x, 0.12, z + 0.05], [1, 1.3, 0.7]); S(0.08, INK, [x, 0.3, z]); C(0.001, 0.025, 0.07, "#ff9a3c", [x, 0.29, z + 0.09], [PI / 2, 0, 0], 8); } S(0.14, WHITE, [0.12, 0.64, -0.1], [2, 0.6, 1]); },
  acacia() { C(0.56, 0.56, 0.06, "#e9c877", [0, 0.03, 0], [], 24); C(0.05, 0.08, 0.6, "#8a5f3e", [-0.12, 0.33, -0.1]); P(0.03, 0.3, "#8a5f3e", [0.04, 0.62, -0.1], [0, 0, -0.8]); for (const [x, y, r] of [[-0.2, 0.78, 0.34], [0.16, 0.84, 0.28]]) S(r, "#7fb95e", [x, y, -0.1], [1, 0.35, 1]); S(0.15, "#f2b65a", [0.25, 0.2, 0.22], [1.3, 0.9, 0.9]); S(0.17, "#b8703a", [0.4, 0.34, 0.28]); S(0.12, "#f2b65a", [0.43, 0.34, 0.37]); for (const s of [-1, 1]) S(0.02, INK, [0.43 + s * 0.05, 0.37, 0.48]); S(0.025, INK, [0.43, 0.32, 0.49]); },
  burj() { for (const [r, h] of [[0.26, 0.4], [0.19, 0.7], [0.13, 0.95], [0.07, 1.15]]) C(r * 0.85, r, h, "#9fcbe8", [0, h / 2, 0], [], 8); C(0.005, 0.03, 0.35, WHITE, [0, 1.3, 0], [], 8); for (const y of [0.2, 0.4, 0.6, 0.8]) C(0.28 - y * 0.2, 0.28 - y * 0.2, 0.02, WHITE, [0, y, 0], [], 8); R(0.2, 0.5, 0.2, "#f0d9a8", [-0.4, 0.25, 0.1]); R(0.2, 0.36, 0.2, "#cfe4f2", [0.4, 0.18, 0.1]); windows(-0.4, 0.2, 0.2, 0.12, 0.45); },
  stupa() { [0.5, 0.42, 0.34].forEach((r, k) => C(r, r + 0.03, 0.1, k % 2 ? "#e0705a" : CREAM, [0, 0.05 + k * 0.1, 0], [], 20)); S(0.3, GOLD, [0, 0.42, 0], [1, 1, 1]); C(0.04, 0.17, 0.36, "#f2ab1e", [0, 0.82, 0]); for (const y of [0.72, 0.82, 0.92]) T(0.21 - (y - 0.6) * 0.35, 0.025, GOLD, [0, y, 0], [PI / 2, 0, 0]); C(0.003, 0.035, 0.32, GOLD, [0, 1.14, 0]); for (const x of [-0.42, 0.42]) { C(0.03, 0.06, 0.3, CREAM, [x, 0.15, 0.3]); C(0.003, 0.09, 0.2, GOLD, [x, 0.4, 0.3]); } },
  marina() { for (const x of [-0.36, 0, 0.36]) { R(0.2, 0.8, 0.3, "#cfe4f2", [x, 0.4, 0]); windows(x, 0.16, 0.2, 0.12, 0.75, "#8fb9d9"); } R(1.15, 0.1, 0.34, CREAM, [0.02, 0.86, 0]); for (const x of [-0.4, -0.1, 0.2, 0.45]) S(0.07, GREEN, [x, 0.95, 0]); C(0.6, 0.6, 0.05, "#7fd0ee", [0, 0.025, 0.1], [], 28); },
  pagoda(wall, top) { R(0.9, 0.08, 0.7, "#d8cbb8", [0, 0.04, 0]); [[0.6, 0.18], [0.46, 0.5], [0.32, 0.8]].forEach(([w, y]) => { R(w, 0.24, w, wall, [0, y, 0]); C(w * 0.35, w * 0.98, 0.14, top, [0, y + 0.18, 0], [0, PI / 4, 0], 4); R(0.1, 0.15, 0.04, "#ffe9a8", [0, y, w / 2]); }); C(0.005, 0.03, 0.22, GOLD, [0, 1.14, 0]); },
  skyline(spire) { [[-0.4, 0.05, 0.28, 0.62, "#8fb9e6"], [-0.12, -0.12, 0.3, 0.95, "#f2c98a"], [0.18, 0.1, 0.26, 0.72, "#b9a5f5"], [0.42, -0.06, 0.24, 0.5, "#8fd6c0"]].forEach(([x, z, w, h, c]) => { R(w, h, w, c, [x, h / 2, z]); windows(x, z + w / 2, w, 0.12, h - 0.06); }); if (spire) { R(0.18, 0.16, 0.18, "#f2c98a", [-0.12, 1.02, -0.12]); C(0.005, 0.05, 0.36, STEEL, [-0.12, 1.26, -0.12]); } else { C(0.005, 0.05, 0.2, STEEL, [0.18, 0.82, 0.1]); S(0.12, RED, [0.42, 0.62, -0.06], [1, 0.8, 1]); } },
  torii() { for (const x of [-0.36, 0.36]) { C(0.07, 0.08, 0.95, "#ee6a50", [x, 0.48, 0]); C(0.1, 0.1, 0.1, INK, [x, 0.05, 0]); } R(1, 0.09, 0.12, "#ee6a50", [0, 0.72, 0]); R(1.2, 0.11, 0.18, "#ee6a50", [0, 0.96, 0]); R(1.28, 0.07, 0.22, INK, [0, 1.05, 0]); R(0.14, 0.2, 0.08, GOLD, [0, 0.83, 0.02]); for (const [x, y] of [[-0.5, 0.06], [0.52, 0.06]]) S(0.13, "#ffc3d6", [x, y + 0.04, 0.2]); },
  opera() { C(0.6, 0.6, 0.06, "#7fd0ee", [0, 0.03, 0], [], 28); R(1, 0.12, 0.5, "#d9b48c", [0, 0.1, 0]); for (const [x, k] of [[-0.3, 0.75], [0, 1], [0.32, 0.8]]) for (const z of [-1, 1]) { S(0.3 * k, WHITE, [x, 0.34 * k + 0.08, z * 0.11], [0.5, 1.6, 0.42], [z * 0.3, 0, -0.55]); S(0.28 * k, "#e8dcc6", [x - 0.045, 0.33 * k + 0.08, z * 0.11], [0.5, 1.5, 0.36], [z * 0.3, 0, -0.55]); } },
  palm(extra) { C(0.56, 0.6, 0.08, "#7fd0ee", [0, 0.04, 0], [], 28); S(0.44, "#ffe2a0", [0, 0.04, 0], [1, 0.35, 1]); for (let k = 0; k < 6; k++) C(0.045, 0.055, 0.15, k % 2 ? WOOD : "#c28e60", [Math.sin(k * 0.22) * 0.16 - 0.1, 0.22 + k * 0.12, 0], [0, 0, -k * 0.05]); for (let k = 0; k < 7; k++) { const a = (k * 2 * PI) / 7; S(0.26, k % 2 ? "#5db56c" : "#7bcf86", [0.04 + Math.cos(a) * 0.23, 0.9, Math.sin(a) * 0.23], [1.1, 0.22, 0.38], [0, -a, -0.3]); } for (const [x, z] of [[0.0, 0.08], [0.09, -0.04]]) S(0.055, "#8a5f3e", [x, 0.83, z]); if (extra === "car") { R(0.5, 0.14, 0.24, "#55c7c0", [0.15, 0.24, 0.34]); R(0.26, 0.12, 0.2, CREAM, [0.12, 0.35, 0.34]); for (const x of [0, 0.3]) C(0.06, 0.06, 0.26, INK, [x, 0.18, 0.34], [PI / 2, 0, 0]); } else { R(0.1, 0.5, 0.05, "#ff8fa6", [0.36, 0.34, 0.16], [0, 0, -0.25]); S(0.06, "#ff8fa6", [-0.28, 0.2, 0.22]); } },
  vegas() { P(0.05, 0.6, STEEL, [-0.2, 0.3, 0]); P(0.05, 0.6, STEEL, [0.2, 0.3, 0]); R(1, 0.46, 0.14, "#f46f8d", [0, 0.72, 0]); R(0.84, 0.32, 0.17, CREAM, [0, 0.72, 0]); ["#ff9d3c", "#6dbcf0", "#93d49b"].forEach((c, k) => { R(0.2, 0.22, 0.05, WHITE, [(k - 1) * 0.25, 0.72, 0.09]); S(0.06, c, [(k - 1) * 0.25, 0.72, 0.12]); }); star(0.22, GOLD, [0, 1.1, 0]); for (let k = 0; k < 9; k++) for (const y of [0.52, 0.92]) S(0.025, "#ffe27a", [(k - 4) * 0.115, y, 0.08]); },
  steps() { for (let k = 0; k < 5; k++) R(1.05 - k * 0.19, 0.17, 1.05 - k * 0.19, k % 2 ? "#e0b074" : "#eec48c", [0, 0.085 + k * 0.165, 0]); R(0.26, 0.2, 0.26, "#c98f58", [0, 0.92, 0]); R(0.2, 0.72, 0.1, "#fbe3b8", [0, 0.4, 0.36], [-0.5, 0, 0]); C(0.04, 0.05, 0.3, GREEN, [0.5, 0.15, 0.44]); P(0.03, 0.08, GREEN, [0.58, 0.2, 0.44]); },
  pyramid() { C(0.005, 0.62, 0.85, "#f0cd84", [-0.1, 0.43, -0.08], [0, PI / 4, 0], 4); C(0.004, 0.17, 0.235, "#fff0bd", [-0.1, 0.745, -0.08], [0, PI / 4, 0], 4); C(0.005, 0.32, 0.42, "#e0b565", [0.42, 0.21, 0.26], [0, PI / 4, 0], 4); S(0.14, "#cf9a5c", [-0.28, 0.24, 0.48], [1.4, 0.8, 0.8]); S(0.08, "#b98148", [-0.28, 0.37, 0.48]); P(0.035, 0.14, "#cf9a5c", [-0.08, 0.33, 0.48], [0, 0, -0.4]); S(0.065, "#cf9a5c", [-0.02, 0.45, 0.48], [1.4, 0.9, 0.9]); for (const x of [-0.38, -0.18]) for (const z of [0.43, 0.53]) C(0.02, 0.02, 0.2, "#b98148", [x, 0.1, z], [], 8); },
};
function money() { S(0.42, "#d9a066", [0, 0.4, 0], [1, 0.95, 0.95]); C(0.2, 0.3, 0.2, "#d9a066", [0, 0.78, 0]); T(0.17, 0.05, RED, [0, 0.83, 0], [PI / 2, 0, 0]); C(0.26, 0.13, 0.2, "#e8b782", [0, 0.97, 0]); }

/** Thành phố -> công trình của nó. */
const CITY = {
  Paris: ["tower", "#a98262", "#c9a27e"], London: ["clock"], Rome: ["colosseum"], Venice: ["boat"], Madrid: ["palace", "#f6e3c0", "#e0705a"], Barcelona: ["spires"], Lisbon: ["rows", "#ffd66b", "#8fd0f0", "#ffb0a0"], Berlin: ["needle", "#dfe5ee", "#8c97a8"],
  Vienna: ["palace", "#ffe9a8", "#6fb59a"], Prague: ["castle", "#f3dfc0", "#e0705a"], Amsterdam: ["mill"], Athens: ["temple"], Istanbul: ["mosque", "#e4ecf2", "#7fa9c9"], Moscow: ["onion"], Stockholm: ["rows", "#f0866a", "#ffce6b", "#f5a36c"], Oslo: ["mountain", "#8fa5bd", WHITE],
  Zurich: ["mountain", "#7fb58a", WHITE], Dublin: ["castle", "#b9c4c0", "#5fb07a"], Cairo: ["pyramid"], Marrakesh: ["mosque", "#eeb482", "#d9774f"], "Cape Town": ["mesa"], Nairobi: ["acacia"], Dubai: ["burj"], Mumbai: ["mosque", "#fffaf0", "#f3e6d0"], Bangkok: ["stupa"],
  Singapore: ["marina"], Bali: ["pagoda", "#c98a6a", "#6b5245"], "Hong Kong": ["skyline"], Seoul: ["pagoda", "#f0866a", "#5f9f94"], Tokyo: ["tower", "#f0605a", "#ffffff"], Kyoto: ["torii"], Sydney: ["opera"], Auckland: ["needle", "#e8e2d6", "#5fb0c9"], Hawaii: ["palm"],
  "New York": ["skyline", true], "Las Vegas": ["vegas"], Toronto: ["needle", "#cfd6e0", "#f0605a"], "Mexico City": ["steps"], Havana: ["palm", "car"], Rio: ["mountain", "#7cc28a", "#a9dcae", "statue"],
  Brussels: ["rows", "#e9c27a", "#d9885f", "#f3dfc0"], Budapest: ["palace", "#f0dcc0", "#b5544a"], Warsaw: ["castle", "#f0a58a", "#7a8c9e"], Copenhagen: ["rows", "#6dbcf0", "#ff9a76", "#ffe08a"], Edinburgh: ["castle", "#a9a39b", "#6f7a88"],
  Naples: ["mountain", "#9a7263", "#f0704f"], Reykjavik: ["mountain", "#7c8f9c", "#bfe9f7"], Casablanca: ["mosque", "#f7f1e4", "#4fae93"], Delhi: ["mosque", "#d9775a", "#fff3e0"], Kathmandu: ["stupa"],
  Taipei: ["pagoda", "#8fc7b0", "#3f7f78"], Shanghai: ["needle", "#e7a6c4", "#c8568b"], Lima: ["steps"], Chicago: ["skyline"], Miami: ["palm", "car"], Santiago: ["mountain", "#b08d70", WHITE],
};

/** Gộp mọi khối trong nhóm thành một, màu ghi vào từng đỉnh. */
function bake(root) {
  root.updateMatrixWorld(true);
  const parts = { position: [], normal: [], color: [] };
  root.traverse((m) => {
    if (!m.isMesh) return;
    const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, { r, g, b } = m.material.color;
    q.applyMatrix4(m.matrixWorld);
    for (const k of ["position", "normal"]) for (const v of q.attributes[k].array) parts[k].push(v);
    for (let n = q.attributes.position.count; n--; ) parts.color.push(r, g, b);
  });
  const out = new THREE.BufferGeometry();
  for (const k in parts) out.setAttribute(k, new THREE.Float32BufferAttribute(parts[k], 3));
  return out;
}

const cache = new Map();
/** Khối hình của một món (khóa của ô, vật phẩm hoặc tên thành phố), đáy ở y = 0, vừa trong khung rộng 1.15 cao 1.2. */
export function propGeometry(key) {
  if (cache.has(key)) return cache.get(key);
  const [name, ...args] = CITY[key] ?? [key], root = new THREE.Group();
  g = new THREE.Group();
  root.add(g);
  THINGS[name](...args);
  const out = bake(root);
  out.computeBoundingBox();
  const { min, max } = out.boundingBox, k = Math.min(1.15 / Math.max(max.x - min.x, max.z - min.z), 1.2 / (max.y - min.y));
  out.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2).scale(k, k, k);
  cache.set(key, out);
  return out;
}
export const PROP_KEYS = [...Object.keys(CITY), "go", "chance", "tax", "jail", "arena", "gojail", "ladder", "slide", "life", "gift", "hole", "bag", "thief", "swap", "freeze", "meteor", "back", "landswap", "rich", "revolution", "salary", "award", "crown", "rocket", "punch", "magnet", "ice", "hammer", "mine", "boost", "shield"];

/* ---- cảnh vật: bộ Platformer Kit của Kenney (kenney.nl, CC0) trong thư mục kit/ ---- */
const KIT = ["block-grass-overhang-large", "block-grass-overhang-large-tall", "block-snow-overhang-large-tall", "tree", "tree-pine", "tree-pine-small", "tree-snow", "tree-pine-snow", "tree-pine-snow-small",
  "flowers", "flowers-tall", "mushrooms", "rocks", "chest", "star",
  "block-grass-large", "block-snow-large", "platform", "crate", "brick", "hedge", "fence-straight", "spring", "bomb", "coin-gold", "jewel", "pipe", "flag", "crate-item", "grass", "plant"];
const kit = {};
let purple; // bảng màu thứ hai của bộ: cỏ và lá xanh thành tím
export async function loadKit() {
  const loader = new GLTFLoader(), [variation] = await Promise.all([
    new THREE.TextureLoader().loadAsync("kit/Textures/variation-a.png"),
    ...KIT.map(async (name) => (kit[name] = (await loader.loadAsync(`kit/${name}.glb`)).scene)),
  ]);
  variation.flipY = false; // ảnh của glTF không lật
  variation.colorSpace = THREE.SRGBColorSpace;
  purple = variation;
}
/** Đặt một món ở nhiều chỗ, mỗi chỗ là [x, y, z, cỡ (một số hoặc [x, y, z]), góc xoay], vẽ gộp một lần. Trả về các khối đã đặt. */
export function placeKit(name, spots, parent, tinted) {
  const placed = [];
  if (!spots.length) return placed;
  kit[name].updateMatrixWorld(true);
  kit[name].traverse((part) => {
    if (!part.isMesh) return;
    const material = part.material.clone(), m = new THREE.InstancedMesh(part.geometry, material, spots.length), o = new THREE.Object3D();
    if (tinted) material.map = purple;
    spots.forEach(([x, y, z, size = 1, turn = 0], i) => {
      o.position.set(x, y, z);
      o.rotation.y = turn;
      o.scale.set(...(Array.isArray(size) ? size : [size, size, size]));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix.clone().multiply(part.matrixWorld));
    });
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    placed.push(m);
  });
  return placed;
}
/** Kích thước gốc của một món. */
export const kitSize = (name) => new THREE.Box3().setFromObject(kit[name]).getSize(new THREE.Vector3());
