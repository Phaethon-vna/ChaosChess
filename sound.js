/* Âm thanh: nhạc nền, tiếng môi trường và hiệu ứng, tổng hợp hết bằng WebAudio nên không cần file. */
export const audio = { last: {}, settings: null, hush: false }; // hush: SoundCloud đang phát nên nhạc của game im

/** Dựng các kênh âm thanh trên một context; context ảo (OfflineAudioContext) cũng dùng được để đo. */
export function wire(ctx) {
  const limit = ctx.createDynamicsCompressor();
  limit.connect(ctx.destination);
  audio.ctx = ctx;
  for (const k of ["sfx", "music", "ambient"]) (audio[k] = ctx.createGain()).connect(limit);
  const n = (audio.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)).getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  applyVolume();
}
export function startAudio() {
  if (audio.ctx) return void audio.ctx.resume();
  wire(new AudioContext());
  setInterval(tick, 60);
}
export function applyVolume() {
  if (!audio.ctx) return;
  const s = audio.settings, all = s.mute ? 0 : s.master / 100;
  audio.sfx.gain.value = all * (s.sfx / 100) * 1.4;
  audio.music.gain.value = all * (s.music / 100) * 0.42;
  audio.ambient.gain.value = all * (s.ambient / 100) * 1.8;
}

/* ---------- viên gạch âm thanh ---------- */
function envelope(node, dur, v, at, bus, attack) {
  const g = audio.ctx.createGain(), t = audio.ctx.currentTime + at;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + Math.min(attack, dur / 2));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  node.connect(g).connect(bus);
  return t;
}
function tone(freq, dur, { type = "triangle", v = 0.25, to = freq, at = 0, bus = audio.sfx, attack = 0.008 } = {}) {
  const o = audio.ctx.createOscillator(), t = envelope(o, dur, v, at, bus, attack);
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  o.start(t);
  o.stop(t + dur);
}
function hiss(dur, { v = 0.25, from = 2000, to = from, at = 0, kind = "lowpass", bus = audio.sfx, attack = 0.008, q = 1 } = {}) {
  const b = audio.ctx.createBufferSource(), f = audio.ctx.createBiquadFilter(), t = envelope(b.connect(f), dur, v, at, bus, attack);
  b.buffer = audio.noise;
  b.loop = true;
  f.type = kind;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  b.start(t, Math.random());
  b.stop(t + dur);
}
const notes = (list, gap, opt) => list.forEach((f, i) => tone(f, gap * 1.8, { ...opt, at: (opt?.at ?? 0) + i * gap }));
const thud = (at = 0, v = 0.4) => tone(150, 0.16, { to: 45, type: "sine", v, at });
const clang = (f, at = 0, v = 0.12) => [1, 1.51, 2.37].forEach((k, i) => tone(f * k, 0.45 - i * 0.1, { type: "square", v: v / (i + 1), at }));
const cheer = (dur = 1.6, v = 0.2) => { hiss(dur, { from: 900, to: 1500, v, kind: "bandpass", attack: 0.3, q: 0.7 }); for (let i = 0; i < 14; i++) hiss(0.03, { at: 0.15 + Math.random() * dur * 0.7, from: 1800, v: v * 0.8, kind: "bandpass" }); };
const roll = (n, gap, v = 0.16) => { for (let i = 0; i < n; i++) hiss(0.05, { at: i * gap, from: 1900, v: v * (0.5 + (0.5 * i) / n), kind: "bandpass" }); };

