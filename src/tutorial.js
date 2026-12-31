/* 首战沿用正常的发牌、出兵和结算。指令只描述操作和目标，和绘制、手势及存档介质无关。 */
import { Game, levelCost } from './rules.js';
import { firstBattle } from './field.js';
import { newProfile, settle } from './progress.js';

const seed = firstBattle.seed;
// 这张虎牢关的起手固定有李、弓和白，第一次换牌会给出铲和起。
const moves = [
  {
    from: 94,
    to: 16,
    card: '白',
    title: '左右拼出李白',
    aim: '「李」右边的空格',
    why: '左右相邻拼出名将，先让李白登场。',
  },
  {
    from: 91,
    to: 44,
    card: '弓',
    title: '叠牌升星',
    aim: '场上的「弓」',
    why: '同字同星才能合并。合完弓兵升到二星。',
  },
];
const draw = {
  button: 'recruit',
  cost: levelCost(0),
  title: '第二波整备',
  action: '花 ' + levelCost(0) + ' 桃，点「换五张」',
  why: '破波得桃，换来铲和起，准备连营。',
};
const chain = {
  from: 93,
  to: 26,
  card: '起',
  title: '一字连双营',
  aim: '「白」下方的新格',
  why: '横竖都能成将，一字可连双营。',
};
const dig = {
  from: 90,
  to: 26,
  card: '铲',
  title: '开地连营',
  aim: '「白」正下方的地格',
  why: '先用铲开出新阵位，再放起组成白起。',
};
const march = {
  button: 'primary',
  title: '原速看李白',
  action: '点「开战」，保持 1× 看出招',
  why: '先看李白清掉首波，再亲手拍战法。',
};
const wait = {
  button: 'primary',
  fighting: true,
  title: '看李白出招',
  action: '保持 1×，等战法亮起',
  why: '别急着加速，先看清水墨敌兵和李白的招式。',
};
const cast = {
  button: 'primary',
  fighting: true,
  title: '亲手拍战法',
  action: '战法亮起后点「落石」',
  why: '落石会清掉前方敌群，爽点交给你来按下。',
};
const afterCast = {
  button: 'primary',
  fighting: true,
  title: '看首波收尾',
  action: '保持 1×，看李白清敌',
  why: '首波结束后会自动进入第二波整备。',
};
const steps = [moves[0], moves[1], march, draw, chain];
const pages = ['book', 'home'];
const hallStep = (key) => (pages.includes(key) ? 'hall/' + key : '');
const hallPage = (step) => pages.find((key) => hallStep(key) === step);
// 用棋盘推导下一步，刷新、撤销或取消选中都不依赖另外保存的步数。
function task(s) {
  if (s.seed !== seed || s.field !== firstBattle.field || !s.run || s.carry) return null;
  let item;
  if (s.wave === 1 && s.phase === 'prep' && !s.draws) {
    item = moves.find((m) => s.slots[m.from]) || march;
  } else if (s.wave === 1 && s.phase === 'fight') {
    item = s.run?.tutorialCast ? afterCast : s.tactic ? wait : cast;
  } else if (s.wave === 2 && s.phase === 'prep' && s.slots[16]?.k === '白') {
    // 首波破敌赚到补给后才换牌。铲和起是教程专用的第一批补给。
    if (!s.draws && s.food >= draw.cost) item = draw;
    if (s.draws === 1 && !s.open[dig.to] && s.slots[dig.from]?.k === dig.card) item = dig;
    if (s.draws === 1 && s.open[chain.to] && !s.slots[chain.to] && s.slots[chain.from]?.k === chain.card)
      item = chain;
  }
  if (!item || (item.card && s.slots[item.from]?.k !== item.card)) return null;
  const index =
    item === dig || item === chain
      ? steps.indexOf(chain)
      : [march, wait, cast, afterCast].includes(item)
        ? 2
        : steps.indexOf(item);
  return { ...item, index };
}
function initial(local, returning) {
  if (!local) return returning ? '' : 'welcome';
  const { lesson, state, profile } = local;
  if (hallPage(lesson)) return lesson;
  if (lesson === 'first') return 'first';
  if (!profile.history.length && (lesson === 'welcome' || lesson === 'board') && task(state)) return lesson;
  if (lesson === 'board' && state.seed === seed && !profile.history.length) return 'first';
  return '';
}
function accepts(t, id) {
  if (!t) return true;
  if (id === 'sound' || id === 'menu') return true;
  if (id === 'undo') return !t.fighting;
  return t.button === id;
}
// 重温军府时用相同开局跑完一战。演练档从不接收正式档案，也不能向正式档案结算。
function example() {
  const profile = newProfile(),
    game = new Game(seed, () => {}, null, profile);
  let castOnce = false;
  while (game.active && game.s.time < 1200) {
    if (game.s.phase === 'prep') {
      let action;
      while ((action = task(game.s)) && (action.card || action.button === 'recruit')) {
        const error = action.card ? game.put(action.from, action.to).error : game.recruit();
        if (error) throw Error(error);
      }
      if (!game.start()) throw Error('演练未能迎敌');
    }
    if (!castOnce && game.s.tactic === 0) castOnce = game.useTactic();
    game.tick();
  }
  const receipt = settle(profile, game.s);
  return { game, profile, receipt };
}
const stepCount = steps.length;

export { seed, task, initial, accepts, hallStep, hallPage, pages, example, stepCount };
