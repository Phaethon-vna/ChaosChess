// Bangboo: hình đặc biệt, chơi đủ số ván thì mở (bảng BOO trong hoso.py). Tải về lúc có người dùng tới.
// Mô hình fan làm, giấy phép CC BY 4.0, để trong bangboo/ trên máy chủ phòng; git bỏ qua thư mục này.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { share } from "./props.js";

const AT = "https://sketchfab.com/3d-models/", TALL = 2; // cao chừng này cả tai, ngang với các con vật khác
const ROOT = 1.58, BEND = 0.3; // mô hình không có xương tai: gốc tai ở độ cao này, uốn sẵn chừng này radian cho mỗi tai
/** drop: phần không lấy trong file; mend: phần bị trang web xuất sai cỡ và lộn ngược, kèm hệ số nắn lại; turn: xoay cho mặt hướng +z; rigid: tai liền khối, không có xương; walk, still: tên hoạt cảnh đi và đứng, không có thì cử động bằng bob. */
export const BOOS = {
  eous: { name: "Eous", by: "OSad", url: `${AT}bangboo-01-eous-a3dbb1c10b4c4f1b97a47fa798239af9`, drop: /stool/ },
  mafia: { name: "Bangboo mafia", by: "Freen3i", url: `${AT}bangboo-d4098d84abfe4829a4b44eba3ad0eb6c`, drop: /^Object_65$/, mend: { Object_69: 0.05, Object_71: 0.05, Object_73: 0.003, Object_75: 0.05 }, walk: "Armature.001|ArmatureAction.001", still: "ArmatureAction.001" },
  lucky: { name: "Luckyboo", by: "lollidrops", url: `${AT}luckyboo-fanart-ea0956048ce341268de33163d211c2e7`, rigid: true },
  eggman: { name: "Bangboo Eggman", by: "Huses", url: `${AT}bangboo-eggman-91e047d198f24a7aa2ee9c18f86f8eaa`, rigid: true },
  maid: { name: "Bangboo hầu gái", by: "SHO4K", url: `${AT}bangboo-zzz-maid-a36a4558f2774799816c30a2cc0bc2e8`, rigid: true },
  gloom: { name: "Depressedboo", by: "identitp", url: `${AT}depressedboo-zenless-zone-zero-58f5c1cf1b224b168901a35da95cee84`, turn: Math.PI, still: "bb:depression" },
};
/** Cho mô hình không có xương tai hai dáng uốn sẵn (morph target): 0 là tai trái, 1 là tai phải, nghiêng ra ngoài BEND radian. */
function bendable(root) {
  root.updateMatrixWorld(true);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), back = new THREE.Matrix4();
  root.traverse((m) => {
    if (!m.isMesh) return;
    const at = m.geometry.attributes.position, moves = [new Float32Array(at.count * 3), new Float32Array(at.count * 3)];
    let any = false;
    back.copy(m.matrixWorld).invert();
    for (let i = 0; i < at.count; i++) {
      q.copy(p.fromBufferAttribute(at, i)).applyMatrix4(m.matrixWorld);
      if (q.y <= ROOT) continue;
      any = true;
      const side = Math.sign(q.x), a = -side * BEND * THREE.MathUtils.smoothstep(q.y, ROOT, ROOT + 0.25), x = q.x - side * 0.26, y = q.y - ROOT;
      q.x = side * 0.26 + x * Math.cos(a) - y * Math.sin(a);
      q.y = ROOT + x * Math.sin(a) + y * Math.cos(a);
      q.applyMatrix4(back).sub(p).toArray(moves[side > 0 ? 0 : 1], i * 3);
    }
    if (!any) return;
    m.geometry.morphAttributes.position = moves.map((d) => new THREE.BufferAttribute(d, 3));
    m.geometry.morphTargetsRelative = true;
    m.updateMorphTargets();
  });
}
const ready = {}, asked = {};
export const booReady = (id) => !!ready[id];
/** Tải một con, gọi lại nhiều lần cũng chỉ tải một lần. done: chạy khi tải xong. */
export function askBoo(id, done) {
  if (asked[id] || !BOOS[id]) return;
  asked[id] = new GLTFLoader().loadAsync(`bangboo/${id}.glb`).then(({ scene, animations }) => {
    const { drop, mend, rigid, turn = 0 } = BOOS[id], out = [], root = new THREE.Group();
    scene.traverse((m) => {
      if (!m.isMesh) return;
      if (drop && [m.name, m.parent.name, m.material.name].some((n) => drop.test(n))) return out.push(m);
      share(m.geometry);
      if (mend?.[m.name]) {
        m.geometry.scale(...Array(3).fill(-mend[m.name]));
        const a = m.geometry.index.array;
        for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]; // lật cả ba trục thì mặt tam giác cũng lật theo
      }
      m.castShadow = true;
      m.frustumCulled = false; // khung bao của mô hình có xương không theo kịp động tác
      if (m.material.isMeshBasicMaterial) m.material = new THREE.MeshStandardMaterial({ map: m.material.map, color: m.material.color, side: m.material.side, roughness: 0.8 }); // để ăn theo ánh sáng của bàn
      m.material.metalness = 0; // game không có ảnh phản chiếu nên kim loại thành đen
    });
    out.forEach((m) => m.removeFromParent());
    scene.rotation.y += turn;
    root.add(scene);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root, true), mid = box.getCenter(new THREE.Vector3()), k = TALL / (box.max.y - box.min.y);
    root.scale.setScalar(k);
    root.position.set(-mid.x * k, -box.min.y * k, -mid.z * k);
    if (rigid) bendable(root);
    ready[id] = { root, animations };
    done();
  }).catch(() => {}); // thiếu file thì người đó hiện bằng con vật
}
export function buildBoo(id) {
  const { root, animations } = ready[id], { walk, still, rigid } = BOOS[id], body = clone(root), sway = new THREE.Group(), out = new THREE.Group();
  sway.add(body);
  out.add(sway);
  const mixer = new THREE.AnimationMixer(body), ears = [], bent = [];
  body.updateMatrixWorld(true);
  body.traverse((b) => {
    if (b.morphTargetInfluences) bent.push(b.morphTargetInfluences);
    if (rigid || !/ear_?[lr]|(left|right)ear/i.test(b.name) || /ear/i.test(b.parent.name)) return;
    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()); // trục nhìn từ trước mặt, để tai nghiêng ra ngoài chứ không tự xoắn
    ears.push([b, b.quaternion.clone(), axis, Math.sign(b.getWorldPosition(new THREE.Vector3()).x)]);
  });
  let now = null, playing = "", t = Math.random() * 6;
  const turn = new THREE.Quaternion();
  /** Góc tai nghiêng ra ngoài. Đứng yên thì đung đưa nhẹ, cứ 3,2 giây vẫy một cái, hai tai lệch nhịp. */
  const lean = (side, beat) => {
    if (beat != null) return Math.sin(beat - 0.7) * 0.24;
    const late = side > 0 ? 0 : 0.18, p = ((t + late) % 3.2) / 0.7;
    return Math.sin(t * 1.9 + late * 4) * 0.07 + (p < 1 ? Math.sin(p * Math.PI * 3) * (1 - p) * 0.42 : 0);
  };
  out.userData.act = (name, dt) => {
    t += dt;
    const run = name === "run", dance = name === "dance" || name === "gesture-positive", clip = run ? walk : still;
    if (playing !== name) {
      playing = name;
      const next = clip ? mixer.clipAction(THREE.AnimationClip.findByName(animations, clip)) : null;
      if (next !== now) { now?.fadeOut(0.15); next?.reset().fadeIn(0.15).play(); now = next; }
    }
    mixer.update(dt);
    const beat = t * (dance ? 9 : 11);
    sway.position.y = run && walk ? 0 : run ? Math.abs(Math.sin(beat)) * 0.16 : dance ? Math.abs(Math.sin(beat)) * 0.32 : 0;
    sway.rotation.set(0, dance ? Math.sin(t * 4.5) * 0.5 : 0, run && !walk ? Math.sin(beat) * 0.1 : dance ? Math.sin(beat) * 0.12 : 0);
    sway.scale.y = run || dance ? 1 : 1 + Math.sin(t * 3) * 0.018;
    const l = lean(1, run || dance ? beat : null), r = lean(-1, run || dance ? beat : null);
    bent.forEach((k) => { k[0] = l / BEND; k[1] = r / BEND; });
    ears.forEach(([b, rest, axis, side]) => { if (!now || b.isBone) b.quaternion.copy(rest).multiply(turn.setFromAxisAngle(axis, side > 0 ? -l : r)); }); // Depressedboo đứng yên thì hoạt cảnh của nó đã có tai
  };
  return out;
}
