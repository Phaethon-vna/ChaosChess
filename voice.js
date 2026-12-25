/* Nói chuyện bằng giọng: tiếng đi thẳng giữa các máy bằng WebRTC, máy chủ chỉ chuyển giùm lời mời kết nối.
   Không dùng máy chủ STUN nào bên ngoài: cả phòng đã chung một mạng (Radmin hoặc Wi-Fi nhà). */
const peers = new Map(); // mã giọng của người kia -> { pc, sound, queue, ice }
let me = "", mic = null, meter = null, send = () => {}, volume = 1;
export const voice = { mode: "", note: "", hold: false }; // mode: "" chưa vào, "mic" mở mic, "mute" tắt mic, "ear" chỉ nghe; hold: phải giữ nút mới phát tiếng
let held = false, letGo = 0; // đang giữ nút nói
export const setVoiceSend = (fn) => (send = fn);
/** Trình duyệt chỉ cho thu tiếng ở trang https hoặc localhost. */
export const canTalk = () => !!navigator.mediaDevices?.getUserMedia;
export function setVoiceVolume(v) {
  volume = v;
  for (const p of peers.values()) p.sound.volume = v;
}
const live = () => voice.mode === "mic" && (!voice.hold || held);
const gate = () => mic && (mic.getAudioTracks()[0].enabled = live());
/** Đổi giữa luôn mở mic (false) và giữ để nói (true). */
export function setHold(on) {
  voice.hold = on;
  held = false;
  gate();
}
/** Nhấn hoặc nhả nút nói; nhả ra thì phát thêm một nhịp để không cụt chữ cuối. */
export function pressTalk(on) {
  clearTimeout(letGo);
  if (on) { held = true; gate(); } else if (held) letGo = setTimeout(() => { held = false; gate(); }, 200);
}
const tell = () => send({ t: "voice", mode: voice.mode });

/** Vào kênh nói; không có hoặc không được dùng micro thì vẫn vào để nghe. */
export async function joinVoice(ctx) {
  voice.note = "";
  mic = canTalk() ? await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).catch((e) => {
    voice.note = e.name === "NotAllowedError" ? "Trình duyệt đang chặn micro. Bấm biểu tượng bên trái thanh địa chỉ để cho phép, rồi vào lại." : e.name === "NotFoundError" ? "Không thấy micro nào trên máy này." : "Không mở được micro, có thể ứng dụng khác đang dùng.";
    return null;
  }) : null;
  if (mic) {
    mic.getAudioTracks()[0].onended = leaveVoice; // rút tai nghe
    if (ctx) ctx.createMediaStreamSource(mic).connect((meter = ctx.createAnalyser()));
  }
  voice.mode = mic ? "mic" : "ear";
  gate();
  tell();
}
export function leaveVoice() {
  mic?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  mic = meter = null;
  voice.mode = "";
  for (const id of [...peers.keys()]) hangUp(id);
  tell();
}
export function toggleMic() {
  if (!mic) return;
  voice.mode = voice.mode === "mic" ? "mute" : "mic";
  gate();
  tell();
}
/** Nối lại máy chủ thì máy chủ đã quên ai đang trong kênh. */
export const resumeVoice = () => voice.mode && tell();

function hangUp(id) {
  const p = peers.get(id);
  peers.delete(id);
  p.pc.close();
  p.sound.srcObject = null;
}
function open(id, call) {
  const pc = new RTCPeerConnection(), sound = new Audio(), p = { pc, sound, queue: Promise.resolve(), ice: [] };
  const offer = () => pc.setLocalDescription().then(() => send({ t: "rtc", to: id, d: { sdp: pc.localDescription } })).catch(console.warn);
  peers.set(id, p);
  sound.autoplay = true;
  sound.volume = volume;
  pc.onicecandidate = (e) => e.candidate && send({ t: "rtc", to: id, d: { ice: e.candidate } });
  pc.ontrack = (e) => { sound.srcObject = new MediaStream([e.track]); sound.play().catch(() => {}); };
  pc.onconnectionstatechange = () => { if (pc.connectionState === "failed" && call) { pc.restartIce(); offer(); } };
  if (mic) pc.addTrack(mic.getAudioTracks()[0], mic);
  else if (call) pc.addTransceiver("audio", { direction: "recvonly" });
  if (call) offer();
  return p;
}
/** Khớp các đường dây với danh sách người trong kênh: mine và others là [mã, mode] máy chủ gửi. Mã nhỏ hơn thì gọi. */
export function syncVoice(mine, others) {
  const id = voice.mode && mine ? mine[0] : "";
  if (id !== me) for (const k of [...peers.keys()]) hangUp(k);
  me = id;
  const want = new Set(me ? others.filter(([, mode]) => mic || mode !== "ear").map(([k]) => k) : []);
  for (const k of [...peers.keys()]) if (!want.has(k)) hangUp(k);
  for (const k of want) if (!peers.has(k) && me < k) open(k, true);
}
export function onRtc(id, { sdp, ice }) {
  if (!me) return;
  const p = peers.get(id) ?? (sdp?.type === "offer" ? open(id, false) : null);
  if (!p) return;
  p.queue = p.queue.then(async () => {
    if (sdp) {
      await p.pc.setRemoteDescription(sdp);
      for (const c of p.ice.splice(0)) await p.pc.addIceCandidate(c);
      if (sdp.type === "offer") { await p.pc.setLocalDescription(); send({ t: "rtc", to: id, d: { sdp: p.pc.localDescription } }); }
    } else if (ice) p.pc.remoteDescription ? await p.pc.addIceCandidate(ice) : p.ice.push(ice);
  }).catch((e) => p.pc.signalingState !== "closed" && console.warn(e));
}
const wave = new Float32Array(512);
/** Người có mã này có đang phát ra tiếng không. */
export function talking(id) {
  if (id !== me) {
    const from = peers.get(id)?.pc.getReceivers()[0]?.getSynchronizationSources?.()[0];
    return !!from && performance.timeOrigin + performance.now() - from.timestamp < 400 && from.audioLevel > 0.02;
  }
  if (!meter || !live()) return false;
  meter.getFloatTimeDomainData(wave);
  return Math.max(...wave) > 0.04;
}
/** Đã nối được với người có mã này chưa. */
export const linked = (id) => id === me || peers.get(id)?.pc.connectionState === "connected";
