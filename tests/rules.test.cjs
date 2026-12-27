/* node tests/rules.test.cjs · 固定随机种子，验证核心规则与数值不变量 */
const C=require('../src/rules.js');
const {Game,FIELD,SIZE,TOOL,MAX_UPGRADE,token,formation,clone,validate,adjacent,point,cell,
  heroes,names,soldiers,bosses,levelCost,validConstraints,mapStats}=C;
const check=(condition,message='断言未满足')=>{if(!condition)throw Error(message)};
const eq=(a,b,msg='')=>check(JSON.stringify(a)===JSON.stringify(b),(msg?msg+': ':'')+JSON.stringify(a)+' != '+JSON.stringify(b));
let tests=0;
function test(title,fn){fn();console.log('通过 · '+title);tests++;}
function of(pairs) {
  const slots=Array(SIZE).fill(null);
  for(const [n,k,lv=1] of pairs)slots[n]=token(k,n+1,10,lv);
  return formation(slots,[0,1,2,3,4,5,6,7,8,9]);
}

test('随机路线满足隐性约束：长度30-40、无岔路、弯道>=6、黄金格>=8、连通2×2>=3与2×3>=1',()=>{
  const unique=new Set();
  for(let i=1;i<=1000;i++){
    const g=new Game(i*123321),s=g.s;
    check(validate(s),'存档校验失败');
    unique.add(s.path.join(','));
    eq(s.path.length,g.road.size,'道路长度与集合一致');
    check(validConstraints(s.path),`种子${i}未满足隐性约束 len=${s.path.length}`);
    const st=mapStats(s.path);
    check(st.edge.length>=26&&st.edge.length<=46,`edge=${st.edge.length}`);
    check(st.gold.length>=8,`gold=${st.gold.length}`);
    check(st.b22>=3&&st.b23>=1,`b22=${st.b22},b23=${st.b23}`);
    s.path.forEach((p,k)=>{
      if(k)check(C.near[p].includes(s.path[k-1]),'路径不连续');
      eq(C.near[p].filter(j=>g.road.has(j)).length,(k===0||k===s.path.length-1)?1:2,'路径出现岔路或自交');
      check(!s.open[p],'道路不应被标记为已开');
    });
    let pairCount=0;
    s.open.forEach((open,j)=>{if(open&&adjacent(j,j+1)&&s.open[j+1])pairCount++;});
    eq(pairCount,1,'开局应仅有一组横向相邻格');
    check(s.open.filter(Boolean).length>=6&&s.open.filter(Boolean).length<=7);
    eq(g.towers.length,2,'开局应有两名基础兵出战');
    check(g.towers.every(t=>t.coverage.length>0),'开局兵牌必须覆盖道路');
  }
  console.log(`  统计: 1000 局生成 ${unique.size} 条唯一路线`);
  check(unique.size>900,'路线随机多样性不足');
});

test('征兵价格递增且 3 个花钱渠道（练兵/砺将/购铲）真实生效',()=>{
  const costs=[0,1,2,3,4,5,6,10].map(levelCost);
  for(let i=1;i<costs.length;i++) check(costs[i]>costs[i-1],'征兵价格必须严格递增');
  const g=new Game(42),s=g.s;
  s.food=500;
  // 练兵提升兵牌伤害
  const bowIdx=s.slots.findIndex(u=>u?.k==='弓');
  const baseDmg=g.byCell[bowIdx].damage;
  eq(g.upgrade('soldier'),'');
  eq(s.upgrades.soldier,1);
  check(g.byCell[bowIdx].damage>baseDmg*1.17,'练兵后兵牌伤害应提升 18%');
  // 砺将提升武将伤害与技能速度
  const anchor=s.slots.findIndex(u=>u&&C.partners[u.k]);
  const other=anchor+(heroes[s.slots[anchor].k+s.slots[FIELD+1].k]?1:-1);
  g.put(FIELD+1,other);
  const hDmg=g.byCell[anchor].damage,hCd=g.byCell[anchor].skillCd;
  eq(g.upgrade('hero'),'');
  eq(s.upgrades.hero,1);
  check(g.byCell[anchor].damage>hDmg*1.19,'砺将后武将伤害应提升 20%');
  check(g.byCell[anchor].skillCd<hCd,'砺将后技能冷却应缩短');
  // 买满等级上限拒绝继续升级
  s.upgrades.soldier=MAX_UPGRADE;
  check(g.upgrade('soldier').includes('最高'),'满级应阻止升级');
  // 购铲递增且放入兵营
  const shCost1=g.shovelCost();
  eq(g.buyShovel(),'');
  check(g.shovelCost()>shCost1,'购铲价格应递增');
  check(s.slots.slice(FIELD).some(u=>u?.k===TOOL),'购铲后兵营应出现铲子');
});

