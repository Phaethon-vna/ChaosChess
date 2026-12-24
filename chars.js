/* Nhân vật: bộ Cube Pets của Kenney (kenney.nl, CC0) trong thư mục pets/. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { castBody, moves, propGeometry, share } from "./props.js";

export const ANIMALS = [
  ["cat", "Mèo"], ["dog", "Cún"], ["bunny", "Thỏ"], ["panda", "Gấu trúc"], ["fox", "Cáo"], ["penguin", "Cánh cụt"],
  ["koala", "Koala"], ["tiger", "Hổ"], ["chick", "Gà con"], ["pig", "Heo"], ["deer", "Hươu"], ["elephant", "Voi"],
  ["lion", "Sư tử"], ["monkey", "Khỉ"], ["polar", "Gấu trắng"], ["cow", "Bò"], ["giraffe", "Cao cổ"], ["beaver", "Hải ly"],
  ["parrot", "Vẹt"], ["bee", "Ong"], ["hog", "Heo rừng"], ["crab", "Cua"], ["fish", "Cá"], ["caterpillar", "Sâu"],
];
/** Kiểu lông: tên, màu nhuộm (trống là màu gốc), có ánh kim không. */
export const SKINS = [["Màu gốc"], ["Dâu sữa", "#ff8fb8"], ["Biển xanh", "#5aaeff"], ["Hoàng kim", "#ffc42e", true]];
/** Phụ kiện: tên, hình trong props.js, cỡ. Mũ đặt trên đỉnh đầu, số cuối là hạ xuống bao nhiêu; đồ đeo có thêm độ cao, để ở mặt trước (khăn thì quấn quanh thân). */
export const HATS = [["Không mũ"], ["Vương miện", "crown", 0.62], ["Nón sinh nhật", "party", 0.62], ["Mũ phù thủy", "wizard", 0.95], ["Mũ cao bồi", "cowboy", 1], ["Mũ đầu bếp", "chef", 0.62], ["Mũ lưỡi trai", "cap", 0.85], ["Nón lá", "leafhat", 1.1], ["Nơ hồng", "bow", 0.62], ["Mầm cây", "sprout", 0.5],
  ["Mũ Noel", "santa", 0.95], ["Sừng tuần lộc", "antler", 0.95], ["Vầng hào quang", "halo", 0.62], ["Mũ chong chóng", "propeller", 0.75], ["Vịt trên đầu", "duck", 0.7], ["Trứng ốp la", "friedegg", 0.85], ["Mũ Viking", "viking", 0.95], ["Tai nghe mèo", "headset", 1.3, -0.68]];
export const GEARS = [["Không đeo"], ["Kính râm", "shades", 0.95, 0.72], ["Kính tròn", "glasses", 0.85, 0.68], ["Nơ cổ", "bowtie", 0.42, 0.2], ["Khăn quàng", "scarf", 1.2, 0.12],
  ["Mũi đỏ", "rednose", 0.22, 0.5], ["Ria mép", "mustache", 0.62, 0.4], ["Kính ngầu", "pixel", 0.95, 0.74], ["Dây chuyền vàng", "chain", 0.8, 0.08], ["Râu ông già", "beard", 0.75, 0.12], ["Ti giả", "pacifier", 0.4, 0.34]];