/* ---------- hiệu ứng ---------- */
const SFX = {
  // giao diện
  click: () => tone(720, 0.05, { type: "square", v: 0.06 }),
  pop: () => { tone(420, 0.07, { to: 900, type: "sine", v: 0.2 }); tone(1250, 0.05, { type: "sine", v: 0.08, at: 0.06 }); },
  nope: () => { tone(190, 0.07, { type: "square", v: 0.07 }); tone(150, 0.1, { type: "square", v: 0.07, at: 0.08 }); },
  card: () => { hiss(0.12, { from: 1200, to: 5200, v: 0.12, kind: "bandpass" }); tone(900, 0.05, { v: 0.05, at: 0.1 }); },
  join: () => notes([523, 784, 1047], 0.08, { type: "sine", v: 0.2 }),
  leave: () => notes([784, 523], 0.11, { type: "sine", v: 0.16 }),
  ready: () => notes([880, 1175], 0.06, { v: 0.16 }),
  tick: () => { tone(1500, 0.035, { type: "square", v: 0.09 }); tone(1100, 0.03, { type: "square", v: 0.05, at: 0.09 }); },
  /** Giọng ríu rít riêng của từng con vật, chỉ khác cao độ và nhịp. */
  voice: (i = 0) => { const f = 260 + ((i * 97) % 11) * 55; for (let k = 0; k < 2 + (i % 2); k++) { const up = (i + k) % 2 ? 1.35 : 0.8; tone(f * (1 + k * 0.12), 0.12, { type: "sawtooth", to: f * up, v: 0.07, at: k * 0.12 }); tone(f * 2 * (1 + k * 0.12), 0.11, { type: "sine", to: f * 2 * up, v: 0.12, at: k * 0.12 }); } },
  // bàn cờ
  hop: (i = 0) => { const f = 360 * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12); tone(f, 0.09, { to: f * 1.6, v: 0.16 }); },
  dice: () => { for (let i = 0; i < 8; i++) hiss(0.04, { at: i * 0.1 + Math.random() * 0.04, from: 2600 + Math.random() * 1600, v: 0.3, kind: "bandpass" }); thud(0.84, 0.2); },
  turn: () => notes([659, 880], 0.12),
  fork: () => notes([587, 740, 587], 0.09, { type: "sine" }),
  coin: () => notes([988, 1319], 0.07, { type: "square", v: 0.08 }),
  lose: () => { tone(320, 0.35, { type: "sawtooth", to: 110, v: 0.1 }); hiss(0.08, { v: 0.12, from: 3000, kind: "bandpass" }); },
  buy: () => { notes([523, 659, 784], 0.08); hiss(0.07, { from: 5000, v: 0.18, kind: "highpass", at: 0.26 }); tone(2093, 0.4, { type: "sine", v: 0.14, at: 0.26 }); },
  build: () => { for (const at of [0, 0.15, 0.3]) { hiss(0.05, { from: 1600, v: 0.35, kind: "bandpass", at }); tone(210, 0.07, { type: "square", to: 150, v: 0.1, at }); } notes([784, 1047], 0.08, { at: 0.45 }); },
  bankrupt: () => { notes([392, 370, 349, 262], 0.24, { type: "sawtooth", v: 0.1 }); thud(1, 0.5); },
  treasure: () => { hiss(0.25, { from: 500, to: 250, v: 0.2, kind: "bandpass" }); notes([659, 784, 988, 1319, 1568, 1976], 0.065, { type: "sine", v: 0.2, at: 0.15 }); },
  event: () => notes([392, 370, 523], 0.11, { type: "sine" }),
  chance: () => { notes([523, 622, 740, 880], 0.06, { type: "sine", v: 0.18 }); tone(1175, 0.4, { type: "sine", v: 0.16, at: 0.3 }); },
  life: () => notes([523, 784, 659, 1047], 0.1, { type: "sine", v: 0.2 }),
  job: () => { hiss(0.04, { from: 2600, v: 0.25, kind: "bandpass" }); hiss(0.04, { from: 1900, v: 0.25, kind: "bandpass", at: 0.09 }); notes([523, 698, 880], 0.09, { at: 0.18 }); },
  gift: () => notes([784, 988, 1175, 1568], 0.06, { type: "sine" }),
  tax: () => { hiss(0.05, { from: 4000, v: 0.25, kind: "highpass" }); clang(1250, 0.08, 0.07); tone(300, 0.3, { to: 150, type: "sawtooth", v: 0.08, at: 0.2 }); },
  rich: () => { for (let i = 0; i < 6; i++) tone(2000 - i * 160, 0.07, { type: "square", v: 0.06, at: i * 0.07 }); tone(260, 0.4, { to: 110, type: "sawtooth", v: 0.1, at: 0.42 }); },
  salary: () => { for (let i = 0; i < 7; i++) tone(1150 + (i % 3) * 190, 0.08, { type: "square", v: 0.06, at: i * 0.065 }); tone(1568, 0.4, { type: "sine", v: 0.14, at: 0.46 }); },
  award: () => { roll(16, 0.045); notes([523, 659, 784, 1047], 0.1, { type: "square", v: 0.1, at: 0.75 }); },
  jail: () => { clang(330); clang(290, 0.22); thud(0.24, 0.35); },
  arena: () => { for (const at of [0, 0.2]) { tone(349, 0.17, { type: "sawtooth", v: 0.1, at }); tone(523, 0.17, { type: "sawtooth", v: 0.08, at }); } tone(466, 0.6, { type: "sawtooth", v: 0.1, at: 0.4 }); tone(698, 0.6, { type: "sawtooth", v: 0.09, at: 0.4 }); },
  ladder: () => { tone(180, 1.3, { to: 540, type: "sawtooth", v: 0.05, attack: 0.2 }); for (let i = 0; i < 8; i++) hiss(0.03, { at: i * 0.15, from: 1500, v: 0.12, kind: "bandpass" }); tone(1319, 0.4, { type: "sine", v: 0.15, at: 1.2 }); },
  slide: () => { tone(1250, 0.95, { to: 260, type: "sine", v: 0.17 }); hiss(0.9, { from: 3200, to: 600, v: 0.1, kind: "bandpass" }); },
  hole: () => { tone(700, 1, { to: 55, type: "sine", v: 0.25 }); tone(710, 1, { to: 60, type: "triangle", v: 0.12 }); hiss(1, { from: 3000, to: 120, v: 0.16, kind: "bandpass", q: 4 }); },
  casino: () => { for (let i = 0; i < 9; i++) tone(700 + (i % 3) * 220, 0.06, { type: "square", v: 0.06, at: i * 0.07 }); notes([784, 1047], 0.12, { at: 0.7 }); },
  tunnel: () => { hiss(1, { from: 300, to: 1800, v: 0.3, kind: "bandpass", attack: 0.4, q: 2 }); tone(160, 0.9, { to: 420, type: "sine", v: 0.16 }); },
  police: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 660 : 880, 0.24, { type: "square", v: 0.07, at: i * 0.24 }); },
  wallet: () => { SFX.swap(); for (let i = 0; i < 5; i++) tone(1200 + i * 90, 0.05, { type: "square", v: 0.05, at: 0.4 + i * 0.06 }); },
  fiesta: () => { cheer(1, 0.14); notes([523, 659, 784, 1047], 0.09, { type: "square", v: 0.08 }); },
  tw_taxman: () => { SFX.tax(); notes([392, 370, 349, 330], 0.15, { type: "triangle", v: 0.18, at: 0.3 }); },
  tw_robbers: () => { tone(120, 1.2, { to: 340, type: "sawtooth", v: 0.08, attack: 0.2 }); for (let i = 0; i < 8; i++) tone(1300 + (i % 3) * 150, 0.05, { type: "square", v: 0.05, at: 0.8 + i * 0.07 }); },
  tw_shuffle: () => { for (let i = 0; i < 12; i++) tone(200 + ((i * 7) % 12) * 90, 0.09, { type: "square", v: 0.06, at: i * 0.07 }); thud(0.9, 0.6); }, // tiếng xáo bài rồi đập bàn
  tw_karaoke: () => { notes([523, 587, 659, 523, 784, 740], 0.16, { type: "triangle", v: 0.14 }); tone(300, 0.5, { to: 180, type: "sawtooth", v: 0.06, at: 1 }); }, // hát rồi lạc tông
  tw_tiktok: () => { notes([784, 988, 784, 988, 1175], 0.07, { type: "square", v: 0.07 }); cheer(0.9, 0.5); },
  tw_lixi: () => { for (let i = 0; i < 8; i++) tone(1100 + (i % 4) * 160, 0.06, { type: "sine", v: 0.12, at: i * 0.08 }); },
  tw_slowmo: () => tone(400, 1.4, { to: 90, type: "triangle", v: 0.18 }),
  tw_elevator: () => { notes([523, 659, 784], 0.12, { type: "sine", v: 0.15 }); tone(700, 0.9, { to: 120, type: "sawtooth", v: 0.06, at: 0.4 }); thud(1.3, 0.5); }, // ting rồi rơi
  tw_bill: () => { SFX.tax(); for (let i = 0; i < 6; i++) tone(1500, 0.03, { type: "square", v: 0.05, at: 0.3 + i * 0.07 }); },
  quest: () => { thud(0, 0.6); notes([330, 392, 494, 659], 0.12, { type: "triangle", v: 0.14, at: 0.15 }); }, // mật lệnh lộ ra
  verdict: () => { thud(0, 0.8); thud(0.35, 0.8); notes([220, 208, 165], 0.35, { type: "triangle", v: 0.14, at: 0.6 }); }, // hai tiếng búa tòa
  era: () => { for (let i = 0; i < 3; i++) thud(i * 0.45, 0.7); tone(110, 2.2, { to: 82, type: "sawtooth", v: 0.1, attack: 0.3 }); notes([196, 185, 147], 0.4, { type: "triangle", v: 0.14, at: 0.5 }); }, // ba tiếng trống và tù và
  tw_enclose: () => { for (let i = 0; i < 6; i++) thud(i * 0.16, 0.4); },
  tw_partition: () => { thud(0, 0.8); hiss(0.7, { from: 2600, to: 300, v: 0.35 }); },
  tw_recoin: () => { for (let i = 0; i < 9; i++) tone(1500 - i * 110, 0.06, { type: "sine", v: 0.12, at: i * 0.08 }); },
  tw_plague: () => { for (let i = 0; i < 3; i++) tone(196, 0.7, { type: "sine", v: 0.16, at: i * 0.6 }); }, // chuông báo tang
  tw_annul: () => { notes([523, 494, 440, 349], 0.22, { type: "triangle", v: 0.15 }); thud(1, 0.6); },
  tw_changeling: () => { notes([1047, 1319, 1175, 1568, 1397], 0.12, { type: "sine", v: 0.1 }); },
  tw_draft: () => { for (let i = 0; i < 8; i++) thud(i * 0.14, i % 4 ? 0.3 : 0.6); notes([392, 392, 523], 0.16, { type: "square", v: 0.06, at: 0.6 }); },
  tw_jungle: () => { for (let i = 0; i < 5; i++) tone(180 + (i % 2) * 70, 0.16, { type: "sawtooth", v: 0.08, at: i * 0.17 }); },
  tw_breach: () => { thud(0, 0.7); thud(0.6, 0.8); thud(1.2, 1); hiss(1, { from: 900, to: 90, v: 0.5 }); },
  tw_hastings: () => { SFX.era(); notes([392, 523, 659, 784], 0.14, { type: "square", v: 0.07, at: 1.4 }); },
  tw_waterloo: () => { for (let i = 0; i < 5; i++) { thud(i * 0.3, 0.9); hiss(0.4, { from: 900, to: 80, v: 0.4, at: i * 0.3 }); } }, // đại bác
  tw_monasteries: () => { for (let i = 0; i < 4; i++) tone(262, 1, { type: "sine", v: 0.13, at: i * 0.4 }); thud(1.7, 0.9); },
  tw_blitz: () => { for (let i = 0; i < 2; i++) { tone(300, 0.8, { to: 620, type: "sawtooth", v: 0.06, at: i * 1.5 }); tone(620, 0.7, { to: 300, type: "sawtooth", v: 0.06, at: i * 1.5 + 0.8 }); } }, // còi báo động
  tw_luddite: () => { for (let i = 0; i < 6; i++) { thud(i * 0.22, 0.6); tone(900 + i * 60, 0.05, { type: "square", v: 0.06, at: i * 0.22 }); } },
  tw_magna: () => { hiss(0.9, { from: 2400, to: 3200, v: 0.12, kind: "bandpass" }); thud(1, 0.8); notes([392, 494, 587], 0.2, { type: "triangle", v: 0.14, at: 1.1 }); }, // bút viết rồi đóng dấu
  tw_danegeld: () => { tone(98, 1.4, { to: 131, type: "sawtooth", v: 0.1, attack: 0.3 }); SFX.tax(); },
  tw_ration: () => { for (let i = 0; i < 4; i++) thud(i * 0.25, 0.35); notes([440, 392], 0.2, { type: "triangle", v: 0.14, at: 1 }); },
  tw_beeching: () => { notes([784, 932], 0.3, { type: "square", v: 0.06 }); thud(0.8, 1); }, // còi tàu rồi nhát rìu
  tw_trainrob: () => { for (let i = 0; i < 8; i++) hiss(0.08, { from: 1200, v: 0.25, at: i * 0.16 }); notes([932, 784], 0.25, { type: "square", v: 0.06, at: 1.3 }); },
  tw_abdicate: () => { notes([523, 659, 784, 1047], 0.2, { type: "sine", v: 0.14 }); thud(1.1, 0.7); },
  tw_beerflood: () => { thud(0, 0.9); hiss(2, { from: 400, to: 1400, v: 0.4, kind: "bandpass", attack: 0.2 }); },
  tw_stink: () => { tone(150, 1.1, { to: 70, type: "sawtooth", v: 0.1 }); for (let i = 0; i < 5; i++) tone(260 + (i % 2) * 90, 0.08, { to: 480, type: "sine", v: 0.1, at: 0.6 + i * 0.18 }); },
  tw_calendar: () => { for (let i = 0; i < 11; i++) tone(i % 2 ? 1200 : 1500, 0.04, { type: "square", v: 0.07, at: i * 0.09 }); thud(1.1, 0.5); }, // mười một tiếng tích tắc
  tw_puritan: () => { notes([659, 659, 659], 0.14, { type: "sine", v: 0.14 }); thud(0.6, 0.9); tone(147, 0.8, { type: "sawtooth", v: 0.08, at: 0.6 }); }, // chuông Giáng sinh bị chặn ngang
  tw_polltax: () => { SFX.tax(); for (let i = 0; i < 3; i++) thud(0.6 + i * 0.2, 0.6); },
  tw_ghost: () => { tone(220, 1.6, { to: 330, type: "sine", v: 0.12, attack: 0.4 }); tone(233, 1.6, { to: 311, type: "sine", v: 0.1, attack: 0.4 }); thud(1.4, 0.6); }, // u u rồi sập
  tw_zoo: () => { for (let i = 0; i < 6; i++) thud(i * 0.2, 0.4); tone(300, 0.5, { to: 900, type: "sawtooth", v: 0.08, at: 0.3 }); },
  tw_itemrain: () => { for (let i = 0; i < 10; i++) tone(900 + (i * 5 % 7) * 110, 0.07, { type: "sine", v: 0.12, at: i * 0.1 }); },
  tw_flash: () => { notes([659, 784, 988, 1319], 0.08, { type: "square", v: 0.08 }); cheer(0.8, 0.1); },
  tw_tailwind: () => { hiss(1.6, { from: 500, to: 2400, v: 0.3, kind: "bandpass", attack: 0.5, q: 2 }); },
  thief: () => notes([220, 262, 247, 208, 220], 0.12, { type: "square", v: 0.07 }),
  swap: () => { tone(420, 0.35, { to: 1050, type: "sine", v: 0.2 }); tone(1050, 0.35, { to: 420, type: "sine", v: 0.2, at: 0.18 }); },
  landswap: () => { hiss(0.12, { from: 2500, v: 0.2, kind: "bandpass" }); hiss(0.12, { from: 1700, v: 0.2, kind: "bandpass", at: 0.16 }); notes([587, 440, 587], 0.09, { at: 0.28 }); },
  back: () => notes([740, 622, 523, 415], 0.09, { type: "square", v: 0.07 }),
  meteor: () => { tone(1700, 0.7, { to: 180, type: "sawtooth", v: 0.09 }); hiss(0.7, { from: 5000, to: 500, v: 0.14, kind: "bandpass" }); hiss(0.6, { from: 1100, to: 50, v: 0.5, at: 0.68 }); thud(0.68, 0.5); },
  revolution: () => { for (const at of [0, 0.25, 0.5, 0.625]) hiss(0.06, { from: 1700, v: 0.25, kind: "bandpass", at }); notes([392, 392, 523, 659], 0.16, { type: "sawtooth", v: 0.09, at: 0.1 }); },
  freeze: () => { notes([2093, 1760, 2349, 1976], 0.05, { type: "sine", v: 0.15 }); hiss(0.5, { from: 6000, to: 2500, v: 0.09, kind: "highpass" }); },
  // vật phẩm
  fire: () => { hiss(0.6, { from: 400, to: 4000, v: 0.2, kind: "bandpass" }); tone(200, 0.6, { to: 900, type: "sawtooth", v: 0.06 }); },
  punch: () => { hiss(0.14, { from: 700, to: 2600, v: 0.2, kind: "bandpass" }); tone(230, 0.16, { to: 60, type: "square", v: 0.22, at: 0.13 }); hiss(0.08, { v: 0.35, at: 0.13 }); },
  magnet: () => { for (let i = 0; i < 6; i++) tone(170 + i * 26, 0.12, { type: "square", v: 0.06, at: i * 0.09 }); tone(95, 0.65, { type: "sawtooth", to: 170, v: 0.08 }); },
  ice: () => SFX.freeze(),
  hammer: () => { hiss(0.2, { from: 500, to: 1900, v: 0.14, kind: "bandpass" }); clang(440, 0.2, 0.16); thud(0.2, 0.5); },
  mine: () => notes([1200, 1200, 1500], 0.11, { type: "square", v: 0.07 }),
  boost: () => { notes([440, 554, 659, 880, 1109], 0.055, { type: "square", v: 0.07 }); hiss(0.4, { from: 600, to: 5000, v: 0.12, kind: "bandpass" }); },
  block: () => { tone(1400, 0.4, { type: "square", to: 1380, v: 0.08 }); tone(2110, 0.3, { v: 0.12 }); },
  // tình huống cả bàn
  tw_chase: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 620 : 830, 0.24, { type: "square", v: 0.07, at: i * 0.24 }); },
  tw_storm: () => { hiss(2.2, { from: 300, to: 1500, v: 0.35, kind: "bandpass", attack: 0.7, q: 3 }); tone(120, 1.9, { to: 240, type: "sawtooth", v: 0.05, attack: 0.6 }); },
  tw_quake: () => { hiss(2, { from: 220, to: 50, v: 0.7, attack: 0.15 }); for (let i = 0; i < 9; i++) thud(i * 0.17 + Math.random() * 0.08, 0.35); },
  tw_stock: () => { for (let i = 0; i < 12; i++) tone(500 + Math.random() * 1300, 0.06, { type: "square", v: 0.06, at: i * 0.07 }); },
  tw_bags: () => { SFX.swap(); notes([659, 784, 988], 0.07, { at: 0.5 }); },
  tw_mines: () => { for (let i = 0; i < 6; i++) tone(1300, 0.05, { type: "square", v: 0.07, at: 0.5 * (1 - 0.72 ** i) / 0.28 }); hiss(0.6, { from: 1200, to: 60, v: 0.45, at: 1.65 }); },
  tw_speed: () => { tone(180, 0.9, { to: 1150, type: "sawtooth", v: 0.09 }); notes([659, 784, 988, 1319], 0.06, { type: "square", v: 0.08, at: 0.75 }); },
  tw_reverse: () => { tone(900, 0.5, { to: 130, type: "sawtooth", v: 0.1 }); tone(130, 0.5, { to: 900, type: "triangle", v: 0.16, at: 0.5 }); },
  tw_boom: () => { SFX.salary(); notes([523, 659, 784, 1047], 0.09, { type: "square", v: 0.08, at: 0.5 }); },
  tw_strike: () => { SFX.revolution(); cheer(1.2, 0.14); },
  tw_aura: () => { notes([392, 523, 659, 784, 1047], 0.16, { type: "sawtooth", v: 0.06 }); tone(98, 1.4, { type: "sine", v: 0.2, attack: 0.3 }); },
  tw_sixseven: () => { for (const at of [0, 0.5]) { tone(660, 0.18, { type: "square", v: 0.09, at }); tone(784, 0.22, { type: "square", v: 0.09, at: at + 0.2 }); } cheer(1, 0.18); },
  tw_npc: () => { for (let i = 0; i < 6; i++) tone(440, 0.09, { type: "square", v: 0.07, at: i * 0.2 }); },
  tw_sigma: () => { tone(82, 1.6, { type: "sawtooth", v: 0.1, attack: 0.1 }); for (let i = 0; i < 4; i++) thud(i * 0.4, 0.6); },
  tw_scam: () => { notes([1047, 1319, 1568, 2093], 0.07, { type: "square", v: 0.08 }); notes([330, 262, 196], 0.2, { type: "triangle", v: 0.18, at: 0.8 }); },
  tw_cat: () => { tone(700, 0.45, { to: 1000, type: "triangle", v: 0.16 }); clang(700, 0.7); clang(520, 0.95); thud(1.1, 0.5); }, // meo rồi loảng xoảng
  tw_gacha: () => { for (let i = 0; i < 14; i++) tone(500 + i * 60, 0.05, { type: "square", v: 0.06, at: i * 0.06 }); notes([1047, 1319, 1568], 0.12, { at: 0.95 }); },
  tw_fomo: () => { for (let i = 0; i < 9; i++) tone(880, 0.06, { type: "square", v: 0.07, at: 1.2 * (1 - 0.8 ** i) }); SFX.coin(); },
  tw_grass: () => { hiss(1.2, { from: 3000, to: 5000, v: 0.2, kind: "bandpass", attack: 0.3 }); notes([1568, 1760, 1568, 2093], 0.12, { type: "sine", v: 0.12, at: 0.3 }); },
  tw_glitch: () => { for (let i = 0; i < 10; i++) tone(120 + ((i * 733) % 1700), 0.06, { type: "square", v: 0.08, at: i * 0.08 }); tone(60, 0.6, { type: "sawtooth", v: 0.14, at: 0.85 }); },
  tw_copy: () => { for (const at of [0, 0.35]) { hiss(0.28, { from: 900, to: 2600, v: 0.3, kind: "bandpass", at }); tone(1200, 0.06, { type: "square", v: 0.07, at: at + 0.28 }); } },
  tw_donate: () => { SFX.coin(); notes([784, 988, 1175, 1568], 0.1, { type: "sine", v: 0.18, at: 0.15 }); cheer(0.9, 0.12); },
  tw_uturn: () => { tone(300, 0.35, { to: 1200, type: "square", v: 0.08 }); tone(1200, 0.35, { to: 300, type: "square", v: 0.08, at: 0.38 }); thud(0.8, 0.5); },
  tw_plot: () => { for (const [f, at] of [[196, 0], [185, 0.35], [147, 0.7]]) { tone(f, 0.5, { type: "sawtooth", v: 0.1, at }); tone(f * 1.5, 0.5, { type: "sawtooth", v: 0.07, at }); } thud(0.72, 0.7); }, // ta ta tà
  tw_butler: () => { for (const at of [0, 0.22, 0.44]) thud(at, 0.5); tone(330, 1, { to: 262, type: "sine", v: 0.12, at: 0.7, attack: 0.2 }); notes([784, 988], 0.12, { type: "sine", v: 0.16, at: 1.3 }); }, // gõ cửa ba tiếng
  tw_fog: () => { hiss(2.4, { from: 200, to: 500, v: 0.3, kind: "bandpass", attack: 0.9 }); tone(98, 1.6, { type: "sawtooth", v: 0.08, attack: 0.3, at: 0.3 }); }, // còi tàu trong sương
  tw_wager: () => { SFX.dice(); notes([330, 311, 330, 392], 0.14, { type: "triangle", v: 0.16, at: 0.6 }); },
  tw_jack: () => { for (let i = 0; i < 6; i++) hiss(0.05, { from: 1200, v: 0.25, kind: "bandpass", at: i * 0.17 }); notes([330, 262, 208], 0.13, { type: "triangle", v: 0.18, at: 1.05 }); }, // rón rén
  tw_tea: () => { for (const at of [0, 0.18, 0.4]) tone(2300, 0.25, { type: "sine", v: 0.12, at }); hiss(0.8, { from: 900, to: 2200, v: 0.18, kind: "bandpass", at: 0.6 }); }, // leng keng thìa rồi rót trà
  tw_seance: () => { for (const [f, at] of [[196, 0], [233, 0.35], [277, 0.7], [330, 1.05]]) tone(f, 1.6, { to: f * 1.06, type: "sine", v: 0.1, at, attack: 0.4 }); },
  tw_bigben: () => { for (const [f, at] of [[330, 0], [262, 0.4], [294, 0.8], [196, 1.2]]) { tone(f, 1.6, { type: "sine", v: 0.16, at }); tone(f * 2.76, 0.8, { type: "sine", v: 0.05, at }); } },
  tw_headless: () => { for (let i = 0; i < 9; i++) thud(i * 0.15 + (i % 3 === 2 ? 0.05 : 0), 0.4); clang(520, 1.5); },
  tw_curse: () => { notes([294, 311, 370, 311, 294, 220], 0.16, { type: "triangle", v: 0.18 }); hiss(1.6, { from: 300, to: 90, v: 0.35, attack: 0.4, at: 0.5 }); },
  tw_masquerade: () => { notes([523, 659, 784, 494, 622, 740, 523], 0.17, { type: "triangle", v: 0.16 }); SFX.swap(); },
  tw_ghosttrain: () => { for (const f of [330, 392, 466]) tone(f, 1.1, { to: f * 0.92, type: "square", v: 0.05, attack: 0.08 }); for (let i = 0; i < 8; i++) hiss(0.09, { from: 700, v: 0.3, kind: "bandpass", at: 1 + i * 0.13 }); },
  tw_lightning: () => { for (const at of [0, 0.45, 0.8]) { hiss(0.09, { from: 6000, to: 900, v: 0.5, kind: "highpass", at }); hiss(0.9, { from: 220, to: 50, v: 0.6, at: at + 0.05 }); } },
  tw_poltergeist: () => { for (let i = 0; i < 7; i++) { thud(i * 0.19, 0.3); tone(180 + (i % 2) * 40, 0.12, { type: "sawtooth", v: 0.05, at: i * 0.19 + 0.08 }); } tone(700, 0.5, { to: 1300, type: "sine", v: 0.12, at: 1.4 }); },
  tw_race: () => { for (const at of [0, 0.4, 0.8]) tone(523, 0.18, { type: "square", v: 0.08, at }); tone(1047, 0.7, { type: "square", v: 0.09, at: 1.2 }); cheer(1.3, 0.16); },
  tw_coup: () => { for (let i = 0; i < 8; i++) hiss(0.06, { from: 1800, v: 0.25, kind: "bandpass", at: i * 0.1 }); notes([392, 392, 523, 659], 0.15, { type: "sawtooth", v: 0.08, at: 0.85 }); },
  tw_monkeys: () => { for (let i = 0; i < 7; i++) tone(620 + (i % 3) * 190, 0.09, { to: 1050 + (i % 2) * 200, type: "square", v: 0.07, at: i * 0.13 }); hiss(0.2, { from: 900, to: 3000, v: 0.2, kind: "bandpass", at: 0.95 }); },
  tw_fruit: () => { for (let i = 0; i < 6; i++) tone(260 + i * 30, 0.1, { to: 130, type: "sine", v: 0.25, at: i * 0.12 }); notes([523, 659, 784, 1047], 0.08, { at: 0.75 }); },
  tw_wave: () => { hiss(2.6, { from: 200, to: 1800, v: 0.5, kind: "lowpass", attack: 1.3 }); hiss(1, { from: 4000, to: 500, v: 0.25, kind: "bandpass", at: 1.5 }); tone(60, 2, { to: 110, type: "sawtooth", v: 0.07, attack: 1 }); },
  tw_chest: () => { hiss(0.8, { from: 500, to: 1500, v: 0.18, kind: "bandpass", attack: 0.3 }); notes([659, 784, 988, 1319, 1568], 0.08, { type: "sine", v: 0.2, at: 0.6 }); },
  tw_blizzard: () => { hiss(2.6, { from: 700, to: 2600, v: 0.35, kind: "bandpass", attack: 0.8, q: 4 }); notes([2093, 1760, 1568], 0.12, { type: "sine", v: 0.12, at: 0.5 }); },
  tw_aurora: () => [523, 659, 784, 988, 1319, 1568].forEach((f, i) => tone(f, 1.6, { type: "sine", v: 0.09, at: i * 0.16, attack: 0.15 })),
  tw_party: () => { cheer(1.4, 0.16); notes([523, 659, 784, 659, 784, 1047], 0.11, { type: "square", v: 0.08 }); },
  tw_customs: () => { SFX.tax(); for (let i = 0; i < 3; i++) thud(0.5 + i * 0.22, 0.4); },
  tw_jobswap: () => { SFX.job(); notes([784, 659, 784, 988], 0.1, { at: 0.5 }); },
  tw_wallets: () => { SFX.swap(); tone(300, 0.5, { to: 900, type: "triangle", v: 0.16, at: 0.5 }); },
  tw_chairs: () => { notes([659, 784, 659, 523, 659, 784], 0.11, { type: "square", v: 0.08 }); tone(220, 0.3, { to: 90, type: "sawtooth", v: 0.1, at: 0.8 }); },
  tw_sneeze: () => { tone(500, 0.55, { to: 1100, type: "sine", v: 0.16 }); hiss(0.35, { from: 4000, to: 400, v: 0.6, at: 0.6 }); thud(0.62, 0.45); },
  tw_builders: () => { for (let i = 0; i < 6; i++) thud(i * 0.18, 0.32); notes([523, 659, 784], 0.09, { at: 1.1 }); },
  tw_deeds: () => { hiss(1.6, { from: 500, to: 2600, v: 0.35, kind: "bandpass", attack: 0.5, q: 3 }); for (let i = 0; i < 8; i++) hiss(0.05, { from: 3000, v: 0.2, kind: "highpass", at: 0.3 + i * 0.14 }); },
  tw_gossip: () => { tone(900, 0.5, { to: 1500, type: "square", v: 0.05 }); notes([392, 440, 392, 330], 0.13, { type: "square", v: 0.07, at: 0.55 }); },
  tw_lotto: () => { for (let i = 0; i < 10; i++) tone(600 + (i % 4) * 150, 0.05, { type: "square", v: 0.06, at: i * 0.09 }); notes([784, 988, 1319, 1568], 0.09, { at: 0.95 }); },
  peel: () => { tone(500, 0.5, { to: 1500, type: "sine", v: 0.18 }); thud(0.55, 0.5); },
  tw_bubble: () => { notes([523, 587, 659, 784, 880, 1047, 1319], 0.08, { type: "square", v: 0.07 }); },
  tw_crash: () => { notes([1047, 880, 698, 523, 392, 262], 0.1, { type: "sawtooth", v: 0.07 }); thud(0.7, 0.6); },
  tw_rumor: () => { for (let i = 0; i < 6; i++) hiss(0.09, { from: 2200 + (i % 3) * 500, v: 0.2, kind: "bandpass", at: i * 0.13 }); tone(740, 0.3, { to: 980, type: "sine", v: 0.14, at: 0.85 }); },
  tw_coins: () => { for (let i = 0; i < 12; i++) tone(1300 + (i * 7 % 5) * 160, 0.09, { type: "square", v: 0.05, at: i * 0.07 }); },
  tw_peels: () => { hiss(0.5, { from: 800, to: 200, v: 0.4 }); for (let i = 0; i < 5; i++) tone(420, 0.2, { to: 900, type: "sine", v: 0.12, at: 0.4 + i * 0.13 }); },
  tw_gather: () => { tone(90, 1.3, { to: 480, type: "sawtooth", v: 0.09, attack: 0.3 }); thud(1.35, 0.6); },
  tw_drunk: () => { tone(440, 0.5, { to: 360, type: "triangle", v: 0.16 }); tone(360, 0.5, { to: 470, type: "triangle", v: 0.16, at: 0.5 }); tone(470, 0.6, { to: 250, type: "triangle", v: 0.16, at: 1 }); },
  tw_kaiju: () => { for (let i = 0; i < 4; i++) thud(i * 0.42, 0.75); tone(330, 0.28, { to: 190, type: "sawtooth", v: 0.13, at: 0.75 }); tone(330, 0.35, { to: 170, type: "sawtooth", v: 0.13, at: 1.15 }); },
  tw_ufo: () => { for (let i = 0; i < 6; i++) tone(i % 2 ? 1250 : 820, 0.22, { to: i % 2 ? 820 : 1250, type: "sine", v: 0.12, at: i * 0.2 }); },
  champ: () => { SFX.award(); cheer(2, 0.18); notes([784, 988, 1175, 1568], 0.12, { type: "square", v: 0.09, at: 0.6 }); },
  tw_karma: () => { SFX.salary(); notes([523, 494, 440, 392], 0.14, { type: "triangle", v: 0.2, at: 0.5 }); },
  // mini game
  chop: () => { hiss(0.05, { from: 1500, v: 0.45, kind: "bandpass" }); tone(260, 0.09, { type: "square", to: 120, v: 0.16 }); },
  meet: () => { notes([587, 784], 0.09, { type: "sine", v: 0.2 }); notes([494, 659, 494], 0.09, { type: "triangle", v: 0.18, at: 0.24 }); },
  clink: () => { [2600, 3300, 4100, 5200].forEach((f, i) => tone(f, 0.16, { type: "triangle", v: 0.1, at: i * 0.03 })); hiss(0.25, { from: 7000, to: 3000, v: 0.2, kind: "highpass" }); },
  flush: () => { hiss(1.3, { from: 2400, to: 260, v: 0.28, kind: "bandpass" }); tone(240, 1, { to: 70, type: "sine", v: 0.12, at: 0.2 }); },
  fart: () => { for (let i = 0; i < 9; i++) tone(120 - i * 4 + (i % 2) * 22, 0.06, { type: "sawtooth", v: 0.15, at: i * 0.05 }); },
  sudden: () => { for (let i = 0; i < 3; i++) { tone(466, 0.22, { type: "sawtooth", v: 0.1, at: i * 0.3 }); tone(330, 0.22, { type: "sawtooth", v: 0.09, at: i * 0.3 }); } thud(0, 0.4); },
  thunder: () => { hiss(0.25, { from: 5000, to: 700, v: 0.3, at: 0.35, bus: audio.ambient }); hiss(3, { from: 420, to: 60, v: 0.75, at: 0.45, attack: 0.08, bus: audio.ambient }); tone(62, 2.2, { to: 34, type: "sine", v: 0.5, at: 0.45, bus: audio.ambient }); },
  boom: () => { hiss(0.5, { from: 1200, to: 60, v: 0.5 }); tone(130, 0.4, { to: 38, type: "sine", v: 0.5 }); },
  jump: () => tone(280, 0.16, { to: 640, v: 0.18 }),
  land: () => { tone(170, 0.08, { to: 80, type: "sine", v: 0.2 }); hiss(0.05, { from: 900, v: 0.1 }); },
  dash: () => hiss(0.18, { from: 900, to: 3800, v: 0.22, kind: "bandpass" }),
  hit: () => { tone(190, 0.2, { type: "square", to: 60, v: 0.2 }); hiss(0.1, { v: 0.3 }); },
  bonk: () => { tone(620, 0.12, { to: 210, type: "sine", v: 0.3 }); hiss(0.04, { from: 1500, v: 0.25, kind: "bandpass" }); },
  splat: () => { hiss(0.16, { from: 2600, to: 500, v: 0.3 }); tone(300, 0.1, { to: 120, type: "sine", v: 0.15 }); },
  pump: () => tone(330, 0.13, { to: 760, type: "sine", v: 0.18 }),
  chirp: () => notes([2300, 2900, 2500], 0.05, { type: "sine", v: 0.12 }),
  gallop: () => { for (const at of [0, 0.09, 0.2]) tone(110, 0.07, { to: 60, type: "sine", v: 0.2, at }); },
  drop: () => notes([1319, 988], 0.06, { type: "sine", v: 0.1 }),
  steal: () => notes([523, 784], 0.06, { type: "square", v: 0.09 }),
  out: () => tone(520, 0.5, { to: 80, type: "sawtooth", v: 0.13 }),
  box_fast: () => SFX.boost(),
  box_shield: () => SFX.block(),
  box_points: () => SFX.treasure(),
  box_freeze: () => SFX.freeze(),
  box_swap: () => SFX.swap(),
  box_slow: () => { tone(260, 0.5, { to: 90, type: "sawtooth", v: 0.1 }); hiss(0.4, { from: 600, to: 200, v: 0.18 }); },
  box_dizzy: () => { for (let i = 0; i < 5; i++) tone(i % 2 ? 480 : 610, 0.12, { to: i % 2 ? 610 : 480, type: "sine", v: 0.16, at: i * 0.1 }); },
  beep: () => tone(520, 0.14, { type: "square", v: 0.12 }),
  getready: () => { roll(14, 0.05, 0.13); notes([392, 523], 0.16, { type: "square", v: 0.08, at: 0.1 }); },
  go: () => { tone(1040, 0.4, { type: "square", v: 0.12 }); tone(1560, 0.35, { type: "square", v: 0.05 }); },
  red: () => tone(160, 0.3, { type: "square", v: 0.16 }),
  tw_dice3: () => { for (let i = 0; i < 12; i++) hiss(0.04, { at: i * 0.07, from: 2400 + Math.random() * 1800, v: 0.3, kind: "bandpass" }); notes([523, 659, 784], 0.1, { at: 0.9, v: 0.16 }); },
  tw_mirror: () => { notes([1568, 1319, 1047, 1319, 1568], 0.08, { type: "sine", v: 0.14 }); tone(2093, 0.6, { type: "sine", v: 0.08, at: 0.4 }); },
  tw_blackout: () => { tone(120, 0.5, { type: "sawtooth", to: 40, v: 0.12 }); hiss(0.06, { from: 3000, v: 0.3, kind: "bandpass", at: 0.05 }); thud(0.5, 0.3); },
  tw_commune: () => { for (let i = 0; i < 8; i++) tone(1300 + (i % 4) * 150, 0.06, { type: "square", v: 0.06, at: i * 0.06 }); notes([392, 523, 659], 0.12, { type: "sine", at: 0.5 }); },
  tw_soulswap: () => { tone(300, 0.7, { type: "sine", to: 900, v: 0.14 }); tone(900, 0.7, { type: "sine", to: 300, v: 0.14 }); },
  tw_giveaway: () => { notes([659, 784, 988, 1319], 0.08, { type: "sine", v: 0.18 }); hiss(0.2, { from: 6000, v: 0.1, kind: "highpass", at: 0.35 }); },
  tw_raid: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 660 : 880, 0.18, { type: "square", v: 0.08, at: i * 0.2 }); clang(330, 0.85); },
  tw_wedding: () => { notes([523, 523, 698, 659, 784], 0.16, { type: "sine", v: 0.16 }); tone(1047, 0.5, { type: "sine", v: 0.12, at: 0.8 }); },
  tw_football: () => { tone(2600, 0.5, { type: "square", to: 2500, v: 0.07 }); cheer(1.2, 0.16); },
  win: () => { notes([523, 659, 784, 1047, 784, 1047], 0.11, { type: "square", v: 0.1 }); cheer(1.5, 0.16); },
  end: () => notes([523, 440, 392], 0.14),
  victory: () => { notes([523, 523, 523, 698, 880, 1047], 0.15, { type: "square", v: 0.1 }); notes([262, 262, 262, 349, 440, 523], 0.15, { type: "sawtooth", v: 0.06 }); cheer(3, 0.22); },
};
/** Món nào chưa có tiếng riêng thì dùng tiếng dự phòng. */
export function sfx(name, arg) {
  if (audio.ctx?.state !== "running" || audio.settings.mute) return;
  play(name, arg);
}
export function play(name, arg) {
  const t = audio.ctx.currentTime;
  if (t - (audio.last[name] ?? -1) < 0.06) return; // nhiều tiếng giống nhau cùng lúc thì chỉ phát một
  audio.last[name] = t;
  (SFX[name] ?? SFX.event)(arg);
}