test('将字爆率显著低于旧版（5000 次非铲抽取中将字占比约 28%）',()=>{
  const g=new Game(9999);
  g.s.open.fill(true);g.s.path.forEach(p=>g.s.open[p]=false);g.rebuild();
  let heroCnt=0,soldierCnt=0;
  for(let i=0;i<5000;i++){
    const k=g.drawType();
    if(C.soldiers[k]) soldierCnt++;
    else if(C.partners[k]) heroCnt++;
  }
  const ratio=heroCnt/(heroCnt+soldierCnt);
  console.log(`  统计: 将字占比 ${(ratio*100).toFixed(1)}% (${heroCnt}/${heroCnt+soldierCnt})`);
  check(ratio>0.22&&ratio<0.34,`将字爆率异常: ${ratio}`);
});

test('只有同一行从左到右贴邻的完整姓名成将，且共享字不等于共用',()=>{
  eq(names.length,8,'精简后应为 8 位名将');
  for(const name of names){
    const [a,b]=name;
    const legal=of([[3,a],[4,b]]);
    eq(legal.towers.length,1);eq(legal.towers[0].k,name);
    check(legal.byCell[3]===legal.byCell[4]);
    for(const pair of [[[3,b],[4,a]],[[3,a],[5,b]],[[3,a],[13,b]],[[9,a],[10,b]],[[3,a]],[[FIELD,a],[FIELD+1,b]]]){
      eq(of(pair).towers.length,0,`非法摆法不应成将: ${name}`);
    }
  }
  const shared=of([[10,'张'],[11,'飞'],[12,'岳']]);
  eq(shared.towers.map(t=>t.k),['张飞']);
  const separate=of([[10,'张'],[11,'飞'],[12,'岳'],[13,'飞']]);
  eq(separate.towers.map(t=>t.k),['张飞','岳飞']);
});

test('8 位武将的周期主动技能均能正常触发并产生真实战斗效果',()=>{
  const fired=new Set();
  for(const name of names){
    const g=new Game(101,(ev,p)=>{if(ev==='skill')fired.add(p.t.k);});
    const s=g.s;
    s.slots.fill(null);s.open.fill(true);s.path.forEach(p=>s.open[p]=false);
    // 选一处靠近路径中段的横向格（确保 roadIn >= 2 以便验证击退效果）
    const midIdx=Math.floor(s.path.length/2);
    const left=s.path.slice(4,-4).flatMap(r=>[r-10,r+10,r-11,r+9]).find(i=>i>=0&&i<FIELD-1&&!g.road.has(i)&&!g.road.has(i+1)&&adjacent(i,i+1));
    s.slots[left]=token(name[0],1,10,2);
    s.slots[left+1]=token(name[1],2,10,2);
    s.id=2;g.rebuild();s.phase='fight';
    // 在该武将射程内刷入多名敌人（优先非起点格）
    const p=g.byCell[left];
    const roadIn=s.path.findIndex((idx,ri)=>ri>=3&&C.dist2(point(idx),p)<=p.range*p.range);
    check(roadIn>=3,`找不到${name}射程内非起点道路 (mid=${midIdx})`);
    s.mobs.push({k:'卒',id:10,boss:-1,d:roadIn,hp:500,max:500,speed:.1,slow:0,stun:0,aura:'',shield:0,armorBreak:0,bossCd:0,rage:0,dashPrep:0,haste:0,...C.pathAt(s.path,roadIn)});
    s.mobs.push({k:'盾',id:11,boss:-1,d:roadIn,hp:500,max:500,speed:.1,slow:0,stun:0,aura:'',shield:0,armorBreak:0,bossCd:0,rage:0,dashPrep:0,haste:0,...C.pathAt(s.path,roadIn)});
    s.slots[left].skillWait=0;s.slots[left+1].skillWait=0;
    s.slots[left].wait=99;s.slots[left+1].wait=99;
    s.spawnIn=999;s.bossAt=999;
    const beforeHp=s.mobs.reduce((sum,m)=>sum+m.hp,0);
    const beforeD=s.mobs[0].d;
    g.tick(1/60);
    check(fired.has(name),`${name}技能未触发`);
    if(name==='张飞') check(s.mobs.some(m=>m.stun>0&&m.armorBreak>0),'张飞怒吼应施加眩晕与破甲');
    if(name==='项羽') check(s.mobs.some(m=>m.d<beforeD),'项羽破釜沉舟应击退敌人');
    if(name==='韩信') check(s.zones.length>0,'韩信十面埋伏应生成持续阵法');
    if(name==='李牧') check(s.mobs.some(m=>m.armorBreak>0&&m.slow>0),'李牧坚壁清野应破甲并减速');
    check(s.mobs.reduce((sum,m)=>sum+Math.max(0,m.hp),0)<beforeHp,`${name}技能应造成伤害`);
  }
  eq(fired.size,8,'全部 8 位名将技能均应触发');
});

