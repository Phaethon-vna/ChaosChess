/* Emoji cho chat nhanh: ảnh chụp chính nhân vật của người gửi, vẽ đè nét mặt lên. Người dùng ảnh PNG thì lấy cục bông có tai làm nền. */
const INK = "#3f3038", TEAR = "#5ac0ff", TAU = Math.PI * 2;
const L = 69, R = 131; // hoành độ hai mắt trong khung 200 x 200; cả bộ thú dùng chung khuôn nên con nào cũng vậy
// độ cao của mắt và của miệng từng con, theo thứ tự ANIMALS
const EYE = [85, 81, 81, 77, 81, 80, 85, 76, 82, 82, 79, 87, 76, 81, 78, 77, 79, 79, 82, 84, 82, 82, 82, 82];
const MOUTH = [110, 110, 130, 128, 124, 129, 130, 106, 130, 127, 126, 134, 107, 112, 130, 130, 128, 130, 135, 108, 132, 107, 112, 107];
const PRINTED = new Set([0, 1, 7, 12, 13, 19, 21, 22, 23]); // những con có sẵn miệng in trên mặt, phải che đi trước khi vẽ miệng mới
const PANDA = 3;
let c, ey, my, fur, pen, lip, chin; // bút đang vẽ; độ cao mắt, miệng; màu lông quanh mắt; màu nét ở mắt, ở miệng; màu để che miệng cũ (trống là không cần)
const dot = (x, y, r, color, ry = r, turn = 0) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, r, ry, turn, 0, TAU); c.fill(); };
const line = (w, path, color = pen) => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); path(); c.stroke(); };
const side = (x) => (x < 100 ? 0 : 1);
const lid = (x) => dot(x, ey, 27, fur[side(x)], 25);
const arc = (x, y, r, from, to) => line(8, () => c.arc(x, y, r, from * Math.PI, to * Math.PI));
const happy = (x) => { lid(x); arc(x, ey + 8, 16, 1.1, 1.9); };
const closed = (x) => { lid(x); arc(x, ey - 4, 16, 0.1, 0.9); };
const cross = (x) => { const s = x < 100 ? 1 : -1; line(8, () => { c.moveTo(x - s * 13, ey - 12); c.lineTo(x + s * 11, ey); c.lineTo(x - s * 13, ey + 12); }); };
const squeeze = (x) => { lid(x); cross(x); };
const heart = (x, y, s, color = "#ff3f72") => { c.beginPath(); c.moveTo(x, y + s); c.bezierCurveTo(x - s * 1.7, y - s * 0.2, x - s * 0.8, y - s * 1.3, x, y - s * 0.35); c.bezierCurveTo(x + s * 0.8, y - s * 1.3, x + s * 1.7, y - s * 0.2, x, y + s); c.lineJoin = "round"; c.lineWidth = 5; c.strokeStyle = "#fff"; c.stroke(); c.fillStyle = color; c.fill(); };
const hide = (w = 23, h = 13) => chin && dot(100, my, w, chin, h);
/** Miệng há; up: lật ngược thành mếu. */
const grin = (w, h, up) => {
  hide(w, 12);
  c.save();
  c.translate(100, my);
  if (up) c.scale(1, -1);
  c.beginPath(); c.moveTo(-w, -h / 2); c.quadraticCurveTo(0, -h / 2 - 5, w, -h / 2); c.quadraticCurveTo(w, h / 2, 0, h / 2); c.quadraticCurveTo(-w, h / 2, -w, -h / 2);
  c.lineWidth = 5; c.strokeStyle = "#5d2430"; c.lineJoin = "round"; c.stroke();
  c.fillStyle = "#8a3544"; c.fill(); c.clip();
  if (!up) dot(0, h / 2, w * 0.65, "#ff7f9a", h * 0.42);
  c.restore();
};
const text = (s, x, y, size) => { c.font = `800 ${size}px "Baloo 2", sans-serif`; c.fillStyle = "#7a5fd0"; c.strokeStyle = "#fff"; c.lineWidth = 8; c.lineJoin = "round"; c.strokeText(s, x, y); c.fillText(s, x, y); };
const cheeks = () => { for (const x of [42, 158]) dot(x, ey + 27, 12, "#ff6f8fb0", 8); };
/** Phủ màu lên cả con vật: đỏ khi tức, xanh khi buồn nôn. */
const tint = (color) => { c.save(); c.globalCompositeOperation = "source-atop"; c.fillStyle = color; c.fillRect(-200, -200, 600, 600); c.restore(); };