/* ---------- nhạc nền ---------- */
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
const VOICES = { // nhạc cụ: (tần số, độ dài, độ to, lúc phát, kênh)
  marimba(f, d, v, at, bus) { tone(f, 0.35, { type: "sine", v, at, bus, attack: 0.003 }); tone(f * 4, 0.07, { type: "sine", v: v * 0.35, at, bus, attack: 0.002 }); },
  pluck(f, d, v, at, bus) { tone(f, Math.min(0.5, d + 0.15), { v, at, bus, attack: 0.004 }); tone(f * 2, 0.12, { type: "sine", v: v * 0.3, at, bus }); },
  steel(f, d, v, at, bus) { tone(f, d + 0.25, { type: "sine", v, at, bus, attack: 0.006 }); tone(f * 2.01, d + 0.1, { type: "sine", v: v * 0.45, at, bus }); tone(f * 3, 0.12, { type: "sine", v: v * 0.25, at, bus }); },
  bell(f, d, v, at, bus) { tone(f, 1.6, { type: "sine", v, at, bus, attack: 0.004 }); tone(f * 3.01, 0.6, { type: "sine", v: v * 0.2, at, bus }); },
  lead(f, d, v, at, bus) { tone(f, d * 0.95 + 0.05, { type: "square", v: v * 0.4, at, bus, attack: 0.012 }); tone(f * 1.004, d * 0.95 + 0.05, { v: v * 0.5, at, bus, attack: 0.012 }); },
  guitar(f, d, v, at, bus) { for (const [m, k] of [[1, 0.35], [1.006, 0.25]]) tone(f * m, d * 0.9 + 0.05, { type: "sawtooth", v: v * k, at, bus, attack: 0.005 }); tone(f * 2, d * 0.6, { type: "square", v: v * 0.1, at, bus }); },
  power(f, d, v, at, bus) { tone(f / 2, d * 0.8, { type: "sawtooth", v: v * 0.6, at, bus, attack: 0.003 }); tone(f * 0.75, d * 0.8, { type: "sawtooth", v: v * 0.4, at, bus, attack: 0.003 }); }, // hợp âm quãng năm kiểu rock
};
const DRUMS = {
  k: (at, bus) => tone(140, 0.2, { to: 42, type: "sine", v: 0.55, at, bus }),
  s: (at, bus) => { hiss(0.13, { from: 1900, v: 0.32, kind: "bandpass", at, bus }); tone(190, 0.08, { to: 130, v: 0.16, at, bus }); },
  h: (at, bus) => hiss(0.04, { from: 7500, v: 0.13, kind: "highpass", at, bus }),
  r: (at, bus) => hiss(0.07, { from: 5200, v: 0.09, kind: "bandpass", at, bus, attack: 0.03 }),
  c: (at, bus) => { for (const d of [0, 0.012, 0.026]) hiss(0.07, { from: 1500, v: 0.2, kind: "bandpass", at: at + d, bus }); },
  b: (at, bus) => tone(205, 0.14, { to: 165, type: "sine", v: 0.34, at, bus }),
  B: (at, bus) => tone(320, 0.1, { to: 270, type: "sine", v: 0.28, at, bus }),
  j: (at, bus) => hiss(0.16, { from: 8200, v: 0.06, kind: "highpass", at, bus }),
};
/* Mỗi ô nhịp 8 nốt móc đơn, mỗi bài 8 ô nhịp. tune: 1-7 là bậc trong âm giai, a-g là quãng tám trên, x y z là bậc 5 6 7 phía dưới, chấm là ngân.
   chords: bậc gốc của từng ô nhịp. bass: 1 gốc, 5 quãng năm, 8 quãng tám. arp: nốt thứ mấy của hợp âm. drums: các lớp gõ chồng lên nhau. */