test('5 位 Boss 主动压迫技能均真实生效（冲锋/护盾/召唤/封冻/献祭）',()=>{
  const skills=['lubu','dongzhuo','caocao','sima','baiqi'];
  skills.forEach((sk,idx)=>{
    const events=[];
    const g=new Game(303,(ev,p)=>{if(ev==='bossSkill')events.push(p);});
    const s=g.s;s.phase='fight';s.bossId=idx;s.spawnIn=999;s.bossAt=999;
    const boss=g.spawn(true);
    boss.d=6;Object.assign(boss,C.pathAt(s.path,boss.d));
    if(sk==='baiqi') {
      g.spawn(false,'卒',6);g.spawn(false,'卒',6.1);
      boss.hp=boss.max*.5;
    }
    const prevHp=boss.hp,prevMobs=s.mobs.length,prevKills=s.kills,prevD=boss.d;
    boss.bossCd=0;
    g.tick(1/60);
    if(sk==='lubu'){
      check(boss.dashPrep>0,'吕布应先进入蓄力阶段');
      for(let i=0;i<90;i++) g.tick(1/60);
      check(boss.d>prevD+1.5,'吕布蓄力后应向前冲锋');
    } else if(sk==='dongzhuo'){
      check(boss.shield>0,'董卓应生成护盾');
    } else if(sk==='caocao'){
      check((s.mobs.length+s.kills-prevKills)>=prevMobs+4 && events[0]?.count===4,'曹操应召唤 4 名援军');
    } else if(sk==='sima'){
      check(s.frozen.some(v=>v>0),'司马懿应封冻出战阵位');
    } else if(sk==='baiqi'){
      check(boss.hp>prevHp,'白起应献祭小兵回复生命');
    }
    check(events.length>0,`${bosses[idx].name}应发出 bossSkill 事件`);
  });
});

test('兵牌特色生效：枪兵破甲优于非破甲，弓兵低血斩杀双倍',()=>{
  const g=new Game(707);const s=g.s;
  s.slots.fill(null);s.open.fill(true);s.path.forEach(p=>s.open[p]=false);
  const roadCell=s.path[6];
  const slot=C.near[roadCell].find(i=>!g.road.has(i));
  // 测弓兵斩杀
  s.slots[slot]=token('弓',1,10,1);s.id=1;g.rebuild();
  const fullMob={k:'卒',id:1,boss:-1,d:6,hp:100,max:100,speed:0,slow:0,stun:0,aura:'',shield:0,armorBreak:0,bossCd:0,rage:0,dashPrep:0,haste:0,...C.pathAt(s.path,6)};
  const lowMob={...fullMob,id:2,hp:30,max:100};
  const dmgFull=g.damageMob(fullMob,9,g.byCell[slot],false,1);
  eq(dmgFull,false);
  const bowAttackDmg=(()=>{
    s.mobs=[{...lowMob}];s.phase='fight';s.spawnIn=999;s.bossAt=999;
    g.tick(1/60);
    return 30-Math.max(0,s.mobs[0]?.hp||0);
  })();
  check(bowAttackDmg>=17.9,`弓兵低血斩杀应造成双倍伤害(18)，实际=${bowAttackDmg}`);
  // 测枪兵对盾兵伤害高于同攻击力普通攻击
  const shieldA={...fullMob,k:'盾',hp:200,max:200};
  const shieldB={...shieldA,id:3};
  g.damageMob(shieldA,100,null,true,1);
  g.damageMob(shieldB,100,null,false,1);
  check(shieldA.hp<shieldB.hp,'枪兵真伤破甲对盾兵伤害应显著高于非破甲');
});

test('战斗中途完整存档恢复，重放完全确定一致，非法存档被拒绝',()=>{
  const g=new Game(214);g.start();
  for(let n=0;n<600;n++)g.tick();
  check(validate(g.s),'中途状态应通过 validate');
  const g2=new Game(1,()=>{},clone(g.s));
  for(let n=0;n<30000&&g.active;n++){g.tick();g2.tick();}
  eq(g.s,g2.s,'重放结果应完全一致');
  eq(g.s.phase,'ended');eq(g.s.life,0);
  for(const bad of [null,{},[],{ver:2},{ver:3}])check(!validate(bad));
  const badOpen=clone(g.s);badOpen.open[badOpen.path[2]]=true;check(!validate(badOpen));
  const badUp=clone(g.s);badUp.upgrades.soldier=99;check(!validate(badUp));
});

console.log(tests+' 组规则测试全部通过。');