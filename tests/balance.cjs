'use strict';
// 在同一组种子上使用公开操作走完整局。所有购买、移牌、施法和每一帧均交给真实规则层。
// node tests/balance.cjs 240 500 troops,normal,camp 1800 依次指定局数、种子偏移、策略和时长上限。
// troops 只布兵，normal 用空格自然拼将，camp 优先延伸连营并尝试移出一个预警目标。
// 可通过环境变量 GAME_ROOT 运行其他版本的同一套操作。不依赖浏览器或线上数据。
const path=require('node:path');
const C=require(path.resolve(process.env.GAME_ROOT||path.join(__dirname,'..'),'src/rules.js'));
const {FIELD,STASH,SIZE,STEP,TOOL,SHADOW,partners,point,near,dist2,soldiers,heroes}=C;
const hand=Array.from({length:SIZE-FIELD},(_,i)=>FIELD+i);
const cells=Array.from({length:FIELD},(_,i)=>i);
const indices=[...cells,...hand];
const glyph=u=>!!u&&!!partners[u.k];
const maxBy=(list,score)=>{
  let best,value=-Infinity;
  for(const item of list){
    const n=score(item);
    if(n>value){value=n;best=item;}
  }
  return best;
};

function player(g,plan,stats) {
  const s=g.s,camp=plan==='camp',troops=plan==='troops';
  const road=s.path.map(point),land=cells.filter(i=>g.onLand(i));
  const cover=(p,r)=>road.reduce((n,q)=>n+Number(dist2(p,q)<=r*r),0);
  const active=i=>i<FIELD&&g.byCell[i].some(t=>t.hero);
  const value=(i,k)=>{
    if(k==='谋')return g.towers.reduce((n,t)=>n+(!t.def.support&&dist2(point(i),t)<=1.95**2?(t.hero?2:1):0),0)*2;
    if(k==='索')return g.ropes.filter(r=>r.start===i||r.end===i).length*5;
    return cover(point(i),(soldiers[k]?.range||1.95)+(s.ground[i]==='high'?.65:0))*
        (s.ground[i]==='focus'?1.5:1);
  };
  const move=(a,b)=>{
    const result=g.put(a,b);
    if(result.error)throw Error(s.seed+' '+a+' → '+b+' '+result.error);
    stats.moves++;
  };
  function dig(){
    for(const a of hand){
      if(s.slots[a]?.k!==TOOL)continue;
      const choice=maxBy(land.filter(i=>!s.open[i]),i=>{
        const bonus={focus:9,high:5,chest:6}[s.ground[i]]||0;
        const around=near[i].filter(n=>s.open[n]);
        const attach=camp?around.reduce((n,j)=>n+(active(j)?7:!s.slots[j]?3:1),0):0;
        return value(i)+bonus+attach;
      });
      if(choice!==undefined)move(a,choice);
    }
  }
  function combine(){
    const seen=new Map();
    for(const i of indices){
      const u=s.slots[i];
      if(!u||u.k===TOOL||u.k===SHADOW||u.lv>=C.MAX_STAR)continue;
      const key=u.k+u.lv;
      if(!seen.has(key)){seen.set(key,i);continue;}
      const j=seen.get(key);
      if(active(j)&&active(i))continue;
      // 保留已经拼好的字，普通兵合到射程较好的位置。
      const keep=active(i)||!active(j)&&i<FIELD&&value(i,u.k)>value(j,u.k);
      move(keep?j:i,keep?i:j);
      return true;
    }
    return false;
  }
  function connect(){
    const spare=indices.filter(i=>glyph(s.slots[i])&&!active(i));
    if(!spare.length)return false;
    const free=i=>s.open[i]&&!active(i)&&(!s.slots[i]||glyph(s.slots[i])||camp&&s.slots[i].lv===1);
    const penalty=i=>!s.slots[i]?0:glyph(s.slots[i])?.4:3;
    let best=-Infinity,choice;
    function offer(i,j,a,b,extend){
      const hero=heroes[s.slots[a].k+s.slots[b].k];
      if(!hero)return;
      const p=point(i),q=point(j);
      const n=cover({x:(p.x+q.x)/2,y:(p.y+q.y)/2},hero.range);
      if(!n)return;
      const score=n+(extend?camp?14:4:0)+(s.ground[i]==='focus'||s.ground[j]==='focus'?6:0)-
        (a===i?0:penalty(i))-(b===j?0:penalty(j));
      if(score>best){best=score;choice={i,j,a,b};}
    }
    for(const i of land)if(s.open[i])for(const j of C.forward(i)){
      if(!s.open[j])continue;
      if(active(i)&&free(j))for(const b of spare)offer(i,j,i,b,true);
      if(active(j)&&free(i))for(const a of spare)offer(i,j,a,j,true);
      if(free(i)&&free(j))for(const a of spare)for(const b of spare)if(a!==b)offer(i,j,a,b,false);
    }
    if(!choice)return false;
    let {i,j,a,b}=choice;
    if(a!==i){move(a,i);if(b===i)b=a;}
    if(b!==j)move(b,j);
    return true;
  }
  function arrange(){
    dig();
    while(combine()){}
    if(!troops)for(let n=0;n<12&&connect();n++){}
    for(const i of hand)if(s.slots[i]?.k===SHADOW){
      const target=maxBy(land.filter(j=>s.slots[j]?.lv===s.slots[i].lv&&s.slots[j].k!==SHADOW),
        j=>active(j)?10+g.byCell[j].length*8:!glyph(s.slots[j])?4:1);
      if(target!==undefined)move(i,target);
    }
    while(combine()){}
    for(const i of hand){
      const k=s.slots[i]?.k;
      if(!soldiers[k])continue;
      const empty=land.filter(j=>s.open[j]&&!s.slots[j]);
      const rate=j=>k==='索'?(g.probe(i,j).after.ropes.length-g.ropes.length)*5:value(j,k);
      const j=maxBy(empty,rate);
      if(j!==undefined&&rate(j)>0)move(i,j);
    }
    if(troops)return;
    const rank=i=>partners[s.slots[i].k].length+s.slots[i].lv*1.5;
    if(!s.slots[STASH]||glyph(s.slots[STASH])){
      const i=maxBy(hand.filter(n=>glyph(s.slots[n])),rank);
      if(i!==undefined&&i!==STASH)move(i,STASH);
    }
    const open=land.filter(j=>s.open[j]&&!s.slots[j]);
    for(const i of hand.filter(n=>n!==STASH&&glyph(s.slots[n])).sort((a,b)=>rank(b)-rank(a))){
      if(!open.length)break;
      const j=maxBy(open,n=>-value(n)+near[n].filter(m=>s.open[m]).length);
      move(i,j);open.splice(open.indexOf(j),1);
    }
  }
  let dodge=null;
  function defend(){
    const m=g.telegraph;
    if(!m&&dodge){
      const [a,b,id]=dodge;
      if(s.slots[b]?.id===id&&!s.slots[a])move(b,a);
      dodge=null;
    }
    if(m&&!dodge&&camp&&m.prep<g.bossDef(m).wind-.55){
      const a=maxBy(m.cells.filter(i=>s.slots[i]),i=>g.byCell[i].length*4+s.slots[i].lv);
      const b=[...hand,...land].find(i=>!m.cells.includes(i)&&!s.slots[i]&&g.available(i));
      if(a!==undefined&&b!==undefined){
        dodge=[a,b,s.slots[a].id];move(a,b);
      }
    }
    if(!s.tactic&&(s.mobs.length>=8||s.mobs.some(v=>v.d>=s.path.length*.79)||g.boss&&
        (s.field==='八卦阵'?g.boss.prep>0:g.boss.d>2)))g.useTactic();
    if(s.food>=g.cost&&!m&&!dodge){g.recruit();arrange();}
  }
  return {arrange,defend};
}


