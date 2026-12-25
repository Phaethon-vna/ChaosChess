/* Đồ họa Rực rỡ cho máy có card rời: bóng chạm mềm ở khe kẽ, đèn tỏa sáng, màu dịu ở chỗ chói, viền ảnh tối nhẹ, mặt bóng phản chiếu. Chỉ tải khi có người bật. */
import * as THREE from "three";

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uStep: { value: new THREE.Vector2() }, uTilt: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uStep; uniform float uTilt; varying vec2 vUv;
    void main() {
      float blur = uTilt * (smoothstep(0.76, 1.0, vUv.y) + 0.6 * smoothstep(0.16, 0.0, vUv.y)); // xa và gần thì nhòe như chụp mô hình
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (blur > 0.02) {
        for (int k = 1; k < 13; k++) { float a = float(k) * 2.4, r = sqrt(float(k) / 12.0); c += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r * blur * uStep).rgb; }
        c /= 13.0;
      }
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.02);
      c *= 1.0 - 0.24 * smoothstep(0.45, 1.05, length((vUv - 0.5) * vec2(1.25, 1.1)));
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; // trời chuyển màu không bị sọc
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Tên card đồ họa trình duyệt đang dùng; trình duyệt giấu thì trả về chuỗi rỗng. */
export function cardName(renderer) {
  const gl = renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
  return String((info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || "").replace(/^ANGLE \([^,]*, |\s*(\(0x|Direct3D|OpenGL|,).*$/g, "");
}
export const isStrong = (name) => /geforce|nvidia|[rg]tx|radeon (rx|pro)|\barc\b.*\d|apple m\d+ (pro|max|ultra)/i.test(name);

/** Dựng dây chuyền hậu kỳ. Trả về { draw, resize, stop }. */
export async function makeFilm(renderer, scene, camera) {
  const from = (file) => import(`three/addons/${file}.js`);
  const [{ EffectComposer }, { Pass, FullScreenQuad }, { GTAOPass }, { UnrealBloomPass }, { ShaderPass }, { OutputPass }, { CopyShader }, { RoomEnvironment }] = await Promise.all(["postprocessing/EffectComposer", "postprocessing/Pass", "postprocessing/GTAOPass", "postprocessing/UnrealBloomPass", "postprocessing/ShaderPass", "postprocessing/OutputPass", "shaders/CopyShader", "environments/RoomEnvironment"].map(from));

  /** Vẽ cảnh có khử răng cưa vào một tấm riêng rồi mới đưa cho các bước sau, để các bước đó khỏi phải gánh khử răng cưa. */
  class Shot extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
      this.sheet = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
      this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ ...CopyShader, uniforms: { tDiffuse: { value: this.sheet.texture }, opacity: { value: 1 } }, depthTest: false, depthWrite: false }));
    }
    setSize(w, h) { this.sheet.setSize(w, h); }
    render(r, _, out) { r.setRenderTarget(this.sheet); r.render(scene, camera); r.setRenderTarget(out); this.quad.render(r); }
    dispose() { this.sheet.dispose(); this.quad.material.dispose(); this.quad.dispose(); }
  }
  /** Bóng khe kẽ, màn hình lớn thì tính ở nửa độ phân giải; bỏ qua biển tên, khói, nước và mọi thứ trong suốt. */
  class Nook extends GTAOPass {
    setSize(w, h) { const k = w * h > 3e6 ? 0.5 : 1; super.setSize(Math.ceil(w * k), Math.ceil(h * k)); }
    overrideVisibility() {
      super.overrideVisibility();
      this.sky = this.scene.background; this.scene.background = null; // không thì tấm trời bị vẽ thành một miếng vuông giữa cảnh
      this.scene.traverse((o) => { if (o.isSprite || o.material?.transparent || o.material?.isShaderMaterial) o.visible = false; });
    }
    restoreVisibility() { super.restoreVisibility(); this.scene.background = this.sky; }
  }
  const film = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
  const nook = new Nook(scene, camera, 1, 1), bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.55, 1), grade = new ShaderPass(GRADE);
  nook.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.2, thickness: 1.2, scale: 1.15, samples: 12, screenSpaceRadius: false });
  nook.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
  nook.blendIntensity = 0.85;
  const passes = [new Shot(), nook, bloom, new OutputPass(), grade];
  passes.forEach((p) => film.addPass(p));
  renderer.toneMapping = THREE.NeutralToneMapping;
  const maker = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment(), shine = maker.fromScene(room, 0.04);
  room.dispose(); maker.dispose();
  scene.environment = shine.texture;
  const resize = () => {
    film.setPixelRatio(renderer.getPixelRatio()); film.setSize(innerWidth, innerHeight);
    grade.uniforms.uStep.value.set(6.5 / innerWidth, 6.5 / innerHeight);
  };
  resize();
  return {
    resize,
    /** night: trời tối tới đâu (0-1), tilt: nhòe hai mép trên dưới tới đâu (0-1). */
    draw(night, tilt) {
      bloom.strength = 0.1 + night * 0.4; bloom.threshold = 1.15 - night * 0.45; // ban ngày ô trắng không được lóa
      scene.environmentIntensity = 0.2 - night * 0.08;
      renderer.toneMappingExposure = 0.94;
      grade.uniforms.uTilt.value = tilt;
      film.render();
    },
    stop() {
      renderer.toneMapping = THREE.NoToneMapping;
      scene.environment = null;
      passes.forEach((p) => p.dispose?.());
      film.dispose(); shine.dispose();
    },
  };
}
