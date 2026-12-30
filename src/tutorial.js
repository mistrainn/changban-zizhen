/* 首战沿用正常的发牌、出兵和结算。指令只描述操作和目标，和绘制、手势及存档介质无关。 */
(function (root) {
  'use strict';
  const common = typeof module !== 'undefined' && module.exports;
  const C = common ? require('./rules.js') : root.Changban;
  const seed = C.firstBattle.seed;
  // 这张虎牢关的起手有「白」和铲，首次征兵自然抽到「起」，无需改牌或加钱。
  const moves = [
    {
      from: 93,
      to: 65,
      card: '枪',
      title: '沿路布兵',
      aim: '弯道边的空格',
      why: '兵牌能独自出战，守在弯道能多打几次。',
    },
    {
      from: 91,
      to: 44,
      card: '弓',
      title: '叠牌升星',
      aim: '场上的「弓」',
      why: '同字同星才能合并。合完弓兵升到二星。',
    },
    {
      from: 94,
      to: 16,
      card: '白',
      title: '横排成将',
      aim: '「李」右边的空格',
      why: '单字不能出战。左右紧挨，按顺序拼出李白。',
    },
    {
      from: 90,
      to: 26,
      card: '铲',
      title: '开出新阵位',
      aim: '「白」正下方的地格',
      why: '李白成将！随机抽到的铲子能开一格。',
    },
    {
      from: 92,
      to: C.STASH,
      card: '刀',
      title: '留住好牌',
      aim: '最右边的「留」',
      why: '换牌会舍弃兵营余牌。留牌位能保住一张。',
    },
  ];
  const draw = {
    button: 'recruit',
    title: '补充兵营',
    action: '花 ' + C.levelCost(0) + ' 桃，点「换五张」',
    why: '击破敌军赚桃子。换牌越来越贵，先用好手牌。',
  };
  const chain = {
    from: 93,
    to: 26,
    card: '起',
    title: '竖排连营',
    aim: '「白」下方的新格',
    why: '上姓下名也成将。两将共用一个「白」。',
  };
  const march = {
    button: 'primary',
    title: '守住城门',
    action: '点「开战」，守住第一波',
    why: '破波后自动迎敌。选牌或拖牌时，休整倒计时会等你。',
  };
  const wait = {
    button: 'speed',
    title: '战法蓄力',
    action: '武将自动出招，可点 3× 加速',
    why: '迎敌不停表。拖牌自动缓时，松手恢复倍速。',
  };
  const cast = {
    button: 'primary',
    title: '释放战法',
    action: '点「落石」清敌',
    why: '落石击溃最前的 7 名普通敌人。错过也能自动破波。',
  };
  const pages = ['book', 'rulers', 'fields', 'picks', 'trials', 'home'];
  const hallStep = (key) => (pages.includes(key) ? 'hall/' + key : '');
  const hallPage = (step) => pages.find((key) => hallStep(key) === step);
  // 用棋盘推导下一步，刷新、撤销或取消选中都不依赖另外保存的步数。
  function task(s) {
    if (
      s.seed !== seed ||
      s.field !== '虎牢关' ||
      !s.run ||
      s.phase === 'ended' ||
      (s.wave !== 1 && !(s.wave === 2 && s.draws <= 1)) ||
      s.carry
    )
      return null;
    let item, index;
    if (s.phase === 'prep') {
      if (!s.draws) {
        if (s.wave > 1) {
          index = 6;
          item = draw;
        } else {
          index = moves.findIndex((m) => s.slots[m.from]);
          if (index < 0) {
            // 首波先用起手牌开战。破波后才给第一次换牌，避免教程带头教玩家零秒抽牌。
            if (s.wave === 1) {
              index = 5;
              item = march;
            } else {
              index = 6;
              item = draw;
            }
          } else item = moves[index];
        }
      } else if (s.draws === 1) {
        if (s.slots[chain.to]?.k === '起') {
          index = 5;
          item = march;
        } else {
          index = 7;
          item = chain;
        }
      }
      if (
        !item ||
        (item.card && s.slots[item.from]?.k !== item.card) ||
        (item === draw && s.food < C.levelCost(0))
      )
        return null;
    } else {
      index = 8;
      // 首战起始冷却为 16 秒。施放后不再限制操作，清波时也会自动结束教学。
      if (s.tactic > 16) return null;
      item = s.tactic || !s.mobs.length ? wait : cast;
    }
    return { ...item, index };
  }
  function initial(local, returning) {
    if (!local) return returning ? '' : 'welcome';
    const { lesson, state, profile } = local;
    if (hallPage(lesson)) return lesson;
    if (lesson === 'first') return 'first';
    if (
      lesson === 'board' &&
      state.seed === seed &&
      !profile.history.length &&
      (state.wave > 1 || (state.phase === 'fight' && state.tactic > 16))
    )
      return 'first';
    if (!profile.history.length && (lesson === 'welcome' || lesson === 'board') && task(state)) return lesson;
    return '';
  }
  function accepts(t, id) {
    if (!t) return true;
    if (id === 'sound' || id === 'menu') return true;
    if (id === 'undo') return t.index < 8;
    if (t.index === 8) return id === 'primary' || id === 'speed' || id === 'recruit';
    return t.button === id;
  }
  // 重温军府时用相同开局跑完一战。演练档从不接收正式档案，也不能向正式档案结算。
  function example() {
    const profile = C.newProfile(),
      game = new C.Game(seed, () => {}, null, profile);
    // 军府演练只展示操作流程，不代表正式局的开局粮草。
    game.s.food = 100;
    for (const action of [...moves, draw, chain]) {
      const error = action === draw ? game.recruit() : game.put(action.from, action.to).error;
      if (error) throw Error(error);
    }
    if (!game.start()) throw Error('演练未能开战');
    let castOnce = false;
    while (game.active && game.s.time < 1200) {
      if (game.s.phase === 'prep' && !game.start()) throw Error('演练未能迎敌');
      if (!castOnce && game.s.tactic === 0) castOnce = game.useTactic();
      game.tick();
    }
    const receipt = C.settle(profile, game.s);
    return { game, profile, receipt };
  }
  const tutorial = { seed, task, initial, accepts, hallStep, hallPage, pages, example };
  if (common) module.exports = tutorial;
  else root.Changban.tutorial = tutorial;
})(globalThis);