export const SONGS = {
  prep: { bpm: 122, key: 57, scale: MINOR, swing: 0.08, chords: "11411151", voice: "pluck", comp: "pluck", bass: "1...5...", arp: "..1...2.", drums: ["h.h.h.hh", "k......."], up: 12,
    tune: "1.3.5.3. 1....... 4.6.4.1. 3....... 1.3.5.a. 5...3... 5.4.2.z. 1......." },
  grass: { bpm: 150, key: 57, scale: MAJOR, swing: 0, chords: "11456455", voice: "lead", comp: "pluck", bass: "11.11.58", arp: "0121 2321", drums: ["k..kk...", "..s...s.", "hhhhhhhh"], up: 12,
    tune: "1135.35a 5.3.1.3. 446a.6a. 5.7.b.7. 6.a6.3.6 4.6a.6.4 5.75.2.5 7.b.7.5." },
  dusk: { bpm: 144, key: 64, scale: MINOR, swing: 0, chords: "11671455", voice: "lead", comp: "marimba", bass: "1.11.181", arp: "02120212", drums: ["k...k.k.", "..c...c.", "h.hhh.hh"],
    tune: "1.13.1.5 3.1.z.1. 6.a.6.3. 7.5.2.5. 1.35.a.5 4.6.a.6. 5.7.5.2. 5...7..." },
  ice: { bpm: 148, key: 59, scale: MINOR, swing: 0, chords: "16371645", voice: "steel", comp: "bell", bass: "1.8.1.8.", arp: "0.2.3.2.", drums: ["k.k.k.k.", "..s...ss", "jhjhjhjh"], up: 12,
    tune: "a.5.3.5. a.6.3.6. 7.5.3.5. b.7.4.2. 5.a.5.3. 6.a.6.1. 4.6.a.6. 5.7.b..." },
  over: { bpm: 124, key: 60, scale: MAJOR, swing: 0, chords: "14516451", voice: "lead", comp: "pluck", bass: "1.1.5.8.", arp: "0.121.2.", drums: ["k..kk.k.", "..s...s.", "h.h.h.h."],
    tune: "1.1.1.35 4.6.a... 7.5.7.b. a...5... 6.6.3.6. 4.6.a.b. c.b.7.5. a......." },
  rock1: { bpm: 140, key: 64, scale: MINOR, swing: 0, chords: "16471645", voice: "guitar", comp: "power", bass: "11111158", arp: "0.0.0.0.", drums: ["k..kk...", "..s...s.", "hhhhhhhh"],
    tune: "1.3.4.5. 5.3.1... 6.5.3.1. 4.3.2... 1.3.4.5. a.7.5.3. 4.5.6.7. 5...7..." },
  rock2: { bpm: 132, key: 57, scale: MAJOR, swing: 0, chords: "15641564", voice: "guitar", comp: "power", bass: "1.1.1.15", arp: "0..0.0..", drums: ["k.k.k..k", "..s...s.", "h.h.h.h."], up: 12,
    tune: "3.3.2.1. 2.2.7.5. 1.1.7.6. 4.6.a... 3.5.a.b. a.7.5.3. 6.5.4.6. 5......." },
};
/** Bài thu sẵn trong thư mục music, đều CC0 từ OpenGameArt (nguồn ghi ở music/NGUON.txt). */
export const TRACKS = { august: "music/another-august.mp3", vaporware: "music/vaporware.mp3", lifewave: "music/lifewave.mp3", snowfall: "music/snowfall.ogg",
  jrpg: "music/jrpg-piano.mp3", jrpg2: "music/jrpg2-piano.mp3", island: "music/feel-good-island.ogg", lofi: "music/chill-lofi.mp3",
  inn: "music/tower-inn.mp3", market: "music/market-day.mp3", bard: "music/bards-tale.mp3", minstrel: "music/minstrel-dance.mp3", feast: "music/kings-feast.mp3",
  explore: "music/exploration.mp3", moon: "music/rising-moon.mp3", lament: "music/lament.mp3", battle: "music/battle.mp3" };