function run(seed,plan,limit=1800,snapshot){
  const metrics={seed,plan,moves:0,leaks:0,spells:0,threats:0,breaks:0,peak:0,chain:0,heroes:0,awakens:0,
    first:{},samples:[],bosses:[]};
  const g=new C.Game(seed,(event,p)=>{
    if(event==='guard')metrics.first.guard=Math.round(g.s.time);
    if(event==='leak'){
      metrics.leaks++;metrics.last=p.m.k==='将'?g.bossDef(p.m).name:p.m.k;
      if(!metrics.first.leak)metrics.first.leak=Math.round(g.s.time);
    }
    if(event==='tactic')metrics.spells++;
    if(event==='warning'&&p.cells.length)metrics.threats++;
    if(event==='bossSkill'&&p.cells.length)metrics.breaks++;
    if(event==='boss')metrics.bosses.push(g.bossDef(p.mob).name);
  });
  const s=g.s,bot=player(g,plan,metrics);
  const record=(key,yes)=>{
    if(yes&&metrics.first[key]==null)metrics.first[key]=Math.round(s.time);
  };
  function check(second){
    const active=g.towers.filter(t=>t.hero&&!t.disabled);
    const awake=active.filter(t=>t.awake);
    const stars=Math.max(0,...active.map(t=>Math.max(s.slots[t.left].lv,s.slots[t.right].lv)));
    metrics.heroes=Math.max(metrics.heroes,active.length);
    metrics.peak=Math.max(metrics.peak,stars);
    metrics.chain=Math.max(metrics.chain,g.longest);
    metrics.awakens=Math.max(metrics.awakens,awake.length);
    record('general',active.length);record('chain',g.longest>=2);record('three',g.longest>=3);
    record('bond',g.buffs.length);record('awake',awake.length);
    if(second%60===0){
      metrics.samples.push({t:second,life:s.life,draws:s.draws,dug:s.dug,stars,kills:s.kills,
        count:active.length,camp:g.longest,awake:awake.length,live:s.mobs.length});
      if(snapshot)snapshot(g,second);
    }
  }
  bot.arrange();
  if(!g.start())throw Error('无法开战 '+seed);
  for(let f=0;g.active&&f<limit/STEP;f++){
    if(f%30===0)bot.defend();
    if(f%60===0)check(f/60);
    g.tick();
  }
  if(!C.validate(s))throw Error('无效终盘 '+plan+' '+seed);
  return {...metrics,field:s.field,time:Math.floor(s.time),kills:s.kills,defeated:s.defeated,
    aid:s.court?.aid||0,routed:s.court?.routed||0,
    capped:g.active,draws:s.draws,dug:s.dug,merges:s.merges};
}
if(require.main===module){
  const [runs='16',offset='0',plans='troops,normal,camp',limit='1800']=process.argv.slice(2);
  if(!Number.isSafeInteger(+runs)||+runs<1||!Number.isSafeInteger(+offset)||+offset<0||
     !Number.isFinite(+limit)||+limit<=0)throw Error('局数和时间应为正数，种子偏移应为非负整数');
  const results=[];
  for(let i=1;i<=Number(runs);i++){
    const seed=Math.imul(Number(offset)+i,567899)>>>0;
    for(const plan of plans.split(',')){
      if(!['troops','normal','camp'].includes(plan))throw Error('未知策略 '+plan);
      results.push(run(seed,plan,Number(limit)));
    }
  }
  if(process.stdout.isTTY){
    const percent=(n,total)=>(100*n/total).toFixed(1)+'%';
    const median=xs=>{
      if(!xs.length)return '—';
      xs.sort((a,b)=>a-b);
      return (xs[Math.floor((xs.length-1)/2)]+xs[Math.floor(xs.length/2)])/2;
    };
    console.table(plans.split(',').map(plan=>{
      const a=results.filter(r=>r.plan===plan);
      const rate=k=>percent(a.filter(r=>r.first[k]!=null).length,a.length);
      return {策略:plan,局数:a.length,坚守中位秒:median(a.map(r=>r.time)),赈济桃子中位数:median(a.map(r=>r.aid)),
        虎符出击:rate('guard'),驱退中位数:median(a.map(r=>r.routed)),连营:rate('chain'),三将连营:rate('three'),
        觉醒:rate('awake'),首次觉醒中位秒:median(a.map(r=>r.first.awake).filter(t=>t!=null)),达到时限:a.filter(r=>r.capped).length};
    }));
  }else console.log(JSON.stringify(results));
}
module.exports={run,player};
