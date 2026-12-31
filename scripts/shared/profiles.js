// 规则测试和批量模拟共用的档案。对比不同版本时，按对应版本的购买与装备规则创建。
import * as current from '../../src/rules.js';

const stages = ['base', 'pure', 'fresh', 'picks', 'mid', 'book', 'max', 'max4'];
function expandProfiles(list, C = current) {
  return list.split(',').flatMap((spec) => {
    const [stage, id, level, ...extra] = spec.split(':');
    if (
      !stages.includes(stage) ||
      extra.length ||
      (level !== undefined && !/^[1-5]$/.test(level)) ||
      (id !== undefined && (['base', 'pure'].includes(stage) || (id !== 'all' && !C.lords.includes(id))))
    )
      throw Error('未知档案 ' + spec);
    return id === 'all' ? C.lords.map((k) => spec.replace(':all', ':' + k)) : [spec];
  });
}
function makeProfile(spec = 'base', C = current) {
  if (typeof spec === 'object' && spec && C.validProfile(spec)) return C.clone(spec);
  if (typeof spec !== 'string' || expandProfiles(spec, C).length !== 1) throw Error('需要一个有效的档案');
  if (spec === 'base') return null;
  const [stage, id = 'han', level] = spec.split(':'),
    p = C.newProfile();
  const all = stage === 'max' || stage === 'max4',
    mid = stage === 'mid';
  const check = (error) => {
    if (error) throw Error(spec + ' ' + error);
  };
  const buy = (kind, key, lv) => {
    while (p[kind][key] < lv) check(C.purchase(p, kind, key));
  };
  // 模拟已经结算过的收藏，只用正式购买与装备接口建立对应的军功余额。
  if (all || stage === 'book' || mid) {
    // 中期样本在两个版本都保留八将、四组羁绊和两次觉醒，便于同进度比较。
    const names = mid ? ['李白', '白起', '赵云', '张飞', '岳飞', '岳云', '杜甫', '韩信'] : C.names;
    p.history = Array.from({ length: mid ? 10 : 80 }, (_, i) => 0xffffffff - i);
    for (const n of names) p.book.heroes[n] = { first: 1, games: mid ? 6 : 65, kills: mid ? 100 : 450 };
    for (const b of C.bonds) if (names.includes(b.a) && names.includes(b.b)) p.book.bonds[b.name] = 2;
    for (const n of mid ? names.slice(0, 2) : names) p.book.awake[n] = 3;
    for (const boss of mid ? C.bosses.slice(0, 3) : C.bosses) p.book.bosses[boss.name] = 1;
  }
  const lv = Number(level) || (all ? 5 : mid ? 3 : 1);
  p.earned = p.merit = all ? 9000 : mid ? 1400 : stage === 'picks' || lv > 1 || id !== 'han' ? 1200 : 0;
  buy('rulers', id, lv);
  check(C.equip(p, 'ruler', id));
  for (const k of C.fields) buy('fields', k, all ? 5 : mid ? 2 : 0);
  if (all || stage === 'picks') check(C.purchase(p, 'slots'));
  if (all || mid || stage === 'picks') check(C.equip(p, 'picks', '李'));
  if (p.slots === 2) check(C.equip(p, 'picks', '白'));
  if (stage === 'max4') for (const k of C.trialKeys) check(C.equip(p, 'trials', k));
  if (stage === 'pure') check(C.equip(p, 'pure', true));
  if (!C.validProfile(p)) throw Error('档案校验失败 ' + spec);
  return p;
}

export { makeProfile, expandProfiles };