/** Tên để đọc màn hình, độ nghiêng của đầu, hàm vẽ. Thứ tự là mã gửi lên máy chủ, thêm mới thì thêm vào cuối. */
const FACES = [
  ["Cười lăn", 0.1, () => { happy(L); happy(R); cheeks(); grin(27, 32); for (const [x, s] of [[26, 1], [174, -1]]) dot(x, ey + 14, 10, TEAR, 16, s * 0.5); }],
  ["Lêu lêu", -0.13, () => { squeeze(R); cheeks(); hide(); line(7, () => { c.moveTo(80, my - 7); c.quadraticCurveTo(100, my + 4, 120, my - 7); }, lip); dot(104, my + 11, 13, "#ff6f8f", 18); line(4, () => { c.moveTo(104, my + 3); c.lineTo(104, my + 15); }, "#d94a6b"); }],
  ["Ngầu", 0.07, () => { c.fillStyle = "#1f1b29"; for (const x of [L, R]) { c.beginPath(); c.roundRect(x - 30, ey - 19, 60, 38, [6, 6, 19, 19]); c.fill(); } c.fillRect(30, ey - 21, 140, 11); line(7, () => { for (const x of [L, R]) { c.moveTo(x - 17, ey + 9); c.lineTo(x - 2, ey - 9); } }, "#ffffff80"); hide(); line(7, () => { c.moveTo(82, my); c.quadraticCurveTo(108, my + 9, 122, my - 9); }, lip); }],
  ["Mê quá", 0, () => { for (const x of [L, R]) { lid(x); heart(x, ey - 1, 22); } cheeks(); grin(20, 24); heart(172, 30, 14); heart(28, 40, 10); }],
  ["Khóc ròng", 0, () => { for (const x of [L, R]) { closed(x); c.fillStyle = TEAR; c.beginPath(); c.roundRect(x - 12, ey + 10, 24, 78, 12); c.fill(); dot(x - 4, ey + 40, 4, "#ffffffb0", 14); const s = x < 100 ? -1 : 1; line(6, () => { c.moveTo(x + s * 14, ey - 22); c.lineTo(x - s * 12, ey - 31); }); } grin(21, 25, true); }],
  ["Tức xì khói", 0, () => { hide(26, 13); for (const x of [L, R]) { const s = x < 100 ? 1 : -1; c.save(); c.beginPath(); c.moveTo(x - s * 34, ey - 34); c.lineTo(x + s * 34, ey - 34); c.lineTo(x + s * 30, ey + 2); c.lineTo(x - s * 32, ey - 20); c.clip(); lid(x); c.restore(); } tint("#ff1f1066"); for (const x of [L, R]) { const s = x < 100 ? 1 : -1; line(11, () => { c.moveTo(x - s * 27, ey - 23); c.lineTo(x + s * 22, ey - 3); }, INK); } line(7, () => { c.moveTo(78, my + 5); for (const [x, y] of [[89, -6], [100, 5], [111, -6], [122, 5]]) c.lineTo(x, my + y); }, INK); for (const s of [-1, 1]) for (const [x, y, r] of [[84, 32, 13], [94, 16, 9], [84, 6, 6]]) { dot(100 + s * x, y, r + 3, "#b9bfcc"); dot(100 + s * x, y, r, "#f4f6fa"); } }],
  ["Sốc", 0, () => { for (const x of [L, R]) { dot(x, ey, 30, INK); dot(x, ey, 25, "#fff"); dot(x, ey, 7, INK); } hide(); dot(100, my + 4, 17, "#5d2430", 22); dot(100, my + 4, 13, "#8a3544", 18); line(7, () => { for (const [x, y] of [[-62, 12], [62, 12]]) { c.moveTo(100 + x * 1.2, y - 8); c.lineTo(100 + x * 1.05, y + 10); } for (const s of [-1, 1]) { c.moveTo(100 + s * 94, 46); c.lineTo(100 + s * 80, 54); } }, "#ff9a3c"); }],
  ["Hôn gió", -0.08, () => { happy(L); cheeks(); hide(); dot(100, my - 5, 11, "#e02f5c", 8); dot(100, my + 5, 10, "#e02f5c", 7); line(3, () => { c.moveTo(92, my); c.lineTo(108, my); }, "#9c1d3e"); heart(146, my + 12, 12); heart(176, my - 12, 17); }],
  ["Buồn ngủ", 0.13, () => { closed(L); closed(R); hide(); dot(98, my + 2, 10, "#7a2f3a", 12); dot(120, my + 10, 15, "#a9e0ffe0", 17); dot(115, my + 4, 4, "#fff"); text("Z", 150, 44, 50); text("z", 182, 18, 32); }],
  ["Năn nỉ", 0, () => { for (const x of [L, R]) { lid(x); dot(x, ey + 1, 26, "#2c222b"); dot(x - 9, ey - 9, 10, "#fff"); dot(x + 10, ey + 10, 5, "#fff"); dot(x - 2, ey + 19, 12, "#8fd8ff80", 5); const s = x < 100 ? -1 : 1; line(7, () => { c.moveTo(x + s * 20, ey - 31); c.lineTo(x - s * 12, ey - 41); }); } cheeks(); hide(); line(7, () => { c.moveTo(87, my + 5); c.quadraticCurveTo(100, my - 8, 113, my + 5); }, lip); }],
  ["Khinh bỉ", -0.05, () => { for (const x of [L, R]) { c.save(); c.beginPath(); c.rect(x - 32, ey - 34, 64, 33); c.clip(); lid(x); c.restore(); line(8, () => { c.moveTo(x - 25, ey - 1); c.lineTo(x + 25, ey - 1); }); } line(7, () => { c.moveTo(R - 20, ey - 32); c.quadraticCurveTo(R, ey - 42, R + 20, ey - 30); }); hide(); line(8, () => { c.moveTo(80, my + 3); c.lineTo(106, my + 3); c.quadraticCurveTo(120, my + 1, 122, my - 10); }, lip); }],
  ["Thúi quá", 0.06, () => { lid(L); lid(R); hide(27, 13); tint("#4fbf3a70"); cross(L); cross(R); line(7, () => { c.moveTo(76, my); c.bezierCurveTo(84, my - 13, 92, my + 13, 100, my); c.bezierCurveTo(108, my - 13, 116, my + 13, 124, my); }, lip); for (const [y, r, h] of [[182, 33, 14], [166, 23, 12], [150, 13, 10]]) dot(166, y, r, y > 170 ? "#8a5836" : "#a56d45", h); dot(158, 168, 5, "#fff"); dot(174, 168, 5, "#fff"); dot(158, 168, 2.5, INK); dot(174, 168, 2.5, INK); line(6, () => { for (const x of [150, 182]) { c.moveTo(x, 132); c.bezierCurveTo(x - 10, 122, x + 10, 112, x, 100); } }, "#7fc95a"); }],
];
export const PHRASES = ["Haha gà!", "Trả tiền đây!", "Cay chưa?", "Hên thôi!", "Tha cho tui!", "Nhanh lên coi!", "Thù này ghi sổ!", "Đỉnh quá!"];
export const OLD_PHRASES = ["Chỉ là vết xước!", "Nộp thuế đây!", "Cay chưa, hiệp sĩ?", "Merlin phù hộ!", "Xin tha mạng!", "Nhanh lên, trà nguội!", "Thù này khắc vào đá!", "Vua vạn tuế!"]; // bàn Trung Cổ
export const STICKERS = FACES.map(([name]) => name);

