/* Bầu trời: giờ trong ngày, ánh sáng, sương và thời tiết của bàn cờ. Mọi máy tự tính từ số vòng nên không cần gửi gì qua mạng. */
import * as THREE from "three";

/* Mỗi giờ: [đỉnh trời, thân trời, chân trời, nắng trên, nắng hắt từ đất, nắng, mạnh trên, mạnh nắng, mạnh viền, đêm, sáng của mây] */
const HOURS = {
  dawn: ["#4a5fa8", "#e3a7b4", "#ffd9ae", "#ffeef0", "#b39ab0", "#ffc794", 1.35, 2.3, 0.7, 0, 0.42],
  day: ["#2f7fd6", "#7cc0f2", "#dff2ff", "#ffffff", "#b8c4a4", "#fff3da", 1.3, 2.4, 0.4, 0, 0.6],
  dusk: ["#2e2f5c", "#7684b0", "#c8a5a6", "#eef1ff", "#a59ab8", "#ffdcae", 1.3, 2.6, 0.9, 0.25, 0.35],
  night: ["#0a0e26", "#1f2a5a", "#43487f", "#a9b8f2", "#4c4a78", "#b4c6ff", 1.25, 1.5, 1.1, 1, 0.1],
};
/* Bàn Trung Cổ: cùng các giờ đó nhưng ảm đạm */
const GLOOMY = {
  dawn: ["#33384c", "#75707c", "#a8958c", "#c6c3c9", "#514a52", "#e0c9b4", 1.95, 1.9, 0.8, 0.2, 0.35],
  day: ["#55606f", "#7f8a99", "#a7adb3", "#ccd2da", "#5a5a5c", "#e8e6e0", 2.2, 2, 0.6, 0, 0.45],
  dusk: ["#23243c", "#454a5b", "#6a6a78", "#b9bfcc", "#4a4550", "#d3d6e0", 2, 1.9, 0.9, 0.4, 0.35],
  night: ["#080a18", "#1a2038", "#33364f", "#8e9ac4", "#38364c", "#9fb0dc", 1.7, 1.35, 1, 1, 0.1],
};
const DAY = ["dawn", "day", "day", "dusk", "night", "night"]; // mỗi vòng một chặng
/* Thời tiết: [số lần có mặt khi bốc, mây phủ 0-1, sương 0-1] */
const WEATHER = { clear: [9, 0, 0], wind: [3, 0.05, 0], rain: [4, 0.6, 0.15], storm: [2, 0.9, 0.25], fog: [3, 0.35, 1], snow: [3, 0.35, 0.2] };
const BAG = Object.entries(WEATHER).flatMap(([k, [n]]) => Array(n).fill(k));
/** Vòng này là giờ nào, trời ra sao. seed giống nhau ở mọi máy trong phòng; hai vòng đầu luôn quang. */
export function forecast(round, seed) {
  const spell = (Math.max(1, round) - 1) >> 1; // một đợt thời tiết kéo hai vòng
  let h = 2166136261;
  for (const c of `${seed}|${spell}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return [DAY[(Math.max(1, round) - 1) % DAY.length], spell ? BAG[(h >>> 0) % BAG.length] : "clear"];
}

const flat = (look) => look.flatMap((v) => (typeof v === "string" ? new THREE.Color(v).toArray() : v));
const GREY = new THREE.Color("#7b8494").toArray();
/** Trộn giờ với thời tiết thành một dãy số để chuyển dần: 6 màu, 5 độ mạnh, mây, sương. */
function mood(look, weather) {
  const v = flat(look), [, cloud, murk] = WEATHER[weather];
  const lum = (v[3] + v[4] + v[5]) / 3;
  for (let k = 0; k < 9; k++) v[k] += (GREY[k % 3] * Math.min(1, lum * 2.6) - v[k]) * cloud * 0.6;
  v[19] *= 1 - cloud * 0.5;
  v[22] *= 1 - cloud * 0.35;
  return [...v, cloud, murk];
}

export function makeSky(scene, { reduced }) {
  const glow = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight("#9fb4ff"); // rim: ánh lạnh hắt từ phía sau, tách nhân vật khỏi nền
  rim.position.set(-9, 9, -14);
  scene.add(glow, sun, sun.target, rim);
  const paper = Object.assign(document.createElement("canvas"), { width: 512, height: 288 }), c = paper.getContext("2d"), picture = new THREE.CanvasTexture(paper);
  picture.colorSpace = THREE.SRGBColorSpace;
  scene.background = picture;
  scene.fog = new THREE.Fog("#000", 1e4, 1e5); // luôn có sương, chỉ đổi khoảng cách, để không phải dựng lại vật liệu giữa ván
  const stars = Array.from({ length: 90 }, () => [Math.random() * 512, Math.random() ** 1.5 * 190, 0.5 + Math.random() * 0.8, 0.3 + Math.random() * 0.7]);
  const air = { sun, night: 0, cloudGlow: 0.35 };
  let now = null, from = null, to = null, step = 1, key = "", painted = 0, kind = "clear", flash = 0, next = 0;
  const tint = new THREE.Color(), css = (v, k) => `#${tint.fromArray(v, k).getHexString()}`;
  function paint(v) {
    const g = c.createLinearGradient(0, 0, 0, 288);
    g.addColorStop(0, css(v, 0)); g.addColorStop(0.45, css(v, 3)); g.addColorStop(1, css(v, 6));
    c.fillStyle = g; c.fillRect(0, 0, 512, 288);
    const shine = v[21] * (1 - v[23]);
    if (shine > 0.05) {
      const thin = 512 / 288 / (innerWidth / innerHeight); // tranh bị kéo cho vừa màn hình, bù lại để sao vẫn tròn
      c.fillStyle = "#fff6dc";
      for (const [x, y, r, a] of stars) { c.globalAlpha = a * shine; c.beginPath(); c.ellipse(x, y, r * thin, r, 0, 0, 6.3); c.fill(); }
      c.globalAlpha = 1;
    }
    picture.needsUpdate = true;
  }
  function apply(v) {
    glow.color.fromArray(v, 9); glow.groundColor.fromArray(v, 12); sun.color.fromArray(v, 15);
    glow.intensity = v[18]; sun.intensity = v[19]; rim.intensity = v[20];
    air.night = v[21]; air.cloudGlow = v[22];
    scene.fog.color.fromArray(v, 3).lerp(tint.fromArray(v, 6), 0.55);
  }

  /* ---- mưa, tuyết, lá: một khối hạt quấn quanh chỗ đang nhìn, card đồ họa tự tính ---- */
  const time = { value: 0 }, at = { value: new THREE.Vector3() }, box = { value: new THREE.Vector3(1, 1, 1) }, scale = { value: 1 }, falls = {};
  const WRAP = "uniform float uTime, uFade, uScale; uniform vec3 uAt, uBox, uMove; vec3 wrap(vec3 p) { return mod(p * uBox + uMove * uTime - uAt, uBox) - uBox * 0.5 + uAt + vec3(0.0, uBox.y * 0.3, 0.0); }";
  const blend = { transparent: true, depthWrite: false };
  const uniforms = (more) => ({ uTime: time, uAt: at, uBox: box, uScale: scale, uFade: { value: 0 }, ...more });
  function add(object) { object.frustumCulled = false; object.renderOrder = 2; scene.add(object); return object; }
  function rain(count, alpha) {
    const pos = [], end = [];
    for (let k = 0; k < count; k++) { const p = [Math.random(), Math.random(), Math.random()]; pos.push(...p, ...p); end.push(0, 1); }
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setAttribute("end", new THREE.Float32BufferAttribute(end, 1));
    return add(new THREE.LineSegments(g, new THREE.ShaderMaterial({ ...blend, uniforms: uniforms({ uMove: { value: new THREE.Vector3(-5, -26, 0) } }),
      vertexShader: `${WRAP} attribute float end; varying float vA; void main() { vA = uFade * (1.0 - end * 0.85); gl_Position = projectionMatrix * viewMatrix * vec4(wrap(position) + end * vec3(0.2, 1.05, 0.0), 1.0); }`,
      fragmentShader: `varying float vA; void main() { gl_FragColor = vec4(0.78, 0.88, 1.0, vA * ${alpha.toFixed(2)}); }` })));
  }
  function flakes(count, size, move, [core, edge], thin) {
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, Math.random), 3));
    return add(new THREE.Points(g, new THREE.ShaderMaterial({ ...blend, uniforms: uniforms({ uMove: { value: new THREE.Vector3(...move) }, uCore: { value: new THREE.Color(core) }, uEdge: { value: new THREE.Color(edge) } }),
      vertexShader: `${WRAP} varying float vTurn, vMix; void main() { vec3 p = wrap(position); p.x += sin(uTime * 1.2 + position.y * 40.0) * 0.5; p.z += cos(uTime + position.x * 30.0) * 0.4; vTurn = uTime * (1.0 + position.z * 2.0) + position.x * 6.28; vMix = position.z; vec4 mv = viewMatrix * vec4(p, 1.0); gl_PointSize = clamp(${size.toFixed(2)} * (0.6 + 0.8 * position.y) * uScale / -mv.z, 2.0, 16.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uCore, uEdge; uniform float uFade; varying float vTurn, vMix; void main() { vec2 q = gl_PointCoord - 0.5; q = mat2(cos(vTurn), sin(vTurn), -sin(vTurn), cos(vTurn)) * q; q.y *= ${thin.toFixed(1)}; if (length(q) > 0.5) discard; gl_FragColor = vec4(mix(uCore, uEdge, vMix), uFade * 0.9);
      #include <colorspace_fragment>
      }` })));
  }
  /** Đom đóm: chấm sáng lững lờ sát mặt đất, chớp lên rồi tắt. */
  function fireflies(count) {
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, Math.random), 3));
    return add(new THREE.Points(g, new THREE.ShaderMaterial({ ...blend, blending: THREE.AdditiveBlending, uniforms: uniforms({ uMove: { value: new THREE.Vector3(0.25, 0, 0.15) } }),
      vertexShader: `${WRAP} varying float vA; void main() { vec3 p = wrap(position); p.y = uAt.y + 0.5 + position.y * 2.6 + sin(uTime * 0.9 + position.x * 40.0) * 0.4; p.x += sin(uTime * 0.6 + position.z * 30.0) * 1.1; p.z += cos(uTime * 0.5 + position.y * 50.0) * 1.1; float blink = sin(uTime * (1.2 + position.y) + position.x * 60.0); vA = uFade * smoothstep(-0.1, 0.9, blink); vec4 mv = viewMatrix * vec4(p, 1.0); gl_PointSize = clamp(0.5 * uScale / -mv.z, 3.0, 26.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: "varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float core = smoothstep(0.35, 0.0, d); gl_FragColor = vec4(mix(vec3(0.75, 0.85, 0.2), vec3(1.0, 1.0, 0.75), core), vA * (core + 0.35 * (1.0 - d) * (1.0 - d))); }" })));
  }
  const MAKE = { flies: () => fireflies(110),  rain: () => rain(1500, 0.55), storm: () => rain(2800, 0.62), snow: () => flakes(1100, 0.17, [0.8, -2.2, 0.4], ["#ffffff", "#dbe8f8"], 1), wind: () => flakes(190, 0.36, [5.5, -1.3, 1.2], ["#f7a8bd", "#e8b04a"], 2.2) };

  /** Cảnh mới. look: tên giờ, hoặc màu trời riêng của một mini game. near: khoảng sương [gần, xa] nhân với khoảng cách máy quay. Đổi scope thì nhảy ngay, cùng scope thì chuyển dần. */
  air.set = ({ scope, hour = "dusk", weather = "clear", gloomy = false, color = null, near = [4, 12] }) => {
    const id = [scope, hour, weather, gloomy, color].join();
    if (id === key) return;
    const jump = key.split(",")[0] !== scope || !now;
    key = id;
    const look = [...(gloomy ? GLOOMY : HOURS)[hour]];
    if (color) { const t = new THREE.Color(color); look[0] = `#${t.clone().multiplyScalar(0.4).lerp(new THREE.Color("#2c2358"), 0.35).getHexString()}`; look[1] = `#${t.getHexString()}`; look[2] = `#${t.clone().lerp(new THREE.Color("#ffc9a3"), 0.42).getHexString()}`; }
    kind = weather;
    air.near = near;
    to = mood(look, weather);
    if (jump) { now = to; step = 1; paint(now); apply(now); } else { from = now; step = 0; }
  };
  air.weather = () => kind;
  /** Mỗi khung hình: focus là chỗ máy quay nhìn, far là khoảng cách tới đó. Trả về true đúng lúc có sét. */
  air.move = (t, dt, focus, far, pixels, outside) => {
    if (step < 1) {
      step = Math.min(1, step + dt / 5);
      now = from.map((v, k) => v + (to[k] - v) * step);
      apply(now);
      if (t - painted > 0.12 || step === 1) { painted = t; paint(now); }
    }
    const murk = now[24];
    scene.fog.near = far * (air.near[0] + (0.62 - air.near[0]) * murk); scene.fog.far = far * (air.near[1] + (2 - air.near[1]) * murk);
    time.value = t % 3600; scale.value = pixels;
    at.value.copy(focus); box.value.set(far * 2.6, far * 1.1, far * 2.2);
    for (const k in MAKE) {
      const on = outside && (k === "flies" ? now[21] > 0.6 && ["clear", "wind"].includes(kind) : kind === k), m = falls[k] ?? (on ? (falls[k] = MAKE[k]()) : null);
      if (!m) continue;
      const fade = m.material.uniforms.uFade;
      fade.value = outside ? Math.max(0, Math.min(1, fade.value + (on ? dt : -dt) / 2.5)) : 0;
      m.visible = fade.value > 0;
    }
    let struck = false;
    if (outside && kind === "storm") {
      if (!next) next = t + 4 + Math.random() * 5;
      if (t > next) { next = t + 7 + Math.random() * 9; struck = true; if (!reduced()) flash = 1; }
    } else next = 0;
    if (flash > 0) { flash = Math.max(0, flash - dt * 2.2); glow.intensity = now[18] + flash * flash * 2.2; }
    return struck;
  };
  return air;
}
