/* 战场上的王城、增益与羁绊标记。只展示已经生效的组合，不预告未发现的姓名。 */
(function (C) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const unique = (values) => [...new Set(values)];
  const label = (item) => item.label + item.value;
  const icon = (name) => '<svg class="symbol" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  function boostList(t) {
    const items = C.bonuses(t);
    if (!items.length) return '';
    return (
      '<div class="bonuses" aria-label="相对同星基础属性的总加成">' +
      items.map((item) => '<span>' + icon(item.icon) + label(item) + '</span>').join('') +
      '</div>'
    );
  }
  function statusLine(towers) {
    const bond = towers.find((t) => t.bonds.length)?.bonds[0];
    // 点选时说明羁绊自身的效果。长按才展示同星基础上叠加所有来源的总增益。
    if (bond) return bond.name + ' · ' + bond.desc.replace(/^两人/, '');
    const items = unique(towers.flatMap((t) => C.bonuses(t).map(label)));
    return items.slice(0, 2).join(' · ');
  }
  class Emblems {
    constructor(slots) {
      this.slots = slots;
      this.highlighted = [];
      this.aidTimer = 0;
      this.aidTotal = 0;
    }
    board(game) {
      const { s } = game,
        gate = $('capital');
      const target = C.point(s.path.at(-1));
      gate.classList.toggle('top-row', target.y === 0.5);
      gate.style.left = ((target.x - 0.5) * 100) / C.COLS + '%';
      gate.style.top = ((target.y - 0.5) * 100) / C.ROWS + '%';
      $('sovereign').textContent = game.ruler.name;
      this.health(game);
      this.units = [];
      for (let i = 0; i < C.FIELD; i++) {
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
            (t.clock.rapid > 0 || t.clock.drunk > 0 || t.clock.rapidMax > 0 || t.royal === '护驾')
        );
        if (rapid !== v.rapid) {
          v.rapid = rapid;
          if (v.i === selected) changed = true;
          v.node.classList.toggle('rushing', rapid);
        }
      }
      return changed;
    }
    health(game) {
      const { life, court: c } = game.s,
        gate = $('capital');
      const state = !game.terms.guard ? '禁用' : c.line !== null ? '出击中' : c.used ? '已使用' : '待命';
      gate.classList.toggle('used', c.used || !game.terms.guard);
      gate.classList.toggle('long-name', game.ruler.name.length > 2);
      gate.classList.toggle('critical', life <= 2);
      gate.classList.toggle('marching', c.line !== null);
      gate.setAttribute(
        'aria-label',
        game.ruler.name + '，体力 ' + life + ' / ' + game.terms.life + '，虎符' + state + '。查看守城规则'
      );
      gate.title = game.ruler.name + '　' + life + ' / ' + game.terms.life + '　虎符' + state;
      $('hearts').innerHTML = Array.from(
        { length: game.terms.life },
        (_, i) => '<i class="' + (i < life ? 'hp' : 'empty') + '"></i>'
      ).join('');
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
          const pair = game.buffs.find((v) => v.bond === bond);
          const other = pair.from.k === t.k ? pair.to : pair.from;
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
  Object.assign(C, { Emblems, boostList, statusLine });
})(window.Changban);
