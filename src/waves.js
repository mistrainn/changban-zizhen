/* 波次导演。只在进入整备时抽签；预览、重建阵型和读档都不推进随机序列。
   每队记录 [先头抵达秒数, 队列, 队内间隔]。目标时长供调参，绝不用于拖延破波。 */
(function (root) {
  'use strict';
  const common = typeof module !== 'undefined' && module.exports;
  const { stepRandom, pick, bosses } = common
    ? { ...require('./field.js'), ...require('./units.js') }
    : root.Changban;
  const score = [
    null,
    {
      name: '前哨探路',
      target: 20,
      hp: 1.5,
      reward: 6,
      hint: '分两队来袭。弯道布兵，让弓和枪多打几次。',
      squads: [
        [0, '卒卒卒', 0.72],
        [4.9, '卒卒卒卒', 0.72],
      ],
    },
    {
      name: '轻骑袭扰',
      target: 25,
      hp: 1.8,
      reward: 6,
      hint: '疾兵约 2.2 秒后会突然加速。骑兵优先拦截，绊马索可以减速。',
      squads: [
        [0, '卒卒卒卒', 0.65],
        [6.4, '疾疾疾', 0.58],
        [11.2, '卒疾疾疾', 0.72],
      ],
    },
    {
      name: '敌将初临',
      target: 42,
      hp: 2.0,
      bossHp: 3.3,
      reward: 10,
      hint: '盾兵开路，枪兵能贯穿破甲。留好战法迎接主将。',
      squads: [
        [0, '盾卒盾卒', 0.62],
        [5.5, '将', 0],
        [8.5, '卒卒卒', 0.68],
        [13.5, '盾卒', 0.65],
        [18.0, '盾卒', 0.68],
      ],
    },
    {
      name: '步骑夹击',
      target: 28,
      hp: 2.35,
      reward: 7,
      hint: '两轮步骑交错冲锋。前段清群，后段拦快马。',
      squads: [
        [0, '卒卒疾卒卒疾疾', 0.68],
        [10.5, '卒疾卒疾卒疾疾疾', 0.68],
      ],
    },
    {
      name: '盾医推进',
      target: 32,
      hp: 2.86,
      reward: 8,
      hint: '军医会给附近友军疗伤。用枪破甲，刀兵流血可禁疗。',
      squads: [
        [0, '盾盾医卒卒', 0.84],
        [7.0, '盾医卒卒卒', 0.82],
        [13.0, '盾盾医卒卒卒', 0.88],
      ],
    },
    {
      name: '强将压境',
      target: 45,
      hp: 3.65,
      bossHp: 7.25,
      reward: 14,
      hint: '混编前锋过后敌将入场。留空位应对锁格。',
      squads: [
        [0, '盾疾卒医卒疾', 0.92],
        [6.8, '将', 0],
        [9.2, '卒盾卒医', 0.86],
        [15.0, '盾卒疾卒', 0.92],
        [21.0, '卒盾卒医', 0.94],
      ],
    },
    {
      name: '急行双潮',
      target: 30,
      hp: 4.55,
      reward: 8,
      hint: '疾兵分两潮密集冲击。利用中间的空档调整防线。',
      squads: [
        [0, '疾卒卒疾疾卒疾卒卒疾', 0.66],
        [10.5, '卒疾疾卒疾卒卒疾疾疾疾', 0.64],
      ],
    },
    {
      name: '全军合围',
      target: 35,
      hp: 5.6,
      reward: 9,
      hint: '盾、医、疾协同。穿透前排，尽早截断治疗。',
      squads: [
        [0, '盾盾医卒疾疾', 0.82],
        [7.0, '盾医卒疾疾', 0.78],
        [13.4, '盾盾医卒疾', 0.82],
        [19.8, '卒医疾疾疾疾', 0.78],
      ],
    },
    {
      name: '破阵大将',
      target: 50,
      hp: 6.9,
      bossHp: 15.5,
      reward: 16,
      hint: '击破主将可逼退未出场的护卫。点红圈牌可闪避，满格时可换位或合星。',
      squads: [
        [0, '盾盾卒医卒卒疾', 0.94],
        [7.0, '将', 0],
        [9.4, '盾卒卒医卒', 0.86],
        [16.0, '盾医卒疾', 0.84],
        [22.5, '卒盾卒卒', 0.88],
        [28.8, '盾医疾疾', 0.9],
      ],
    },
  ];
  const themes = [4, 5, 7, 8];
  const ids = (keys) => keys.map((k) => bosses.findIndex((b) => b.skill === k));
  const pools = [
    ids(['lubu', 'dongzhuo', 'caocao']),
    ids(['lubu', 'dongzhuo', 'caocao', 'sima', 'qin']),
    bosses.map((_, i) => i),
  ];
  const pool = (n) => pools[Math.min(2, Math.floor(n / 3) - 1)];
  const regular = (n) => n % 3 !== 0;
  const tier = (n) => Math.ceil(n / 3);

  function prepareWave(s, n) {
    const random = () => stepRandom(s, 'enemyRng');
    const theme =
      n <= 9
        ? n
        : regular(n)
          ? pick(
              themes.filter((id) => id !== s.lastRegular),
              random
            )
          : 9;
    if (regular(n)) s.lastRegular = theme;
    else
      s.bossId = pick(
        pool(n).filter((id) => n === 3 || id !== s.bossId),
        random
      );
    s.phase = 'prep';
    s.wave = n;
    s.theme = theme;
    s.waveTime = 0;
    delete s.carry;
    delete s.dispersedAt;
  }
  function validWave(s) {
    const n = s.wave;
    if (
      !Number.isSafeInteger(n) ||
      n < 1 ||
      !Number.isFinite(s.waveTime) ||
      s.waveTime < 0 ||
      s.waveTime > s.time + 1e-6
    )
      return false;
    if (s.phase === 'prep' && (s.waveTime !== 0 || s.mobs.length || s.hexes.some(Boolean))) return false;
    if (s.carry !== undefined && (s.carry !== true || s.phase === 'prep')) return false;
    if (n <= 9 ? s.theme !== n : regular(n) ? !themes.includes(s.theme) : s.theme !== 9) return false;
    if (!regular(n) && !s.carry && !pool(n).includes(s.bossId)) return false;
    if (s.dispersedAt !== undefined) {
      if (s.phase === 'prep' || s.carry || regular(n) || !s.defeated || s.mobs.some((m) => m?.k === '将'))
        return false;
      const at = s.dispersedAt;
      if (!Number.isFinite(at) || at + 1e-8 < score[s.theme].squads[1][0] || at > s.waveTime) return false;
    }
    return regular(n)
      ? s.lastRegular === s.theme
      : n <= 9
        ? s.lastRegular === n - 1
        : themes.includes(s.lastRegular);
  }
  // 旧版无尽局只清剩余在途敌人，保留实际生命、位置和读条。没有敌军则直接整备。
  function resumeWaves(s) {
    const elapsed = s.time;
    let n = 1,
      end = score[1].target;
    while (n < 9 && elapsed >= end) end += score[++n].target;
    if (elapsed >= end) n = 10 + Math.floor((elapsed - end) / 40);
    if (s.phase === 'setup' || (s.phase === 'fight' && !s.mobs.length)) {
      // 升级时不抽新签、不重复结算。下一次破波再走正常随机序列。
      if (!regular(n) && !pool(n).includes(s.bossId)) s.bossId = pool(n)[0];
      s.phase = 'prep';
    } else s.carry = true;
    s.wave = n;
    s.waveTime = 0;
    s.theme = n <= 9 ? n : [4, 8, 9][(n - 1) % 3];
    s.lastRegular = regular(n) ? s.theme : n <= 9 ? n - 1 : 8;
  }
  function wavePlan(s) {
    const n = s.wave,
      round = tier(n),
      def = score[s.theme];
    const id = s.carry ? s.mobs.find((m) => m.k === '将')?.boss : regular(n) ? undefined : s.bossId;
    const boss = bosses[id],
      squads = s.carry ? [] : def.squads.map((q) => q.slice());
    if (boss?.skill === 'qin' && !s.carry) squads[2][1] = '卒卒卒盾卒';
    const extra = Math.max(0, round - 3);
    if (!s.carry && extra) {
      const reinforcements = boss
        ? ['盾卒医卒', '卒盾疾疾', '盾医卒卒疾']
        : ['卒卒疾疾', '盾医卒卒', '卒疾疾疾'];
      const count = Math.min(6, 1 + Math.floor((extra - 1) / 2));
      for (let i = 0; i < count; i++) {
        const [at, line, gap] = squads.at(-1);
        squads.push([at + (line.length - 1) * gap + 2.45, reinforcements[i % 3], 0.7]);
      }
    }
    // 击破主将只取消尚未登场的护卫。按击破时刻还原队列，半队入场后续档也不会补兵。
    if (s.dispersedAt !== undefined) {
      for (const q of squads) {
        const count = [...q[1]].filter((_, i) => q[0] + i * q[2] <= s.dispersedAt + 1e-8).length;
        q[1] = q[1].slice(0, count);
      }
      while (squads.length && !squads.at(-1)[1]) squads.pop();
    }
    const events = squads.flatMap(([at, line, gap], team) =>
      [...line].map((k, i) => ({ at: at + i * gap, k, team }))
    );
    const kinds = [...new Set(s.carry ? s.mobs.map((m) => m.k) : events.map((e) => e.k))];
    const reward = def.reward + Math.min(18, extra * 2);
    const hint = s.carry ? '清完路上的敌军后进入整备，本波不会再有援军。' : def.hint;
    return {
      n,
      round,
      name: s.carry ? '旧战续接' : def.name,
      hint,
      target: def.target,
      boss,
      kinds,
      squads,
      events,
      reward,
    };
  }
  // 战力随波次阶梯增长，不因玩家放慢操作或用控制延长战斗而额外膨胀。
  function waveScale(n, boss = false) {
    if (n <= 9) return (boss && score[n].bossHp) || score[n].hp;
    const steps = Math.min(360, n - 9);
    return (boss ? score[9].bossHp : score[9].hp) * 1.155 ** steps * 1.1 ** Math.ceil(steps / 3);
  }
  // 时间缩放只在显示层折算固定步数，战斗层始终走相同的 STEP。
  function battleRate(speed, { dragging = false, locked = false, returning = false, guard = false } = {}) {
    if (dragging) return 0.25;
    if (returning) return 0.5;
    if (locked) return 0.75;
    if (guard) return 1;
    return [1, 2, 3].includes(speed) ? speed : 1;
  }
  // 整备时预告的下一波不计入战绩。拖长同一波不会改变牌池、韧性或战法伤害。
  // 按刚破掉的波次取时长，续档和实时破波使用同一规则。
  const breathSeconds = (cleared) => (cleared > 0 && !regular(cleared) ? 6 : 4);
  const clearedWaves = (s) => Math.max(0, s.wave - 1);
  const veteran = (wave) => Math.min(1, Math.max(0, ((wave - 1) * 32 - 720) / 600));
  const api = {
    prepareWave,
    validWave,
    resumeWaves,
    wavePlan,
    waveScale,
    battleRate,
    breathSeconds,
    clearedWaves,
    veteran,
  };
  if (common) module.exports = api;
  else Object.assign(root.Changban, api);
})(globalThis);