/** Mỗi khung cảnh một danh sách bài, phát luân phiên: vào lại khung cảnh hoặc hết một lượt bài thì sang bài kế. */
export const PLAYLIST = { lobby: ["dusk", "jrpg", "lofi"], jungle: ["august", "jrpg2"], sea: ["island", "vaporware"], snow: ["snowfall", "lifewave"],
  gate: ["explore", "bard"], calm: ["market", "inn", "bard", "minstrel", "feast"], // bàn Trung Cổ: phòng chờ, rồi mấy vòng thái bình
  unrest: ["moon", "inn", "lament", "market", "explore", "bard", "minstrel", "feast"], tense: ["battle", "moon", "minstrel", "lament", "explore"], // thời loạn dài tới hết ván, báo động sắp thắng dài chừng 14 vòng: xen bài tối với bài vui cho đỡ lặp
  grass: ["grass", "rock2"], dusk: ["dusk", "rock1"], ice: ["ice", "rock2"] };
for (const s of Object.values(SONGS)) for (const k of ["tune", "arp"]) s[k] = s[k].replaceAll(" ", "");
const DEGREE = "xyz1234567abcdefg"; // vị trí 3 là bậc 1
const pitch = (song, degree) => song.key + song.scale[((degree % 7) + 7) % 7] + 12 * Math.floor(degree / 7); // degree đếm từ 0

