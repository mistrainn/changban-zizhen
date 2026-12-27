/* 长坂字阵 | 纯规则模块，无 DOM 依赖。位置为行优先的一维格号，出战区在前。 */
(function (root) {
  'use strict';
  const COLS=10, ROWS=9, FIELD=COLS*ROWS, BENCH=5, SIZE=FIELD+BENCH;
  const STEP=1/60, VERSION=3, LIFE=5, TOOL='铲', MAX_UPGRADE=10;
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

  // 四类特色鲜明的单格基础兵牌
  const soldiers={
    '刀':{title:'刀兵',style:'whirl',tag:'旋风群攻',atk:15,cd:.82,range:1.35,color:'#a53423',
      desc:'近战旋风，横扫目标周围 1.1 格内所有敌军。适合卡在弯道内侧。'},
    '枪':{title:'枪兵',style:'pierce',tag:'真伤破甲',atk:14,cd:1.0,range:2.0,color:'#225e83',
      desc:'无视护甲穿透一列最多 4 名敌军，对重甲与盾兵额外增伤 30%。'},
    '弓':{title:'弓兵',style:'execute',tag:'远射斩杀',atk:9,cd:.68,range:3.2,color:'#14654d',
      desc:'超远射程狙杀最接近阿斗的敌军，对生命低于 35% 的目标造成双倍伤害。'},
    '骑':{title:'骑兵',style:'charge',tag:'减速击退',atk:14,cd:1.08,range:2.15,color:'#76518c',
      desc:'冲击前后 3 名敌军，令其减速 45%（1.6 秒）并击退 0.2 格。'}
  };

  // 精简为 8 位家喻户晓的名将，全部拥有周期性主动技能与鲜明定位
  const heroes={
    '赵云':{style:'spear',tag:'龙胆',atk:22,cd:.58,range:2.55,color:'#1f6e99',
      skillCd:6.0,skillName:'七进七出',skillStyle:'dash',
      desc:'疾速双目标长枪。每 6 秒发动「七进七出」，沿路 5 段破甲突刺（3.2 倍伤）。'},
    '张飞':{style:'roar',tag:'断喝',atk:30,cd:1.05,range:1.92,color:'#a63122',
      skillCd:7.5,skillName:'当阳怒吼',skillStyle:'roar',
      desc:'近身重扫一片敌军。每 7.5 秒「当阳怒吼」震晕射程内敌军并破甲 3 秒。'},
    '岳飞':{style:'hunt',tag:'精忠',atk:26,cd:.65,range:2.45,color:'#157467',
      skillCd:8.0,skillName:'直捣黄龙',skillStyle:'pillar',
      desc:'优先狙击敌将（+75%）。每 8 秒降下「直捣黄龙」天柱（4.8 倍），低血直接斩杀。'},
    '关羽':{style:'sweep',tag:'武圣',atk:38,cd:1.02,range:1.98,color:'#14614a',
      skillCd:7.0,skillName:'青龙偃月',skillStyle:'crescent',
      desc:'重型横扫清场。每 7 秒挥出「青龙偃月」（3.6 倍），技能每击杀 1 人额外得 1 馒头。'},
    '项羽':{style:'smash',tag:'霸王',atk:45,cd:1.08,range:1.95,color:'#943422',
      skillCd:8.5,skillName:'破釜沉舟',skillStyle:'quake',
      desc:'沉重溅射砸击。每 8.5 秒「破釜沉舟」重震全射程（3 倍）并大幅击退 1.6 格。'},
    '韩信':{style:'net',tag:'兵仙',atk:20,cd:.82,range:2.65,color:'#1b6b69',
      skillCd:8.0,skillName:'十面埋伏',skillStyle:'ambush',
      desc:'双目标远射减速。每 8 秒布下「十面埋伏」持续 3.5 秒，强减速并增伤 25%。'},
    '李广':{style:'arrow',tag:'飞将',atk:20,cd:.62,range:3.6,color:'#82561f',
      skillCd:6.5,skillName:'百步穿杨',skillStyle:'volley',
      desc:'全阵最远狙击（25% 暴击）。每 6.5 秒齐射 6 支穿透金箭追击最靠前敌军。'},
    '李牧':{style:'crossbow',tag:'雁门',atk:28,cd:.82,range:2.25,color:'#1f6948',
      skillCd:7.5,skillName:'坚壁清野',skillStyle:'rain',
      desc:'破甲连弩贯穿 3 人。每 7.5 秒对敌群落下 3 波箭雨，破甲 3 秒并减速 35%。'}
  };

  const basics=Object.keys(soldiers), names=Object.keys(heroes);
  const glyphs=[...new Set(names.join(''))];
  const partners=Object.fromEntries(glyphs.map(k=>[k,names.filter(name=>name.includes(k))]));
  const openings=[
    ['赵','云'],['张','飞'],['岳','飞'],['关','羽'],
    ['项','羽'],['韩','信'],['李','广'],['李','牧']
  ];

  const foes={
    '卒':{name:'步卒',health:1,speed:1,drop:2,color:'#9b3a28'},
    '疾':{name:'疾兵',health:.70,speed:1.58,drop:2,color:'#bf5a18'},
    '盾':{name:'盾兵',health:1.65,speed:.80,drop:3,color:'#564c46'},
    '将':{name:'敌将',health:7.6,speed:.78,drop:20,color:'#89202a'}
  };

  const bosses=[
    {name:'吕布',tag:'无双',skill:'lubu',cd:7.0,
      desc:'半血暴怒加速 40%。每 7 秒蓄力后免控冲锋 2.2 格。'},
    {name:'董卓',tag:'暴政',skill:'dongzhuo',cd:8.0,
      desc:'重甲减伤 45%（可破甲）。每 8 秒凝出 18% 生命护盾。'},
    {name:'曹操',tag:'号令',skill:'caocao',cd:6.5,
      desc:'每 6.5 秒号角召唤 3 疾兵与 1 盾兵，并令周围敌军加速 45%。'},
    {name:'司马懿',tag:'冢虎',skill:'sima',cd:7.5,
      desc:'每 7.5 秒封冻最多 2 个出战格 3.5 秒，使其无法攻击与蓄力。'},
    {name:'白起',tag:'杀神',skill:'baiqi',cd:7.0,
      desc:'周围敌军减伤 35%。每 7 秒献祭最多 3 名小兵回血并永久加速。'}
  ];

  const kind=k=>k===TOOL?'tool':has(soldiers,k)?'soldier':has(partners,k)?'glyph':'';
  const value=lv=>Math.min(1e100,2.08**(lv-1));
  const levelCost=n=>10+n*2+Math.floor(n/5)*3;
  const token=(k,id,paid=10,lv=1)=>({k,id,paid,lv,wait:0,strikes:0,skillWait:0});
  const mergeable=(a,b)=>!!a&&!!b&&a.k===b.k&&a.k!==TOOL&&a.lv===b.lv;
  const border=i=>col(i)===0||col(i)===COLS-1||row(i)===0||row(i)===ROWS-1;

  function pathAt(path,d) {
    const p=Math.max(0,Math.min(d,path.length-1)),i=Math.min(path.length-2,Math.floor(p));
    const a=point(path[i]),b=point(path[i+1]),r=p-i;
    return {x:a.x+(b.x-a.x)*r,y:a.y+(b.y-a.y)*r};
  }

  // 统计非道路地块中 2×2 与 2×3/3×2 连通矩形区块数量，确保能拼出武将
  function countBlocks(road) {
    let b22=0, b23=0;
    for(let y=0;y<=ROWS-2;y++) {
      for(let x=0;x<=COLS-2;x++) {
        if(!road.has(cell(x,y))&&!road.has(cell(x+1,y))&&!road.has(cell(x,y+1))&&!road.has(cell(x+1,y+1))) {
          b22++;
        }
      }
    }
    for(let y=0;y<=ROWS-2;y++) {
      for(let x=0;x<=COLS-3;x++) {
        let ok=true;
        for(let dy=0;dy<2&&ok;dy++)for(let dx=0;dx<3&&ok;dx++)if(road.has(cell(x+dx,y+dy)))ok=false;
        if(ok)b23++;
      }
    }
    for(let y=0;y<=ROWS-3;y++) {
      for(let x=0;x<=COLS-2;x++) {
        let ok=true;
        for(let dy=0;dy<3&&ok;dy++)for(let dx=0;dx<2&&ok;dx++)if(road.has(cell(x+dx,y+dy)))ok=false;
        if(ok)b23++;
      }
    }
    return {b22,b23};
  }

  function mapStats(path) {
    const road=new Set(path);
    const land=Array.from({length:FIELD},(_,i)=>i).filter(i=>!road.has(i));
    const edge=land.filter(i=>near[i].some(j=>road.has(j)));
    const centers=path.map(point);
    const gold=land.filter(i=>{
      const p=point(i);
      return centers.filter(c=>dist2(p,c)<=1.85*1.85).length>=4;
    });
    const {b22,b23}=countBlocks(road);
    return {road,land,edge,gold,b22,b23};
  }

  function validConstraints(path) {
    if(path.length<30||path.length>40)return false;
    const xs=path.map(col),ys=path.map(row);
    if(Math.max(...xs)-Math.min(...xs)<7||Math.max(...ys)-Math.min(...ys)<6)return false;
    let turns=0;
    for(let i=1;i<path.length-1;i++)if(path[i+1]-path[i]!==path[i]-path[i-1])turns++;
    if(turns<6)return false;
    const st=mapStats(path);
    if(st.edge.length<26||st.edge.length>46)return false;
    if(st.gold.length<8)return false;
    if(st.b22<3||st.b23<1)return false;
    return true;
  }

  // 经验证满足 34 格长度、6+ 弯道、黄金格>=8、2x2>=3 与 2x3>=1 的确定性兜底路线
  const FALLBACK_PATH=[
    10,11,12,13,14,15,16,17,18,
    28,38,37,36,35,34,33,32,31,
    41,51,52,53,54,55,56,57,58,
    68,78,77,76,75,74,84
  ];

  // 四边任选入口，生成更长更复杂的无岔路随机路线，并通过隐性规则约束防卡死
  function route(random) {
    for(let tryNo=0;tryNo<80;tryNo++) {
      const side=Math.floor(random()*4),horiz=side<2;
      const start=horiz?cell(side===0?0:COLS-1,1+Math.floor(random()*(ROWS-2))):
        cell(1+Math.floor(random()*(COLS-2)),side===2?0:ROWS-1);
      const head=near[start].find(i=>!border(i));
      const path=[start,head],seen=new Set(path),target=30+Math.floor(random()*11);
      let steps=2200;
      function walk(turns) {
        if (--steps<=0 || path.length>40) return false;
        const cur=path.at(-1),prev=path.at(-2),dir=cur-prev;
        const choices=shuffle(near[cur].slice(),random);
        if (random()<.38) choices.sort((a,b)=>Number(b-cur===dir)-Number(a-cur===dir));
        for(const n of choices) {
          if (seen.has(n) || near[n].some(i=>i!==cur&&seen.has(i))) continue;
          const turns2=turns+Number(n-cur!==dir);
          if (border(n)) {
            if(path.length+1<Math.max(30,target-3) || turns2<6 || Math.abs(col(n)-col(start))+Math.abs(row(n)-row(start))<5) continue;
            path.push(n);
            if(validConstraints(path)) return true;
            path.pop();
            continue;
          }
          path.push(n);seen.add(n);
          if (walk(turns2)) return true;
          seen.delete(n);path.pop();
        }
        return false;
      }
      if (walk(0)) return path;
    }
    let fallback=FALLBACK_PATH.slice();
    if(random()<.5)fallback=fallback.map(i=>cell(COLS-1-col(i),row(i)));
    if(random()<.5)fallback=fallback.map(i=>cell(col(i),ROWS-1-row(i)));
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
    // 初始只给一对横向相邻的黄金空地 + 4~5 个分散边缘格，确保拼将与布兵的取舍空间
    let pairs=land.filter(i=>adjacent(i,i+1)&&!road.has(i+1)).map(i=>{
      const center={x:col(i)+1,y:row(i)+.5};
      const reaches=centers.map(q=>dist2(q,center)).filter(d=>d<=2.45**2).length;
      return {i,reaches};
    });
    const rich=pairs.filter(p=>p.reaches>=4);
    if (!rich.length) pairs.sort((a,b)=>b.reaches-a.reaches);
    const left=rich.length?pick(rich,random).i:pairs[0].i;
    const starts=[left,left+1];
    const allowed=i=>!starts.includes(i)&&!starts.some(p=>adjacent(i,p)||adjacent(p,i));
    const want=6+Math.floor(random()*2);
    const first=shuffle(edge.filter(i=>near[i].some(q=>road.has(q)&&path.indexOf(q)<path.length*.55)),random);
    const queue=[...first.slice(0,6),...shuffle(edge.slice(),random),...shuffle(land.slice(),random)];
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
    for(let n=0;n<6;n++) random();
    const {path,open,starts}=newMap(random);
    const slots=Array(SIZE).fill(null);
    let id=0;
    const give=(i,k)=>{slots[i]=token(k,++id);};
    const [firstA,firstB]=pick(openings,random);
    const swapOrder=random()<.5;
    const boardGlyph=swapOrder?firstB:firstA;
    const benchGlyph=swapOrder?firstA:firstB;
    give(starts[swapOrder?1:0],boardGlyph);
    give(starts[2],pick(['刀','枪','骑'],random));
    give(starts[3],'弓');
    give(FIELD,pick(['刀','枪','弓','骑'],random));
    give(FIELD+1,benchGlyph);
    return {
      ver:VERSION,seed,drawRng:bag.map,enemyRng:(seed^0x135a981d)>>>0,phase:'setup',
      path,open,slots,id,food:36,draws:0,dry:Math.floor(random()*3),dug:0,merges:0,
      time:0,life:LIFE,kills:0,defeated:0,mobs:[],zones:[],frozen:Array(FIELD).fill(0),
      upgrades:{soldier:0,hero:0},shovelsBought:0,
      spawnIn:0,freeIn:4.5,nextId:0,
      bossAt:46+Math.floor(random()*10),bossId:Math.floor(random()*bosses.length)
    };
  }

  function makeTower(i,j,slots,path,upgrades={soldier:0,hero:0}) {
    const a=slots[i],b=slots[j],hero=i!==j,k=hero?a.k+b.k:a.k;
    const def=hero?heroes[k]:soldiers[k];
    const p=point(i);if(hero)p.x+=.5;
    const power=hero?(value(a.lv)+value(b.lv))*.5:value(a.lv);
    const avg=hero?(a.lv+b.lv)*.5:a.lv;
    const upLv=hero?(upgrades.hero||0):(upgrades.soldier||0);
    const dmgMult=hero?(1+.20*upLv):(1+.18*upLv);
    const spdMult=hero?1:(1+.06*upLv);
    const skillRate=hero?(1+.08*upLv):1;
    const range=def.range;
    const coverage=path.filter(n=>dist2(point(n),p)<=range*range);
    return {
      left:i,right:j,hero,k,def,...p,range,
      damage:def.atk*power*dmgMult,
      cd:def.cd/((1+.035*(avg-1))*spdMult),
      skillCd:hero?def.skillCd/skillRate:0,
      skillRate,
      coverage
    };
  }

  function formation(slots,path,upgrades={soldier:0,hero:0}) {
    const towers=[], byCell=Array(FIELD).fill(null);
    for(let i=0;i<FIELD;i++) {
      const a=slots[i];
      if (!a || byCell[i]) continue;
      let t=null;
      if (has(soldiers,a.k)) t=makeTower(i,i,slots,path,upgrades);
      else if(adjacent(i,i+1) && slots[i+1] && !byCell[i+1] && has(heroes,a.k+slots[i+1].k)) {
        t=makeTower(i,i+1,slots,path,upgrades);
      }
      if (t) {towers.push(t);byCell[t.left]=byCell[t.right]=t;}
    }
    return {towers,byCell};
  }

  function compatibleSlots(k) {
    return (partners[k]||[]).map(name=>({name,other:name.replace(k,''),offset:name[0]===k?1:-1}));
  }

  function validate(s) {
    if (!s || s.ver!==VERSION || !['setup','fight','ended'].includes(s.phase)) return false;
    if (!['seed','drawRng','enemyRng','id','food','draws','dry','dug','merges','life','kills','defeated','nextId','bossId','shovelsBought'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0)) return false;
    if (!s.upgrades||!Number.isInteger(s.upgrades.soldier)||!Number.isInteger(s.upgrades.hero)) return false;
    if (s.upgrades.soldier<0||s.upgrades.soldier>MAX_UPGRADE||s.upgrades.hero<0||s.upgrades.hero>MAX_UPGRADE) return false;
    if (s.life>LIFE || (s.life===0)!==(s.phase==='ended') || s.bossId>=bosses.length) return false;
    if (!['time','spawnIn','freeIn','bossAt'].every(k=>Number.isFinite(s[k])&&s[k]>=0)) return false;
    if (!Array.isArray(s.path)||s.path.length<20||s.path.length>FIELD||new Set(s.path).size!==s.path.length) return false;
    if (!s.path.every((p,i)=>Number.isInteger(p)&&p>=0&&p<FIELD&&(i===0||near[p].includes(s.path[i-1])))) return false;
    if (!Array.isArray(s.open)||s.open.length!==FIELD||!s.open.every(v=>typeof v==='boolean')||s.path.some(i=>s.open[i]))return false;
    if (!Array.isArray(s.frozen)||s.frozen.length!==FIELD||!s.frozen.every(v=>Number.isFinite(v)&&v>=0))return false;
    if (!Array.isArray(s.zones)||s.zones.length>32||!s.zones.every(z=>z&&Number.isFinite(z.x)&&Number.isFinite(z.y)&&Number.isFinite(z.r)&&Number.isFinite(z.ttl)&&Number.isFinite(z.dps)&&Number.isFinite(z.tick)))return false;
    if (!Array.isArray(s.slots)||s.slots.length!==SIZE) return false;
    const seen=new Set();
    for(let i=0;i<s.slots.length;i++) {
      const u=s.slots[i];
      if (u===null)continue;
      if (!u||typeof u.k!=='string'||!kind(u.k)||!Number.isSafeInteger(u.id)||seen.has(u.id)||u.id>s.id) return false;
      if (i<FIELD&&(!s.open[i]||u.k===TOOL))return false;
      if (!Number.isInteger(u.lv)||u.lv<1||u.lv>128||!Number.isFinite(u.wait)||!Number.isSafeInteger(u.paid)||u.paid<0||!Number.isSafeInteger(u.strikes))return false;
      if (u.skillWait!==undefined&&!Number.isFinite(u.skillWait))return false;
      seen.add(u.id);
    }
    if(!Array.isArray(s.mobs)||s.mobs.length>512) return false;
    return s.mobs.every(m=>m && typeof m.k==='string'&&has(foes,m.k)&&['id','hp','max','d','speed','slow','stun','shield','armorBreak','bossCd','rage','dashPrep'].every(k=>Number.isFinite(m[k])) &&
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
      Object.assign(this,formation(this.s.slots,this.s.path,this.s.upgrades));
      this.locked=FIELD-this.road.size-this.s.open.filter(Boolean).length;
    }
    get cost(){return levelCost(this.s.draws);}
    upgradeCost(type){
      const lv=this.s.upgrades[type]||0;
      return type==='soldier'?18+lv*14:26+lv*20;
    }
    shovelCost(){return 24+this.s.shovelsBought*12;}
    upgrade(type) {
      const s=this.s;
      if(!this.active)return '本局已结束';
      if(type!=='soldier'&&type!=='hero')return '无效强化项';
      const lv=s.upgrades[type]||0;
      if(lv>=MAX_UPGRADE)return '已达最高等级';
      const price=this.upgradeCost(type);
      if(s.food<price)return '馒头不足';
      s.food-=price;s.upgrades[type]=lv+1;
      this.rebuild();
      this.emit('upgrade',{type,lv:lv+1,price});
      return '';
    }
    buyShovel() {
      const s=this.s,i=this.benchSpace;
      if(!this.active)return '本局已结束';
      const tools=s.slots.slice(FIELD).filter(u=>u?.k===TOOL).length;
      if(this.locked<=tools)return '剩余可开地块已足，无需购铲';
      if(i<0)return '兵营已满，请先腾出空位';
      const price=this.shovelCost();
      if(s.food<price)return '馒头不足';
      s.food-=price;s.shovelsBought++;
      s.slots[i]=token(TOOL,++s.id,price);
      this.emit('buyShovel',{i,price});
      return '';
    }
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
      if(this.locked>tools && (s.dry>=10 || random()<.12)) {
        s.dry=0;
        return TOOL;
      }
      s.dry++;
      // 降低将字爆率至 28%，拉慢节奏突出兵将取舍
      if(random()<.72) return pick(basics,random);
      const waiting=s.slots.flatMap((u,i)=>u&&partners[u.k]&&!this.byCell[i]?compatibleSlots(u.k).map(t=>t.other):[]);
      return waiting.length && random()<.18?pick(waiting,random):pick(glyphs,random);
    }
    recruit() {
      const s=this.s,i=this.benchSpace;
      if(!this.active)return '本局已结束';
      if(i<0)return '兵营已满，请上阵、合并或拖至遣返区';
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
        slots[b]={...to,lv:to.lv+1,paid:from.paid+to.paid,wait:Math.max(from.wait,to.wait),
          strikes:Math.max(from.strikes,to.strikes),skillWait:Math.min(from.skillWait||0,to.skillWait||0)};
      } else {
        slots[a]=to;slots[b]=from;
      }
      const after=formation(slots,s.path,s.upgrades);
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
        // 新成将初始化技能充能时间
        for(const t of r.formed) {
          const cd=t.skillCd*.55;
          s.slots[t.left].skillWait=Math.max(s.slots[t.left].skillWait||0,cd);
          s.slots[t.right].skillWait=Math.max(s.slots[t.right].skillWait||0,cd);
        }
      }
      this.rebuild();
      this.emit(r.type,r);
      return r;
    }
    refund(i) {return this.s.slots[i]?Math.max(2,Math.floor(this.s.slots[i].paid*.45)):0;}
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
    spawn(boss=false,forced=null,atDist=0) {
      const s=this.s,t=s.time;
      const roll=this.traffic();
      const k=forced||(boss?'将':t>24&&roll<.22?'盾':t>10&&roll<.48?'疾':'卒');
      const def=foes[k], index=boss?s.bossId:-1;
      const base=(28+.21*t)*Math.exp(Math.min(200,t*.00285));
      const hp=Math.round(base*def.health);
      const speed=(.86+.44*(1-Math.exp(-t/260)))*def.speed*(s.path.length/34)**.5;
      const d=Math.max(0,Math.min(s.path.length-1.5,atDist));
      const mob={k,id:++s.nextId,boss:index,d,hp,max:hp,speed,slow:0,stun:0,aura:'',
        shield:0,armorBreak:0,bossCd:boss?bosses[index].cd*.7:0,rage:0,dashPrep:0,haste:0,...pathAt(s.path,d)};
      s.mobs.push(mob);
      if (boss) {
        s.bossAt=t+48+Math.floor(this.traffic()*16);
        s.bossId=(index+1+Math.floor(this.traffic()*(bosses.length-1)))%bosses.length;
        this.emit('boss',{mob});
      }
      if(!forced) {
        const cadence=.56+1.24*Math.exp(-t/230);
        s.spawnIn=cadence*(.80+.40*this.traffic())*(boss?1.45:1);
      }
      return mob;
    }
    damageMob(m,raw,t,pierce=false,bonus=1) {
      const s=this.s,isBoss=m.k==='将';
      let power=raw*bonus;
      const armored=m.k==='盾'||bosses[m.boss]?.skill==='dongzhuo';
      if(armored) {
        if(pierce) {
          power*=1.3;
        } else if(m.armorBreak<=0) {
          power*=(bosses[m.boss]?.skill==='dongzhuo'?.55:.75);
        }
      }
      if(m.aura==='ward') power*=.65;
      if(s.zones.some(z=>dist2(z,m)<=z.r*z.r)) power*=1.25;
      if(m.shield>0) {
        const absorb=Math.min(m.shield,power);
        m.shield-=absorb;
        power-=absorb;
      }
      m.hp-=power;
      if(t) this.emit('hit',{t,m,damage:power,special:bonus>1.4});
      if(m.hp<=0) {
        s.kills++;
        const gain=foes[m.k].drop;
        s.food+=gain;
        const recover=isBoss&&s.life<LIFE;
        if (isBoss) {s.defeated++;if(recover)s.life++;}
        this.emit('kill',{m,gain,recover});
        return true;
      }
      return false;
    }
    castSkill(t,inRange) {
      const s=this.s,d=t.def,a=s.slots[t.left],b=s.slots[t.right];
      a.skillWait=b.skillWait=t.skillCd;
      const first=d.style==='hunt'?(inRange.find(m=>m.k==='将')||inRange[0]):inRange[0];
      let targets=[first], killed=0, extra={};
      switch(d.skillStyle) {
        case 'dash': {
          // 赵云：七进七出 — 沿道路 5 段破甲突刺
          targets=s.mobs.filter(m=>m.hp>0&&dist2(t,m)<=t.range**2).slice(0,5);
          extra={points:targets.map(m=>({x:m.x,y:m.y}))};
          for(const m of targets) if(this.damageMob(m,t.damage,t,true,3.2)) killed++;
          break;
        }
        case 'roar': {
          // 张飞：当阳怒吼 — 大范围震晕 + 破甲
          targets=s.mobs.filter(m=>m.hp>0&&dist2(t,m)<=(t.range+.35)**2);
          for(const m of targets) {
            if(m.rage<=0) m.stun=Math.max(m.stun,m.k==='将'?.7:1.8);
            m.armorBreak=Math.max(m.armorBreak,3.0);
            if(this.damageMob(m,t.damage,t,false,2.2)) killed++;
          }
          break;
        }
        case 'pillar': {
          // 岳飞：直捣黄龙 — 天柱轰击最强敌军，低血斩杀
          const strong=s.mobs.filter(m=>m.hp>0&&dist2(t,m)<=(t.range+.6)**2)
            .sort((x,y)=>(y.k==='将'?1e9:y.hp)-(x.k==='将'?1e9:x.hp))[0]||first;
          targets=[strong];
          const isBoss=strong.k==='将';
          const ratio=strong.hp/strong.max;
          const execute=ratio<(isBoss?.25:.40);
          const bonus=isBoss?4.8*1.35:4.8;
          const raw=execute?strong.hp+strong.shield+10:t.damage;
          extra={execute,target:{x:strong.x,y:strong.y}};
          if(this.damageMob(strong,raw,t,true,execute?1:bonus)) killed++;
          break;
        }
        case 'crescent': {
          // 关羽：青龙偃月 — 大弧斩，每击杀额外 +1 馒头
          targets=s.mobs.filter(m=>m.hp>0&&dist2(t,m)<=(t.range+.45)**2);
          for(const m of targets) {
            if(this.damageMob(m,t.damage,t,false,3.6)) {
              killed++;s.food++;
            }
          }
          extra={bonusFood:killed};
          break;
        }
        case 'quake': {
          // 项羽：破釜沉舟 — 震地击退 1.6 格
          targets=s.mobs.filter(m=>m.hp>0&&dist2(t,m)<=(t.range+.3)**2);
          for(const m of targets) {
            if(m.rage<=0) {
              m.d=Math.max(0,m.d-(m.k==='将'?.55:1.6));
              Object.assign(m,pathAt(s.path,m.d));
            }
            if(this.damageMob(m,t.damage,t,false,3.0)) killed++;
          }
          break;
        }
        case 'ambush': {
          // 韩信：十面埋伏 — 生成 3.5 秒持续阵法（强减速+持续伤害+增伤25%）
          const z={x:first.x,y:first.y,r:1.75,ttl:3.5,dps:t.damage*.85,tick:0};
          if(s.zones.length>=12) s.zones.shift();
          s.zones.push(z);
          extra={zone:{x:z.x,y:z.y,r:z.r}};
          for(const m of s.mobs.filter(m=>m.hp>0&&dist2(m,z)<=z.r*z.r)) {
            m.slow=Math.max(m.slow,1.5);
            if(this.damageMob(m,t.damage,t,false,1.2)) killed++;
          }
          break;
        }
        case 'volley': {
          // 李广：百步穿杨 — 全图追击最靠前敌军齐射 6 支穿透金箭
          const all=s.mobs.filter(m=>m.hp>0).sort((x,y)=>y.d-x.d);
          targets=[];
          for(let n=0;n<6&&all.length;n++) {
            const m=all[n%Math.min(all.length,6)];
            targets.push(m);
            if(m.hp>0 && this.damageMob(m,t.damage,t,true,1.5)) killed++;
          }
          break;
        }
        case 'rain': {
          // 李牧：坚壁清野 — 最密集敌群 3 波箭雨 + 破甲 + 减速
          const alive=s.mobs.filter(m=>m.hp>0&&dist2(t,m)<=(t.range+.5)**2);
          let best=first,bestCnt=0;
          for(const c of alive) {
            const cnt=alive.filter(o=>dist2(o,c)<=1.8*1.8).length;
            if(cnt>bestCnt){bestCnt=cnt;best=c;}
          }
          targets=s.mobs.filter(m=>m.hp>0&&dist2(m,best)<=1.8*1.8);
          extra={center:{x:best.x,y:best.y},r:1.8};
          for(const m of targets) {
            m.armorBreak=Math.max(m.armorBreak,3.0);
            m.slow=Math.max(m.slow,2.0);
            if(this.damageMob(m,t.damage,t,true,2.7)) killed++;
          }
          break;
        }
      }
      this.emit('skill',{t,targets,killed,skillName:d.skillName,skillStyle:d.skillStyle,...extra});
    }
    attack(t) {
      const s=this.s,d=t.def, a=s.slots[t.left],b=s.slots[t.right];
      const inRange=s.mobs.filter(m=>m.hp>0&&dist2(t,m)<=t.range**2);
      if(!inRange.length)return;
      const first=d.style==='hunt'?inRange.find(m=>m.k==='将')||inRange[0]:inRange[0];
      a.wait=b.wait=t.cd;
      a.strikes++;if(a!==b)b.strikes++;
      const around=r=>s.mobs.filter(m=>m.hp>0&&dist2(m,first)<=r*r);
      const line=(n,r)=>[first,...s.mobs.filter(m=>m!==first&&m.hp>0&&Math.abs(m.d-first.d)<r)].slice(0,n);
      let targets=[first], mult=1, pierce=false;
      switch(d.style) {
        case 'whirl': targets=around(1.1);break;
        case 'sweep': targets=around(1.15);break;
        case 'pierce': targets=line(4,2.5);pierce=true;break;
        case 'crossbow': targets=line(3,2.3);pierce=true;break;
        case 'execute':
          if(first.hp/first.max<.35) mult=2.0;
          break;
        case 'arrow':
          if(a.strikes%4===0) mult=1.9;
          break;
        case 'charge': targets=line(3,2.0);break;
        case 'spear': targets=line(2,1.9);pierce=true;break;
        case 'net': targets=inRange.slice(0,2);break;
        case 'roar': targets=around(1.1);break;
        case 'smash': targets=around(.85);break;
        case 'hunt': mult=first.k==='将'?1.75:1;break;
      }
      this.emit('attack',{t,targets,special:mult>1.6});
      for(const m of targets) {
        if(d.style==='charge') {
          m.slow=Math.max(m.slow,1.6);
          if(m.rage<=0) {m.d=Math.max(0,m.d-(m.k==='将'?.06:.2));Object.assign(m,pathAt(s.path,m.d));}
        }
        if(d.style==='net') m.slow=Math.max(m.slow,1.4);
        this.damageMob(m,t.damage,t,pierce,mult);
      }
    }
    triggerBossSkill(boss,dt) {
      const s=this.s,def=bosses[boss.boss],sk=def.skill;
      if(sk==='lubu'&&boss.dashPrep>0) {
        boss.dashPrep=Math.max(0,boss.dashPrep-dt);
        if(boss.dashPrep===0) {
          const from={x:boss.x,y:boss.y};
          boss.d=Math.min(s.path.length-1.2,boss.d+2.2);
          boss.rage=Math.max(boss.rage,2.0);
          boss.stun=0;boss.slow=0;
          Object.assign(boss,pathAt(s.path,boss.d));
          this.emit('bossSkill',{boss,skill:sk,name:'无双冲锋',from,to:{x:boss.x,y:boss.y}});
        }
        return;
      }
      boss.bossCd-=dt;
      if(boss.bossCd>0)return;
      boss.bossCd=def.cd;
      if(sk==='lubu') {
        boss.dashPrep=1.2;
        this.emit('bossSkill',{boss,skill:sk,name:'蓄力冲锋',prep:true});
      } else if(sk==='dongzhuo') {
        const shield=Math.round(boss.max*.18);
        boss.shield=Math.min(boss.max*.5,boss.shield+shield);
        this.emit('bossSkill',{boss,skill:sk,name:'暴政护盾',shield});
      } else if(sk==='caocao') {
        const summoned=[];
        for(const k of ['疾','疾','疾','盾']) {
          const off=(this.traffic()-.5)*.9;
          summoned.push(this.spawn(false,k,boss.d+off));
        }
        for(const m of s.mobs) if(m!==boss&&dist2(boss,m)<3.0**2) m.haste=3.0;
        this.emit('bossSkill',{boss,skill:sk,name:'号令援军',count:summoned.length});
      } else if(sk==='sima') {
        const activeCells=[];
        for(const t of this.towers) {
          activeCells.push(t.left);
          if(t.right!==t.left) activeCells.push(t.right);
        }
        shuffle(activeCells,()=>this.traffic());
        const targets=activeCells.slice(0,2);
        for(const c of targets) s.frozen[c]=Math.max(s.frozen[c],3.5);
        this.emit('bossSkill',{boss,skill:sk,name:'冰封阵位',cells:targets});
      } else if(sk==='baiqi') {
        const victims=s.mobs.filter(m=>m!==boss&&m.k!=='将'&&m.hp>0&&dist2(boss,m)<3.2**2).slice(0,3);
        const lines=[];
        for(const v of victims) {
          lines.push({x:v.x,y:v.y});
          v.hp=0;
          boss.hp=Math.min(boss.max,boss.hp+boss.max*.08);
          boss.speed*=1.12;
        }
        if(victims.length) this.emit('bossSkill',{boss,skill:sk,name:'献祭回血',count:victims.length,lines});
      }
    }
    tick(dt=STEP) {
      const s=this.s;
      if(s.phase!=='fight')return;
      s.time+=dt;
      s.freeIn-=dt;
      if(s.freeIn<=0){s.food++;s.freeIn+=4.5;}
      s.spawnIn-=dt;
      if(s.time>=s.bossAt)this.spawn(true);
      else if(s.spawnIn<=0)this.spawn();

      // 阵位封冻倒计时
      for(let i=0;i<FIELD;i++) if(s.frozen[i]>0) s.frozen[i]=Math.max(0,s.frozen[i]-dt);

      // 持续阵法（韩信·十面埋伏）
      for(const z of s.zones) {
        z.ttl-=dt;z.tick-=dt;
        if(z.tick<=0) {
          z.tick=.5;
          for(const m of s.mobs) {
            if(m.hp>0&&dist2(m,z)<=z.r*z.r) {
              m.slow=Math.max(m.slow,.85);
              this.damageMob(m,z.dps*.5,null,false,1);
            }
          }
        }
      }
      s.zones=s.zones.filter(z=>z.ttl>0);

      const leader=this.boss,trait=bosses[leader?.boss]?.skill;
      if(leader&&leader.hp>0) this.triggerBossSkill(leader,dt);

      for(const m of s.mobs) {
        if(m.hp<=0)continue;
        m.aura=leader&&m!==leader&&dist2(leader,m)<2.6**2&&trait==='baiqi'?'ward':
          (m.haste>0?'haste':'');
        if(m.haste>0) m.haste=Math.max(0,m.haste-dt);
        if(m.rage>0) m.rage=Math.max(0,m.rage-dt);
        if(m.armorBreak>0) m.armorBreak=Math.max(0,m.armorBreak-dt);
        const lowRage=m===leader&&trait==='lubu'&&m.hp<=m.max*.5;
        const sprint=lowRage?1.40:m.aura==='haste'?1.45:1;
        const inAmbush=s.zones.some(z=>dist2(z,m)<=z.r*z.r);
        const slowFactor=inAmbush?(m.k==='将'?.72:.45):m.slow>0?(m.k==='将'?.82:.55):1;
        if(m.stun<=0&&!(m.dashPrep>0)) m.d+=dt*m.speed*sprint*slowFactor;
        m.slow=Math.max(0,m.slow-dt);m.stun=Math.max(0,m.stun-dt);
        Object.assign(m,pathAt(s.path,m.d));
      }
      s.mobs.sort((a,b)=>b.d-a.d);

      for(let i=0;i<FIELD;i++) {
        const u=s.slots[i];
        if(!u||s.frozen[i]>0)continue;
        if(u.wait>0) u.wait=Math.max(0,u.wait-dt);
        if(u.skillWait>0) u.skillWait=Math.max(0,u.skillWait-dt);
      }

      for(const t of this.towers) {
        if(!s.mobs.length)break;
        if(s.frozen[t.left]>0||s.frozen[t.right]>0)continue;
        const a=s.slots[t.left],b=s.slots[t.right];
        if(t.hero&&a.skillWait<=0&&b.skillWait<=0) {
          const inRange=s.mobs.filter(m=>m.hp>0&&dist2(t,m)<=t.range**2);
          if(inRange.length||t.def.skillStyle==='volley'&&s.mobs.some(m=>m.hp>0)) {
            this.castSkill(t,inRange);
          }
        }
        if(a.wait===0&&b.wait===0) this.attack(t);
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

  const api={COLS,ROWS,FIELD,BENCH,SIZE,STEP,VERSION,LIFE,TOOL,MAX_UPGRADE,cell,row,col,near,point,dist2,adjacent,pathAt,
    basics,soldiers,heroes,names,glyphs,partners,foes,bosses,kind,compatibleSlots,token,mergeable,formation,
    clone,route,countBlocks,mapStats,validConstraints,newMap,fresh,validate,levelCost,Game};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.Changban=api;
})(globalThis);