const SCALE = 0.96; // khối thân của cả bộ đều rộng 1.25; nhân lên thành 1.2 = bán kính 0.6; vào mini game client phóng theo RADIUS của server. Tai, đuôi, cánh thò ra ngoài không tính
const coats = {};
/** Chất liệu đã nhuộm: giữ sáng tối của ảnh gốc nên mắt mũi vẫn rõ. */
function coat(skin, base) {
  const [, color, metal] = SKINS[skin] ?? SKINS[0];
  if (!color) return base;
  if (coats[skin]) return coats[skin];
  const { width, height } = base.map.image, canvas = Object.assign(document.createElement("canvas"), { width, height }), c = canvas.getContext("2d");
  c.drawImage(base.map.image, 0, 0);
  c.fillStyle = color;
  for (const [mode, alpha] of [["color", 0.85], ["multiply", 0.6]]) { c.globalCompositeOperation = mode; c.globalAlpha = alpha; c.fillRect(0, 0, width, height); }
  const map = new THREE.CanvasTexture(canvas);
  Object.assign(map, { flipY: false, colorSpace: base.map.colorSpace, magFilter: base.map.magFilter, wrapS: base.map.wrapS, wrapT: base.map.wrapT });
  coats[skin] = base.clone();
  return Object.assign(coats[skin], { map }, metal && { roughness: 0.22, metalness: 0.25, emissive: new THREE.Color(color), emissiveIntensity: 0.12 });
}
let pets = [];
export async function loadAnimals() {
  const loader = new GLTFLoader();
  pets = await Promise.all(ANIMALS.map(([id]) => loader.loadAsync(`pets/animal-${id}.glb`)));
  for (const { scene } of pets) scene.traverse((m) => m.geometry && share(m.geometry));
}
const ray = new THREE.Raycaster();
/** Gắn phụ kiện vào thân để nó nhún theo hoạt cảnh. Dò mặt thân để mũ không lún và kính không chìm, dù mỗi con một dáng. */
function wear(out, hat, gear) {
  const body = out.getObjectByName("body"), hit = (from, to) => ray.set(new THREE.Vector3(...from), new THREE.Vector3(...to)) ?? ray.intersectObject(out, true).find((h) => !/wing|tail/.test(h.object.name))?.point;
  out.updateMatrixWorld(true);
  const add = ([, key, size], y, z) => {
    const m = new THREE.Mesh(propGeometry(key), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
    m.scale.setScalar(size);
    m.position.set(0, y, z);
    m.castShadow = true;
    out.add(m);
    m.updateMatrixWorld(true);
    body.attach(m);
  };
  if (HATS[hat]?.[1]) add(HATS[hat], Math.max(...[-0.3, 0.3].map((x) => hit([x, 4, 0], [0, -1, 0])?.y ?? 1.35)) - 0.03 + (HATS[hat][3] ?? 0), 0);
  const g = GEARS[gear];
  if (g?.[1]) add(g, g[3], g[1] === "scarf" ? 0 : Math.max(...[-0.28, 0.28].flatMap((x) => [0.12, 0.35].map((y) => hit([x, g[3] + y, 4], [0, 0, -1])?.z ?? 0.6))) + 0.03);
}
/** Gắn out.userData.act(tên hoạt cảnh, dt) để body cử động, đổi động tác thì chuyển dần. */
function animate(out, body, animations, alias = {}) {
  const mixer = new THREE.AnimationMixer(body);
  let now = null, playing;
  out.userData.act = (name, dt) => {
    if (playing !== name) {
      const next = mixer.clipAction(THREE.AnimationClip.findByName(animations, alias[name] ?? name)).reset().play();
      now?.crossFadeTo(next, 0.15);
      now = next;
      playing = name;
    }
    mixer.update(dt);
  };
  return out;
}
/** Người chơi trên bàn Trung Cổ; số vai phải khớp HEROES trong game.py. buildHero còn nhận thẳng tên nhân vật phụ như "bones". */
export const HEROES = [["knight", "Hiệp sĩ"], ["mage", "Pháp sư"], ["barbarian", "Chiến binh"], ["ranger", "Cung thủ"], ["rogue", "Đạo tặc"]];
export function buildHero(k) {
  const body = castBody(HEROES[k]?.[0] ?? k), out = new THREE.Group();
  body.scale.multiplyScalar(0.88);
  out.add(body);
  return animate(out, body, moves, { idle: "Idle_A", run: "Running_A", dance: "Jump_Full_Short", "gesture-positive": "Interact" });
}
/** Một bản sao đứng trên mặt đất, mặt hướng +z. */
export function buildAnimal(kind, { skin = 0, hat = 0, gear = 0 } = {}) {
  const { scene, animations } = pets[kind] ?? pets[0], body = scene.clone(), out = new THREE.Group();
  body.scale.multiplyScalar(SCALE);
  body.traverse((m) => { m.castShadow = m.receiveShadow = true; if (m.isMesh) m.material = coat(skin, m.material); });
  out.add(body);
  if (hat || gear) wear(out, hat, gear);
  return animate(out, body, animations);
}
