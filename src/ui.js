import { FIELD, STASH, SHADOW, TOOL, col, row } from './field.js';
import { soldiers } from './units.js';
import { roadTitle, terrain } from './camps.js';

const $ = (id) => document.getElementById(id);
const ART_ICONS = Object.freeze({
  rock: 'assets/art/landmark-rock.webp',
  chest: 'assets/art/landmark-chest.webp',
  high: 'assets/art/landmark-high.webp',
  focus: 'assets/art/landmark-focus.webp',
  inkwell: 'assets/art/landmark-inkwell.webp',
  ruins: 'assets/art/landmark-ruins.webp',
});
const icon = (id, extra = '') => {
  if (id === 'peach') return '<img class="symbol peach" src="assets/art/ui-peach.webp" alt="桃">';
  if (id === 'medal') return '<img class="symbol medal" src="assets/art/ui-medal.webp" alt="">';
  return `<svg class="symbol${extra ? ' ' + extra : ''}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
};
// 地标和路段统一用两字短名，完整说明仍由阵位详情提供。
function landmark(kind, opened = false) {
  const title = terrain[kind]?.title.slice(0, 2);
  if (!title) return '';
  const plate = `<b class="site-name" aria-hidden="true">${title}</b>`;
  if (opened) return plate;
  const src = ART_ICONS[kind === 'camp' ? 'ruins' : kind];
  return `<span class="landmark" aria-hidden="true"><img src="${src}" alt="" draggable="false">${plate}</span>`;
}
// 名牌、点按与详情共用同一处判定。埋在普通路格上的伏兵也能点开说明。
export function roadLabel(game, i) {
  const { s } = game;
  if (s.path[game.guardStart] === i) return game.terms.rollingLogs ? '城防' : '缓兵';
  if (s.landform?.[i]) return roadTitle(s, i);
  return s.zones.some((z) => z.style === 'mine' && s.path[z.lane] === i) ? '韩信伏兵' : '';
}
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

// 名将牌匾只依赖职责色系。新增英雄只需把技能风格放进一个可复用的轴，不增加独立贴图。
const HERO_ROLE = {
  martial: ['spear', 'smash', 'hammer', 'roar', 'reap', 'sweep', 'quake', 'pursuit', 'breach'],
  cavalry: ['dash', 'charge', 'raid', 'rush', 'hunt', 'ambush', 'crescent'],
  ranged: ['arrow', 'pierce', 'rain', 'volley', 'fire', 'spring'],
  stratagem: ['net', 'guide', 'arc', 'thunder', 'order', 'pillar'],
  elegant: ['poem'],
};
const heroRole = (style) => Object.keys(HERO_ROLE).find((role) => HERO_ROLE[role].includes(style)) || '';

function face(u, ts = []) {
  const k = u.k,
    tool = k === TOOL,
    d = soldiers[k],
    hero = ts.find((t) => t.hero),
    style = hero?.def?.style || '',
    role = hero ? heroRole(style) || 'elegant' : '';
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
  return `<span class="piece ${cls}${role ? ' hero-' + role : ''}" ${hero ? 'data-hero="' + hero.k + '" ' : ''}${tool ? '' : 'data-lv="' + u.lv + '"'} ${d ? 'style="--paint:' + d.color + '"' : ''}>${icon(art, 'watermark')}<span class="letter">${k}</span><span class="rank">${rank}</span></span>`;
}

export { $, icon, landmark, set, strTime, button, blink, placeName, face };