/** Lên lịch mọi nốt của một bài tính tới giây until. state: { song, beat, next, bus, speed }. */
export function schedule(state, until) {
  const { song, bus } = state, step = 30 / song.bpm / state.speed, now = audio.ctx.currentTime;
  for (; state.next < until; state.next += step, state.beat++) {
    const beat = state.beat % 64, bar = beat >> 3, k = beat % 8, round = Math.floor(state.beat / 64) % 3;
    const at = Math.max(0, state.next - now + (k % 2) * song.swing * step), root = +song.chords[bar] - 1;
    const b = song.bass[k];
    if (b !== ".") tone(hz(pitch(song, root + { 1: 0, 3: 2, 5: 4, 6: 5, 8: 7 }[b]) - (song.key > 62 ? 24 : 12)), step * 1.7, { v: 0.34, at, bus }); // 3 6: nốt đi bass kiểu jazz
    const a = song.arp[k];
    if (a !== ".") VOICES[song.comp](hz(pitch(song, root + [0, 2, 4, 7][a])), step, round === 2 ? 0.14 : 0.085, at, bus); // lượt thứ ba phần đệm lên làm chính cho đỡ lặp
    const n = song.tune[beat];
    if (n !== "." && round < 2) {
      let len = 1;
      while (len < 4 && song.tune[beat + len] === ".") len++;
      VOICES[song.voice](hz(pitch(song, DEGREE.indexOf(n) - 3) + (song.up ?? 0)), len * step, 0.2, at, bus);
    }
    const fill = bar === 7 && k > 3; // cuối bài báo hiệu vòng lặp mới
    for (const layer of song.drums) if (layer[k] !== ".") DRUMS[layer[k]](at, bus);
    if (fill && song.drums.length > 2) DRUMS[k % 2 ? "B" : "b"](at, bus);
  }
}
let playing = null, wanted = null, calm = 0, damp = 0;
/** Nhạc người chơi tự chọn từ máy mình, chỉ phát trên máy này, không gửi đi đâu: {name, url}. board: bàn cờ và phòng chờ; mini: mini game. Có bài thì thay hẳn nhạc của game. */
export const own = { board: [], mini: [] };
const CASTLE = ["gate", "calm", "unrest", "tense", "feast"]; // khung cảnh của bàn Trung Cổ
const shared = { board: [], castle: [], mini: [], theme: [] }; // theme: phòng chờ, vòng cuối và màn kết thúc. Nhạc chủ phòng thả vào thư mục nhac của máy chủ, cả phòng cùng nghe: mini và theme thay nhạc của game, board và castle thêm vào nhạc của game; ai có nhạc tự chọn thì nghe nhạc của mình
export function setShared(songs) {
  for (const kind in shared) shared[kind] = (songs?.[kind] ?? []).map((url) => ({ url }));
}
export function setOwn(kind, files) {
  for (const { url } of own[kind]) { players[url]?.el.pause(); delete players[url]; URL.revokeObjectURL(url); }
  own[kind] = files.map((f) => ({ name: f.name, url: URL.createObjectURL(f) }));
  if (playing) playing.scene = null; // chọn lại bài ngay
}
const turn = {}, players = {}; // khung cảnh -> bài đang tới lượt trong PLAYLIST; bài thu sẵn -> thẻ audio của nó (tạo một lần, tải một lần)
const FILE_LEVEL = 0.1; // độ to trung bình (RMS) muốn có của mọi file nhạc
const heard = new Float32Array(2048);
/** Âm lượng cho một file: nghe tới đâu đo tới đó, bài thu to thì vặn nhỏ, bài thu nhỏ thì vặn lên. */
function level(file) {
  file.meter.getFloatTimeDomainData(heard);
  const power = heard.reduce((s, v) => s + v * v, 0) / heard.length;
  if (power > 1e-5) { file.sum += power; file.count++; } // đoạn lặng không tính
  return file.count < 5 ? 0.4 : Math.min(1.4, Math.max(0.15, FILE_LEVEL / Math.sqrt(file.sum / file.count)));
}
/** Thẻ audio của một file nhạc, nối vào kênh nhạc để nút âm lượng vẫn ăn. */
function media(url) {
  if (players[url]) return players[url];
  const el = new Audio(url);
  el.loop = true; // bài ngắn thì lặp cho đủ thời lượng tối thiểu
  el.onerror = () => { // file hỏng hoặc trình duyệt không đọc được thì bỏ qua
    for (const list of [own, shared]) for (const kind in list) list[kind] = list[kind].filter((f) => f.url !== url);
    if (playing?.file?.el === el) playing.scene = null;
  };
  return (players[url] = { el, src: audio.ctx.createMediaElementSource(el), meter: audio.ctx.createAnalyser(), sum: 0, count: 0 });
}
/** Chọn bài cho khung cảnh hiện tại; đổi bài thì bài cũ tắt dần. quiet: vặn nhỏ khi tạm dừng. */
export function setMusic(name, { speed = 1, quiet = false, place = -1, theme = false } = {}) {
  wanted = { name, speed, quiet, place, theme };
}
function tick() {
  const { ctx, settings } = audio;
  if (ctx.state !== "running" || document.hidden || !wanted) return;
  const t = ctx.currentTime;
  const kind = ["prep", "grass", "dusk", "ice"].includes(wanted.name) ? "mini" : "board", theme = wanted.theme && !own.board.length && shared.theme.length;
  const urls = (files) => files.map((f) => f.url), mine = urls(theme ? shared.theme : own[kind].length ? own[kind] : kind === "mini" ? shared.mini : []);
  const scene = theme ? "theme" : mine.length ? kind : wanted.name; // nhạc thay hẳn thì phát liền mạch qua các khung cảnh cùng loại
  const extra = kind === "mini" ? [] : urls(shared[CASTLE.includes(scene) ? "castle" : "board"]), list = mine.length ? mine : [...(PLAYLIST[scene] ?? [scene]), ...extra];
  const over = playing && (playing.file ? t - playing.start >= Math.max(playing.file.el.duration || 0, 90) : playing.beat >= 192); // bài tổng hợp: 192 nốt là đủ ba lượt; bài thu sẵn: hết bài và ít nhất 90 giây
  if (playing?.scene !== scene || (list.length > 1 && over)) {
    const name = list[(turn[scene] = turn[scene] === undefined ? 0 : (turn[scene] + 1) % list.length)], url = TRACKS[name] ?? (SONGS[name] ? null : name);
    if (playing) {
      const { bus: old, file } = playing;
      old.gain.setTargetAtTime(0, t, file ? 0.4 : 0.12);
      setTimeout(() => { old.disconnect(); if (file && playing?.file !== file) file.el.pause(); }, 1500);
    }
    const bus = ctx.createGain();
    bus.connect(audio.music);
    audio.track = name;
    playing = { scene, name, song: SONGS[name], beat: 0, next: t + 0.15, bus, speed: 1, start: t };
    if (url) {
      const file = (playing.file = media(url));
      file.src.disconnect();
      file.src.connect(bus);
      file.src.connect(file.meter);
      file.el.currentTime = 0;
      file.el.play().catch(() => {});
    }
  }
  playing.speed = mine.length ? 1 : wanted.speed;
  playing.bus.gain.setTargetAtTime((audio.hush ? 0 : wanted.quiet ? 0.3 : 1) * (playing.file ? level(playing.file) : 1), t, 0.15);
  if (playing.file) playing.file.el.playbackRate = playing.speed;
  else {
    if (playing.next < t) playing.next = t + 0.05; // vừa từ tab khác quay lại
    if (!settings.mute && settings.music) schedule(playing, t + 0.2);
  }
  if (audio.wet && t > damp && !settings.mute && settings.ambient) { damp = t + 2.4; hiss(4, { from: 2400, to: 2000, v: 0.2 * audio.wet, kind: "bandpass", q: 0.4, attack: 1.4, bus: audio.ambient }); } // mưa rơi
  if (t > calm && !settings.mute && settings.ambient && wanted.place >= 0) calm = t + ambience(wanted.place);
}
/** Tiếng môi trường của từng đảo; trả về số giây tới lần kế tiếp. */
export function ambience(place) {
  const bus = audio.ambient, r = Math.random;
  if (place === 0) { // rừng: chim hót, côn trùng
    if (r() < 0.65) { const f = 1700 + r() * 1500, n = 2 + ((r() * 4) | 0); for (let i = 0; i < n; i++) tone(f, 0.09, { to: f * (r() < 0.5 ? 1.3 : 0.8), type: "sine", v: 0.1, at: i * 0.13, bus, attack: 0.02 }); }
    else for (let i = 0; i < 10; i++) hiss(0.05, { from: 5200, v: 0.3, kind: "bandpass", q: 8, at: i * 0.07, bus });
    return 1.5 + r() * 2.5;
  }
  if (place === 1) { // biển: sóng vỗ, hải âu
    hiss(3.6, { from: 350, to: 950, v: 0.3, kind: "lowpass", attack: 1.5, bus });
    if (r() < 0.25) for (let i = 0; i < 3; i++) tone(1250, 0.26, { to: 820, type: "sine", v: 0.08, at: 0.8 + i * 0.32, bus, attack: 0.05 });
    return 2.6 + r();
  }
  hiss(4.5, { from: 380 + r() * 200, to: 600 + r() * 500, v: 0.22, kind: "bandpass", q: 5, attack: 2, bus }); // tuyết: gió hú
  return 3 + r();
}
