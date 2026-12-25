// Khung ảnh theo danh hiệu, cùng thứ tự với TITLES trong hoso.py.
// Tâm ảnh ở (50, 50), mép ảnh bán kính 36; ô vẽ rộng 120 để vương miện, mũi kiếm không bị cắt, nên CSS phủ khung rộng gấp 1,67 lần ảnh.
const ring = (color, w = 5, extra = "") => `<circle cx="50" cy="50" r="38" fill="none" stroke="${color}" stroke-width="${w}" ${extra}/>`;
const around = (n, draw, from = 0) => Array.from({ length: n }, (_, k) => `<g transform="rotate(${from + (k * 360) / n} 50 50)">${draw(k)}</g>`).join("");
const fade = (id, ...stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stops.map((c, k) => `<stop offset="${k / (stops.length - 1)}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const leaf = (a, side) => `<path d="M50 90 q${side * 8} -2 ${side * 10} -11 q${side * -9} 1 ${side * -10} 11z" transform="rotate(${a} 50 50)" fill="${a % 40 ? "#5fae4e" : "#3f8b3a"}" stroke="#2c6328" stroke-width=".8"/>`;
const sword = (turn) => `<g transform="rotate(${turn} 50 50)"><path d="M48.2 -1 L50 -5 L51.8 -1 V15 H48.2z" fill="#eef3f8" stroke="#5d6b7a" stroke-width="1"/><path d="M48.2 85 h3.6 v8 h-3.6z" fill="#8a5a33" stroke="#4d3019" stroke-width=".8"/><path d="M43 84 h14 v3 h-14z" fill="#e0b040" stroke="#7a5510" stroke-width=".8"/><circle cx="50" cy="95" r="2.6" fill="#e0b040" stroke="#7a5510" stroke-width=".8"/></g>`;

const ART = [
  // Dân thường: vòng dây thừng
  ring("#8a6238", 5) + ring("#c99b62", 5, 'stroke-dasharray="4 3"'),
  // Khách quen: đồng, bốn đinh tán
  fade("a", "#f0b98a", "#a8602c", "#e09a62") + ring("#6b3a18", 7) + ring("url(#a)", 5) + around(4, () => '<circle cx="50" cy="12" r="4" fill="#f4c79c" stroke="#6b3a18" stroke-width="1.2"/>', 45),
  // Lão làng: vòng lá
  ring("#e8dcb0", 3) + [15, 35, 55, 75, 95, 115, 135].map((a) => leaf(a, 1) + leaf(-a, -1)).join("") + '<path d="M44 86 L50 90 L56 86 L55 95 L50 92 L45 95z" fill="#d8433b" stroke="#7d1f1a" stroke-width="1"/>',
  // Hiệp sĩ: thép, hai thanh kiếm bắt chéo sau lưng
  fade("a", "#ffffff", "#8593a3", "#dfe7ee") + sword(38) + sword(-38) + ring("#4c5866", 7) + ring("url(#a)", 5) + '<path d="M43 81 h14 v7 q0 7 -7 10 q-7 -3 -7 -10z" fill="#c0392b" stroke="#fff" stroke-width="1.6"/><path d="M50 82 v14 M44 87 h12" stroke="#fff" stroke-width="1.8"/>',
  // Bá tước: bạc xanh, mũ miện ngọc trai
  fade("a", "#e9f3ff", "#5b86c9", "#cfe0f7") + ring("#2c4a7c", 7) + ring("url(#a)", 5) + around(12, () => '<circle cx="50" cy="12" r="1.7" fill="#fff"/>') + '<path d="M34 17 L32 6 L41 11 L50 3 L59 11 L68 6 L66 17z" fill="#dfe9f5" stroke="#2c4a7c" stroke-width="1.4"/>' + [[32, 5], [41, 10], [50, 3], [59, 10], [68, 5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#fff" stroke="#2c4a7c" stroke-width="1"/>`).join(""),
  // Vua một cõi: vàng, vương miện lớn, tia sáng
  fade("a", "#fff3b0", "#f0a800", "#ffe27a", "#c97f00") + around(16, (k) => `<path d="M50 ${k % 2 ? 4 : 1} L53 12 H47z" fill="#ffd34d" stroke="#c98a00" stroke-width=".6"/>`, 11.25) + ring("#8a5200", 9) + ring("url(#a)", 7) + around(4, () => '<path d="M50 8.5 L53.5 12 L50 15.5 L46.5 12z" fill="#d8233b" stroke="#fff" stroke-width=".9"/>') + '<path d="M30 19 L26 1 L39 9 L50 -4 L61 9 L74 1 L70 19z" fill="url(#a)" stroke="#8a5200" stroke-width="1.6"/><circle cx="50" cy="12" r="3.2" fill="#d8233b" stroke="#fff" stroke-width=".9"/><circle cx="37" cy="14" r="2.2" fill="#2f9be0"/><circle cx="63" cy="14" r="2.2" fill="#2f9be0"/>',
  // Khắc tinh của máy: bánh răng, đèn
  around(12, () => '<path d="M46 4 h8 l1.5 8 h-11z" fill="#6f7f92" stroke="#2e3a48" stroke-width="1"/>') + ring("#2e3a48", 7) + ring("#8fa2b8", 5) + ring("#35e0ff", 1.8, 'stroke-dasharray="9 6"') + '<path d="M52 80 L43 91 h6 L47 101 L58 88 h-6 L56 80z" fill="#ffe14d" stroke="#6b5200" stroke-width="1.2"/>',
  // Trùm mini game: cầu vồng, ngôi sao
  ["#ff5a5f", "#ffb02e", "#ffe14d", "#4ccf6a", "#3aa0ff", "#a56bff"].map((c, k) => ring(c, 6, `stroke-dasharray="39.79 198.97" transform="rotate(${k * 60 - 90} 50 50)"`)).join("") + around(6, () => '<circle cx="50" cy="12" r="2" fill="#fff"/>') + '<path d="M50 -1 L54.4 8 L64.3 9.3 L57 16.2 L58.8 26 L50 21.2 L41.2 26 L43 16.2 L35.7 9.3 L45.6 8z" fill="#ffd21f" stroke="#a86a00" stroke-width="1.6"/>',
  // Tai mắt hoàng gia: tím, con mắt
  fade("a", "#d9b8ff", "#5c2d91", "#a873e8") + ring("#2f1452", 7) + ring("url(#a)", 5) + around(8, () => '<path d="M50 9 L52 12 L50 15 L48 12z" fill="#ffd977"/>', 22.5) + '<path d="M33 11 Q50 -6 67 11 Q50 26 33 11z" fill="#fff" stroke="#2f1452" stroke-width="1.8"/><circle cx="50" cy="10.5" r="6" fill="#7b3fc4"/><circle cx="50" cy="10.5" r="2.8" fill="#1c0b33"/><circle cx="52" cy="8.5" r="1.4" fill="#fff"/>',
  // Proxy huyền thoại: của riêng chủ máy. Tai thỏ, kẹp tóc tia chớp, bông tai bạc hà, cuộn băng quay
  `<style>@media (prefers-reduced-motion: no-preference) { .l { animation: l 3.2s ease-in-out infinite; transform-origin: 34px 20px } .r { animation: r 3.2s ease-in-out infinite; transform-origin: 66px 20px } .t { animation: t 3s linear infinite } .t1 { transform-origin: 42px 90px } .t2 { transform-origin: 58px 90px } .h { animation: h 14s linear infinite; transform-origin: 50px 50px } }
@keyframes l { 0%, 100% { transform: none } 7% { transform: rotate(-15deg) } 14% { transform: rotate(6deg) } 21% { transform: rotate(-8deg) } 30% { transform: none } 65% { transform: rotate(-5deg) } } @keyframes r { 0%, 4%, 100% { transform: none } 11% { transform: rotate(15deg) } 18% { transform: rotate(-6deg) } 25% { transform: rotate(8deg) } 34% { transform: none } 69% { transform: rotate(5deg) } } @keyframes t { to { transform: rotate(360deg) } } @keyframes h { to { transform: rotate(360deg) } }</style>`
  + [["l", 1], ["r", -1]].map(([c, s]) => `<g class="${c}"><g transform="translate(50 0) scale(${s} 1) translate(-50 0) translate(35 20) scale(.84) translate(-35 -20)"><path d="M27 23 C15 10 14 -6 22 -8 C31 -9 40 4 42 17z" fill="#f7f4ee" stroke="#15161f" stroke-width="2.6" stroke-linejoin="round"/><path d="M29 17 C22 8 20 -1 23.5 -2 C28 -2 34 6 36 14z" fill="#e8743f"/></g></g>`).join("")
  + ring("#15161f", 10) + ring("#343b5c", 7) + `<g class="h">${ring("#e8743f", 7, 'stroke-dasharray="14 105.4" transform="rotate(20 50 50)"')}${ring("#5fc4a2", 7, 'stroke-dasharray="5 114.4" transform="rotate(46 50 50)"')}</g>` + ring("#f2c65a", 1.2, 'transform="translate(5 5) scale(.9)"')
  + '<path d="M70 9 L83 13 L79 17 L93 23 L76 24 L80 19.5 L66 16z" fill="#ff8a4a" stroke="#15161f" stroke-width="2" stroke-linejoin="round"/>'
  + '<circle cx="9" cy="57" r="4" fill="#5fc4a2" stroke="#15161f" stroke-width="1.8"/><path d="M6 62 L13 62 L11 68 L16 67 L8 78 L9 70 L4 71z" fill="#5fc4a2" stroke="#15161f" stroke-width="1.8" stroke-linejoin="round"/>'
  + '<g transform="translate(50 88) scale(.74) translate(-50 -91)"><rect x="30" y="80" width="40" height="22" rx="4" fill="#f2c65a" stroke="#15161f" stroke-width="2.4"/><rect x="34" y="83.5" width="32" height="13" rx="6.5" fill="#23263a"/>' + [["t1", 42], ["t2", 58]].map(([c, x]) => `<g class="t ${c}"><circle cx="${x}" cy="90" r="5" fill="#fff"/><path d="M${x} 85.5 v9 M${x - 4.5} 90 h9" stroke="#23263a" stroke-width="1.8"/></g>`).join("") + '<path d="M40 102 L43 98.5 H57 L60 102z" fill="#e8743f"/></g>',
];
export const FRAMES = ART.map((art) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 120 120">${art}</svg>`)}`);
