/* Emoji tự vẽ cho chat nhanh: một cục bông tròn có tai, mỗi cái một nét mặt. Vẽ bằng canvas nên không cần file ảnh. */
const INK = "#4a3a31", TEAR = "#5ac0ff", TAU = Math.PI * 2;
let c; // bút đang vẽ, khung 160 x 160
const dot = (x, y, r, color, ry = r, turn = 0) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, r, ry, turn, 0, TAU); c.fill(); };
const line = (w, path, color = INK) => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); path(); c.stroke(); };
const arc = (x, y, r, from, to, w = 6, color) => line(w, () => c.arc(x, y, r, from * Math.PI, to * Math.PI), color);
const eyes = (draw) => { draw(54, -1); draw(106, 1); };
const shiny = (x, y = 82, r = 11) => { dot(x, y, r, INK); dot(x - r * 0.35, y - r * 0.4, r * 0.4, "#fff"); dot(x + r * 0.35, y + r * 0.35, r * 0.2, "#fff"); };
const heart = (x, y, s, color = "#ff4f7b") => { c.fillStyle = color; c.beginPath(); c.moveTo(x, y + s); c.bezierCurveTo(x - s * 1.7, y - s * 0.2, x - s * 0.8, y - s * 1.3, x, y - s * 0.35); c.bezierCurveTo(x + s * 0.8, y - s * 1.3, x + s * 1.7, y - s * 0.2, x, y + s); c.fill(); };
const grin = (y = 100, w = 26, h = 26, tongue = true) => { c.save(); c.beginPath(); c.moveTo(80 - w, y); c.quadraticCurveTo(80, y - 5, 80 + w, y); c.quadraticCurveTo(80 + w, y + h, 80, y + h); c.quadraticCurveTo(80 - w, y + h, 80 - w, y); c.clip(); c.fillStyle = "#7a2f3a"; c.fillRect(0, 0, 160, 160); if (tongue) dot(80, y + h, w * 0.6, "#ff7f9a", h * 0.45); c.restore(); };
const text = (s, x, y, size, color) => { c.font = `800 ${size}px "Baloo 2", sans-serif`; c.fillStyle = color; c.strokeStyle = "#fff"; c.lineWidth = 5; c.lineJoin = "round"; c.strokeText(s, x, y); c.fillText(s, x, y); };
/** Thân: hai tai, bụng sáng, má hồng. */
function blob(color, light, blush = "#ff8fa8") {
  for (const s of [-1, 1]) { dot(80 + s * 42, 38, 19, color, 23, s * 0.5); dot(80 + s * 42, 40, 10, blush, 13, s * 0.5); }
  dot(80, 90, 62, color, 56);
  dot(80, 98, 52, light, 43);
  dot(38, 102, 10, blush, 7); dot(122, 102, 10, blush, 7);
}

