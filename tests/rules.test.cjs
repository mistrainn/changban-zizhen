/* node tests/rules.test.cjs · 固定随机种子，不需要浏览器和第三方包 */
const C=require('../src/rules.js');
const {Game,FIELD,SIZE,TOOL,STEP,token,formation,clone,validate,adjacent,point,cell,heroes,names}=C;
const check=(condition,message='断言未满足')=>{if(!condition)throw Error(message)};
const eq=(a,b)=>check(JSON.stringify(a)===JSON.stringify(b),JSON.stringify(a)+' != '+JSON.stringify(b));
let tests=0;
function test(title,fn){fn();console.log('通过 · '+title);tests++;}
function of(pairs) {
  const slots=Array(SIZE).fill(null);
  for(const [n,k,lv=1] of pairs)slots[n]=token(k,n+1,10,lv);
  return formation(slots,[0,1,2,3,4,5,6,7,8,9]);
}
test('随机路线连续、无岔路，开局只留一组横向相邻位置',()=>{
  const unique=new Set(), shapes=new Set();
  let pinched=0;
  for(let i=1;i<=2000;i++){
    const g=new Game(i*123321),s=g.s;
    check(validate(s));unique.add(s.path.join(','));shapes.add(s.open.map(Number).join(''));
    eq(s.path.length,g.road.size);check(s.path.length>=21&&s.path.length<=34);
    s.path.forEach((p,k)=>{
      if(k)check(C.near[p].includes(s.path[k-1]));
      eq(C.near[p].filter(j=>g.road.has(j)).length,(k===0||k===s.path.length-1)?1:2);
      check(!s.open[p]);
    });
    let cnt=0,thin=false;
    s.open.forEach((open,j)=>{
      if(open&&adjacent(j,j+1)&&s.open[j+1])cnt++;
      if(!g.road.has(j)&&C.col(j)>0&&C.col(j)<C.COLS-1&&g.road.has(j-1)&&g.road.has(j+1)) thin=true;
    });
    if(thin)pinched++;
    eq(cnt,1);check(s.open.filter(Boolean).length>=5&&s.open.filter(Boolean).length<=7);
    eq(g.towers.length,2);check(g.towers.every(t=>t.coverage.length));
    const idle=s.slots.findIndex(u=>u&&C.partners[u.k]);
    for(const b of [FIELD+1,FIELD+2]) {
      const d=heroes[s.slots[idle].k+s.slots[b].k]?1:-1;
      const r=g.probe(b,idle+d);
      check(!r.error&&r.unit?.hero&&r.unit.coverage.length>0);
    }
  }
  console.log('地图统计',unique.size,'条路线，',shapes.size,'种开局，',pinched,'次单格窄道');
  check(unique.size>1950&&shapes.size>1970&&pinched>1000);
});
test('只有同一行从左到右贴邻的完整姓名能激活，竖排、倒序、隔格和折行无效',()=>{
  for(const name of names){
    const [a,b]=name;
    const legal=of([[3,a],[4,b]]);
    eq(legal.towers.length,1);eq(legal.towers[0].k,name);
    check(legal.byCell[3]===legal.byCell[4]);eq(legal.towers[0].x,4);
    for(const pair of [[[3,b],[4,a]],[[3,a],[5,b]],[[3,a],[13,b]],[[9,a],[10,b]],[[3,a]],[[FIELD,a],[FIELD+1,b]]])eq(of(pair).towers.length,0);
  }
});
test('一字多将不等于共用。张飞与岳飞同时出战必须占四个位置',()=>{
  const one=of([[10,'张'],[11,'飞'],[12,'岳']]);
  eq(one.towers.map(t=>t.k),['张飞']);check(!one.byCell[12]);
  const swapped=of([[10,'岳'],[11,'飞'],[12,'张']]);eq(swapped.towers.map(t=>t.k),['岳飞']);
  const two=of([[10,'张'],[11,'飞'],[12,'岳'],[13,'飞']]);eq(two.towers.map(t=>t.k),['张飞','岳飞']);
  eq(two.byCell.filter(Boolean).length,4);
});
test('放下搭档、换将和拆将即时生效。字牌仍各自存在，未配对的字无法攻击',()=>{
  const g=new Game(8765),s=g.s;
  const anchor=s.slots.findIndex(t=>t&&C.partners[t.k]);
  const other=anchor+(C.heroes[s.slots[anchor].k+s.slots[FIELD+1].k]?1:-1);
  const before=s.open.slice();
  const r=g.put(FIELD+1,other);eq(r.formed.length,1);
  eq(s.slots.slice(0,FIELD).filter(Boolean).length,4);eq(g.towers.filter(t=>t.hero).length,1);
  const t=g.put(FIELD+2,other);eq(t.lost.length,1);eq(t.formed.length,1);check(t.formed[0].k!==r.formed[0].k);
  g.put(other,FIELD+1);eq(g.towers.filter(t=>t.hero).length,0);
  check(s.slots[anchor]);eq(before,s.open);
  for(const slot of s.slots.slice(0,FIELD))if(slot&&C.soldiers[slot.k])s.slots[s.slots.indexOf(slot)]=null;
  g.rebuild();check(!g.start());
  const mob=g.spawn();s.phase='fight';const hp=mob.hp;
  for(let n=0;n<300;n++)g.tick();eq(hp,mob.hp);
});
test('两枚同字同星才叠加，升星后仍只占一格，武将的两字独立升星',()=>{
  const g=new Game(2212),s=g.s;
  const bow=s.slots.findIndex(u=>u?.k==='弓');
  const result=g.put(FIELD,bow);eq(result.type,'merge');eq(s.slots[bow].lv,2);eq(s.slots[FIELD],null);
  s.slots[FIELD]=token('弓',++s.id);
  eq(g.put(FIELD,bow).type,'swap');eq(s.slots[FIELD].lv,2);eq(s.slots[bow].lv,1);
  const a=s.slots.findIndex(u=>u&&C.partners[u.k]);const dest=heroes[s.slots[a].k+s.slots[FIELD+1].k]?a+1:a-1;
  g.put(FIELD+1,dest);const before=g.byCell[a].damage;
  s.slots[FIELD+1]=token(s.slots[a].k,++s.id);
  g.put(FIELD+1,a);check(g.byCell[a].damage>before);eq(s.slots[dest].lv,1);eq(s.slots[a].lv,2);
});
test('铲子从随机征兵池获得，只有开未解锁地格才消耗一把，不能铲路',()=>{
  let early=0,late=0;
  for(let n=1;n<=100;n++){
    const g=new Game(1036*n),s=g.s;const count=s.open.filter(Boolean).length;
    s.food=999;
    let slot;
    for(let k=0;k<9;k++){
      slot=g.benchSpace;eq(g.recruit(),'');
      if(s.slots[slot].k===TOOL){if(k===0)early++;else late++;break;}
      g.discard(slot);
    }
    eq(s.slots[slot].k,TOOL);
    const closed=s.open.findIndex((v,i)=>!v&&!g.road.has(i));
    check(g.put(slot,s.path[1]).error);check(g.put(slot,s.open.indexOf(true)).error);
    check(g.put(FIELD,closed).error);eq(s.slots[slot].k,TOOL);
    eq(g.put(slot,closed).type,'dig');check(!s.slots[slot]&&s.open[closed]);eq(count+1,s.open.filter(Boolean).length);
    eq(g.put(FIELD,closed).type,'move');check(validate(s));
  }
  check(early>0&&late>0);
});
test('消耗、兵营满员、馒头不足均不提前抽取下一张牌',()=>{
  const g=new Game(51),s=g.s;
  eq(g.recruit(),'');eq(s.food,22);eq(g.recruit(),'');eq(s.food,12);
  const prev=clone(s);check(g.recruit().includes('已满'));eq(prev,s);
  g.discard(FIELD+3);s.food=0;
  const before=clone(s);check(g.recruit().includes('不足'));eq(before,s);
});
test('同一武将贴近竖路能攻击，挪远两个位置覆盖变为零',()=>{
  const slots=Array(SIZE).fill(null),path=Array.from({length:9},(_,i)=>cell(0,i));
  slots[41]=token('张',1);slots[42]=token('飞',2);
  const close=formation(slots,path).towers[0];check(close.coverage.length>=3);
  slots[43]=slots[41];slots[44]=slots[42];slots[41]=slots[42]=null;
  const far=formation(slots,path).towers[0];eq(far.coverage.length,0);
});
test('持续来敌，不按时间自动开地，不强制切换关卡或选项',()=>{
  const g=new Game(771),s=g.s;const before=s.open.slice();
  const bow=s.slots.findIndex(u=>u?.k==='弓');s.slots[bow].lv=22;g.rebuild();
  check(g.start());check(!g.start());
  for(let i=0;i<36000;i++) {g.tick();if(s.phase==='ended')break;}
  eq(s.open,before);check(s.nextId>30);
  check(['fight','ended'].includes(s.phase));check(validate(s));
});
test('战斗中途完整恢复，重放结果一致，生命归零后停止推进',()=>{
  const g=new Game(214);g.start();
  for(let n=0;n<700;n++)g.tick();
  check(validate(g.s));const g2=new Game(1,()=>{},clone(g.s));
  for(let n=0;n<40000&&g.active;n++){g.tick();g2.tick();}
  eq(g.s,g2.s);eq(g.s.life,0);eq(g.s.phase,'ended');
  const same=clone(g.s);g.tick();eq(same,g.s);
});
test('地图与棋子异常的存档不可加载',()=>{
  const g=new Game(19);
  for(const data of [null,{},[],{ver:2},'abc'])check(!validate(data));
  const a=clone(g.s);a.open[a.path[3]]=true;check(!validate(a));
  const b=clone(g.s);b.slots[FIELD].k='乱';check(!validate(b));
  const d=clone(g.s);d.slots[d.open.indexOf(true)]=token(TOOL,++d.id);check(!validate(d));
});
console.log(tests+' 组规则测试全部通过。');
