/** Ngôn ngữ hiển thị. Máy chủ và client đều viết tiếng Việt; ai chọn tiếng Anh thì từng câu được dịch ngay trước khi hiện ra, nên mỗi người trong phòng dùng ngôn ngữ riêng. */
const VI = /[À-ÃÈ-ÊÌÍÒ-ÕÙÚÝà-ãè-êìíò-õùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ]/;
const HOLE = /\{\w*\}/g;
const ONE = /(?<![\d.,$])1 (more )?(round|tile|time|point|song|floor|coin|tart|chick|flower|gift|house|land|turn|second|bucket|order|word|kind)s\b/g; // 1 rounds -> 1 round
let words = null, long = [], short = [], chained = [], bare = [], names = [], who = null, cache = new Map(), parts = new Map(); // cache: cả câu, parts: từng đoạn

const plain = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Câu có chỗ điền thành mẫu so khớp; bit là đoạn chữ dài nhất, để loại nhanh. */
function form([from, to]) {
  const holes = from.match(HOLE), bits = from.split(HOLE);
  let k = 0;
  const slots = (to.match(HOLE) ?? []).map((m) => (m === "{}" ? k++ : /\d/.test(m) ? m.slice(1, -1) - 1 : holes.indexOf(m)));
  return { bit: bits.reduce((a, b) => (b.length > a.length ? b : a)), size: bits.join("").length, parts: to.split(HOLE), slots, re: new RegExp(`^${bits.map(plain).join("([\\s\\S]*?)")}$`) };
}
/** Nạp từ điển, null là trở về tiếng Việt. */
export function load(dict) {
  cache = new Map(); parts = new Map();
  words = dict && new Map(Object.entries(dict));
  const money = /\$\d+/g, list = Object.entries(dict ?? {}), priced = list.filter(([k, v]) => !k.includes("{") && k.match(money)?.length === 1 && v.match(money)?.length === 1).map((pair) => pair.map((s) => s.replace(money, () => "${}"))); // số tiền tăng dần theo vòng
  const forms = [...list.filter(([k]) => k.includes("{")), ...priced].map(form).sort((a, b) => b.size - a.size);
  bare = [...list.filter(([k, v]) => k.includes("{") && !VI.test(k) && k !== v)].map(form);
  long = forms.filter((f) => f.size > 7); short = forms.filter((f) => f.size < 8); chained = long.filter((f) => f.re.source.includes(" · "));
}
/** Tên người chơi thì không dịch, kể cả khi trùng một từ trong game. */
export function keepNames(list) {
  if (list.join("\n") === names.join("\n")) return;
  names = list; cache = new Map();
  who = new RegExp(`(?<!\\p{L})(?:${[...list].sort((a, b) => b.length - a.length).map(plain).join("|")})(?!\\p{L})`, "gu");
}
function single(s) {
  const up = s[0].toUpperCase() + s.slice(1);
  return words.get(s) ?? (words.has(up) ? words.get(up).replace(/^./, (c) => c.toLowerCase()) : null);
}
/** Dịch một câu: [câu mới, đã dịch hết chưa]. */
export function work(s) {
  if (!s.trim() || names.includes(s)) return [s, true];
  const old = cache.get(s);
  if (old) return old;
  const [, head, core, tail] = s.match(/^(\s*(?:· )?)([\s\S]*?)(\s*)$/);
  let out = part(core);
  if (names.length && !out[1]) { // tên người chơi có thể nhiều chữ hoặc trùng chữ trong câu, nên thay bằng một ký tự riêng rồi mới dò
    const [text, ok] = part(core.replace(who, (n) => String.fromCharCode(MARK + names.indexOf(n))));
    out = [text.replace(/[\uE000-\uE0FF]/g, (c) => names[c.charCodeAt() - MARK]), ok];
  }
  out = [head + out[0].replace(ONE, "1 $1$2") + tail, out[1]];
  if (cache.size > 4000) cache.clear();
  cache.set(s, out);
  return out;
}
const MARK = 0xe000;
/** Dịch một đoạn đã bỏ khoảng trắng hai đầu; không được thì ráp từ các mẫu, rồi cắt nhỏ ra. */
function part(s) {
  const [, head, core, tail] = s.match(/^(\s*(?:· )?)([\s\S]*?)(\s*)$/), one = core && single(core);
  if (one != null && one !== "") return [head + one + tail, true];
  if (!VI.test(core)) { // câu tiếng Việt không dấu, như "3 xu", "Mua Rio?"
    for (const f of bare) { const m = core.match(f.re); if (m) return [head + f.parts.reduce((a, p, k) => a + m[f.slots[k - 1] + 1] + p) + tail, true]; }
    return [s, true];
  }
  const old = parts.get(core), [text, ok] = old ?? compose(core);
  if (parts.size > 8000) parts.clear();
  if (!old) parts.set(core, [text, ok]);
  return [head + text + tail, ok];
}
function compose(s) {
  let half = null;
  const fit = (some) => {
    for (const f of some) {
      const m = s.includes(f.bit) && s.match(f.re);
      if (!m) continue;
      const got = m.slice(1).map(part), text = f.parts.reduce((a, p, k) => a + got[f.slots[k - 1]][0] + p);
      if (got.every(([, ok]) => ok)) return [text, true];
      half ??= [text, false];
    }
  };
  const join = (list) => { const got = list.map(part), out = [got.map(([t]) => t).join(""), got.every(([, ok]) => ok)]; half ??= out; return out[1] && out; };
  const chain = s.split(/(?= · )/);
  let out = chain.length > 1 && fit(chained);
  for (let i = 1; !out && i < chain.length; i++) out = join([chain.slice(0, i).join(""), chain.slice(i).join("")]); // có câu tự nó đã chứa " · "
  if (out ||= fit(long)) return out;
  if (/^(, |[\uE000-\uE0FF] )/.test(s) && (out = join([s.slice(0, 2), s.slice(2)]))) return out; // ", nhận Mìn" hoặc "An trúng số"
  for (const c of [...s.matchAll(/, |[.!?:…"] | \$| (?=[\uE000-\uE0FF])/g)].reverse()) { // câu ghép: cắt ở chỗ ngắt nào mà nửa đầu dịch được trọn
    const at = c.index + (/^[ ,]/.test(c[0]) ? 0 : 1);
    if (at && part(s.slice(0, at))[1] && (out = join([s.slice(0, at), s.slice(at)]))) return out;
  }
  return fit(short) ?? half ?? [s, false]; // mẫu quá chung như "{} của {}" thử sau cùng
}
/** Câu theo ngôn ngữ đang chọn, dùng cho chữ vẽ lên hình. */
export const tr = (s) => (words && s ? work(String(s))[0] : s);

/* ---- chữ trong trang ---- */
const ATTRS = ["title", "aria-label", "placeholder", "alt"], mine = new WeakMap(); // mine: nút chữ hoặc thẻ đã dịch -> câu gốc và câu dịch
function text(node) {
  const now = node.data, was = mine.get(node);
  if (was?.[1] === now || node.parentElement?.closest("[translate=no], script, style")) return;
  const to = tr(now);
  if (to !== now) { mine.set(node, [now, to]); node.data = to; }
}
function attr(e, key) {
  const now = e.getAttribute(key), was = mine.get(e)?.[key];
  if (!now || was?.[1] === now || e.closest("[translate=no]")) return;
  const to = tr(now);
  if (to !== now) { mine.set(e, { ...mine.get(e), [key]: [now, to] }); e.setAttribute(key, to); }
}
function each(root, onText, onElement) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = root; n; n = walk.nextNode()) n.nodeType === 3 ? onText(n) : onElement(n);
}
const all = (root) => each(root, text, (e) => ATTRS.forEach((k) => attr(e, k)));
const eye = typeof MutationObserver === "undefined" ? null : new MutationObserver((list) => { // chạy trước khi trình duyệt vẽ nên không thấy chữ nhấp nháy
  for (const m of list) {
    if (m.type === "characterData") text(m.target);
    else if (m.type === "attributes") attr(m.target, m.attributeName);
    else m.addedNodes.forEach((n) => (n.nodeType === 3 || n.nodeType === 1) && all(n));
  }
});
let help = null, spoken = "vi";
/** Đổi ngôn ngữ cả trang. Trả về true nếu có đổi. */
export async function speak(lang) {
  if (lang === spoken) return false;
  spoken = lang;
  const file = lang === "en" ? await import("./en.js") : null;
  if (spoken !== lang) return false; // vừa bấm đổi tiếp
  eye.disconnect();
  const box = document.querySelector("#help");
  help ??= [...box.children].filter((e) => !e.id && e.tagName !== "BUTTON");
  [...box.children].forEach((e) => !e.id && e.tagName !== "BUTTON" && e.remove());
  if (file) box.insertAdjacentHTML("afterbegin", file.HELP); else box.prepend(...help);
  document.documentElement.lang = lang;
  if (file) {
    load(file.EN);
    all(document.body);
    eye.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  } else {
    load(null);
    each(document.body, (n) => { const was = mine.get(n); if (was?.[1] === n.data) n.data = was[0]; }, (e) => { for (const [k, [from, to]] of Object.entries(mine.get(e) ?? {})) if (e.getAttribute(k) === to) e.setAttribute(k, from); });
  }
  return true;
}
