/* 营造时在原棋盘上选址。选址层只占整备时间，不动手牌、阵位或路段。 */
import { FIELD, COLS } from './field.js';
import { terrain, landforms } from './camps.js';
import { canConstruct } from './royal.js';
import { $ } from './ui.js';

const site = (kind) => terrain[kind] || landforms[kind];
const description = (kind) =>
  ({
    oil: '在普通道路铺设火油，经过这里的敌军受到的火伤提高 40%。',
    fence: '在普通道路立栅，经过的敌军减速 45%。',
    jade: '用一把金铲改造已开阵位，兼得聚灵和墨池，替代原地形。',
  })[kind] || site(kind).desc;
function options(kinds, action, fields = '') {
  return (
    '<div class="works-list">' +
    kinds
      .map(
        (k) =>
          `<button data-do="${action}" data-kind="${k}" ${fields}><b>${site(k).title}</b><span>${description(k)}</span></button>`
      )
      .join('') +
    '</div>'
  );
}
export function digMenu(g, a, b) {
  return (
    `<p class="copy">巧夺天工 · 还可造景 ${g.buildsLeft} 次</p>` +
    options(['high', 'focus', 'inkwell'], 'terrain', `data-from="${a}" data-to="${b}"`)
  );
}
export function worksMenu(g) {
  const { gold = 0, works = 0 } = g.s.court;
  const kinds = [...(gold ? ['jade'] : []), ...(works ? ['oil', 'fence'] : [])];
  return `<p class="copy">金铲 ${gold} 把　筑路 ${works} 次</p>` + options(kinds, 'engineer');
}
export function workActions(g, i) {
  const allowed = ['jade', 'oil', 'fence'].filter((kind) => canConstruct(g, kind, i));
  return allowed.length ? options(allowed, 'build', `data-to="${i}"`) : '';
}
export function pickSite(g, kind, finish) {
  const picker = $('sites');
  let n = 0;
  for (let i = 0; i < FIELD; i++) {
    if (!canConstruct(g, kind, i)) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.style.gridColumn = (i % COLS) + 1;
    b.style.gridRow = Math.floor(i / COLS) + 1;
    const name = site(kind).title;
    b.setAttribute('aria-label', `第 ${Math.floor(i / COLS) + 1} 行第 ${(i % COLS) + 1} 列建${name}`);
    b.addEventListener('click', () => finish(kind, i));
    picker.append(b);
    n++;
  }
  if (n) {
    picker.hidden = false;
    $('works').textContent = '取消 · ' + site(kind).title;
  }
  return n;
}
export function endPicking(g) {
  const picker = $('sites');
  if (picker.hidden) return;
  picker.hidden = true;
  picker.replaceChildren();
  $('works').textContent = '营造 · ' + ((g.s.court.gold || 0) + (g.s.court.works || 0));
}