const canvasOf = (size) => Object.assign(document.createElement("canvas"), { width: size, height: size });
/** Nền cho người dùng ảnh PNG: cục bông tròn có tai. */
function fluff() {
  const canvas = canvasOf(200);
  c = canvas.getContext("2d", { willReadFrequently: true });
  for (const s of [-1, 1]) { dot(100 + s * 52, 46, 24, "#ffc93d", 29, s * 0.5); dot(100 + s * 52, 49, 13, "#ff8fa8", 16, s * 0.5); }
  dot(100, 112, 78, "#ffc93d", 70);
  dot(100, 120, 66, "#ffe08a", 55);
  for (const x of [L, R]) { dot(x, 100, 14, INK); dot(x - 5, 94, 5, "#fff"); }
  return { image: canvas, zoom: 1, drop: 0, eye: 100, mouth: 138 };
}
/** Chuẩn bị nền. shot: { image, zoom, drop } là ảnh chụp nhân vật cùng cách đưa tọa độ khung 200 vào ảnh; trống là cục bông. */
export function stickerBase(shot, kind) {
  const base = shot ? { ...shot, eye: EYE[kind], mouth: MOUTH[kind] } : fluff(), size = base.image.width, ctx = base.image.getContext("2d", { willReadFrequently: true });
  const pick = (x, y) => [...ctx.getImageData(Math.round(((100 + (x - 100) * base.zoom) * size) / 200), Math.round(((y * base.zoom + base.drop) * size) / 200), 1, 1).data].slice(0, 3);
  const near = shot && kind === PANDA ? [[68, 65, 77], [68, 65, 77]] : [pick(L, base.eye - 26), pick(R, base.eye - 26)], css = (rgb) => `rgb(${rgb})`;
  const on = ([r, g, b]) => (r * 0.3 + g * 0.59 + b * 0.11 < 88 ? "#fff3e0" : INK); // nền tối thì nét sáng
  return { ...base, fur: near.map(css), pen: on(near[0]), lip: on(pick(100, base.mouth - 4)), chin: shot && PRINTED.has(kind) ? css(pick(100, base.mouth + 17)) : "", urls: [] };
}
/** Vẽ emoji thứ k vào vùng vuông cạnh size, góc trên trái ở (x, y). */
export function drawSticker(ctx, k, x, y, size, base) {
  // vẽ riêng ra một tấm rồi mới dán, để phủ màu không lem ra nền
  const sheet = canvasOf(256), [, turn, draw] = FACES[k];
  c = sheet.getContext("2d");
  ({ eye: ey, mouth: my, fur, pen, lip, chin } = base);
  c.scale(256 / 200, 256 / 200);
  c.translate(100, 110); c.rotate(turn); c.scale(0.93, 0.93); c.translate(-100, -110);
  c.drawImage(base.image, 0, 0, 200, 200);
  c.translate(100 - 100 * base.zoom, base.drop); c.scale(base.zoom, base.zoom);
  draw();
  ctx.drawImage(sheet, x, y, size, size);
}
/** Ảnh của emoji thứ k để gắn vào giao diện; vẽ một lần rồi giữ lại. */
export function stickerUrl(k, base) {
  if (!base.urls[k]) {
    const canvas = canvasOf(160);
    drawSticker(canvas.getContext("2d"), k, 0, 0, 160, base);
    base.urls[k] = canvas.toDataURL();
  }
  return base.urls[k];
}
