/* 长坂字阵 | 纯规则模块，无 DOM 依赖。位置为行优先的一维格号，出战区在前。 */
(function (root) {
  'use strict';
  const COLS=10, ROWS=9, FIELD=COLS*ROWS, BENCH=5, SIZE=FIELD+BENCH;
  const STEP=1/60, VERSION=2, LIFE=5, TOOL='铲';
  const dirs=[[-1,0],[1,0],[0,-1],[0,1]];
  const row=i=>Math.floor(i/COLS), col=i=>i%COLS, cell=(x,y)=>y*COLS+x;
  const inside=(x,y)=>x>=0&&x<COLS&&y>=0&&y<ROWS;
  const point=i=>({x:col(i)+.5,y:row(i)+.5});
  const neighbors=i=>dirs.map(([x,y])=>[col(i)+x,row(i)+y]).filter(p=>inside(...p)).map(p=>cell(...p));
  const near=Array.from({length:FIELD},(_,i)=>neighbors(i));
  const dist2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
  const adjacent=(a,b)=>a>=0&&b>=0&&a<FIELD&&b<FIELD&&col(a)<COLS-1&&b===a+1;
  const has=(o,key)=>Object.prototype.hasOwnProperty.call(o,key);
  const pick=(xs,random)=>xs[Math.floor(random()*xs.length)];
  const clone=data=>JSON.parse(JSON.stringify(data));
  function shuffle(xs,random) {
    for(let i=xs.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1)); [xs[i],xs[j]]=[xs[j],xs[i]];
    }
    return xs;
  }
  function stepRandom(source,key) {
    let x=source[key]>>>0||21471;
    x^=x<<13; x^=x>>>17; x^=x<<5;
    source[key]=x>>>0;
    return source[key]/4294967296;
  }
  const soldiers={
    '刀':{title:'刀兵',style:'sweep',tag:'近战群攻',atk:16,cd:.91,range:1.36,color:'#a53423',desc:'横扫目标周围 0.92 格的敌人。适合卡在弯道内侧。'},
    '枪':{title:'枪兵',style:'pierce',tag:'破甲穿刺',atk:14,cd:1.02,range:1.85,color:'#225e83',desc:'穿透一列敌人的护甲，沿路最多伤到 3 人。'},
    '弓':{title:'弓兵',style:'arrow',tag:'远射点杀',atk:7,cd:.70,range:2.86,color:'#14654d',desc:'射程远，追击最接近阿斗的敌人。适合靠后的阵位。'},
    '骑':{title:'骑兵',style:'slow',tag:'冲锋减速',atk:15,cd:1.10,range:2.08,color:'#76518c',desc:'冲击前后两人，令其减速 32%，持续 1.25 秒。'}
  };
  // 字牌不存储“已合成”状态。武将是棋盘中相邻、有序的两个字实时形成的攻击单位。
  const heroes={
    '赵云':{style:'spear',tag:'龙胆',atk:19,cd:.63,range:2.43,color:'#216891',every:5,desc:'一枪贯穿两人，每第 5 击连刺射程内最多 5 人。'},
    '赵奢':{style:'pierce',tag:'破围',atk:31,cd:1.01,range:2.04,color:'#255f6d',every:4,desc:'穿甲刺穿最多 3 人。每第 4 击伤害翻倍。'},
    '张飞':{style:'roar',tag:'断喝',atk:27,cd:1.06,range:1.86,color:'#a23926',every:4,desc:'横扫一小片敌军，每第 4 击震晕附近敌军 1.2 秒。'},
    '岳飞':{style:'hunt',tag:'破虏',atk:22,cd:.64,range:2.34,color:'#157467',every:5,desc:'优先打击射程内的敌将，对其增伤 65%。每第 5 击造成双倍伤害。'},
    '关羽':{style:'sweep',tag:'偃月',atk:34,cd:1.07,range:1.83,color:'#14614a',every:4,desc:'横扫聚集的敌军，每第 4 击扩大范围并额外造成 70% 伤害。'},
    '项羽':{style:'smash',tag:'拔山',atk:42,cd:1.03,range:1.96,color:'#943b26',every:4,desc:'重击目标，每第 4 击将附近敌人击退 0.8 格并造成伤害。'},
    '李信':{style:'charge',tag:'疾袭',atk:24,cd:.81,range:2.14,color:'#745187',every:4,desc:'打击前后 2 人并使其减速。每第 4 击突袭前后 4 人。'},
    '韩信':{style:'net',tag:'十面埋伏',atk:19,cd:.86,range:2.56,color:'#186c67',every:5,desc:'攻击 2 人并减速，每第 5 击减速射程内所有敌军。'},
    '张辽':{style:'charge',tag:'突阵',atk:34,cd:1.06,range:2.17,color:'#8d5329',every:3,desc:'攻击前后 2 人并减速，每第 3 击突袭前后 4 人。'},
    '张良':{style:'net',tag:'运筹',atk:17,cd:.79,range:2.69,color:'#235c76',every:4,desc:'攻击 2 人并减速，每第 4 击减速射程内所有敌军。'},
    '李广':{style:'arrow',tag:'飞将',atk:17,cd:.65,range:3.28,color:'#7c5726',every:4,desc:'远程狙击，每第 4 箭连射射程内最多 4 名敌军。'},
    '李牧':{style:'pierce',tag:'雁门',atk:26,cd:.82,range:1.95,color:'#20694a',every:5,desc:'破甲穿透 3 人，每第 5 击额外造成一倍伤害。'}
  };
  const basics=Object.keys(soldiers), names=Object.keys(heroes);
  const glyphs=[...new Set(names.join(''))];
  const partners=Object.fromEntries(glyphs.map(k=>[k,names.filter(name=>name.includes(k))]));
  const openings=[
    ['飞','张','岳'],['羽','关','项'],['信','韩','李'],
    ['赵','云','奢'],['李','广','牧'],['张','飞','辽'],['张','良','飞']
  ];
  const foes={
    '卒':{name:'步卒',health:1,speed:1,drop:2,color:'#9b3a28'},
    '疾':{name:'疾兵',health:.69,speed:1.55,drop:2,color:'#bf5a18'},
    '盾':{name:'盾兵',health:1.49,speed:.81,drop:3,color:'#564c46'},
    '将':{name:'敌将',health:6.8,speed:.76,drop:16,color:'#89202a'}
  };
  const bosses=[
    {name:'吕布',tag:'奋勇',desc:'半血后加速 25%。',skill:'rage'},
    {name:'董卓',tag:'重甲',desc:'减免 25% 伤害。枪兵、赵奢和李牧可破甲。',skill:'armor'},
    {name:'霍去病',tag:'奇袭',desc:'速度提高 35%，生命减少 16%。',skill:'dash'},
    {name:'曹操',tag:'号令',desc:'带动身边 2.4 格内的部队加速 24%。',skill:'haste'},
    {name:'白起',tag:'军阵',desc:'令身边 2.4 格内的部队减伤 23%。',skill:'ward'}
  ];
  const kind=k=>k===TOOL?'tool':has(soldiers,k)?'soldier':has(partners,k)?'glyph':'';
  const value=lv=>Math.min(1e100,2.08**(lv-1));
  const levelCost=n=>10+Math.floor(n/4);
  const token=(k,id,paid=10,lv=1)=>({k,id,paid,lv,wait:0,strikes:0});
  const mergeable=(a,b)=>!!a&&!!b&&a.k===b.k&&a.k!==TOOL&&a.lv===b.lv;
  const border=i=>col(i)===0||col(i)===COLS-1||row(i)===0||row(i)===ROWS-1;
  function pathAt(path,d) {
    const p=Math.max(0,Math.min(d,path.length-1)),i=Math.min(path.length-2,Math.floor(p));
    const a=point(path[i]),b=point(path[i+1]),r=p-i;
    return {x:a.x+(b.x-a.x)*r,y:a.y+(b.y-a.y)*r};
  }
  // 四边任选入口。搜索不回头、非连续路段不共边的路径，避免视觉上的岔路和捷径。
  function route(random) {
    for(let tryNo=0;tryNo<40;tryNo++) {
      const side=Math.floor(random()*4),horiz=side<2;
      const start=horiz?cell(side===0?0:COLS-1,1+Math.floor(random()*(ROWS-2))):
        cell(1+Math.floor(random()*(COLS-2)),side===2?0:ROWS-1);
      const head=near[start].find(i=>!border(i));
      const path=[start,head],seen=new Set(path),target=22+Math.floor(random()*9);
      let steps=1600;
      function walk(turns) {
        if (--steps<=0 || path.length>target+3) return false;
        const cur=path.at(-1),prev=path.at(-2),dir=cur-prev;
        const choices=shuffle(near[cur].slice(),random);
        if (random()<.41) choices.sort((a,b)=>Number(b-cur===dir)-Number(a-cur===dir));
        for(const n of choices) {
          if (seen.has(n) || near[n].some(i=>i!==cur&&seen.has(i))) continue;
          const turns2=turns+Number(n-cur!==dir);
          if (border(n)) {
            if(path.length<target-2 || turns2<4 || Math.abs(col(n)-col(start))+Math.abs(row(n)-row(start))<6) continue;
            const xs=path.map(col),ys=path.map(row);
            if (Math.max(...xs)-Math.min(...xs)<6 || Math.max(...ys)-Math.min(...ys)<5) continue;
            path.push(n); return true;
          }
          path.push(n);seen.add(n);
          if (walk(turns2)) return true;
          seen.delete(n);path.pop();
        }
        return false;
      }
      if (walk(0)) return path;
    }
    // 极端随机序列的确定性兜底，仍可镜像与反向。
    let fallback=[10,11,12,13,14,15,16,17,18,28,38,37,36,35,34,33,32,42,52,62,63,64,65,66,67,77,87];
    if(random()<.5)fallback=fallback.map(i=>cell(COLS-1-col(i),row(i)));
    if(random()<.5)fallback.reverse();
    return fallback;
  }
  function candidates(path) {
    const road=new Set(path);
    return Array.from({length:FIELD},(_,i)=>i).filter(i=>!road.has(i));
  }
  function newMap(random) {
    const path=route(random),land=candidates(path),open=Array(FIELD).fill(false);
    const road=new Set(path),edge=land.filter(i=>near[i].some(j=>road.has(j)));
    const centers=path.map(point);
    // 初始只给一对横向相邻的空地。其余位置分散在路径边，必须选择将牌还是多个单兵。
    let pairs=land.filter(i=>adjacent(i,i+1)&&!road.has(i+1)).map(i=>{
      const center={x:col(i)+1,y:row(i)+.5};
      const reaches=centers.map(q=>dist2(q,center)).filter(d=>d<=1.83**2).length;
      return {i,reaches};
    });
    const rich=pairs.filter(p=>p.reaches>=3);
    if (!rich.length) pairs.sort((a,b)=>b.reaches-a.reaches);
    const left=rich.length?pick(rich,random).i:pairs[0].i;
    const starts=[left,left+1];
    const allowed=i=>!starts.includes(i)&&!starts.some(p=>adjacent(i,p)||adjacent(p,i));
    const want=5+Math.floor(random()*3);
    const first=shuffle(edge.filter(i=>near[i].some(q=>road.has(q)&&path.indexOf(q)<path.length*.52)),random);
    const queue=[...first.slice(0,5),...shuffle(edge.slice(),random),...shuffle(land.slice(),random)];
    for(const i of queue) {
      if (starts.length>=want) break;
      if (allowed(i)) starts.push(i);
    }
    starts.forEach(i=>open[i]=true);
    return {path,open,starts};
  }
  function fresh(seed) {
    seed=seed>>>0||1;
    const bag={map:seed},random=()=>stepRandom(bag,'map');
    // 起始多走几步，避免连续种子总从同一侧入场。
    for(let n=0;n<6;n++) random();
    const {path,open,starts}=newMap(random);
    const slots=Array(SIZE).fill(null);
    let id=0;
    const give=(i,k)=>{slots[i]=token(k,++id);};
    const [single,...options]=pick(openings,random);
    const first=options[0]+single;
    const atRight=has(heroes,first);
    give(starts[atRight?1:0],single);
    give(starts[2],pick(['枪','刀','骑'],random));give(starts[3],'弓');
    give(FIELD,'弓');shuffle(options,random).forEach((k,i)=>give(FIELD+1+i,k));
    return {ver:VERSION,seed,drawRng:bag.map,enemyRng:(seed^0x135a981d)>>>0,phase:'setup',
      path,open,slots,id,food:32,draws:0,dry:Math.floor(random()*3),dug:0,merges:0,
      time:0,life:LIFE,kills:0,defeated:0,mobs:[],spawnIn:0,freeIn:4,nextId:0,
      bossAt:44+Math.floor(random()*10),bossId:Math.floor(random()*bosses.length)};
  }
  function makeTower(i,j,slots,path) {
    const a=slots[i],b=slots[j],hero=i!==j,k=hero?a.k+b.k:a.k;
    const def=hero?heroes[k]:soldiers[k];
    const p=point(i);if(hero)p.x+=.5;
    const power=hero?(value(a.lv)+value(b.lv))*.5:value(a.lv);
    const avg=hero?(a.lv+b.lv)*.5:a.lv;
    const range=def.range;
    const coverage=path.filter(n=>dist2(point(n),p)<=range*range);
    return {left:i,right:j,hero,k,def,...p,range,damage:def.atk*power,cd:def.cd/(1+.035*(avg-1)),coverage};
  }
  function formation(slots,path) {
    const towers=[], byCell=Array(FIELD).fill(null);
    for(let i=0;i<FIELD;i++) {
      const a=slots[i];
      if (!a || byCell[i]) continue;
      let t=null;
      if (has(soldiers,a.k)) t=makeTower(i,i,slots,path);
      else if(adjacent(i,i+1) && slots[i+1] && !byCell[i+1] && has(heroes,a.k+slots[i+1].k)) t=makeTower(i,i+1,slots,path);
      if (t) {towers.push(t);byCell[t.left]=byCell[t.right]=t;}
    }
    return {towers,byCell};
  }
  function compatibleSlots(k) {
    return (partners[k]||[]).map(name=>({name,other:name.replace(k,''),offset:name[0]===k?1:-1}));
  }
  function validate(s) {
    if (!s || s.ver!==VERSION || !['setup','fight','ended'].includes(s.phase)) return false;
    if (!['seed','drawRng','enemyRng','id','food','draws','dry','dug','merges','life','kills','defeated','nextId','bossId'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0)) return false;
    if (s.life>LIFE || (s.life===0)!==(s.phase==='ended') || s.bossId>=bosses.length) return false;
    if (!['time','spawnIn','freeIn','bossAt'].every(k=>Number.isFinite(s[k])&&s[k]>=0)) return false;
    if (!Array.isArray(s.path)||s.path.length<12||s.path.length>FIELD||new Set(s.path).size!==s.path.length) return false;
    if (!s.path.every((p,i)=>Number.isInteger(p)&&p>=0&&p<FIELD&&(i===0||near[p].includes(s.path[i-1])))) return false;
    if (!Array.isArray(s.open)||s.open.length!==FIELD||!s.open.every(v=>typeof v==='boolean')||s.path.some(i=>s.open[i]))return false;
    if (!Array.isArray(s.slots)||s.slots.length!==SIZE) return false;
    const seen=new Set();
    for(let i=0;i<s.slots.length;i++) {
      const u=s.slots[i];
      if (u===null)continue;
      if (!u||typeof u.k!=='string'||!kind(u.k)||!Number.isSafeInteger(u.id)||seen.has(u.id)||u.id>s.id) return false;
      if (i<FIELD&&(!s.open[i]||u.k===TOOL))return false;
      if (!Number.isInteger(u.lv)||u.lv<1||u.lv>128||!Number.isFinite(u.wait)||!Number.isSafeInteger(u.paid)||u.paid<0||!Number.isSafeInteger(u.strikes))return false;
      seen.add(u.id);
    }
    if(!Array.isArray(s.mobs)||s.mobs.length>512) return false;
    return s.mobs.every(m=>m && typeof m.k==='string'&&has(foes,m.k)&&['id','hp','max','d','speed','slow','stun'].every(k=>Number.isFinite(m[k])) &&
      m.hp>0&&m.max>=m.hp&&m.d>=0&&m.d<s.path.length-1&&m.speed>0&&
      (m.k!=='将'||(Number.isInteger(m.boss)&&m.boss>=0&&m.boss<bosses.length)));
  }
  class Game {
    constructor(seed=Date.now(), emit=()=>{}, state=null) {
      this.s=validate(state)?state:fresh(seed);
      this.emit=emit;
      this.road=new Set(this.s.path);
      this.rebuild();
      this.s.mobs.forEach(m=>Object.assign(m,pathAt(this.s.path,m.d)));
    }
    rebuild() {
      Object.assign(this,formation(this.s.slots,this.s.path));
      this.locked=FIELD-this.road.size-this.s.open.filter(Boolean).length;
    }
    get cost(){return levelCost(this.s.draws);}
    get active(){return this.s.phase!=='ended';}
    get benchSpace(){return this.s.slots.indexOf(null,FIELD);}
    get boss(){return this.s.mobs.find(m=>m.k==='将');}
    get risk(){return Math.max(0,this.s.bossAt-this.s.time);}
    get ready(){return this.towers.some(t=>t.coverage.length>0);}
    onLand(i){return Number.isInteger(i)&&i>=0&&i<FIELD&&!this.road.has(i);}
    available(i){return Number.isInteger(i)&&i>=0&&i<SIZE&&(i>=FIELD||this.s.open[i]);}
    random(){return stepRandom(this.s,'drawRng');}
    traffic(){return stepRandom(this.s,'enemyRng');}
    drawType() {
      const s=this.s, random=()=>this.random();
      const tools=s.slots.slice(FIELD).filter(u=>u?.k===TOOL).length;
      if(this.locked>tools && (s.dry>=8 || random()<.145)) {
        s.dry=0;
        return TOOL;
      }
      s.dry++;
      if(random()<.56) return pick(basics,random);
      // 单字独立抽取。场上和兵营中未成将的字略微提高搭档的出现权重，并不保证成对掉落。
      const waiting=s.slots.flatMap((u,i)=>u&&partners[u.k]&&!this.byCell[i]?compatibleSlots(u.k).map(t=>t.other):[]);
      return waiting.length && random()<.31?pick(waiting,random):pick(glyphs,random);
    }
    recruit() {
      const s=this.s,i=this.benchSpace;
      if(!this.active)return '本局已结束';
      if(i<0)return '兵营已满，请上阵、合并或遣返一张牌';
      if(s.food<this.cost)return '馒头不足，击破敌军或等待补给';
      const price=this.cost,k=this.drawType();
      s.slots[i]=token(k,++s.id,price);
      s.draws++;s.food-=price;
      this.emit('draw',{i,k});
      return '';
    }
    probe(a,b) {
      const s=this.s,from=s.slots[a],to=s.slots[b];
      if (!this.active || !this.available(a) || !from || !Number.isInteger(b) || b<0||b>=SIZE||a===b) return {error:'请选择另一格'};
      if (this.road.has(b)) return {error:'行军道路不能布阵'};
      if (from.k===TOOL&&b<FIELD) {
        if (s.open[b]) return {error:'这个阵位已经开通'};
        return {type:'dig',a,b};
      }
      if (!this.available(b)) return {error:'此地未开，需要用铲子开格'};
      if (a<FIELD&&to?.k===TOOL) return {error:'请将铲子放到未开地块'};
      let type=to?'swap':'move';
      const slots=s.slots.slice();
      if(mergeable(from,to)) {
        type='merge';
        slots[a]=null;
        slots[b]={...to,lv:to.lv+1,paid:from.paid+to.paid,wait:Math.max(from.wait,to.wait),strikes:Math.max(from.strikes,to.strikes)};
      } else {
        slots[a]=to;slots[b]=from;
      }
      const after=formation(slots,s.path);
      const isSame=(p,t)=>p?.hero&&p.left===t.left&&p.k===t.k;
      const formed=after.towers.filter(t=>t.hero&&!isSame(this.byCell[t.left],t));
      const lost=this.towers.filter(t=>t.hero&&!isSame(after.byCell[t.left],t));
      return {type,a,b,slots,after,formed,lost,unit:after.byCell[b]};
    }
    put(a,b) {
      const r=this.probe(a,b);
      if (r.error)return r;
      const s=this.s;
      if (r.type==='dig') {
        s.slots[a]=null;s.open[b]=true;s.dug++;
      } else {
        s.slots=r.slots;
        if (r.type==='merge') s.merges++;
      }
      this.rebuild();
      this.emit(r.type,r);
      return r;
    }
    refund(i) {return this.s.slots[i]?Math.max(1,Math.floor(this.s.slots[i].paid*.45)):0;}
    discard(i) {
      const s=this.s;
      if(!this.active||!this.available(i)||!s.slots[i])return '没有可遣返的牌';
      const left=s.slots.filter((u,j)=>j!==i&&u);
      const canFight=left.some(u=>has(soldiers,u.k))||names.some(n=>left.some(u=>u.k===n[0])&&left.some(u=>u.k===n[1]));
      if(!canFight && s.food+this.refund(i)<this.cost)return '请留下一名能出战的士兵或武将';
      const pay=this.refund(i);s.food+=pay;s.slots[i]=null;
      this.rebuild();this.emit('discard',{i,pay});return '';
    }
    start() {
      if(this.s.phase!=='setup'||!this.ready)return false;
      this.s.phase='fight';this.spawn();this.emit('start',{});return true;
    }
    spawn(boss=false) {
      const s=this.s,t=s.time;
      const roll=this.traffic(), k=boss?'将':t>22&&roll<.21?'盾':t>10&&roll<.46?'疾':'卒';
      const def=foes[k], index=boss?s.bossId:-1, trait=bosses[index]?.skill;
      const base=(30+.245*t)*Math.exp(Math.min(200,t*.0031));
      const hp=Math.round(base*def.health*(trait==='dash'?.84:1));
      // 按路长微调基础速度，保留转角、内外侧射程等布局差异。
      const speed=(.88+.45*(1-Math.exp(-t/260)))*def.speed*(trait==='dash'?1.35:1)*(s.path.length/26)**.54;
      const mob={k,id:++s.nextId,boss:index,d:0,hp,max:hp,speed,slow:0,stun:0,aura:'',...point(s.path[0])};
      s.mobs.push(mob);
      if (boss) {
        s.bossAt=t+47+Math.floor(this.traffic()*17);
        s.bossId=(index+1+Math.floor(this.traffic()*(bosses.length-1)))%bosses.length;
        this.emit('boss',{mob});
      }
      const cadence=.48+1.16*Math.exp(-t/208);
      s.spawnIn=cadence*(.79+.42*this.traffic())*(boss?1.4:1);
      return mob;
    }
    attack(t) {
      const s=this.s,d=t.def, a=s.slots[t.left],b=s.slots[t.right];
      const inRange=s.mobs.filter(m=>m.hp>0&&dist2(t,m)<=t.range**2);
      if(!inRange.length)return;
      const first=d.style==='hunt'?inRange.find(m=>m.k==='将')||inRange[0]:inRange[0];
      a.wait=b.wait=t.cd;
      a.strikes++;if(a!==b)b.strikes++;
      const special=!!d.every&&Math.min(a.strikes,b.strikes)%d.every===0;
      const around=r=>s.mobs.filter(m=>m.hp>0&&dist2(m,first)<=r*r);
      const line=(n,r)=>[first,...s.mobs.filter(m=>m!==first&&m.hp>0&&Math.abs(m.d-first.d)<r)].slice(0,n);
      let targets=[first], mult=1;
      switch(d.style) {
        case 'sweep': targets=around(special?1.61:.92); if(special)mult=1.70;break;
        case 'pierce': targets=line(3,2.28);if(special)mult=2;break;
        case 'arrow': if(special)targets=inRange.slice(0,4);break;
        case 'slow': targets=line(2,1.72);break;
        case 'charge': targets=line(special?4:2,special?3.1:1.8);break;
        case 'spear': targets=special?inRange.slice(0,5):line(2,1.8);break;
        case 'net': targets=special?inRange:inRange.slice(0,2);break;
        case 'roar': targets=around(special?1.65:1.04);break;
        case 'smash': if(special)targets=around(1.2);break;
        case 'hunt': mult=(first.k==='将'?1.65:1)*(special?2:1);break;
      }
      this.emit('attack',{t,targets,special});
      for(const m of targets) {
        const isBoss=m.k==='将';
        let power=t.damage*mult;
        if ((m.k==='盾'||bosses[m.boss]?.skill==='armor')&&d.style!=='pierce')power*=.75;
        if (m.aura==='ward')power*=.77;
        if (d.style==='charge'||d.style==='net'||d.style==='slow') m.slow=1.25;
        if (special&&d.style==='roar') m.stun=Math.max(m.stun,isBoss?.45:1.2);
        if (special&&d.style==='smash') {
          m.d=Math.max(0,m.d-(isBoss?.25:.8));Object.assign(m,pathAt(s.path,m.d));
        }
        m.hp-=power;
        this.emit('hit',{t,m,damage:power,special});
        if(m.hp<=0) {
          s.kills++;
          const gain=foes[m.k].drop;
          s.food+=gain;
          const recover=isBoss&&s.life<LIFE;
          if (isBoss) {s.defeated++;if(recover)s.life++;}
          this.emit('kill',{m,gain,recover});
        }
      }
    }
    tick(dt=STEP) {
      const s=this.s;
      if(s.phase!=='fight')return;
      s.time+=dt;
      s.freeIn-=dt;
      if(s.freeIn<=0){s.food++;s.freeIn+=4;}
      s.spawnIn-=dt;
      if(s.time>=s.bossAt)this.spawn(true);
      else if(s.spawnIn<=0)this.spawn();
      const leader=this.boss,trait=bosses[leader?.boss]?.skill;
      for(const m of s.mobs) {
        m.aura=leader&&m!==leader&&dist2(leader,m)<2.4**2&&(trait==='haste'||trait==='ward')?trait:'';
        const sprint=(m===leader&&trait==='rage'&&m.hp<=m.max*.5)?1.25:m.aura==='haste'?1.24:1;
        if(m.stun<=0)m.d+=dt*m.speed*sprint*(m.slow>0?(m.k==='将'?.82:.68):1);
        m.slow=Math.max(0,m.slow-dt);m.stun=Math.max(0,m.stun-dt);
        Object.assign(m,pathAt(s.path,m.d));
      }
      s.mobs.sort((a,b)=>b.d-a.d);
      for(const u of s.slots)if(u&&u.wait>0)u.wait=Math.max(0,u.wait-dt);
      for(const t of this.towers) {
        if(!s.mobs.length)break;
        if(s.slots[t.left].wait===0&&s.slots[t.right].wait===0)this.attack(t);
      }
      s.mobs=s.mobs.filter(m=>{
        if(m.hp<=0)return false;
        if(m.d<s.path.length-1)return true;
        const harm=m.k==='将'?3:1;
        s.life=Math.max(0,s.life-harm);
        this.emit('leak',{m,harm});return false;
      });
      if(s.life<=0) {s.phase='ended';this.emit('lost',{});}
    }
  }
  const api={COLS,ROWS,FIELD,BENCH,SIZE,STEP,VERSION,LIFE,TOOL,cell,row,col,near,point,dist2,adjacent,pathAt,
    basics,soldiers,heroes,names,glyphs,partners,foes,bosses,kind,compatibleSlots,token,mergeable,formation,
    clone,route,newMap,fresh,validate,levelCost,Game};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.Changban=api;
})(globalThis);
