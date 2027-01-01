/* 羁绊只决定谁能接谁的招。连营、地利和升星仍由阵位单独结算。 */
import { dist2 } from './field.js';

export const maxQuakes = 3;
export const teaMistBonus = 0.08;

const bonds = [
  ['桃园聚义', '关羽', '张飞', '张飞把敌军吼到一处，关羽立刻挥刀收桃，给幸存者挂悬赏', '桃园结义'],
  ['岳家父子', '岳飞', '岳云', '岳飞重击敌将，岳云跟锤震晕周围小兵，溅出本次伤害的45%'],
  ['十面运筹', '韩信', '张良', '张良下令，把敌军赶向伏兵，全阵齐爆不耗储备，脚下再埋一阵', '汉初谋断'],
  ['墨龙点兵', '马良', '张良', '张良一声令下，马良给所有受令友军附上墨龙，普攻追击3秒', '笔墨丹青'],
  ['双信奇袭', '韩信', '李信', '敌军踩中韩信伏兵，李信越阵追刺残敌，击破后就地再埋一雷'],
  ['箭阵穿杨', '李牧', '李广', '让李广直射穿过李牧箭阵，分出三箭，阵内叠满箭创并续阵2秒', '边关飞将'],
  ['诗剑杀神', '李白', '白起', '李白的醉剑剑气把敌人打入斩杀线，白起飞斩收魂，李白回一层酒意', '诗剑双绝'],
  ['战国兵圣', '白起', '吴起', '吴起使敌溃乱，白起能斩半血小兵和22%血敌将，处决再传溃乱'],
  ['龙胆碎盾', '赵云', '岳云', '赵云七枪刻下裂甲，岳云金锤引爆印记，无盾也炸掉一成二血量'],
  ['铁马诗魂', '陆游', '杜甫', '杜甫春雨把极寒敌军冻成冰雕，陆游再挥铁马冰河，碎冰炸伤周围'],
  ['星火燎原', '吴广', '杜牧', '吴广炬火卷过杜牧东风，留下吹退敌军的火墙，东风殉爆范围翻倍', '篝火东风'],
  ['揭竿天罚', '张角', '吴广', '张角雷击燃烧或惊惶的敌人会炸开再弹，打断敌将时吴广火扫全路'],
  ['楚汉争雄', '项羽', '韩信', '项羽把敌军掀进最近的伏兵阵引爆，附近无阵则落地碎石困敌2秒'],
  [
    '霸王武圣',
    '关羽',
    '项羽',
    `同营时项羽撞敌挂悬赏，关羽每收一枚赏桃，下次掀飞多震一次，最多${maxQuakes}次`,
  ],
  ['诗酒知交', '李白', '杜甫', '杜甫春雨让李白满酒入醉剑，醉斩每满三人，落下小雨为邻将添诗韵'],
  ['白马银枪', '赵云', '马超', '赵云满龙胆寒枪定敌，马超枪挑追击替他补满龙胆并催快七进七出', '西凉虎将'],
  ['虎啸震军', '张飞', '张辽', '张辽击退的胆寒敌军再闯入张飞射程，张飞震地拉回并延长胆寒'],
  [
    '茗香破阵',
    '陆羽',
    '陆游',
    `清茗让陆游下次极寒附带${teaMistBonus * 100}%茶烟易伤，驱散时改为每格反击一道冰河`,
  ],
].map(([name, a, b, desc, former]) => ({ name, a, b, desc, former }));

// 同一对搭档改名后沿用原入谱局次。退役组合仅留在存档白名单，不能触发或重新领奖。
const legacyBonds = [
  ...bonds,
  ...bonds.filter((b) => b.former).map(({ former: name, a, b }) => ({ name, a, b })),
  { name: '蜀汉双雄', a: '赵云', b: '张飞' },
  { name: '风雷并起', a: '杜牧', b: '张角' },
  { name: '威震华夏', a: '关羽', b: '张辽' },
  { name: '行军破袭', a: '李信', b: '李靖' },
];

function restoreBonds(records) {
  if (!records) return records;
  let restored = records;
  for (const { name, former } of bonds) {
    if (!former || !records[former]) continue;
    if (restored === records) restored = { ...records };
    restored[name] = Math.min(records[name] ?? Infinity, records[former]);
    delete restored[former];
  }
  return restored;
}

// 同名副本只选一位接招，优先共享字的本营，其次看距离。点选连线也使用这份配对。
function nearestPartner(t, choices) {
  const score = (a) => (a.campId && a.campId === t.campId ? 0 : 200) + dist2(t, a);
  return choices.reduce((best, a) => (score(a) < score(best) ? a : best));
}
function pairHeroes(towers, groups) {
  const buffs = [];
  const bondLinks = new Map();
  const active = towers.filter((t) => t.hero && !t.disabled && !t.isolated);
  if (active.length < 2) return { buffs, bondLinks };
  const live = new Set(active.map((t) => t.k));
  for (const bond of bonds) {
    if (!live.has(bond.a) || !live.has(bond.b)) continue;
    for (const group of bond.name === '霸王武圣' ? groups : [active]) {
      const left = group.filter((t) => t.k === bond.a);
      const right = group.filter((t) => t.k === bond.b);
      if (!left.length || !right.length) continue;
      for (const t of [...left, ...right]) {
        t.bonds.push(bond);
        const ally = nearestPartner(t, t.k === bond.a ? right : left);
        if (!bondLinks.has(t)) bondLinks.set(t, {});
        bondLinks.get(t)[ally.k] = ally;
      }
      buffs.push({ bond, from: left[0], to: bondLinks.get(left[0])[bond.b] });
    }
  }
  return { buffs, bondLinks };
}
const partner = (g, t, name) => g.bondLinks.get(t)?.[name];

export { bonds, legacyBonds, pairHeroes, partner, restoreBonds, nearestPartner };