/** Tên để đọc màn hình và hàm vẽ. Thứ tự là mã gửi lên máy chủ, thêm mới thì thêm vào cuối. */
const FACES = [
  ["Cười lăn", () => { blob("#ffc93d", "#ffe08a"); eyes((x) => arc(x, 88, 12, 1.1, 1.9, 7)); grin(98, 30, 32); dot(26, 94, 8, TEAR, 12, 0.5); dot(134, 94, 8, TEAR, 12, -0.5); }],
  ["Lêu lêu", () => { blob("#9be08a", "#c6f2b4"); shiny(54); line(7, () => { c.moveTo(94, 76); c.lineTo(108, 84); c.lineTo(94, 92); }); line(6, () => { c.moveTo(62, 106); c.quadraticCurveTo(80, 116, 98, 106); }); dot(84, 122, 12, "#ff6f8f", 16); line(3, () => { c.moveTo(84, 114); c.lineTo(84, 126); }, "#d94a6b"); }],
  ["Ngầu", () => { blob("#6fc3ff", "#b3e0ff"); c.fillStyle = "#26222f"; for (const x of [30, 86]) { c.beginPath(); c.roundRect(x, 70, 44, 27, [5, 5, 14, 14]); c.fill(); } c.fillRect(28, 69, 104, 8); line(5, () => { c.moveTo(38, 90); c.lineTo(50, 76); c.moveTo(94, 90); c.lineTo(106, 76); }, "#ffffff90"); line(6, () => { c.moveTo(66, 112); c.quadraticCurveTo(88, 120, 100, 106); }); }],
  ["Mê quá", () => { blob("#ffb3d0", "#ffdbe8"); heart(54, 82, 17); heart(106, 82, 17); grin(104, 20, 22); heart(138, 36, 11); heart(20, 48, 8); }],
  ["Khóc ròng", () => { blob("#8fd0ff", "#c9eaff"); for (const x of [54, 106]) { c.fillStyle = TEAR; c.beginPath(); c.roundRect(x - 9, 88, 18, 54, 9); c.fill(); dot(x - 3, 108, 3, "#ffffffb0", 9); } eyes((x, s) => { arc(x, 80, 12, 0.1, 0.9, 7); line(5, () => { c.moveTo(x - s * 12, 62); c.lineTo(x + s * 10, 68); }); }); c.save(); c.translate(0, 222); c.scale(1, -1); grin(98, 20, 24, false); c.restore(); }],
  ["Tức xì khói", () => { blob("#ff6a55", "#ff9a86", "#e0392c"); eyes((x, s) => { shiny(x, 88, 10); line(8, () => { c.moveTo(x + s * 14, 64); c.lineTo(x - s * 12, 76); }); }); line(6, () => { c.moveTo(62, 118); c.lineTo(71, 110); c.lineTo(80, 118); c.lineTo(89, 110); c.lineTo(98, 118); }); for (const s of [-1, 1]) for (const [x, y, r] of [[66, 20, 9], [74, 10, 6]]) dot(80 + s * x * 0.98, y + 8, r, "#f1f3f7"); }],
  ["Sốc", () => { blob("#ffe27a", "#fff2bd"); eyes((x) => { dot(x, 80, 19, "#fff"); line(4, () => c.arc(x, 80, 19, 0, TAU)); dot(x, 80, 6, INK); }); dot(80, 120, 11, "#7a2f3a", 15); line(5, () => { for (const x of [60, 80, 100]) { c.moveTo(x, 8); c.lineTo(80 + (x - 80) * 0.8, 24); } }, "#ff9a3c"); }],
  ["Hôn gió", () => { blob("#ffa8bd", "#ffd6df"); arc(54, 88, 12, 1.1, 1.9, 7); shiny(106, 84); dot(78, 114, 9, "#e8446a", 7); dot(78, 122, 8, "#e8446a", 6); heart(116, 124, 10); heart(140, 106, 13); }],
  ["Buồn ngủ", () => { blob("#b9a5f5", "#ded4ff"); eyes((x) => arc(x, 82, 12, 0.1, 0.9, 6)); dot(80, 114, 8, "#7a2f3a", 10); dot(96, 122, 10, "#a9e0ff", 12); dot(92, 118, 3, "#fff"); text("Z", 116, 44, 40, "#7a5fd0"); text("z", 138, 24, 26, "#7a5fd0"); }],
  ["Năn nỉ", () => { blob("#ffcf9a", "#ffe9cf"); eyes((x, s) => { shiny(x, 84, 18); line(5, () => { c.moveTo(x - s * 12, 58); c.lineTo(x + s * 12, 64); }); }); line(6, () => { c.moveTo(70, 118); c.quadraticCurveTo(80, 108, 90, 118); }); for (const s of [-1, 1]) dot(80 + s * 11, 142, 13, "#ffcf9a", 11, s * 0.5); line(3, () => { c.moveTo(80, 133); c.lineTo(80, 151); }, "#d99a5c"); }],
  ["Khinh bỉ", () => { blob("#a8e3d8", "#d7f5ef"); eyes((x) => { dot(x, 84, 15, "#fff"); c.save(); c.beginPath(); c.arc(x, 84, 15, 0, TAU); c.clip(); dot(x + 8, 87, 8, INK); c.fillStyle = "#86cfc1"; c.fillRect(x - 16, 66, 32, 15); c.restore(); line(5, () => { c.moveTo(x - 16, 81); c.lineTo(x + 16, 81); }); }); line(6, () => { c.moveTo(64, 116); c.lineTo(88, 116); c.quadraticCurveTo(98, 114, 100, 106); }); }],
  ["Thúi quá", () => { dot(80, 122, 60, "#a9714a", 27); dot(80, 92, 44, "#b98055", 25); dot(82, 62, 27, "#c98f62", 19); dot(88, 40, 11, "#c98f62", 13, 0.6); eyes((x) => { const k = 80 + (x - 80) * 0.75; dot(k, 92, 13, "#fff"); dot(k, 93, 7, INK); dot(k - 2, 90, 2.6, "#fff"); }); grin(112, 18, 17); line(5, () => { for (const x of [20, 140]) { c.moveTo(x, 74); c.bezierCurveTo(x - 12, 60, x + 12, 48, x, 32); } }, "#8fce6a"); }],
];
export const PHRASES = ["Haha gà!", "Trả tiền đây!", "Cay chưa?", "Hên thôi!", "Tha cho tui!", "Nhanh lên coi!", "Thù này ghi sổ!", "Đỉnh quá!"];
export const STICKERS = FACES.map(([name]) => name);
/** Vẽ emoji thứ k vào vùng vuông cạnh size, góc trên trái ở (x, y). */
export function drawSticker(ctx, k, x, y, size) {
  c = ctx;
  c.save();
  c.translate(x, y);
  c.scale(size / 160, size / 160);
  FACES[k][1]();
  c.restore();
}
const urls = [];
/** Ảnh của emoji thứ k để gắn vào giao diện; vẽ một lần rồi giữ lại. */
export function stickerUrl(k) {
  if (!urls[k]) {
    const canvas = Object.assign(document.createElement("canvas"), { width: 160, height: 160 });
    drawSticker(canvas.getContext("2d"), k, 0, 0, 160);
    urls[k] = canvas.toDataURL();
  }
  return urls[k];
}
