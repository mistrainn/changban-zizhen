import { partner } from './bonds.js';
/* 战场上的王城、增益与羁绊标记。只展示已经生效的组合，不预告未发现的姓名。 */
import { COLS, FIELD, ROWS, point } from './field.js';
import { bonuses } from './camps.js';

import { $, icon } from './ui.js';
const unique = (values) => [...new Set(values)];
const label = (item) => item.label + item.value;
function boostList(t) {
  const items = bonuses(t);
  if (!items.length) return '';
  return (
    '<div class="bonuses" aria-label="相对同星基础属性的总加成">' +
    items.map((item) => '<span>' + icon(item.icon) + label(item) + '</span>').join('') +
    '</div>'
  );
}
function statusLine(towers) {
  const bonds = new Set(towers.flatMap((t) => t.bonds.map((b) => b.name)));
  if (bonds.size) return Array.from(bonds).join(' · ');
  const items = unique(towers.flatMap((t) => bonuses(t).map(label)));
  return items.slice(0, 2).join(' · ');
}
// 正式战局和演示页共用城楼。虎符、名牌和血格各自独立，图外的透明边不参与点击。
export function renderCapital(game) {
  const gate = $('capital');
  if (!gate.firstElementChild) {
    gate.innerHTML = `<img class="capital-art" src="assets/art/landmark-capital.webp" alt="">
      <svg class="crest" viewBox="28 -1 44 44" stroke-linejoin="round" aria-hidden="true">
        <path d="M50 1 69 8V23Q67 34 50 41 33 34 31 23V8Z" fill="#92351d" stroke="#ffdc83" stroke-width="3.5"/>
        <path d="M36 8 44 13 50 10 56 13 64 8 62 26 55 32 45 32 38 26Z" fill="#ffe598" stroke="none"/>
        <path d="M50 11V18M46 14H54M39 19 45 22M61 19 55 22M48 26H52L50 28Z" stroke="#88301c" stroke-width="3.3" fill="none"/>
      </svg>
      <b id="sovereign"></b><span id="hearts"></span>`;
  }
  const target = point(game.s.path.at(-1));
  gate.style.left = ((target.x - 0.5) * 100) / COLS + '%';
  gate.style.top = ((target.y - 0.5) * 100) / ROWS + '%';
  gate.classList.toggle('top-row', target.y === 0.5);
  gate.classList.toggle('west', target.x === 0.5);
  gate.classList.toggle('east', target.x === COLS - 0.5);
  $('sovereign').textContent = game.ruler.name;
  const { life, court: c } = game.s;
  const state = !game.terms.guard ? '禁用' : c.line !== null ? '出击中' : c.used ? '已使用' : '待命';
  gate.classList.toggle('shielded', !!c.shield);
  gate.classList.toggle('used', c.used || !game.terms.guard);
  gate.classList.toggle('long-name', game.ruler.name.length > 2);
  gate.classList.toggle('critical', life <= 2);
  gate.classList.toggle('marching', c.line !== null);
  gate.setAttribute(
    'aria-label',
    game.ruler.name +
      '，体力 ' +
      life +
      ' / ' +
      game.terms.life +
      (c.shield ? '，金盾一面' : '') +
      '，虎符' +
      state +
      '。查看守城规则'
  );
  gate.title = game.ruler.name + '　' + life + ' / ' + game.terms.life + '　虎符' + state;
  $('hearts').innerHTML = Array.from(
    { length: game.terms.life },
    (_, i) => '<i class="' + (i < life ? 'hp' : 'empty') + '"></i>'
  ).join('');
}

class Emblems {
  constructor(slots) {
    this.slots = slots;
    this.highlighted = [];
    this.aidTimer = 0;
    this.aidTotal = 0;
  }
  board(game) {
    renderCapital(game);
    this.units = [];
    for (let i = 0; i < FIELD; i++) {
      const node = this.slots[i],
        ts = game.byCell[i].filter((t) => !t.disabled);
      node.classList.remove('rushing');
      const piece = node.querySelector('.piece');
      if (!piece) continue;
      if (ts.length) {
        if (!piece.querySelector('.rise'))
          piece.insertAdjacentHTML('beforeend', '<i class="rise" aria-hidden="true"></i>');
        this.units.push({ i, node, ts, rapid: false });
      }
    }
    this.refresh();
  }
  refresh(selected = -1) {
    let changed = false;
    for (const v of this.units) {
      const rapid = v.ts.some(
        (t) =>
          !t.def.support &&
          (t.clock.rapid > 0 ||
            t.clock.tea > 0 ||
            t.clock.drunk > 0 ||
            t.clock.rapidMax > 0 ||
            t.royal === '护驾' ||
            t.critBonus > 0)
      );
      if (rapid !== v.rapid) {
        v.rapid = rapid;
        if (v.i === selected) changed = true;
        v.node.classList.toggle('rushing', rapid);
      }
    }
    return changed;
  }
  payAid(amount, reduced) {
    const node = $('aid'),
      gate = $('capital').getBoundingClientRect(),
      wallet = $('food').parentElement.getBoundingClientRect();
    clearTimeout(this.aidTimer);
    this.aidTotal = node.hidden ? amount : this.aidTotal + amount;
    node.hidden = false;
    node.querySelector('b').textContent = '+' + this.aidTotal;
    const x = Math.min(innerWidth - 41, Math.max(41, gate.left + gate.width / 2));
    const y = gate.top + (gate.top > 80 ? -8 : gate.height + 9);
    node.style.left = x + 'px';
    node.style.top = y + 'px';
    node.style.setProperty('--dx', wallet.left - x + 11 + 'px');
    node.style.setProperty('--dy', wallet.top - y + wallet.height / 2 + 'px');
    node.classList.remove('flying');
    void node.offsetWidth;
    if (!reduced) node.classList.add('flying');
    this.aidTimer = setTimeout(() => (node.hidden = true), reduced ? 800 : 1120);
  }
  focus(game, i) {
    for (const node of this.highlighted) node.classList.remove('partner');
    this.highlighted = [];
    const svg = $('threads');
    svg.replaceChildren();
    const current = game?.byCell[i]?.filter((t) => t.bonds.length) || [];
    if (!current.length) return;
    // 一种武将可能有多组同名副本。只把选中的将连接到实际提供羁绊的一方。
    const curves = [];
    for (const t of current)
      for (const bond of t.bonds) {
        const other = partner(game, t, t.k === bond.a ? bond.b : bond.a);
        if (current.includes(other) && current.indexOf(other) < current.indexOf(t)) continue;
        for (const cell of [other.left, other.right]) {
          this.slots[cell].classList.add('partner');
          this.highlighted.push(this.slots[cell]);
        }
        const x = t.x * 100,
          y = t.y * 100,
          u = other.x * 100,
          v = other.y * 100;
        const mx = Math.max(22, Math.min(978, (x + u) * 0.5 + (v - y) * 0.16));
        const my = Math.max(22, Math.min(878, (y + v) * 0.5 - (u - x) * 0.16));
        const d = `M${x} ${y} Q${mx} ${my} ${u} ${v}`;
        curves.push(`<path d="${d}"/><path d="${d}" class="silk"/>`);
      }
    svg.innerHTML = curves.join('');
  }
  clear() {
    this.focus(null, -1);
    clearTimeout(this.aidTimer);
    $('aid').hidden = true;
  }
}

export { Emblems, boostList, statusLine };
