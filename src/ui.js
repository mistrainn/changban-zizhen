import { FIELD, STASH, SHADOW, TOOL, col, row } from './field.js';
import { soldiers } from './units.js';

const $ = (id) => document.getElementById(id);
const icon = (id, extra = '') =>
  `<svg class="symbol${extra ? ' ' + extra : ''}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const set = (id, text) => {
  const n = $(id);
  if (n && n.textContent !== String(text)) n.textContent = text;
};
const strTime = (n) =>
  [Math.floor(n / 60), Math.floor(n % 60)].map((x) => String(x).padStart(2, '0')).join(':');
const button = (doWhat, label, style = '') =>
  `<button data-do="${doWhat}" class="btn ${style}">${label}</button>`;
const blink = (node, cls) => {
  if (!node) return;
  node.classList.remove(cls);
  void node.offsetWidth;
  node.classList.add(cls);
};
const placeName = (i) =>
  i < FIELD ? row(i) + 1 + '行' + (col(i) + 1) + '列' : i === STASH ? '留牌位' : '兵营 ' + (i - FIELD + 1);

function face(u, ts = []) {
  const k = u.k,
    tool = k === TOOL,
    d = soldiers[k];
  const cls = tool
    ? 'tool'
    : k === SHADOW
      ? 'shadow'
      : d
        ? 'basic'
        : ts.length
          ? 'word awake' + (ts.length > 1 ? ' hub' : '')
          : 'word';
  const rank = tool ? '开格' : (d || ts.length ? icon('star') : '') + u.lv;
  const art =
    { 弓: 'inkbow', 刀: 'blade', 枪: 'lance', 骑: 'steed', 谋: 'fan', 索: 'camp', 铲: 'shovel', 影: 'knot' }[
      k
    ] || 'scroll';
  return `<span class="piece ${cls}" ${tool ? '' : 'data-lv="' + u.lv + '"'} ${d ? 'style="--paint:' + d.color + '"' : ''}>${icon(art, 'watermark')}<span class="letter">${k}</span><span class="rank">${rank}</span></span>`;
}

export { $, icon, set, strTime, button, blink, placeName, face };
