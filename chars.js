/* Nhân vật: bộ Cube Pets của Kenney (kenney.nl, CC0) trong thư mục pets/. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const ANIMALS = [
  ["cat", "Mèo"], ["dog", "Cún"], ["bunny", "Thỏ"], ["panda", "Gấu trúc"], ["fox", "Cáo"], ["penguin", "Cánh cụt"],
  ["koala", "Koala"], ["tiger", "Hổ"], ["chick", "Gà con"], ["pig", "Heo"], ["deer", "Hươu"], ["elephant", "Voi"],
  ["lion", "Sư tử"], ["monkey", "Khỉ"], ["polar", "Gấu trắng"], ["cow", "Bò"], ["giraffe", "Cao cổ"], ["beaver", "Hải ly"],
  ["parrot", "Vẹt"], ["bee", "Ong"], ["hog", "Heo rừng"], ["crab", "Cua"], ["fish", "Cá"], ["caterpillar", "Sâu"],
];
const SIZE = 1.75; // cạnh dài nhất của nhân vật trên bàn
let pets = [];
export async function loadAnimals() {
  const loader = new GLTFLoader();
  pets = await Promise.all(ANIMALS.map(([id]) => loader.loadAsync(`pets/animal-${id}.glb`)));
}
/** Một bản sao đứng trên mặt đất, mặt hướng +z. userData.act(tên hoạt cảnh, dt) cho nó cử động. */
export function buildAnimal(kind) {
  const { scene, animations } = pets[kind] ?? pets[0], body = scene.clone(), out = new THREE.Group();
  const { min, max } = new THREE.Box3().setFromObject(body), k = SIZE / Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
  body.scale.multiplyScalar(k);
  body.position.y -= min.y * k;
  body.traverse((m) => (m.castShadow = m.receiveShadow = true));
  out.add(body);
  const mixer = new THREE.AnimationMixer(body);
  let now = null;
  out.userData.act = (name, dt) => {
    if (now?.getClip().name !== name) {
      const next = mixer.clipAction(THREE.AnimationClip.findByName(animations, name)).reset().play();
      now?.crossFadeTo(next, 0.15);
      now = next;
    }
    mixer.update(dt);
  };
  return out;
}
