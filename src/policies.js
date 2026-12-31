/* 每位国君只记一条路线。字符依次代表二至五阶，战局只带本君已解锁的部分。 */
export const policyTrees = {
  han: {
    core: '常山护驾',
    paths: ['背水死士', '铜墙铁壁'],
    default: 'RRRR',
    rows: [
      [
        ['破釜筹粮', '开局以 1 点体力换 33 桃，体力上限不变。', 'bloodSupply'],
        ['深沟高垒', '体力上限加 2，满血破波另得 3 桃。', 'wallLife'],
      ],
      [
        ['孤注护驾', '每缺 1 点体力，刀枪弓骑攻速加 24%，会心率加 5.5 个百分点。', 'bloodFury'],
        ['城头滚木', '城前青色路段减速 25%，城楼每 2 秒向段内降下箭雨。', 'rollingLogs'],
      ],
      [
        ['常山血战', '仅剩 1 点体力时，全军伤害提高 50%，免疫火笼、霜封、失联和震慑。', 'lastStand'],
        ['仁政金盾', '满血击破敌将，溢出的治疗化成一面金盾，挡住一次漏怪。最多一面。', 'goldShield'],
      ],
      [
        ['托孤死守', '虎符出击时场上最低星的两张兵牌各升一星，随后每守过 6 波重铸虎符。', 'orphan'],
        ['汉室中兴', '满血时，城门 3 格内兵将多享一层连营。同一次会心会带动其余近卫下次会心。', 'revival'],
      ],
    ],
  },
  shu: {
    core: '词中有影',
    paths: ['一字千军', '绝代双骄'],
    rows: [
      [
        ['连珠妙句', '三将连营再增伤 50%，之后每多一将再加 11%，最多 83%。', 'chainCamp'],
        ['独吟清绝', '出战名将不超过 3 人时，武将伤害与技能充能提高 50%。', 'soloPower'],
      ],
      [
        ['浅斟叠韵', '两位不同名将共用一个二星字即可一同觉醒，墨池只需一星。', 'coupletStar2'],
        ['点墨入词', '换牌更易抽到将字。新抽的字第一次落阵时，有 40% 机会升一星。', 'heroDraw'],
      ],
      [
        ['词牌重影', '每破一位敌将再赠一张影。留位有牌时，先存着，腾空即补。', 'shadowGift'],
        ['双璧生辉', '羁绊追加的伤害提高 50%，纯辅助联动延长强化或控制。', 'bondAmp'],
      ],
      [
        ['虞美人·和鸣', '三将以上连营中，觉醒将出招后，同营其他觉醒将冷却减 0.8 秒并追击。', 'chord'],
        ['破阵子·词圣', '合计星级最高的一对羁绊名将无视护甲，出招时为战法回充 1.5 秒。', 'poetSeal'],
      ],
    ],
  },
  wei: {
    core: '文景之治',
    paths: ['文景利息', '汉鼎跳本'],
    rows: [
      [
        ['仓廪生息', '每次破波按结余桃子收取 15% 利息，向下取整，每波最多 6 桃。', 'interest'],
        ['未雨绸缪', '兵营提前一阶，开局即为练锐，最多提前到镇国。', 'skipTier'],
      ],
      [
        ['轻徭返桃', '每付费换牌 3 次，返还半价并随机选一至两张兵牌或将字升一星。', 'refundDraw'],
        ['优中选优', '三星、四星牌的抽取权重提高 85%，兵营显示调整后的概率。', 'highOdds'],
      ],
      [
        ['以战养商', '每破 7 名小兵多收 1 桃，校尉另加 1 桃。锁价后六批涨幅减半。', 'warProfit'],
        [
          '府兵精编',
          '每合出四星以上牌（含四星）返 2 桃，并赠一次换牌。赠抽间隔 4 波，最多留一次。',
          'freeDraw4',
        ],
      ],
      [
        [
          '海内富庶',
          '每付费换牌 6 次赠一次大阅，五张全为二星以上兵牌或将字，有阵牌必出同字。',
          'interestCrown',
        ],
        ['六阶天池', '镇国后再破一位敌将，解锁六阶汉鼎。不出一星兵将，偶得五星。', 'sixthPool'],
      ],
    ],
  },
  wu: {
    core: '木作天成',
    paths: ['榫卯造景', '木牛机关'],
    rows: [
      [
        ['巧夺天工', '亲手挖开的前三块普通地，自选改成高台、聚灵或墨池。', 'buildTerrain'],
        ['机关重重', '一阶即可招谋士和绊马索。触索造成真实伤害，并破甲 3 秒。', 'machineStart'],
      ],
      [
        ['严丝合缝', '高台与聚灵兼得两种增益，紧邻这些地块的字牌也享一半增益。', 'terrainLink'],
        ['巧借地利', '浅滩、火油、关津效果翻倍。每破 3 波，可在普通路格加装火油或木栅。', 'terrainPower'],
      ],
      [
        ['开山劈石', '铲子可以挖开山石，开出高台并获得 10 桃。', 'mineRock'],
        ['傀儡助阵', '谋士光环内的出战兵牌架起连弩，每 2 秒向射程内的敌人发射穿甲弩矢。', 'crossbow'],
      ],
      [
        ['天工开物', '每破一位敌将得一把金铲，将已开阵位锻成兼有聚灵和墨池的灵墨台。', 'goldShovel'],
        ['鲁班在世', '绊马索击退周围敌军，两端共享较高星级的攻击力，索端同时射出弩矢。', 'ropeNet'],
      ],
    ],
  },
  wuhou: {
    core: '日月临朝',
    paths: ['日月天灾', '万将听敕'],
    rows: [
      [
        ['急诏如律', '战法冷却缩短 20%，击破校尉额外回充战法 35%。', 'edictCut'],
        ['凤敕点将', '释放战法时，出战名将的剩余技能冷却减半。', 'decreeReady'],
      ],
      [
        ['皇威余韵', '战法后沿路留下 6 秒余威。火攻复燃、定军易伤、落石减速，新敌也受影响。', 'edictZone'],
        ['群臣效命', '每位名将出招为战法充能 1.5 秒，每波最多 18 秒。回响不重复充能。', 'decreeCharge'],
      ],
      [
        ['御诏双发', '每第三次施法连发两轮，火攻加倍，定军延时，落石再砸七人。', 'edictDouble'],
        ['御赐加封', '施法时随机加封一名未觉醒的出战名将，临时觉醒 8 秒。', 'decreeAwake'],
      ],
      [
        ['日月当空', '整备时点战法选择另一座战场的副诏。施法时双诏齐发，共用一次冷却。', 'edictTwin'],
        [
          '神都盛世',
          '施法后 9 秒内，出战名将大招回响一次，回响伤害提高 20%，羁绊追加伤害翻倍。回响不会再触发回响。',
          'decreeEcho',
        ],
      ],
    ],
  },
};
export function pathFor(p, id = p.plan.ruler) {
  const tree = policyTrees[id];
  const path = p.plan.policies?.[id] || '';
  const fallback = tree.default || 'LLLL';
  return (path + fallback.slice(path.length)).slice(0, Math.max(0, p.rulers[id] - 1));
}
export function validPath(path, rank) {
  return typeof path === 'string' && /^[LR]{0,4}$/.test(path) && path.length === rank - 1;
}
export function chosenNodes(id, path) {
  return Array.from(path, (side, i) => policyTrees[id].rows[i][side === 'R' ? 1 : 0]);
}
export function policyFlags(run) {
  if (!run?.policy || run.pure) return {};
  return Object.fromEntries(chosenNodes(run.ruler, run.policy).map(([, , key]) => [key, true]));
}
export const bondPower = (g) => (g.s.court?.echo > 0 ? 2 : g.terms?.bondAmp ? 1.5 : 1);
