'use strict';
const assert=require('node:assert/strict');
const C=require('../src/rules.js');
const {Game,FIELD,SIZE,PACK,TOOL,STEP,point,dist2,token,clone,formation,validate}=C;
let count=0;
function test(name,run){run();count++;console.log('通过 · '+name);}
function rowOf(...entries){
  const slots=Array(SIZE).fill(null);
  for(const [i,k,lv] of entries)slots[i]=token(k,i+1,lv);
  return formation(slots,[0,1,2,3,4,5,6,7,8,9]);
}
function advance(g,seconds){
  for(let i=0;i<Math.round(seconds/STEP);i++)g.tick();
}
// 清空开局手牌，找到一对能覆盖道路中段的合法格子。用游戏本身的出兵和时钟结算伤害。
function arena(name='张飞',onEvent=()=>{}){
  const g=new Game(572291,onEvent),s=g.s;
  s.slots.fill(null);
  const lane=s.path.findIndex((r,d)=>d>=6&&d<s.path.length-6&&C.near[r].some(i=>g.onLand(i)&&C.forward(i).some(j=>g.onLand(j))));
  const i=C.near[s.path[lane]].find(i=>g.onLand(i)&&C.forward(i).some(j=>g.onLand(j)));
  const j=C.forward(i).find(j=>g.onLand(j));
  [i,j].forEach((n,k)=>{s.open[n]=true;if(name[k])s.slots[n]=token(name[k],++s.id);});
  g.rebuild();
  s.phase='fight';s.bossAt=s.spawnIn=600;
  const t=g.towers[0];
  const target=(k='卒',offset=0)=>{
    const m=g.spawn(false,k,lane+offset);
    m.hp=m.max=3000;m.speed=.04;return m;
  };
  return {g,s,i,j,t,target,lane};
}
test('可复现的随机路线无岔路，黄金格有上下界，开局有且只有一处连位',()=>{
  const paths=new Set(),arrangements=new Set(),directions=new Set();
  for(let seed=1;seed<=90;seed++){
    const g=new Game(seed*123311),s=g.s;
    assert.ok(validate(s));
    assert.ok(s.path.length>=35&&s.path.length<=43);
    assert.equal(new Set(s.path).size,s.path.length);
    assert.ok(s.path.filter((p,k,a)=>k&&k<a.length-1&&p-a[k-1]!==a[k+1]-p).length>=10);
    const degree=i=>C.near[i].filter(j=>g.road.has(j)).length;
    for(const [k,p] of s.path.entries()){
      if(k)assert.ok(C.near[p].includes(s.path[k-1]));
      assert.equal(degree(p),!k||k===s.path.length-1?1:2);
      assert.equal(s.open[p],false);
    }
    const gold=C.near.filter((_,i)=>!g.road.has(i)&&degree(i)>0&&s.path.filter(j=>dist2(point(i),point(j))<=2).length>=4);
    assert.ok(gold.length>=12&&gold.length<=24);
    const pairs=s.open.flatMap((open,i)=>open?C.forward(i).filter(j=>s.open[j]).map(j=>j-i):[]);
    assert.equal(pairs.length,1);directions.add(pairs[0]);
    assert.ok(g.towers.length===2&&g.towers.every(t=>t.coverage.length>0));
    paths.add(s.path.join(','));arrangements.add(s.open.map(Number).join(''));
  }
  assert.deepEqual(directions,new Set([1,C.COLS]));
  assert.ok(paths.size>80&&arrangements.size>80);
  for(const fixed of [0,.3,.7,.999])assert.ok(C.validConstraints(C.route(()=>fixed)));
});
test('五张同时替换，不返还余牌，价格逐批增长，余额不足不消耗随机序列',()=>{
  const g=new Game(14),s=g.s,field=clone(s.slots.slice(0,FIELD));
  s.food=500;
  for(let n=0;n<9;n++){
    const prev=s.id,price=g.cost,before=s.food;
    assert.equal(g.recruit(),'');
    const cards=s.slots.slice(FIELD,FIELD+PACK);
    assert.equal(cards.length,5);assert.ok(cards.every(u=>u.id>prev));
    assert.equal(s.food,before-price);assert.ok(g.cost>price);
    assert.deepEqual(s.slots.slice(0,FIELD),field);
  }
  s.food=g.cost-1;
  const before=clone(s);
  assert.match(g.recruit(),/不足/);assert.deepEqual(s,before);
});
test('以实际整批购买统计普通字牌比例。铲子不重复开地也不挖路',()=>{
  const g=new Game(39981),s=g.s;
  s.food=2e7;
  let letters=0,normal=0,dry=0;
  for(let n=0;n<600;n++){
    assert.equal(g.recruit(),'');
    for(const u of s.slots.slice(FIELD,FIELD+PACK)){
      if(u.k===TOOL){dry=0;continue;}
      assert.ok(++dry<=11);
      if(C.kind(u.k)==='glyph')letters++;
      if(['soldier','glyph'].includes(C.kind(u.k)))normal++;
    }
  }
  assert.ok(letters/normal>.15&&letters/normal<.22);
  const locked=s.open.findIndex((v,i)=>!v&&g.onLand(i));
  s.slots[FIELD]=token(TOOL,++s.id);const original=g.locked;
  assert.ok(g.put(FIELD,s.path[0]).error);assert.ok(g.put(FIELD,s.open.indexOf(true)).error);
  assert.equal(g.put(FIELD,locked).type,'dig');assert.equal(s.slots[FIELD],null);
  assert.equal(g.locked,original-1);assert.equal(s.open[locked],true);
});
test('横竖可共字，逆序、斜角、跨行、间隔、兵营均不出战',()=>{
  for(const name of C.names){
    const [a,b]=name;
    for(const delta of [1,10]){
      const f=rowOf([12,a],[12+delta,b]);
      assert.equal(f.towers[0].k,name);
      assert.equal(f.towers[0].x,delta===1?3:2.5);
      assert.equal(f.towers[0].y,delta===1?1.5:2);
      assert.equal(rowOf([12,b],[12+delta,a]).towers.length,0);
    }
    for(const [i,j] of [[9,10],[13,24],[20,22],[FIELD,FIELD+1]])assert.equal(rowOf([i,a],[j,b]).towers.length,0);
  }
  assert.deepEqual(rowOf([10,'李'],[11,'白'],[12,'起']).towers.map(t=>t.k),['李白','白起']);
  const grid=rowOf([1,'张'],[10,'岳'],[11,'飞'],[20,'云']);
  assert.deepEqual(grid.byCell[11].map(t=>t.k),['张飞','岳飞']);
  assert.equal(grid.byCell[10].length,2);
});
test('共享枢纽的两个技能独立结算，移走枢纽同时停攻，叠牌只提升对应字',()=>{
  const {g,s,i,j,lane}=arena('李白');
  const chain=C.near[j].find(n=>n>j&&g.onLand(n));
  assert.ok(chain!==undefined);
  s.open[chain]=true;s.slots[chain]=token('起',++s.id);g.rebuild();
  assert.equal(g.byCell[j].length,2);
  const a=g.byCell[j][0],b=g.byCell[j][1];
  const victim=g.spawn(false,'卒',lane);
  victim.hp=victim.max=4000;
  a.clock.skill=0;b.clock.skill=3;g.tick();
  assert.ok(a.clock.skill>6&&b.clock.skill>2.9&&b.clock.skill<3);
  const before=b.damage;
  s.slots[FIELD]=token('白',++s.id);
  assert.equal(g.put(FIELD,j).type,'merge');
  assert.equal(s.slots[j].lv,2);assert.equal(s.slots[i].lv,1);assert.ok(g.byCell[j][1].damage>before);
  assert.equal(g.put(j,FIELD).lost.length,2);
  const hp=victim.hp;advance(g,1);assert.equal(victim.hp,hp);
});
test('枪兵为后续攻击破甲，骑兵拦截疾兵，弓兵收割，刀兵第三刀流血',()=>{
  for(const key of ['枪','骑','弓','刀']){
    const {g,t,target}=arena(key);
    const a=target('盾'),b=target('疾',-.33);
    const initial=a.hp,dist=b.d;
    a.shield=0;
    if(key==='弓')a.hp=a.max*.3;
    g.tick();
    if(key==='枪'){assert.equal(initial-a.hp,t.damage);assert.ok(a.armorBreak>2);assert.ok(b.hp<b.max);}
    if(key==='骑'){assert.ok(b.d<dist&&b.slow>1);}
    if(key==='弓')assert.ok(Math.abs((initial*.3-a.hp)-t.damage*2.4/1.65)<.001);
    if(key==='刀'){advance(g,1.83);assert.ok(a.burn>2&&b.burn>2);}
  }
});
test('每个技能都由独立倒计时触发。检查蓄力、异能和真实伤害或增益',()=>{
  for(const name of C.names){
    const events=[];
    const {g,t,target,s}=arena(name,(e,p)=>{if(e==='skill')events.push(p);});
    const m=target(),n=target('盾');t.clock.wait=30;t.clock.skill=.1;
    if(name==='杜甫')s.frozen[0]=4;
    if(name==='岳飞'){m.hp=m.max*.2;n.hp=m.hp-1;}
    if(name==='白起')m.hp=m.max*.32;
    const total=m.hp+n.hp+n.shield;
    advance(g,.05);assert.equal(events.length,0);
    advance(g,.1);assert.equal(events.length,1,name);assert.ok(t.clock.skill>t.skillCd-.1);
    if(name==='张良')assert.ok(t.clock.rapid>3);
    else if(name==='杜牧')assert.ok(m.burn>4&&m.hp<m.max);
    else assert.ok(n.hp+m.hp+n.shield<total,name);
    if(name==='白起'||name==='岳飞')assert.ok(m.hp<=0);
    if(name==='赵云')assert.equal(events[0].points.length,7);
    if(name==='岳云')assert.ok(!n.shield&&n.stun>0);
    if(name==='张飞')assert.ok(m.armorBreak&&m.stun);
    if(name==='杜甫')assert.equal(s.frozen[0],0);
    if(name==='韩信'||name==='李牧')assert.equal(s.zones.length,1);
    advance(g,.27);assert.equal(events.length,1);
  }
});
test('五位敌将都先预警再结算，冲锋、护盾、增援、封冻与吸收部下分别改变战局',()=>{
  for(const [idx,def] of C.bosses.entries()){
    const {g,s}=arena();
    s.bossId=idx;const m=g.spawn(true,null,2);m.bossCd=0;
    if(def.skill==='qin'){m.hp*=.4;g.spawn(false,'卒',2.2);}
    const speed=m.speed;
    g.tick();assert.ok(m.prep>0);const cells=m.cells.slice();
    advance(g,def.wind-.1);assert.equal(m.d,2);assert.ok(!m.shield&&!s.frozen.some(Boolean));
    advance(g,.17);
    if(def.skill==='lubu')assert.ok(m.d>5&&m.rage);
    if(def.skill==='dongzhuo')assert.ok(m.shield>.2*m.max);
    if(def.skill==='caocao')assert.equal(s.mobs.filter(u=>u.haste).length,4);
    if(def.skill==='sima')assert.ok(cells.length===2&&cells.every(i=>s.frozen[i]>4));
    if(def.skill==='qin')assert.ok(m.hp>.45*m.max&&m.speed>speed);
  }
});
test('中途保存保留整批抽牌随机序列、战斗计时和攻击结果，拒绝路上放牌的存档',()=>{
  const g=new Game(821);assert.ok(g.start());advance(g,6);
  const save=clone(g.s);assert.ok(validate(save));
  const h=new Game(1,()=>{},save);
  g.recruit();h.recruit();advance(g,5);advance(h,5);assert.deepEqual(g.s,h.s);
  const invalid=clone(g.s);invalid.open[invalid.path[3]]=true;assert.equal(validate(invalid),false);
  g.s.life=1;g.s.slots.fill(null);g.rebuild();g.s.mobs[0].d=g.s.path.length-1.001;
  g.tick();assert.equal(g.s.phase,'ended');const stop=clone(g.s);advance(g,1);assert.deepEqual(g.s,stop);
});
console.log('全部通过，共 '+count+' 组。');
