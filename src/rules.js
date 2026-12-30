/* 规则层和渲染层通过事件连接。存档保存可重放的独立随机序列和每个组合的独立时钟。 */
(function (root) {
  'use strict';
  const common = typeof module !== 'undefined' && module.exports;
  const C = common
    ? {
        ...require('./field.js'),
        ...require('./units.js'),
        ...require('./camps.js'),
        ...require('./waves.js'),
        ...require('./court.js'),
        ...require('./progress.js'),
        ...require('./expedition.js'),
        ...require('./war.js'),
        ...require('./battle.js'),
      }
    : root.Changban;
  const {
    FIELD,
    SIZE,
    PACK,
    STASH,
    SHADOW,
    STEP,
    VERSION,
    LIFE,
    TOOL,
    MAX_STAR,
    point,
    forward,
    dist2,
    has,
    pick,
    shuffle,
    stepRandom,
    pathAt,
    connected,
    newMap,
    soldiers,
    heroes,
    frontline,
    glyphs,
    partners,
    foes,
    bosses,
    battlefields,
  } = C;
  const kind = (k) =>
    k === TOOL
      ? 'tool'
      : k === SHADOW
        ? 'shadow'
        : has(soldiers, k)
          ? 'soldier'
          : has(partners, k)
            ? 'glyph'
            : '';
  // 前几批递增更明显，十批后回到较缓的长期斜率。五张里兵、字、工具的总体比例不随时间变。
  // 前几次换牌要留出取舍空间，中后期仍能持续购买，不把成长卡死。
  function levelCost(draws) {
    const early = Math.min(draws, 10);
    const late = draws - early;
    return 22 + 3 * early + Math.floor(early / 4) + late + Math.floor(late / 2);
  }
  const ramp = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
  const power = [0, 1, 1.77, 3.1, 5.35, 9.1, 15.45, 26];
  const token = (k, id, lv = 1) => ({ k, id, lv });
  const mergeable = (a, b) => !!a && !!b && a.k !== TOOL && a.k === b.k && a.lv === b.lv && a.lv < MAX_STAR;
  const alive = (m) => m.hp > 0;
  const inside = (a, b, r) => dist2(a, b) <= r * r;

  function fresh(seed, profile = null) {
    seed = seed >>> 0 || 1;
    const bag = { v: seed },
      random = () => stepRandom(bag, 'v');
    for (let i = 0; i < 6; i++) random();
    // 路线与地形单独取随机数。相同种子切换战场不会重抽兵营。
    const plan = profile?.plan,
      fixed = !plan?.pure && has(battlefields, plan?.field) ? plan.field : '';
    const rolled = pick(Object.keys(battlefields), random);
    const training = seed === C.firstBattle.seed,
      field = fixed || (training ? C.firstBattle.field : rolled);
    if (training) bag.v = C.firstBattle.drawRng;
    const terrain = { v: Math.imul(seed ^ 0x715be392, 0x9e3779b1) },
      layout = () => stepRandom(terrain, 'v');
    const map = newMap(layout, field, training && field === C.firstBattle.field),
      { path, open, starts } = map;
    const battlefield = C.generate(map, layout);
    const slots = Array(SIZE).fill(null);
    let id = 0;
    const give = (i, k) => {
      slots[i] = token(k, ++id);
    };
    const first = pick(
      ['赵云', '岳飞', '张飞', '岳云', '关羽', '项羽', '李白', '白起', '韩信', '李牧'],
      random
    );
    const which = random() < 0.5 ? 0 : 1;
    give(starts[which], first[which]);
    give(starts[2], pick(['刀', '枪', '骑'], random));
    give(starts[3], '弓');
    const hand = [
      '弓',
      pick(frontline, random),
      pick(frontline, random),
      random() < 0.36 ? first[1 - which] : pick(glyphs, random),
      random() < 0.44 ? TOOL : pick(frontline, random),
    ];
    shuffle(hand, random).forEach((k, i) => give(FIELD + i, k));
    const s = {
      ...battlefield,
      court: C.newCourt(),
      war: {},
      ver: VERSION,
      seed,
      phase: 'prep',
      path,
      open,
      slots,
      id,
      clocks: {},
      drawRng: bag.v,
      enemyRng: (seed ^ 0x135a981d) >>> 0,
      food: C.startFood(1),
      draws: 0,
      dry: 0,
      dug: 0,
      merges: 0,
      time: 0,
      life: LIFE,
      kills: 0,
      defeated: 0,
      peakCamp: 0,
      peakAwake: 0,
      breathWave: 0,
      mobs: [],
      zones: [],
      hexes: Array(FIELD).fill(null),
      nextId: 0,
      bossId: 0,
    };
    C.prepareWave(s, 1);
    C.placeStele(s);
    return profile ? C.embark(s, profile) : s;
  }

  // 按方向枚举“边”，不标记字已使用。一个交叉点可同时是多个名字的首字或末字。
  function formation(slots, path, state = {}) {
    // 只对本次阵势投影有效等级。预览、合星、存档始终读取原牌。
    if (state.hexes?.some((h) => h?.skill === 'howl')) {
      slots = slots.map((u, i) =>
        u && state.hexes[i]?.skill === 'howl' ? { ...u, lv: C.effectiveLevel(u, state.hexes[i]) } : u
      );
    }
    const towers = [],
      byCell = Array.from({ length: FIELD }, () => []);
    function add(i, j) {
      const a = slots[i],
        b = slots[j],
        hero = i !== j,
        k = hero ? a.k + b.k : a.k;
      const def = hero ? heroes[k] : soldiers[k];
      if (!def) return;
      const p = point(i),
        q = point(j);
      const avg = (a.lv + b.lv) / 2;
      const t = {
        left: i,
        right: j,
        k,
        hero,
        def,
        key: hero ? a.id + '.' + b.id : String(a.id),
        x: (p.x + q.x) / 2,
        y: (p.y + q.y) / 2,
        vertical: p.x === q.x && hero,
        range: def.range,
        damage: (def.atk * (power[a.lv] + power[b.lv])) / 2,
        cd: def.cd / (1 + 0.053 * (avg - 1)),
        skillCd: hero ? def.skillCd / (1 + 0.052 * (Math.min(a.lv, b.lv) - 1)) : 0,
      };
      // 升星后的原始数值。羁绊、地形、连营和支援的净增量据此显示。
      t.base = { damage: t.damage, range: t.range, cd: t.cd, skillCd: t.skillCd };
      towers.push(t);
      byCell[i].push(t);
      if (i !== j) byCell[j].push(t);
    }
    for (let i = 0; i < FIELD; i++) {
      const a = slots[i];
      if (!a) continue;
      if (has(soldiers, a.k)) add(i, i);
      else if (has(partners, a.k))
        for (const j of forward(i)) {
          if (slots[j] && has(heroes, a.k + slots[j].k)) add(i, j);
        }
    }
    return C.evaluate(towers, byCell, slots, path, state, C.termsFor(state));
  }
  function validate(s) {
    if (!s || s.ver !== VERSION || !['prep', 'fight', 'ended'].includes(s.phase)) return false;
    const uint = (x) => Number.isSafeInteger(x) && x >= 0;
    const nums = (o, keys) => o && keys.every((k) => Number.isFinite(o[k]) && o[k] >= 0 && o[k] < 1e90);
    if (
      ![
        'seed',
        'drawRng',
        'enemyRng',
        'id',
        'food',
        'draws',
        'dry',
        'dug',
        'merges',
        'life',
        'kills',
        'defeated',
        'nextId',
        'bossId',
      ].every((k) => uint(s[k]))
    )
      return false;
    if (s.awoke !== undefined && typeof s.awoke !== 'boolean') return false;
    if (
      s.breathWave !== undefined &&
      (!Number.isSafeInteger(s.breathWave) || s.breathWave < 0 || s.breathWave > s.wave)
    )
      return false;
    if ([s.peakCamp, s.peakAwake].some((v) => v !== undefined && (!uint(v) || v > FIELD * 2))) return false;
    if (
      !s.seed ||
      s.seed > 0xffffffff ||
      s.life > LIFE ||
      (s.life === 0) !== (s.phase === 'ended') ||
      s.bossId >= bosses.length
    )
      return false;
    if (!nums(s, ['time']) || !connected(s.path) || s.path.length < 20) return false;
    if (s.court !== undefined && !C.validCourt(s.court, s.path.length - 1)) return false;
    if (!C.validRun(s)) return false;
    const array = (v, n) => Array.isArray(v) && v.length === n;
    if (
      !array(s.open, FIELD) ||
      !s.open.every((v) => typeof v === 'boolean') ||
      s.path.some((i) => s.open[i])
    )
      return false;
    if (!has(C.battlefields, s.field) || typeof s.field !== 'string' || !nums(s, ['tactic'])) return false;
    if (
      !array(s.ground, FIELD) ||
      !s.ground.every(
        (v, i) =>
          typeof v === 'string' &&
          (!v ||
            (has(C.terrain, v) &&
              !s.path.includes(i) &&
              (!s.open[i] || !['rock', 'chest', 'camp'].includes(v))))
      )
    )
      return false;
    if (
      s.landform !== undefined &&
      (!array(s.landform, FIELD) ||
        !s.landform.every(
          (v, i) =>
            typeof v === 'string' &&
            (!v || (has(C.landforms, v) && s.path.includes(i) && i !== s.path[0] && i !== s.path.at(-1)))
        ))
    )
      return false;
    if (
      !array(s.hexes, FIELD) ||
      !s.hexes.every(
        (h, i) =>
          h === null ||
          (s.open[i] &&
            h &&
            typeof h.skill === 'string' &&
            has(C.hexDefs, h.skill) &&
            Number.isFinite(h.left) &&
            h.left > 0 &&
            h.left <= C.hexDefs[h.skill].seconds)
      )
    )
      return false;
    if (!array(s.slots, SIZE) || !s.clocks || typeof s.clocks !== 'object') return false;
    const ids = new Set();
    for (const [i, u] of s.slots.entries()) {
      if (u === null) continue;
      if (
        !u ||
        typeof u.k !== 'string' ||
        !kind(u.k) ||
        !uint(u.id) ||
        u.id < 1 ||
        u.id > s.id ||
        ids.has(u.id)
      )
        return false;
      if (!uint(u.lv) || u.lv < 1 || u.lv > MAX_STAR || (u.k === TOOL && u.lv !== 1)) return false;
      if (u.writ !== undefined && (u.writ !== u.k || !s.run?.picks.includes(u.writ))) return false;
      if (i < FIELD && (!s.open[i] || u.k === TOOL)) return false;
      ids.add(u.id);
    }
    if (
      !Object.values(s.clocks).every(
        (c) =>
          nums(c, ['wait', 'skill', 'rapid']) &&
          uint(c.strikes) &&
          (c.order === undefined || (c.order === true && C.talents(s.run).order && c.skill === 0))
      )
    )
      return false;
    if (
      !Array.isArray(s.zones) ||
      s.zones.length > 40 ||
      !s.zones.every((z) => C.validZone(z, s.path)) ||
      s.zones.filter((z) => z.style === 'mine').length > 6
    )
      return false;
    if (!Array.isArray(s.mobs) || s.mobs.length > 512 || !C.validWave(s) || !C.validCombat(s)) return false;
    return s.mobs.every(
      (m) =>
        m &&
        typeof m.k === 'string' &&
        has(foes, m.k) &&
        nums(m, [
          'id',
          'hp',
          'max',
          'd',
          'speed',
          'slow',
          'stun',
          'shield',
          'armorBreak',
          'bossCd',
          'rage',
          'prep',
          'haste',
          'burn',
          'burnDps',
          'weaken',
          'armor',
          'tenacity',
          'pulse',
          'snare',
          'ropeSlow',
          'mark',
          'fireLeft',
          'fireRate',
        ]) &&
        m.tenacity <= 1 &&
        m.hp > 0 &&
        m.hp <= m.max &&
        m.d < s.path.length - 1 &&
        m.speed > 0 &&
        Array.isArray(m.cells) &&
        m.cells.every((i) => uint(i) && i < FIELD) &&
        (m.k === '将' ? uint(m.boss) && m.boss < bosses.length : m.boss === -1)
    );
  }

  // 旧版先补留牌位和地形，再接入两拍。升级只读旧对象，不消耗抽牌和敌军随机数。
  function loadSave(s) {
    if (s?.ver === VERSION) return validate(s) ? s : null;
    if (
      ![4, 5].includes(s?.ver) ||
      !['setup', 'fight', 'ended'].includes(s.phase) ||
      !Array.isArray(s.mobs) ||
      s.mobs.length > 512 ||
      !Array.isArray(s.slots) ||
      !Array.isArray(s.frozen) ||
      s.frozen.length !== FIELD ||
      !s.frozen.every((v) => Number.isFinite(v) && v >= 0 && v <= 4.5) ||
      !['time', 'bossAt', 'spawnIn', 'freeIn'].every((k) => Number.isFinite(s[k]) && s[k] >= 0)
    )
      return null;
    const next = {
      ...s,
      ver: VERSION,
      hexes: s.frozen.map((left) => (left ? { skill: 'sima', left } : null)),
    };
    if (s.ver === 4) {
      if (s.slots.length !== STASH) return null;
      const oldBosses = ['lubu', 'dongzhuo', 'caocao', 'sima', 'qin'];
      const remap = (i) => (Number.isInteger(i) ? bosses.findIndex((b) => b.skill === oldBosses[i]) : -1);
      Object.assign(next, {
        slots: [...s.slots, null],
        ground: Array(FIELD).fill(''),
        field: '官渡',
        tactic: 16,
        bossId: remap(s.bossId),
        mobs: s.mobs.map((m) => ({
          ...m,
          boss: m?.k === '将' ? remap(m.boss) : m?.boss,
          snare: 0,
          ropeSlow: 0,
          mark: 0,
          fireLeft: 0,
          fireRate: 0,
        })),
      });
    }
    if (!Number.isInteger(next.bossId) || !bosses[next.bossId]) return null;
    for (const key of ['bossAt', 'spawnIn', 'freeIn', 'frozen']) delete next[key];
    C.resumeWaves(next);
    if (next.phase === 'prep') next.hexes.fill(null);
    if (!validate(next)) return null;
    if (s.ver === 4) {
      const rng = { v: s.seed };
      Object.assign(
        next,
        C.generate(next, () => stepRandom(rng, 'v'), next.field, true)
      );
    }
    return next;
  }

  class Game extends C.Battle {
    constructor(seed = Date.now(), emit = () => {}, state = null, profile = null) {
      super();
      this.s = loadSave(state) || fresh(seed, profile);
      // 兼容上个版本的在途战局。只给缺少新字段的旧档补一次虎符。
      this.s.court ??= C.newCourt();
      if (!this.s.war) {
        this.s.war = {};
        if (this.s.phase === 'fight') this.s.trackedFrom = this.s.time;
      }
      if (profile && !this.s.run) C.embark(this.s, profile, true);
      this.terms = C.termsFor(this.s);
      this.wave = C.wavePlan(this.s);
      // 游标从波内时间推导。恢复同一帧时不会把已出场的小队再发一次。
      this.cursor =
        this.s.phase === 'prep' ? 0 : this.wave.events.filter((e) => e.at <= this.s.waveTime + 1e-8).length;
      this.emit = emit;
      this.road = new Set(this.s.path);
      this.rebuild();
      for (const m of this.s.mobs) Object.assign(m, pathAt(this.s.path, m.d));
    }
    rebuild(after = formation(this.s.slots, this.s.path, this.s)) {
      Object.assign(this, after);
      const s = this.s,
        prev = s.clocks;
      s.clocks = {};
      for (const t of this.towers) {
        // 两将共用同一枚字也不能互相重置普攻或技能冷却。
        t.clock = s.clocks[t.key] = prev[t.key] || {
          wait: s.phase === 'fight' ? 0.28 : 0,
          skill: t.skillCd * 0.55,
          rapid: 0,
          strikes: 0,
        };
      }
      // 暂时移走白或起再复位，仍是同一对实体牌。保留杀意，不能借重排复制给另一将。
      for (const [key, old] of Object.entries(prev))
        if (old.fury && !s.clocks[key]) {
          const [a, b] = key.split('.').map(Number);
          if (
            s.slots.some((u) => u?.id === a && u.k === '白') &&
            s.slots.some((u) => u?.id === b && u.k === '起')
          )
            s.clocks[key] = old;
        }
      this.checkLog = true;
      this.awakeCount = this.towers.filter((t) => t.awake).length;
      this.locked = s.open.filter((v, i) => !v && this.onLand(i)).length;
    }
    // 题字按本局首次触发，独立于只在战斗帧记录的军功峰值。
    reportFormation(awakened, group, newBonds = []) {
      const s = this.s,
        firstAwakening = !!awakened.length && !s.awoke && !s.peakAwake;
      if (firstAwakening) s.awoke = true;
      this.emit('formation', { newBonds, awakened, group, firstAwakening });
    }
    refreshField() {
      const before = this.awakeCount;
      this.rebuild();
      if (!before && this.awakeCount && !this.s.awoke && !this.s.peakAwake)
        this.reportFormation(this.towers.filter((t) => t.awake));
      this.emit('fieldChanged', {});
    }
    get telegraph() {
      return this.s.mobs.find((m) => m.hp > 0 && m.prep > 0 && m.cells.length);
    }
    bossDef(m) {
      return bosses[m.boss];
    }
    get canCast() {
      return this.s.phase === 'fight' && !this.s.tactic && this.s.mobs.some(alive);
    }
    useTactic() {
      const cast = C.useTactic(this);
      if (cast && this.pendingRefresh) {
        this.pendingRefresh = false;
        this.refreshField();
      }
      if (cast) this.checkClear();
      return cast;
    }
    get guardStart() {
      return this.terms.hold ? Math.ceil((this.s.path.length - 1) * 0.75) : Infinity;
    }
    get buildsLeft() {
      return this.terms.build ? 2 - (this.s.run.built || 0) : 0;
    }
    get rebateDue() {
      return this.terms.rebate && (this.s.draws + 1) % 3 === 0;
    }
    get ruler() {
      return C.rulers[this.s.court.ruler];
    }
    get cost() {
      const n = this.s.draws,
        price = levelCost(n);
      if (this.s.court.ruler !== 'wei') return price;
      const supply = C.weiSupply;
      if (n < supply.batches) return supply.price;
      return Math.min(price, supply.price + supply.step * (n - supply.batches + 1));
    }
    bossDelay(def) {
      return def.cd * this.terms.bossRate;
    }
    hubThreshold(i) {
      return C.hubThreshold(this.s, this.terms, i);
    }
    get active() {
      return this.s.phase !== 'ended';
    }
    get boss() {
      return this.s.mobs.find((m) => m.k === '将' && alive(m));
    }
    get remaining() {
      return this.wave.events.length - this.cursor + this.s.mobs.length;
    }
    get ready() {
      return this.towers.some((t) => !t.def.support && !t.disabled && t.coverage.length);
    }
    onLand(i) {
      return Number.isInteger(i) && i >= 0 && i < FIELD && !this.road.has(i) && this.s.ground[i] !== 'rock';
    }
    available(i) {
      return Number.isInteger(i) && i >= 0 && i < SIZE && (i >= FIELD || this.s.open[i]);
    }
    random() {
      return stepRandom(this.s, 'drawRng');
    }
    traffic() {
      return stepRandom(this.s, 'enemyRng');
    }
    drawType(tools = 0) {
      const s = this.s;
      if (this.locked > tools && (s.dry >= 11 || this.random() < 0.115)) {
        s.dry = 0;
        return TOOL;
      }
      s.dry++;
      const picks = s.run?.picks;
      if (this.random() < C.shadowChance(picks)) return SHADOW;
      if (this.random() >= 0.185) return C.drawSoldier(picks, () => this.random());
      // 先抽中一张字牌才有机会偏向已出战的组合。不会补出第一个武将。
      const phase = ramp(s.wave, 3, 12);
      if (phase > 0 && this.random() < 0.32 * phase) {
        const choices = [];
        for (const t of this.towers)
          if (t.hero && !t.disabled) {
            for (const i of [t.left, t.right]) {
              const u = s.slots[i];
              if (t.hubs.includes(i) && u.lv < this.hubThreshold(i)) choices.push(u.k, u.k, u.k);
              else for (const name of partners[u.k]) if (name !== t.k) choices.push(name.replace(u.k, ''));
            }
          }
        if (choices.length) return C.pickLetter(choices, picks, () => this.random());
      }
      const pool =
        this.random() < 0.22 + 0.1 * phase ? ['张', '李', '岳', '飞', '云', '白', '羽', '信', '牧'] : glyphs;
      return C.pickLetter(pool, picks, () => this.random());
    }
    recruit() {
      const s = this.s;
      if (!this.active) return '本局已结束';
      if (s.food < this.cost) return '桃子不足，击破敌军可获得补给';
      const price = this.cost;
      let tools = Number(s.slots[STASH]?.k === TOOL);
      const cards = [],
        twoStar = 0.27 * ramp(s.wave, 5, 16);
      for (let i = 0; i < PACK; i++) {
        const k = this.drawType(tools);
        if (k === TOOL) tools++;
        const lv = twoStar > 0 && has(partners, k) && this.random() < twoStar ? 2 : 1;
        cards.push(token(k, ++s.id, lv));
      }
      const due = this.rebateDue,
        refund = due ? Math.floor(price / 2) : 0;
      const chosen = (u) => s.run?.picks.includes(u.k);
      const hits = cards.filter(chosen);
      const trained = [];
      if (due && this.terms.drill) {
        // 先抽满五张，再按钦点优先与原有次序升星，不改概率和随机序列。
        for (const u of [...hits, ...cards.filter((u) => !chosen(u))]) {
          if (u.k === TOOL || u.k === SHADOW || u.lv >= MAX_STAR) continue;
          u.lv++;
          trained.push(u);
          if (trained.length === 2) break;
        }
      }
      s.slots.splice(FIELD, PACK, ...cards);
      s.food += refund - price;
      s.draws++;
      for (const u of hits) u.writ = u.k;
      if (hits.length) s.run.hits = (s.run.hits || 0) + hits.length;
      C.noteCards(s.run, cards);
      this.emit('draw', { price, cards, refund, hits, trained });
      if (due) this.emit('perk', { key: 'rebate', refund, trained });
      return '';
    }
    // 快捷操作和拖动共用判定。遍历候选格时无需逐格重建全盘武将。
    checkMove(a, b) {
      const s = this.s,
        from = s.slots[a],
        to = s.slots[b];
      if (
        !this.active ||
        !this.available(a) ||
        !from ||
        !Number.isInteger(b) ||
        b < 0 ||
        b >= SIZE ||
        a === b
      )
        return { error: '请选择另一格' };
      if (from.stele) return { error: '古碑固定在此，可向碑上合星' };
      if (to?.stele && from.k !== SHADOW && !mergeable(from, to))
        return { error: '古碑不可换位，仅收同字同星牌' };
      if (this.road.has(b)) return { error: '行军道路不能布阵' };
      if (s.ground[b] === 'rock') return { error: '山石无法开挖' };
      if (from.k === TOOL && b < FIELD) {
        if (s.open[b]) return { error: '这个阵位已经开放' };
        // 预览和实际落铲用同一个判定。划过普通地时不消耗筑台次数。
        const dig = { type: 'dig', a, b };
        if (s.ground[b] === 'camp') dig.extra = C.campNeighbors(s, b);
        if (this.buildsLeft && !s.ground[b]) dig.built = true;
        return dig;
      }
      if (!this.available(b)) return { error: '先用铲子开格' };
      if (a < FIELD && to?.k === TOOL) return { error: '铲子只能用来开地' };
      if (from.k === SHADOW && to && to.k !== SHADOW && to.k !== TOOL) {
        if (from.lv !== to.lv) return { error: '影只能复制同星牌' };
        return { type: 'copy', a, b };
      }
      return { type: mergeable(from, to) ? 'merge' : to ? 'swap' : 'move', a, b };
    }
    probe(a, b) {
      const result = this.checkMove(a, b);
      if (result.error || result.type === 'dig') return result;
      const { type } = result,
        s = this.s,
        slots = s.slots.slice(),
        from = slots[a],
        to = slots[b];
      if (type === 'copy') {
        slots[a] = token(to.k, from.id, from.lv);
      } else if (type === 'merge') {
        slots[a] = null;
        slots[b] = { ...to, lv: to.lv + 1 };
      } else {
        slots[a] = to;
        slots[b] = from;
      }
      const after = formation(slots, s.path, s);
      const missing = (t, arr) => t.hero && !arr.some((u) => u.key === t.key);
      const formed = after.towers.filter((t) => missing(t, this.towers));
      const lost = this.towers.filter((t) => missing(t, after.towers));
      return { type, a, b, slots, after, formed, lost };
    }
    put(a, b) {
      const r = this.probe(a, b);
      if (r.error) return r;
      const s = this.s,
        source = s.slots[a];
      const previous = {
        camps: new Map(this.towers.filter((t) => t.hero).map((t) => [t.key, t.camp])),
        bonds: this.buffs.map((p) => p.bond.name),
        awake: this.towers.filter((t) => t.awake).map((t) => t.key),
      };
      if (r.type === 'dig') {
        s.slots[a] = null;
        s.open[b] = true;
        s.dug++;
        if (r.built) {
          s.ground[b] = 'high';
          s.run.built = (s.run.built || 0) + 1;
          this.emit('perk', { key: 'build', cell: b });
        }
        if (s.ground[b] === 'chest') {
          r.treasure = Math.floor(this.cost / 2);
          s.food += r.treasure;
          s.tactic = Math.max(0, s.tactic - 8);
          s.ground[b] = '';
        } else if (s.ground[b] === 'camp') {
          for (const n of r.extra) s.open[n] = true;
          s.dug += r.extra.length;
          s.ground[b] = '';
        }
      } else {
        s.slots = r.slots;
        if (r.type === 'merge') {
          s.merges++;
          // 如果把出战中的白或起拖去合星，杀意随这枚字迁到存活的牌上。
          // 两对相同的组合合成一对时取较高层数，不能通过反复拆装复制层数。
          const keep = s.slots[b];
          if (keep.k === '白' || keep.k === '起') {
            const part = keep.k === '白' ? 0 : 1;
            for (const [key, c] of Object.entries(s.clocks))
              if (c.fury) {
                const ids = key.split('.').map(Number);
                if (ids[part] !== source.id) continue;
                ids[part] = keep.id;
                const moved = ids.join('.');
                if (s.clocks[moved]) s.clocks[moved].fury = Math.max(s.clocks[moved].fury || 0, c.fury);
                else s.clocks[moved] = c;
                delete s.clocks[key];
              }
          }
        }
      }
      this.rebuild(r.after);
      this.emit(r.type, r);
      const newBonds = this.buffs.filter((p) => !previous.bonds.includes(p.bond.name));
      const awakened = this.towers.filter((t) => t.awake && !previous.awake.includes(t.key));
      // 新连成的小队也有自己的反馈，不能总是把特效画在全场最大的一队上。
      const group = this.groups
        .filter((team) => team.length > 1 && team.some((t) => (previous.camps.get(t.key) || 1) < team.length))
        .sort((a, b) => b.length - a.length)[0];
      if (group || newBonds.length || awakened.length) this.reportFormation(awakened, group, newBonds);
      return r;
    }
    threatened(i) {
      const boss = this.telegraph;
      return (
        !!boss &&
        boss.cells.includes(i) &&
        !this.s.slots[i]?.stele &&
        C.atRisk(this.s.slots, this.bossDef(boss).skill, [i]).length > 0
      );
    }
    // 自动闪避只走场上空格。等距时优先保住武将。
    dodgeTarget(i) {
      const s = this.s,
        boss = this.telegraph;
      if (!this.threatened(i)) return -1;
      const free = s.open.flatMap((open, j) =>
        open && !s.slots[j] && !s.hexes[j] && !boss.cells.includes(j) ? [j] : []
      );
      if (!free.length) return -1;
      const distance = (j) => dist2(point(i), point(j)),
        min = Math.min(...free.map(distance));
      const options = free
        .filter((j) => distance(j) === min)
        .map((j) => this.probe(i, j))
        .filter((r) => !r.error);
      options.sort((a, b) => a.lost.length - b.lost.length || b.formed.length - a.formed.length || a.b - b.b);
      return options[0]?.b ?? -1;
    }
    // 无空阵位时仍可手选换位或撤回兵营。影的复制留在原格，不能拿来闪避。
    escapeTargets(i) {
      if (!this.threatened(i)) return [];
      const { slots, hexes } = this.s,
        locked = this.telegraph.cells;
      const choices = [];
      for (let j = 0; j < SIZE; j++) {
        if (locked.includes(j) || hexes[j]) continue;
        const { type } = this.checkMove(i, j);
        // 红圈牌可以明确点兵营同星牌撤离合星，但快捷条不能擅自把主力收回。
        if (type === 'move' || type === 'swap' || (type === 'merge' && j >= FIELD)) choices.push(j);
      }
      // 优先空格，再选未成将的低星牌。已留的牌只允许手动换出。
      const score = (j) =>
        j === STASH ? 100 : !slots[j] ? 0 : slots[j].lv + (this.byCell[j]?.length || 0) * 8;
      return choices.sort((a, b) => score(a) - score(b) || a - b);
    }
    digTargets(i) {
      if (this.s.slots[i]?.k !== TOOL) return [];
      const { ground, path } = this.s,
        choices = [];
      for (let j = 0; j < FIELD; j++) {
        const dig = this.checkMove(i, j);
        if (dig.type !== 'dig') continue;
        // 先取补给，其次是特殊地形。同类选择能覆盖更多道路的阵位。
        const near = path.filter((k) => dist2(point(j), point(k)) <= 2).length;
        const value = ground[j] === 'chest' ? 3 : ground[j] ? 2 : dig.built ? 1 : 0;
        choices.push({ j, score: value * 10 + near });
      }
      return choices.sort((a, b) => b.score - a.score || a.j - b.j).map((c) => c.j);
    }
    // 只查空位周围的四个方向。未发现的姓名不进入预览结果，零击破也算出战过。
    knownHero(k, book = {}) {
      return has(book, k) || has(this.s.run?.log?.heroes || {}, k);
    }
    heroTargets(i, book = {}) {
      const { slots, open, hexes } = this.s,
        u = slots[i],
        locked = this.telegraph?.cells;
      if (!this.active || !this.available(i) || !u || u.stele || !has(partners, u.k) || hexes[i]) return [];
      const result = [];
      for (let j = 0; j < FIELD; j++) {
        if (!open[j] || slots[j] || hexes[j] || locked?.includes(j)) continue;
        const names = new Set();
        let spark = false;
        for (const n of C.near[j]) {
          if (n === i || !slots[n] || hexes[n] || locked?.includes(n)) continue;
          const k = n < j ? slots[n].k + u.k : u.k + slots[n].k;
          if (!has(heroes, k)) continue;
          if (this.knownHero(k, book)) names.add(k);
          else spark = true;
        }
        if (!names.size && !spark) continue;
        const item = { to: j, names: [...names], spark, score: 0 };
        // 只为已知组合评估覆盖和连营，不代玩家拆将或搬入预警格。
        if (names.size && !locked?.includes(i)) {
          const move = this.probe(i, j);
          if (!move.error && !move.lost.length) {
            for (const t of move.after.byCell[j])
              if (names.has(t.k) && !t.disabled) {
                item.score += 1 + t.coverage.length + 4 * (t.camp - 1) + 8 * Number(!!t.awake);
              }
          }
        }
        result.push(item);
      }
      return result.sort((a, b) => b.score - a.score || a.to - b.to);
    }
    // 只为能独立攻击的兵牌推荐空阵位。
    deployTarget(i) {
      const { slots, open, hexes } = this.s,
        def = soldiers[slots[i]?.k];
      if (i < FIELD || !def || def.support || !this.active) return -1;
      const locked = this.telegraph?.cells;
      let best = -1,
        score = 0;
      for (let j = 0; j < FIELD; j++) {
        if (!open[j] || slots[j] || hexes[j] || locked?.includes(j)) continue;
        const t = this.probe(i, j).after.byCell[j][0];
        const value = (t.coverage.length * t.damage) / t.cd;
        if (value > score) {
          best = j;
          score = value;
        }
      }
      return best;
    }
    mergeTargets(i, includeStele = false) {
      const s = this.s,
        u = s.slots[i];
      if (!this.active || !u || (u.stele && !includeStele) || u.lv >= MAX_STAR || u.k === TOOL) return [];
      const locked = this.telegraph?.cells;
      const rank = (j) =>
        j >= FIELD ? (j === STASH ? -2 : -1) : this.byCell[j].length * 2 + Number(!!s.slots[j].stele);
      return s.slots
        .flatMap((v, j) => (j !== i && mergeable(u, v) && !s.hexes[j] && !locked?.includes(j) ? [j] : []))
        .sort((a, b) => rank(b) - rank(a) || a - b);
    }
    // 手选与预览共用方向。普通换位、复制和开地维持原方向。只有主动点兵营撤离
    // 红圈时才允许场上牌合回兵营。两张场上牌优先保留古碑和连着更多武将的字。
    cardAction(i, j) {
      const { slots } = this.s;
      if (!mergeable(slots[i], slots[j])) return { from: i, to: j };
      const keep =
        slots[i].stele ||
        (!slots[j].stele &&
          (i >= FIELD
            ? i === STASH && j >= FIELD
            : !this.threatened(i) && (j >= FIELD || this.heroCount(i) > this.heroCount(j))));
      return { from: keep ? j : i, to: keep ? i : j, type: 'merge' };
    }
    heroCount(i) {
      return this.byCell[i]?.filter((t) => t.hero).length || 0;
    }
    mergeActions(i) {
      const { hexes } = this.s,
        locked = this.telegraph?.cells;
      if ((hexes[i] || locked?.includes(i)) && !this.threatened(i)) return [];
      const actions = this.mergeTargets(i, true)
        .map((j) => this.cardAction(i, j))
        .filter(
          ({ from, to }) =>
            !(i < FIELD && to >= FIELD) && !locked?.includes(to) && this.checkMove(from, to).type === 'merge'
        );
      // 兵营起手按目标排序。场上起手先消耗普通兵营牌，再用闲牌，尽量不拆将。
      if (i < FIELD) {
        const cost = ({ from }) => (from === STASH ? 2 : from >= FIELD ? 0 : 1 + this.heroCount(from) * 2);
        actions.sort((a, b) => cost(a) - cost(b));
      }
      return actions;
    }
    start() {
      const s = this.s;
      if (s.phase !== 'prep' || !this.ready) return false;
      delete s.breathWave;
      s.phase = 'fight';
      this.release();
      this.emit('start', { wave: this.wave });
      return true;
    }
    release() {
      const { s, wave } = this;
      while (this.cursor < wave.events.length && wave.events[this.cursor].at <= s.waveTime + 1e-8) {
        const e = wave.events[this.cursor++];
        this.spawn(e.k === '将', e.k);
      }
    }
    disperseGuards(m) {
      const { s, wave, cursor } = this;
      if (
        s.carry ||
        wave.boss !== this.bossDef(m) ||
        cursor === wave.events.length ||
        !wave.events.slice(0, cursor).some((e) => e.k === '将')
      )
        return;
      s.dispersedAt = s.waveTime;
      this.wave = C.wavePlan(s);
    }
    checkClear() {
      const { s, wave } = this;
      if (s.phase !== 'fight' || !s.life || this.remaining) return;
      s.food += wave.reward;
      s.hexes.fill(null);
      if (s.court.line !== null) {
        s.court.line = null;
        this.emit('guardEnd', { count: s.court.routed });
      }
      const duration = s.waveTime;
      C.prepareWave(s, s.wave + 1);
      // 呼吸窗的起点只在清空在场敌军后记录，不能从本波出兵或预览时间推算。
      s.breathWave = s.wave;
      this.wave = C.wavePlan(s);
      this.cursor = 0;
      this.rebuild();
      this.emit('waveClear', { wave, duration, reward: wave.reward, next: this.wave });
    }
    spawn(boss = false, forced = null, atDist = 0) {
      const s = this.s,
        k = boss ? '将' : forced || '卒';
      const def = foes[k],
        idx = boss ? s.bossId : -1,
        leader = bosses[idx];
      const hp = Math.round(C.waveScale(s.wave, boss) * def.hp * (leader?.hp ?? 1));
      const pace = (s.wave - 1) * 32;
      const speed =
        def.speed *
        (leader?.speed ?? 1) *
        (1 + 0.36 * (1 - Math.exp(-pace / 315))) *
        (s.path.length / 39) ** 0.41;
      const d = Math.max(0, Math.min(s.path.length - 1.5, atDist));
      // 极端长局只增加后段控制抗性，前 46 波逐帧保持旧规则，避免医兵和击退在高波形成无尽控制循环。
      const m = {
        k,
        id: ++s.nextId,
        boss: idx,
        d,
        hp,
        max: hp,
        speed,
        armor: leader?.armor ?? def.armor,
        tenacity:
          def.tenacity +
          (1 - def.tenacity) * 0.4 * C.veteran(s.wave) +
          (1 - def.tenacity) * 0.25 * ramp(s.wave, 46, 60),
        slow: 0,
        stun: 0,
        shield: k === '盾' ? Math.round(hp * 0.2) : 0,
        armorBreak: 0,
        haste: 0,
        rage: 0,
        aura: '',
        burn: 0,
        burnDps: 0,
        fireLeft: 0,
        fireRate: 0,
        weaken: 0,
        mark: 0,
        snare: 0,
        ropeSlow: 0,
        pulse: k === '医' ? 4 : k === '疾' ? 2.2 : 5,
        bossCd: boss ? this.bossDelay(leader) * 0.64 : 0,
        prep: 0,
        cells: [],
        ...pathAt(s.path, d),
      };
      s.mobs.push(m);
      if (boss) this.emit('boss', { mob: m });
      return m;
    }
    windUp(boss, def) {
      boss.prep = def.wind;
      boss.cells = C.targetCells(this, def.skill);
      this.emit('warning', { boss, name: def.tag, cells: boss.cells });
    }
    triggerBossSkill(boss, dt) {
      const s = this.s,
        def = bosses[boss.boss],
        skill = def.skill;
      if (boss.prep <= 0) {
        boss.bossCd = Math.max(0, boss.bossCd - dt);
        if (!boss.bossCd) this.windUp(boss, def);
        return;
      }
      boss.prep = Math.max(0, boss.prep - dt);
      if (boss.prep > 0) return;
      boss.bossCd = this.bossDelay(def);
      const p = {
        boss,
        skill,
        name: def.tag,
        cells: boss.cells,
        hitCells: C.atRisk(s.slots, skill, boss.cells),
      };
      if (skill === 'lubu') {
        p.from = { x: boss.x, y: boss.y };
        if (!boss.blocked) {
          boss.d = Math.min(s.path.length - 1, boss.d + 3.3);
          boss.rage = 2;
        }
        boss.stun = boss.slow = 0;
        p.to = pathAt(s.path, boss.d);
        Object.assign(boss, p.to);
      } else if (skill === 'dongzhuo') {
        boss.shield = Math.min(boss.max * 0.5, boss.shield + Math.ceil(boss.max * 0.21));
      } else if (skill === 'caocao') {
        for (const [i, k] of ['疾', '疾', '盾'].entries()) this.spawn(false, k, boss.d + 0.6 - i * 0.66);
        for (const m of s.mobs) if (inside(boss, m, 3.1) && !m.chaos && !m.blocked) m.haste = 4;
      } else if (['sima', 'riot', 'blaze', 'howl'].includes(skill)) {
        C.disrupt(this, skill, boss.cells);
      } else if (skill === 'qin') {
        const victims = s.mobs.filter((m) => m.k !== '将' && alive(m) && inside(boss, m, 3.4)).slice(0, 3);
        p.lines = victims;
        for (const m of victims) {
          m.hp = 0;
          boss.hp = Math.min(boss.max, boss.hp + boss.max * 0.07);
          boss.speed *= 1.12;
        }
      }
      boss.cells = [];
      this.emit('bossSkill', p);
    }
    march(dt) {
      const s = this.s;
      // 本帧新传出的火从下一帧开始计时，保证前后相邻两人接火的时长一致。
      if (s.mobs.some((m) => m.flame)) {
        const burning = s.mobs.filter((m) => m.flame);
        for (const m of burning) if (alive(m)) this.flames(m, dt);
      }
      for (const m of s.mobs) {
        if (!alive(m)) continue;
        if (m.fireLeft > 0) {
          this.damageByLife(m, m.fireRate * Math.min(dt, m.fireLeft) * this.firePower(m));
          m.fireLeft = Math.max(0, m.fireLeft - dt);
        }
        if (m.burn > 0) {
          this.damageMob(
            m,
            m.burnDps * Math.min(dt, m.burn),
            null,
            false,
            this.firePower(m),
            false,
            m.burnOwner || '刀'
          );
          m.burn = Math.max(0, m.burn - dt);
          if (!m.burn) {
            m.burnDps = 0;
            delete m.burnOwner;
          }
        }
        if (!alive(m)) continue;
        if (m.k === '将' && !m.stun && (!m.dread || m.prep)) this.triggerBossSkill(m, dt);
        if (m.k === '医' || m.k === '疾') {
          m.pulse = Math.max(0, m.pulse - dt);
          if (!m.pulse) {
            if (m.k === '医') {
              m.pulse = 4;
              if (m.chaos) continue;
              for (const other of s.mobs)
                if (
                  other !== m &&
                  alive(other) &&
                  !other.burn &&
                  !other.fireLeft &&
                  !other.flame &&
                  !other.noHeal &&
                  !other.chaos &&
                  inside(m, other, 2)
                )
                  other.hp = Math.min(other.max, other.hp + other.max * 0.08 * (other.chill ? 0.65 : 1));
              this.emit('heal', { m });
            } else {
              m.pulse = 2.2;
              if (!m.blocked && !m.chaos) m.haste = 1.3;
            }
          }
        }
      }
      this.wards();
      for (const m of s.mobs) {
        if (!alive(m)) continue;
        for (const rope of this.ropes)
          if (rope.crossing.some((n) => Math.abs(m.d - n) < 0.48)) {
            if (!m.snare) this.emit('snare', { m });
            m.snare = this.duration(m, 2.4);
            m.ropeSlow = Math.max(m.ropeSlow, rope.slow);
          }
        if (!m.snare) m.ropeSlow = 0;
        if (!m.stun && !m.prep) m.d += dt * C.marchSpeed(s, m);
        for (const k of [
          'slow',
          'stun',
          'haste',
          'rage',
          'armorBreak',
          'weaken',
          'mark',
          'snare',
          'chill',
          'wound',
          'dread',
          'blocked',
          'noHeal',
          'exposed',
          'chaos',
          'inspire',
        ])
          if (m[k]) m[k] = Math.max(0, m[k] - dt);
        if (!m.stun && m.returnLane !== undefined) {
          m.d = m.returnLane;
          delete m.returnLane;
        }
        if (!m.wound && m.wounds) m.wounds = 0;
        Object.assign(m, pathAt(s.path, m.d));
      }
      s.mobs.sort((a, b) => b.d - a.d);
    }
    tick(dt = STEP) {
      const s = this.s;
      if (s.phase !== 'fight') return;
      // 只统计实际参与战斗的阵势，整备时反复试摆不会计入战报。
      if (this.checkLog) {
        C.noteFormation(this);
        this.checkLog = false;
      }
      if (this.longest > 1 && this.longest > (s.peakCamp || 0)) s.peakCamp = this.longest;
      if (this.awakeCount > (s.peakAwake || 0)) s.peakAwake = this.awakeCount;
      s.time += dt;
      s.waveTime += dt;
      s.tactic = Math.max(0, s.tactic - dt);
      this.release();
      for (let i = 0; i < FIELD; i++) {
        const h = s.hexes[i];
        if (h && (h.left -= dt) <= 1e-8) {
          s.hexes[i] = null;
          this.pendingRefresh = true;
        }
      }
      if (this.pendingRefresh) {
        this.pendingRefresh = false;
        this.refreshField();
      }
      this.zones(dt);
      this.march(dt);
      // 解冻或冲散可能在行军阶段改写阵势，在同帧开火前重新采样。
      if (this.checkLog) {
        C.noteFormation(this);
        this.checkLog = false;
      }
      this.fight(dt);
      if (this.pendingRefresh) {
        this.pendingRefresh = false;
        this.refreshField();
      }
      C.defend(this, dt);
      if (!s.life) {
        s.phase = 'ended';
        this.emit('lost', {});
      } else this.checkClear();
    }
  }
  Object.assign(C, { kind, levelCost, token, mergeable, formation, validate, loadSave, fresh, Game });
  if (common) module.exports = C;
})(globalThis);
