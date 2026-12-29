/* GENERATED from src/*.js. Run npm run sync:cocos-rules. */

/* --- field.js --- */
/* 字镇山河 | 纯规则模块，无 DOM 依赖。位置为行优先的一维格号，出战区在前。 */
(function (root) {
  'use strict';
  const COLS=10, ROWS=9, FIELD=COLS*ROWS, PACK=5, STASH=FIELD+PACK, BENCH=PACK+1, SIZE=FIELD+BENCH;
  const STEP=1/60, VERSION=5, LIFE=5, TOOL='铲', SHADOW='影', MAX_STAR=7;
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


  // 黄金格必须正贴一路，且周围八格中至少四格能接敌。
  function mapStats(path) {
    const road=new Set(path);
    const land=near.map((_,i)=>i).filter(i=>!road.has(i));
    const edge=land.filter(i=>near[i].some(j=>road.has(j)));
    const gold=edge.filter(i=>path.filter(j=>Math.abs(col(i)-col(j))<=1&&Math.abs(row(i)-row(j))<=1).length>=4);
    let turns=0;
    for(let i=1;i<path.length-1;i++)if(path[i+1]-path[i]!==path[i]-path[i-1])turns++;
    return {road,land,edge,gold,turns,...countBlocks(road)};
  }
  function connected(path) {
    if(!Array.isArray(path)||path.length<2||path.length>FIELD)return false;
    const road=new Set(path);
    return path.length===road.size&&path.every((i,k)=>Number.isInteger(i)&&i>=0&&i<FIELD&&
      (!k||near[i].includes(path[k-1]))&&near[i].filter(j=>road.has(j)).length===(k===0||k===path.length-1?1:2));
  }
  // 共用首字与末字各有一条延伸方向，且刚成将时就能覆盖至少三格道路。
  function openingPairs(path,{road,land}) {
    const result=[];
    for(const i of land){
      const next=forward(i).filter(n=>!road.has(n));
      if(next.length<2)continue;
      for(const j of next){
        if(!near[j].some(n=>n<j&&n!==i&&!road.has(n)))continue;
        const a=point(i),b=point(j),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
        if(path.filter(k=>dist2(mid,point(k))<=1.9**2).length>=3)result.push([i,j]);
      }
    }
    return result;
  }
  function validConstraints(path) {
    if(path.length<35||path.length>43||!connected(path)||!border(path[0])||!border(path.at(-1)))return false;
    const stats=mapStats(path),{edge,gold,turns,b22,b23}=stats;
    return turns>=10&&edge.length>=32&&edge.length<=49&&gold.length>=12&&gold.length<=24&&
      b22>=3&&b23>=1&&openingPairs(path,stats).length>0;
  }
  // 有界搜索，允许贴边绕行，禁止自交、捷径和死循环。保底路线也遵守同一套约束。
  const fallback=[50,51,61,71,72,82,83,84,85,75,65,66,56,57,58,48,38,39,29,19,18,17,7,6,5,15,14,24,34,44,43,42,32,22,21,20,10,0,1,2];
  function route(random) {
    for(let attempt=0;attempt<16;attempt++){
      const vertical=random()<.5,side=random()<.5;
      const start=vertical?cell(1+Math.floor(random()*(COLS-2)),side?0:ROWS-1):
        cell(side?0:COLS-1,1+Math.floor(random()*(ROWS-2)));
      const head=near[start].find(i=>!border(i));
      const path=[start,head],seen=new Set(path);
      const target=35+Math.floor(random()*8);
      let steps=550;
      function walk(turns) {
        if(--steps<0)return false;
        const i=path.at(-1),prev=path.at(-2);
        if(path.length>=target&&turns>=10&&border(i)&&
          Math.abs(row(start)-row(i))+Math.abs(col(start)-col(i))>=5&&validConstraints(path))return true;
        if(path.length>=43)return false;
        const choices=shuffle([...near[i]],random);
        if(path.length>=target-2)choices.sort((a,b)=>Number(border(b))-Number(border(a)));
        for(const j of choices) {
          if(steps<=0)break;
          if(seen.has(j)||near[j].some(k=>k!==i&&seen.has(k)))continue;
          seen.add(j);path.push(j);
          if(walk(turns+Number(j-i!==i-prev)))return true;
          seen.delete(j);path.pop();
        }
        return false;
      }
      if(walk(0))return path;
    }
    const flipX=random()<.5,flipY=random()<.5;
    const path=fallback.map(i=>cell(flipX?COLS-1-col(i):col(i),flipY?ROWS-1-row(i):row(i)));
    return random()<.5?path.reverse():path;
  }
  const forward=i=>near[i].filter(j=>j>i);
  function newMap(random) {
    const path=route(random),stats=mapStats(path),{edge,road}=stats,open=Array(FIELD).fill(false);
    const starts=pick(openingPairs(path,stats),random).slice();
    const available=i=>!starts.includes(i)&&!near[i].some(j=>starts.includes(j));
    const first=shuffle(edge.filter(i=>near[i].some(j=>road.has(j)&&path.indexOf(j)<path.length*.58)),random);
    const want=random()<.5?6:7;
    for(const i of [...first.slice(0,5),...shuffle(edge.slice(),random)]){
      if(starts.length===want)break;
      if(available(i))starts.push(i);
    }
    starts.forEach(i=>open[i]=true);
    return {path,open,starts};
  }

  const field={STASH,SHADOW,COLS,ROWS,FIELD,PACK,BENCH,SIZE,STEP,VERSION,LIFE,TOOL,MAX_STAR,row,col,cell,point,near,forward,
    dist2,adjacent,has,pick,clone,shuffle,stepRandom,pathAt,connected,mapStats,validConstraints,route,newMap};
  root.Changban=field;
})(globalThis);


/* --- units.js --- */
/* 所有距离以格计，时间以秒计。冷却、控制抗性、技能和索敌规则分别定义。 */
(function(root){
  'use strict';
  const soldiers={
    刀:{title:'刀兵',style:'whirl',tag:'近身清群',atk:18,cd:.86,range:1.43,color:'#a73c26',
      desc:'横扫目标周围 1.15 格。每第 3 次攻击扩大至 1.6 格，并使敌人流血 3 秒，期间无法接受军医治疗。'},
    枪:{title:'枪兵',style:'pierce',tag:'贯穿破甲',atk:14,cd:1.04,range:2.05,color:'#225e86',
      desc:'沿路贯穿最多 4 人，无视护甲并使护甲失效 2.4 秒。打护盾造成双倍伤害。'},
    弓:{title:'弓兵',style:'execute',tag:'远程收割',atk:9,cd:.64,range:3.25,color:'#14654d',
      desc:'优先射击离城门最近的敌人。对生命低于 35% 的目标造成 2.4 倍伤害。标记目标 2 秒，后续友军伤害提高 15%。'},
    骑:{title:'骑兵',style:'charge',tag:'拦截快马',atk:12,cd:1.18,range:2.12,color:'#735584',
      desc:'优先拦截疾兵。冲击前后 3 人，减速 45% 持续 1.8 秒，击退 0.24 格，打断疾驰。'},
    索:{title:'绊马索',style:'rope',tag:'夹道布索',atk:0,cd:0,range:4,support:true,color:'#a06828',
      desc:'隔着道路与同一行或列的另一名兵相连，最远 4 格。过索的敌人减速至少 55%，持续 2.4 秒。只拦截，不攻击。'},
    谋:{title:'谋士',style:'advisor',tag:'协同增益',atk:0,cd:0,range:1.95,support:true,color:'#40599a',
      desc:'周围 1.95 格内的兵将增加 20% 攻击和 15% 攻速。升星强化光环，只取最高星。自身不攻击。'}
  };

  function hero(style,atk,cd,range,skillName,skillCd,skillStyle,color,role,desc) {
    return {style,atk,cd,range,skillName,skillCd,skillStyle,color,role,desc};
  }
  const heroes={
    赵云:hero('spear',20,.65,2.52,'七进七出',7,'dash','#207694','越战越快的游龙',
      '贯穿两人。每次普攻叠一层龙胆，攻速 +5%，上限 10 层。停攻 2 秒后逐层消退。七进七出追刺最前敌军七次，每刺 1.45 倍穿甲伤害，补满龙胆。'),
    岳云:hero('smash',33,1.02,1.95,'金锤破阵',7.3,'hammer','#aa5c12','借敌军护盾炸阵',
      '溅射重锤对护盾造成三倍伤害。砸碎最密集处 1.6 格内的全部护盾，震晕 1.4 秒。每个目标受到 3 倍伤害和等同碎盾总量的震爆。'),
    岳飞:hero('hunt',24,.78,2.62,'直捣黄龙',8.4,'pillar','#157467','锁定敌将持续叠伤',
      '优先攻击敌将。连击同一目标叠破敌，每层提高本将伤害 12%，上限 10 层，换目标重算。直捣黄龙造成 6 倍穿甲重击，另扣目标已损生命的 12%。'),
    张飞:hero('roar',25,1.02,1.92,'当阳断桥',8.4,'roar','#ad3926','将散兵聚到一处',
      '近身扇扫使敌人僵直 0.16 秒。当阳断桥把周围敌军拢到一点，造成 2.8 倍伤害，震晕 2.4 秒、破甲 4 秒。'),
    张辽:hero('charge',23,.92,2.12,'威震逍遥津',8.5,'raid','#ab5d23','越拥挤越能拦截',
      '优先拦截疾兵。射程内每名敌人使攻速 +12%，最多 +100%。突袭全路最前 4 敌，造成 3.2 倍伤害，击退 2.4 格。胆寒 4 秒内减速 45%，暂停敌将技能冷却。'),
    张良:hero('net',17,.86,2.58,'运筹帷幄',8.6,'order','#366880','调度友军集中齐射',
      '牵制两人并标记 2 秒，友军命中增伤 15%。号令 2.6 格内兵将，攻击间隔缩短 35%，持续 4 秒，其他武将技能立即推进 1.5 秒。'),
    张角:hero('arc',20,.88,2.45,'天公雷法',8.2,'thunder','#7650aa','连锁落雷反制读条',
      '普攻电弧弹射三人。天雷至多 7 弹，首击 2.1 倍穿甲伤害，每跳递增 15%。打断敌将蓄力时天罚追加 10% 最大生命伤害。'),
    李白:hero('sweep',22,.81,2.15,'青莲剑歌',7.6,'poem','#237b83','攒酒意再醉剑爆发',
      '横扫攒酒意，最多 5 层。青莲剑歌进入醉剑 3.5 秒，攻速翻倍。每次普攻附带穿甲剑气，基础 65% 攻击，每层酒意再加 10%，施放时耗尽酒意。'),
    白起:hero('hunt',24,.91,2.2,'长平杀阵',7.8,'reap','#993045','越杀越强的守线主将',
      '普攻对半血以下敌人增伤 40%。杀阵造成 3.5 倍伤害，斩杀余血不超过 35% 的普通敌人和 12% 的敌将。本将每击破一敌永久积一层杀意，每 10 层攻击 +6%，最高 +120%。'),
    李广:hero('arrow',24,.86,4.1,'百步穿杨',7.2,'volley','#94631d','离目标越远越痛',
      '按直线距离增伤，4.1 格时达到 +80%。百步穿杨向最前方目标射出一支贯穿战场的直线巨箭，造成 5 倍伤害。'),
    李牧:hero('pierce',21,.9,2.27,'雁门箭阵',8.3,'rain','#206b52','以战养战的箭雨',
      '贯穿四人并破甲。密集处落下 4 秒箭雨，每半秒造成 0.72 倍穿甲伤害，叠一层箭创。每层令所受伤害 +6%，最多 6 层，持续 3 秒。阵内每死两敌续阵 0.6 秒。'),
    李信:hero('spear',28,.84,2.3,'轻骑破袭',7.2,'rush','#8e4c23','逐批追刺残敌',
      '双刺优先补刀低血敌军。破袭沿路连刺 5 敌，造成 3.4 倍穿甲伤害。该轮有击破就追击下一批，最多 3 轮。'),
    李靖:hero('pierce',21,.91,2.52,'夜袭阴山',8.6,'breach','#365681','专破治疗与号令',
      '贯穿破甲，禁疗 2 秒。夜袭碎盾并造成 2.5 倍伤害，敌军溃乱 5 秒。期间护甲归零、易伤 40%，封禁军医治疗、疾兵加速和嬴政减伤光环。'),
    韩信:hero('net',18,.87,2.61,'十面埋伏',6.8,'ambush','#256c63','在路上储备伏兵',
      '双目标减速。平时也在射程内路面埋伏，最多留 4 阵。踩中后在 1.55 格内造成 5 倍伤害，减速 65%、易伤 30%，持续 3 秒。'),
    杜牧:hero('arc',18,.94,2.5,'赤壁东风',8.2,'fire','#ae4721','人越多火势越旺',
      '火扇弹射三人。点燃周围敌军 5 秒，每秒造成 1.25 倍伤害并向 1.2 格内传火。着火敌军阵亡时在 2 格内引爆一次，将余火传给邻敌。'),
    杜甫:hero('arrow',16,.75,2.93,'春夜喜雨',9.3,'spring','#366f94','春雨解冻，诗韵催招',
      '普攻减疗 35%、减速 20%，持续 2 秒。春雨解除全场封冻，其他武将技能推进 2.5 秒，邻格武将获得诗韵，下一招伤害 +25%。同名不互相催招。'),
    关羽:hero('sweep',36,1.08,2.03,'过关斩将',8.4,'crescent','#14614a','挥刀收桃，击破再斩',
      '大弧横斩。过关斩将对周围造成 4.2 倍伤害，每斩一敌多得 1 桃。有击破就返还本次 40% 冷却，最多连续返还 3 次。'),
    项羽:hero('smash',50,1.53,1.96,'力拔山兮',8.6,'quake','#953728','失守越多反击越猛',
      '慢锤溅射。王城每缺一点体力，全部伤害 +25%。力拔山兮造成 4 倍伤害，掀飞 2.5 格，落地互撞引发二次溅射。')
  };
  const basics=Object.keys(soldiers), frontline=basics.filter(k=>!soldiers[k].support), names=Object.keys(heroes);
  const glyphs=Array.from(new Set(names.join('')));
  const partners=Object.fromEntries(glyphs.map(k=>[k,names.filter(n=>n.includes(k))]));

  // 护甲 a 抵消 a/(100+a) 的物理伤害。韧性按比例缩短眩晕、减速与击退。
  const foes={
    卒:{name:'步卒',hp:38,speed:.99,armor:0,tenacity:0,drop:2,harm:1,color:'#9b3a28',desc:'成群行进，适合用范围攻击。'},
    疾:{name:'疾兵',hp:26,speed:1.48,armor:0,tenacity:.1,drop:2,harm:1,color:'#b55617',desc:'每 5 秒疾驰 1.3 秒，提速 45%。'},
    盾:{name:'盾兵',hp:53,speed:.78,armor:65,tenacity:.35,drop:3,harm:1,color:'#5c5044',desc:'携带额外 20% 生命的护盾，破甲可以让友军集火。'},
    医:{name:'军医',hp:33,speed:.9,armor:8,tenacity:0,drop:4,harm:1,color:'#547535',desc:'每 4 秒为周围 2 格的友军恢复 8% 生命。'},
    将:{name:'敌将',hp:440,speed:.86,armor:22,tenacity:.6,drop:18,harm:3,color:'#8f1f2e',desc:'击破后可为国君恢复 1 点体力。'}
  };
  const bosses=[
    {name:'陆逊',skill:'blaze',tag:'火烧连营',cd:10.5,wind:2.4,hp:1.05,speed:.95,armor:14,
      desc:'优先圈定共享武将最多的格子，读条后焚毁该格内的牌。把牌移到空位或从红圈内拖出去升星。'},
    {name:'吕布',skill:'lubu',tag:'无双冲锋',cd:6.8,wind:1.4,hp:1,speed:1.07,armor:12,
      desc:'蓄力后冲过 3.3 格，免控 2 秒。半血后行军加速 35%。'},
    {name:'董卓',skill:'dongzhuo',tag:'铁壁',cd:8.2,wind:1.45,hp:1.06,speed:.89,armor:65,
      desc:'重甲护体，周期获得 21% 最大生命的护盾。护盾存在时加速 30%。'},
    {name:'曹操',skill:'caocao',tag:'虎豹来援',cd:7.6,wind:1.7,hp:.94,speed:.98,armor:15,
      desc:'召来两名疾兵与一名盾兵，附近军队行军速度提高 40%，持续 4 秒。'},
    {name:'司马懿',skill:'sima',tag:'霜封',cd:8.5,wind:1.8,hp:1,speed:.96,armor:20,
      desc:'锁定两个出战位置，蓄力后冻结地格 4.5 秒。预警时可移牌避开。'},
    {name:'黄巢',skill:'riot',tag:'冲散阵形',cd:11.2,wind:2.6,hp:1,speed:1.03,armor:20,
      desc:'圈出至多四个出战格，读条后让圈内的牌轮换位置。移出红圈能逃脱，空位不参与。'},
    {name:'蚩尤',skill:'howl',tag:'震慑',cd:10,wind:2.5,hp:1.14,speed:.92,armor:25,
      desc:'圈出至多一半高星阵位，最多四格。读条后圈内的牌下降一星，最低一星。及时移出高星牌。'},
    {name:'嬴政',skill:'qin',tag:'一统六合',cd:7.5,wind:1.5,hp:1.13,speed:.91,armor:28,
      desc:'周围小兵减伤 30%。吸收至多三名部下，每名恢复 7% 最大生命并永久加速 12%。'}
  ];
  const data={frontline,soldiers,heroes,basics,names,glyphs,partners,foes,bosses};
  Object.assign(root.Changban,data);
})(globalThis);


/* --- camps.js --- */
/* 只依赖当前阵位，不把临时加成累乘进存档。改变任一字、冻结与解冻都重新计算。 */
(function(root) {
  'use strict';
  const common=false;
  const F=root.Changban;
  const {FIELD,COLS,MAX_STAR,point,near,row,pick,shuffle,mapStats,dist2}=F;
  const HUB_STAR=3;
  const terrain={
    high:{mark:'高',title:'高台',desc:'在这里的兵将射程增加 0.65 格。武将有一字落在这里即可。'},
    focus:{mark:'灵',title:'聚灵',desc:'攻击速度提高 35%，技能充能速度提高 20%。八卦阵中攻击速度改为翻倍。'},
    rock:{mark:'山',title:'山石',desc:'无法开挖或布阵，也会挡住绊马索。'},
    chest:{mark:'宝',title:'藏宝格',desc:'开挖后获得当前换牌价格一半的桃子，并减少 8 秒战法冷却。此后可正常布阵。'}
  };
  const battlefields={
    官渡:{name:'火攻',cd:42,passive:'每击破 10 名敌军，再得 2 个桃子。',effect:'点燃整条路线，在 4 秒内烧掉普通敌人最大生命的 75%，敌将为 14%。'},
    八卦阵:{name:'定军',cd:39,passive:'聚灵格上的兵将攻速翻倍。',effect:'解除封冻、打断所有敌将读条，并使全体敌人停步 3 秒。'},
    虎牢关:{name:'落石',cd:45,passive:'兵将对敌将造成的伤害提高 25%。',effect:'击溃最靠前的 7 名普通敌人，另对场上每位敌将造成 18% 最大生命的伤害。'}
  };
  const bonds=[
    ['蜀汉双雄','赵云','张飞','两人攻速提高 25%',t=>t.cd/=1.25],
    ['岳家父子','岳飞','岳云','两人对敌将增伤 50%',t=>t.vsBoss*=1.5],
    ['诗剑双绝','李白','白起','两人攻击无视护甲',t=>t.piercing=true],
    ['诗酒知交','李白','杜甫','两人技能冷却缩短 28%',t=>t.skillCd*=.72],
    ['桃园结义','关羽','张飞','两人对受控敌人增伤 55%',t=>t.hunter=true],
    ['汉初谋断','韩信','张良','两人射程增加 0.55 格',t=>t.range+=.55],
    ['楚汉争雄','项羽','韩信','两人攻击提高 32%',t=>t.damage*=1.32],
    ['边关飞将','李牧','李广','两人普攻射程增加 0.6 格',t=>t.range+=.6],
    ['行军破袭','李信','李靖','两人技能冷却缩短 25%',t=>t.skillCd*=.75],
    ['风雷并起','杜牧','张角','两人攻击提高 30%',t=>t.damage*=1.3],
    ['威震华夏','关羽','张辽','两人攻击速度提高 22%',t=>t.cd/=1.22]
  ].map(([name,a,b,desc,apply])=>({name,a,b,desc,apply}));
  const awakenings={
    赵云:['常胜将军','沿全路往返贯穿七枪。龙胆保留至本将离阵。','path'],
    岳云:['双锤镇岳','同时破甲 5 秒，震碎的护甲值也计入震爆伤害。','shatter'],
    岳飞:['武穆','跨全图追击敌将。直捣黄龙引爆破敌，每层另扣 1.2% 最大生命。','falcon'],
    张飞:['万人敌','断桥聚拢半径扩大 50%，定身结束后 3 秒内敌人无法加速或疾驰。','bridge'],
    张辽:['古之召虎','突袭增至 6 人。技能后 3 秒保持满层攻速。','vanguard'],
    张良:['留侯','号令覆盖全场。所有能攻击且有目标的受令兵将立即齐射一次，不消耗普攻进度。','guide'],
    张角:['苍天已死','天雷增至 12 弹，允许折返。即使只有一个目标也可落满十二道。','storm'],
    李白:['谪仙','醉剑中的穿甲剑气覆盖全图。醉剑每击破 3 敌延长 0.5 秒，最多延长 2 秒。','poet'],
    白起:['杀神','每 10 层杀意攻击 +12%，上限 +240%。每次命中斩杀余血不超过 40% 的普通敌人和 20% 的敌将。','execute'],
    李广:['飞将军','普攻忽略一半护甲。贯日箭无视护甲，命中首敌后折向来路，沿路再贯穿一次。','sun'],
    李牧:['镇北良将','箭阵半径从 1.8 扩至 2.4 格，阵内敌军受到的控制时长增加 35%。','frontier'],
    李信:['锐士奔袭','破袭至多连追 6 轮，每多一轮伤害再加 20%。','pursuit'],
    李靖:['卫公兵法','溃乱至少覆盖半场敌军。溃乱者阵亡时，周围 2.6 格兵将加速 2 秒。','stratagem'],
    韩信:['兵仙','每轮埋两阵，最多储备 6 阵，引爆时额外击退 1 格。','mines'],
    杜牧:['东风破','传染的真火无视护甲，阵亡时的火爆伤害翻倍。','blaze'],
    杜甫:['诗圣','春雨覆盖全图，全军加速 3 秒，战场战法冷却减少 3 秒。','spring'],
    关羽:['武圣','每斩一敌多得 2 桃。斩杀敌将再得 15 桃，立即刷新过关斩将。','saint'],
    项羽:['西楚霸王','对路线后半程的敌人狂怒增伤 40%。掀飞忽略一半韧性。','overlord']
  };
  const awakening=t=>awakenings[t.k];
  function generate(map,random) {
    const {open,path}=map,{land,gold,edge}=mapStats(path);
    const ground=Array(FIELD).fill('');
    function place(type,preferred) {
      const free=i=>!open[i]&&!ground[i];
      let pool=preferred.filter(free);
      if(!pool.length&&type==='rock'){
        const pair=map.starts?.slice(0,2)||[];
        pool=land.filter(i=>free(i)&&!gold.includes(i)&&!near[i].some(j=>open[j]));
        if(!pool.length)pool=land.filter(i=>free(i)&&!gold.includes(i)&&!near[i].some(j=>pair.includes(j)));
      }else if(!pool.length)pool=land.filter(free);
      const i=pick(pool,random);
      // 从旧局升级时可能已挖完所有空地。
      if(i!==undefined)ground[i]=type;
    }
    // 不占用开局格，不让山石吃掉黄金格。两处战斗增益都能贴路布阵。
    place('focus',gold);
    place('high',edge.filter(i=>!gold.includes(i)&&near[i].some(j=>!path.includes(j))));
    place('rock',land.filter(i=>!gold.includes(i)&&!near[i].some(j=>open[j])&&!edge.includes(i)));
    place('chest',edge.filter(i=>!gold.includes(i)));
    return {ground,field:pick(Object.keys(battlefields),random),tactic:16};
  }
  function components(towers,byCell,slots,hubStar) {
    let longest=0;
    const seen=new Set(),groups=[];
    for(const t of towers) {
      if(!t.hero||t.disabled||seen.has(t))continue;
      const team=[t];seen.add(t);
      for(let q=0;q<team.length;q++){
        const h=team[q];
        for(const i of [h.left,h.right])for(const u of byCell[i]){
          if(u.hero&&!u.disabled&&!seen.has(u)){seen.add(u);team.push(u);}
        }
      }
      const mult=1.28**(team.length-1);
      groups.push(team);
      longest=Math.max(longest,team.length);
      for(const v of team){
        v.camp=team.length;v.mult=mult;v.damage*=mult;
        const ends=[v.left,v.right];
        v.hubs=ends.filter(i=>new Set(byCell[i].filter(u=>u.hero&&!u.disabled).map(u=>u.k)).size>=2);
        if(v.hubs.some(i=>slots[i].lv>=hubStar)||ends.every(i=>slots[i].lv===MAX_STAR)){
          v.awake=awakening(v);
          v.skillCd*=.8;
        }
      }
    }
    return {groups,longest};
  }
  function tethers(towers,byCell,path,ground,slots){
    const edges=new Map(),road=new Set(path);
    for(const t of towers.filter(v=>v.def.style==='rope'&&!v.disabled)){
      const start=t.left;
      for(const delta of [-COLS,COLS,-1,1]){
        const crossing=[];
        for(let d=1;d<=t.range;d++){
          const end=start+d*delta;
          if(end<0||end>=FIELD||Math.abs(delta)===1&&row(end)!==row(start)||ground[end]==='rock')break;
          if(road.has(end)){crossing.push(path.indexOf(end));continue;}
          if(!slots[end])continue;
          const anchor=byCell[end].find(v=>!v.hero&&!v.disabled);
          if(crossing.length&&anchor){
            const key=[Math.min(start,end),Math.max(start,end)].join('.');
            const slow=.55+.04*(slots[start].lv-1);
            if(!edges.has(key)||edges.get(key).slow<slow)edges.set(key,{start,end,crossing,slow});
          }
          break;
        }
      }
    }
    return Array.from(edges.values());
  }
  function evaluate(towers,byCell,slots,path,state={},terms={}) {
    const {ground=[],frozen=[],field}=state;
    const live=new Set(),buffs=[],advisors=[];
    for(const t of towers) {
      t.disabled=!!(frozen[t.left]||frozen[t.right]);
      t.bonds=[];t.hubs=[];t.camp=1;t.mult=1;t.vsBoss=field==='虎牢关'?1.25:1;
      t.ground=Array.from(new Set([ground[t.left],ground[t.right]].filter(Boolean)));
      if(terms.join&&t.ground.some(k=>k==='high'||k==='focus')){
        t.ground=['high','focus'];t.royal='榫卯';
      }
      if(t.ground.includes('high'))t.range+=.65;
      if(t.ground.includes('focus')){t.cd/=field==='八卦阵'?2:1.35;t.skillCd/=1.2;}
      if(t.disabled)continue;
      if(t.hero)live.add(t.k);
      if(t.def.style==='advisor')advisors.push(t);
    }
    const camps=components(towers,byCell,slots,terms.hubStar||HUB_STAR);
    for(const bond of bonds){
      if(!live.has(bond.a)||!live.has(bond.b))continue;
      const half=towers.filter(t=>!t.disabled&&(t.k===bond.a||t.k===bond.b));
      buffs.push({bond,from:half.find(t=>t.k===bond.a),to:half.find(t=>t.k===bond.b)});
      for(const t of half){t.bonds.push(bond);bond.apply(t);}
    }
    for(const t of towers){
      if(!t.disabled&&!t.def.support){
        if(terms.couplet&&t.camp>1){t.cd/=1.25;t.range+=.4;t.royal='对句';}
        if(terms.escort&&!t.hero&&state.life<terms.life){
          t.cd/=1+.25*(terms.life-state.life);t.royal='护驾';
        }
        const levels=advisors.filter(a=>dist2(a,t)<=a.range**2).map(a=>slots[a.left].lv);
        t.advice=Math.max(0,...levels);
        if(t.advice){
          t.damage*=1.2+.06*(t.advice-1);
          t.cd/=1.15+.04*(t.advice-1);
        }
      }
      t.coverage=path.filter(i=>dist2(t,point(i))<=t.range*t.range);
    }
    const ropes=tethers(towers,byCell,path,ground,slots);
    return {towers,byCell,...camps,buffs,ropes};
  }
  function furyBonus(t){
    return t.k==='白起'?Math.min(20,Math.floor((t.clock?.fury||0)/10))*(t.awake?.12:.06):0;
  }
  function attackRate(t) {
    const c=t.clock;
    if(!c)return 1;
    const personal=t.k==='赵云'?1+.05*(c.dragon||0):t.k==='张辽'?
      1+(c.rapidMax?1:Math.min(1,.12*(c.crowd||0))):c.drunk?2:1;
    return personal*(c.rapid?1/.65:1);
  }
  // 显示比较的是同星、无加成的数值。条件伤害与无视护甲单列，不混进普攻。
  function bonuses(t) {
    if(t.disabled)return [];
    const b=t.base,items=[];
    function gain(icon,label,ratio){
      if(ratio>1.001)items.push({icon,label,value:'+'+Math.round(100*(ratio-1))+'%'});
    }
    if(!t.def.support){
      gain('power','攻击',t.damage*(1+furyBonus(t))/b.damage);
      gain('swift','攻速',b.cd/t.cd*attackRate(t));
      if(t.skillCd<b.skillCd)items.push({icon:'clock',label:'技能冷却',value:'−'+Math.round(100*(1-t.skillCd/b.skillCd))+'%'});
      if(t.piercing)items.push({icon:'sword',label:'无视护甲',value:''});
      if(t.hunter)items.push({icon:'sword',label:'对受控敌军',value:'+55%'});
      gain('flag','对敌将',t.vsBoss);
    }
    if(t.range>b.range)items.push({icon:'sight',label:t.def.support?'范围':'射程',value:'+'+(+(t.range-b.range).toFixed(2))+' 格'});
    return items;
  }

  // 拆阵技能锁定的是地格。移动或合并到别处能保住原牌。
  function targetCells(game,skill) {
    const active=game.byCell.flatMap((ts,i)=>ts.some(t=>!t.disabled)&&(skill==='sima'||!game.s.slots[i]?.stele)?[i]:[]);
    const cells=shuffle(active,()=>game.traffic());
    if(skill==='blaze'){
      const rank=i=>game.byCell[i].length*10+game.s.slots[i].lv;
      return cells.sort((a,b)=>rank(b)-rank(a)).slice(0,1);
    }
    if(skill==='riot')return cells.slice(0,4);
    if(skill==='howl'){
      const high=cells.filter(i=>game.s.slots[i].lv>1);
      return high.slice(0,Math.min(4,Math.ceil(high.length/2)));
    }
    return skill==='sima'?cells.slice(0,2):[];
  }
  // 预警跟踪地格。目标换走后，界面与结算都对同一批仍会受损的牌作判断。
  function atRisk(slots,skill,targets) {
    const occupied=targets.filter(i=>slots[i]&&(skill==='sima'||!slots[i].stele)&&(skill!=='howl'||slots[i].lv>1));
    return skill==='riot'&&occupied.length<2?[]:occupied;
  }
  function disrupt(game,skill,targets) {
    const s=game.s,cells=atRisk(s.slots,skill,targets);
    if(skill==='blaze'){
      for(const i of cells)s.slots[i]=null;
    }else if(skill==='riot'&&cells.length>1){
      const cards=cells.map(i=>s.slots[i]);
      cells.forEach((i,n)=>s.slots[i]=cards[(n+1)%cells.length]);
    }else if(skill==='howl'){
      for(const i of cells)s.slots[i].lv=Math.max(1,s.slots[i].lv-1);
    }else if(skill==='sima'){
      for(const i of targets)s.frozen[i]=4.5;
    }else return;
    game.refreshField();
  }
  function useTactic(game) {
    const s=game.s,def=game.terms.tactic;
    if(s.phase!=='fight'||s.tactic>0)return false;
    const targets=s.mobs.filter(m=>m.hp>0);
    if(!targets.length)return false;
    s.tactic=def.cd;
    if(s.field==='官渡'){
      for(const m of targets)game.burn(m,4,m.max*(m.k==='将'?.14:.75)/4,true);
    }else if(s.field==='八卦阵'){
      s.frozen.fill(0);
      for(const m of targets){
        if(m.k==='将'&&m.prep){m.prep=0;m.cells=[];m.bossCd=game.bossDelay(game.bossDef(m));}
        m.rage=0;m.stun=Math.max(game.duration(m,3),m.stun);
      }
      game.refreshField();
    }else{
      let left=7;
      for(const m of targets){
        if(m.k==='将')game.damageByLife(m,m.max*.18);
        else if(left>0){left--;game.damageMob(m,0,null,true,1,true);}
      }
      s.mobs=s.mobs.filter(m=>m.hp>0);
    }
    if(game.terms.edict){
      for(const m of targets)if(m.hp>0)m.weaken=Math.max(m.weaken,6);
      let ready=0,orders=0;
      if(game.terms.order)for(const t of game.towers)if(t.hero&&!t.disabled){
        if(t.clock.skill>0)ready++;
        if(!t.clock.order)orders++;
        t.clock.skill=0;t.clock.order=true;
      }
      game.emit('perk',{key:'edict',ready,orders});
    }
    game.emit('tactic',{targets,name:def.name,field:s.field});return true;
  }
  const camps={HUB_STAR,terrain,battlefields,generate,evaluate,attackRate,furyBonus,bonuses,targetCells,atRisk,disrupt,useTactic,bonds,awakening};
  Object.assign(root.Changban,camps);
})(globalThis);


/* --- court.js --- */
/* 字镇山河 · 国君、虎符与战法提示。所有距离都沿路线计，不按直线距离判断危机。 */
(function(root){
  'use strict';
  const common=false;
  const {has,foes,bosses,atRisk,dist2}=root.Changban;
  // 五个内部键沿用旧档的购买、出战与价格记录。显示名称和能力以此处为准。
  const rulers={
    han:{name:'阿斗',title:'蜀后主',crest:'蜀',price:0,style:'守城',icon:'guard',
      desc:'每失去 1 点体力，获得换牌价三分之一的桃子。其他国君为四分之一。',
      third:['缓兵','靠近王城的青色路段，兵将直接伤害 +45%。受伤存活时，余敌停步 3 秒。'],
      fifth:['护驾','每缺 1 点体力，刀、枪、弓、骑攻速提高 25%。体力恢复时同步回落。']},
    shu:{name:'李煜',title:'南唐后主',crest:'词',price:90,style:'连营',icon:'knot',
      desc:'开局留牌位有一张「影」，能复制同星兵牌或将字。',
      third:['对句','连营武将攻速 +25%，射程 +0.4 格。断开即失效。'],
      fifth:['叠韵','两位不同武将共用一个 2 星字，就能一起觉醒。']},
    wei:{name:'刘恒',title:'汉文帝',crest:'汉',price:130,style:'征兵',icon:'camp',
      desc:'基础体力 4 点。前 10 批固定 20 桃，之后每批涨 4 桃，直至常价。',
      third:['轻徭','每换 3 批，返还当批一半桃子，向下取整。'],
      fifth:['精练','返桃时最多两张牌额外升 1 星。优先钦点牌，跳过铲与影。']},
    wu:{name:'朱由校',title:'明熹宗',crest:'工',price:150,style:'营造',icon:'shovel',
      desc:'开局留牌位有一把铲。道路旁多一处高台或聚灵格。',
      third:['筑台','亲手挖开的前两块普通地变成高台。特殊地形不占次数。'],
      fifth:['榫卯','高台和聚灵格同时提供两种增益。同一武将的同类效果不叠加。']},
    wuhou:{name:'武曌',title:'武周女皇',crest:'诏',price:180,style:'战法',icon:'fan',
      desc:'开战即可施法。每击退一名敌将，当前战法冷却减 15 秒。',
      third:['急诏','战法冷却再缩短 25%。施法后场上余敌受到的兵将伤害提高 40%，持续 6 秒。'],
      fifth:['敕令','施法后，出战武将技能立刻就绪，下次出招免冷却。每将最多存一道令。']}
  };
  const startFood=level=>level>=4?30:level>=2?24:22;
  function promotion(id,level){
    const r=rulers[id];
    return [null,[r.style,r.desc],['备粮','开局桃子从 22 增至 24 枚。'],r.third,
      ['增援','开局桃子从 24 增至 30 枚。每失去 1 点体力，驰援额外给 2 桃。'],r.fifth][level];
  }
  // 只依据这局锁定的国君与等级。纯净局和无军府的旧战局无高阶效果，改编成不会即时换能力。
  function talents(run){
    const level=run&&!run.pure?run.rank:1,id=run?.ruler;
    const third=level>=3,fifth=level>=5;
    return {hold:third&&id==='han',escort:fifth&&id==='han',couplet:third&&id==='shu',
      rhyme:fifth&&id==='shu',rebate:third&&id==='wei',drill:fifth&&id==='wei',
      build:third&&id==='wu',join:fifth&&id==='wu',edict:third&&id==='wuhou',order:fifth&&id==='wuhou'};
  }
  const GUARD_TIME=3.6;
  function newCourt(){
    return {ruler:'han',aid:0,used:false,line:null,routed:0};
  }
  function validCourt(c,last){
    const count=n=>Number.isSafeInteger(n)&&n>=0;
    return !!c&&typeof c.ruler==='string'&&has(rulers,c.ruler)&&count(c.aid)&&count(c.routed)&&
      typeof c.used==='boolean'&&(c.used||c.routed===0)&&
      (c.line===null||c.used&&Number.isFinite(c.line)&&c.line>0&&c.line<=last);
  }
  const reliefPerLife=(price,ruler='han',rank=1)=>Math.ceil(price/(ruler==='han'?3:4))+(rank>=4?2:0);
  function defend(game,dt){
    const {s}=game,c=s.court,last=s.path.length-1;
    // 用路程位置保存卫队前锋。高速、转角、读档或同帧多敌抵达都只触发一次。
    if(c.line!==null)c.line=Math.max(0,c.line-last*dt/GUARD_TIME);
    const routed=[],before=s.life;
    s.mobs=s.mobs.filter(m=>{
      if(m.hp<=0)return false;
      if(c.line!==null&&m.d>=c.line){routed.push(m);return false;}
      if(m.d<last)return true;
      if(!s.life)return false;
      const harm=Math.min(s.life,foes[m.k].harm);
      if(harm===s.life&&!c.used&&game.terms.guard){
        c.used=true;c.line=last;
        routed.push(m);
        game.emit('guard',{});
        return false;
      }
      const aid=harm*reliefPerLife(game.cost,c.ruler,s.run?.rank);
      s.life-=harm;s.food+=aid;c.aid+=aid;
      game.emit('leak',{m,harm,aid});
      return false;
    });
    // 先结算同帧到城的所有敌人。「缓兵」不能拦住已进城的敌军，背水也不会触发虎符。
    if(s.life&&s.life<before&&game.terms.hold){
      for(const m of s.mobs)m.stun=Math.max(game.duration(m,3),m.stun);
      if(game.terms.escort)game.refreshField();
      game.emit('perk',{key:'hold'});
    }
    if(routed.length){
      c.routed+=routed.length;
      game.emit('rout',{targets:routed});
    }
    if(c.line===0){c.line=null;game.emit('guardEnd',{count:c.routed});}
  }

  // 预估到城时间与实际行军使用同一套移速，包括绊马索、伏兵和敌将加速。
  function marchSpeed(s,m){
    const skill=bosses[m.boss]?.skill;
    let speed=m.speed;
    if(!m.blocked&&skill==='lubu'&&m.hp<=m.max*.5)speed*=1.35;
    if(!m.blocked&&skill==='dongzhuo'&&m.shield)speed*=1.3;
    if(m.haste&&!m.blocked&&!m.chaos)speed*=m.k==='疾'?1.45:1.4;
    if(!m.rage){
      const trap=s.zones.some(z=>z.style==='ambush'&&dist2(m,z)<=z.r*z.r);
      speed*=1-Math.max(m.ropeSlow,trap?.6:0,m.exposed?.65:m.slow||m.dread?.45:m.chill?.2:0)*(1-m.tenacity);
    }
    return speed;
  }
  function tacticHint(game,approaching=false){
    const s=game.s;
    if(s.phase!=='fight'||s.tactic>0||s.court.line!==null||!s.mobs.length)return '';
    const hold=s.field==='八卦阵',fire=s.field==='官渡',last=s.path.length-1;
    const seconds=(fire?6.5:3.8)+(s.life<=2?1:0);
    for(const m of s.mobs){
      if(m.hp<=0)continue;
      const skill=bosses[m.boss]?.skill;
      // 定军可以直接打断。撤空预警地格后不再为一次空招催促玩家。
      if(hold&&m.prep&&atRisk(s.slots,skill,m.cells).length)return '打断敌将';
      const lane=Math.min(m.d,m.returnLane??m.d);
      if(last-lane>seconds*m.speed*2+3.3)continue;
      const jump=skill==='lubu'&&m.prep&&!m.blocked?3.3:0;
      const left=Math.max(0,last-lane-jump),wait=m.stun+m.prep;
      const speed=marchSpeed(s,m);
      // 加速只能持续到增益结束。避免把转瞬即逝的冲刺当作全程疾走。
      const base=m.haste&&!m.blocked&&!m.chaos?speed/(m.k==='疾'?1.45:1.4):speed;
      const fast=Math.max(0,m.haste-wait),sprint=Math.min(fast,left/speed);
      const eta=wait+sprint+Math.max(0,left-sprint*speed)/base;
      // 警报已经出现时，同一波敌军被短时减速也要留出点按时间。
      // 退到安全距离、被击杀或移出拆阵目标后，提示立即解除。
      if(eta<=seconds||approaching&&wait+left/m.speed<=seconds+1.6)return '敌军逼城';
    }
    return '';
  }
  const court={rulers,promotion,startFood,talents,newCourt,validCourt,GUARD_TIME,reliefPerLife,defend,marchSpeed,tacticHint};
  Object.assign(root.Changban,court);
})(globalThis);


/* --- war.js --- */
/* 单局战功及新存档字段。局内按兵种、武将姓名和战法归并，不改变军功与字谱规则。 */
(function(root){
  'use strict';
  const common=false;
  const C=root.Changban;
  const {glyphs,FIELD,near,mapStats,pick,stepRandom}=C;
  const sources=[...C.names,...C.basics,'战法'];
  const featLabels={白起:'杀意峰值',项羽:'撞击命中',赵云:'龙胆峰值',李广:'贯日命中',岳飞:'引爆破敌',李白:'醉剑击破',
    李信:'最长连追',韩信:'伏兵引爆',李牧:'箭创叠层',杜牧:'传火次数',岳云:'震碎盾值',张飞:'聚拢人次',张辽:'胆寒人次',
    张角:'打断蓄力',李靖:'溃乱人次',关羽:'额外获桃',杜甫:'诗韵授予',张良:'受令人次'};
  function tally(s,key){
    if(!sources.includes(key))return;
    const war=s.war??={};
    return war[key]??={damage:0,kills:0,crits:0,casts:0,feat:0};
  }
  function feat(s,t,n=1,peak=false){
    const a=tally(s,t.k);
    a.feat=peak?Math.max(a.feat,n):a.feat+n;
  }
  function ranking(s){
    const list=Object.entries(s.war||{}).map(([name,a])=>({name,...a}));
    return list.sort((a,b)=>b.damage-a.damage||b.kills-a.kills||b.casts-a.casts);
  }

  // 古碑不消耗抽牌、敌军、地形随机数。不占开局连位，至少留两条可挖的成将方向。
  const steleChance=.40;
  function placeStele(s){
    // 独立的种子流。首战的固定地图专注教学，不额外出现古碑。
    const rng={v:Math.imul(s.seed^0x91a22adc,0x9e3779b1)>>>0},random=()=>stepRandom(rng,'v');
    if(s.seed===392508||random()>=steleChance)return;
    const {gold,road}=mapStats(s.path);
    const options=[];
    for(const i of gold){
      if(s.open[i]||s.ground[i]||near[i].some(j=>s.open[j]))continue;
      const land=near[i].filter(j=>!road.has(j)&&s.ground[j]!=='rock');
      const before=land.filter(j=>j<i).length,after=land.length-before;
      const letters=[];
      if(after===2)letters.push('李','张','岳','杜');
      if(before===2)letters.push('飞','云','信','羽','牧');
      if(before&&after)letters.push('白');
      if(letters.length)options.push({i,letters});
    }
    if(!options.length)return;
    const {i,letters}=pick(options,random);
    s.open[i]=true;
    s.slots[i]={k:pick(letters,random),lv:2,id:++s.id,stele:true};
  }

  const number=x=>Number.isFinite(x)&&x>=0&&x<1e90;
  const count=x=>Number.isSafeInteger(x)&&x>=0;
  const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const fields=(o,names)=>names.every(k=>o[k]===undefined||number(o[k]));
  const clockNums=['fury','dragon','idle','prey','breaks','wine','drunk','toasts','extra','rapidMax','refunds','crowd','versePower'];
  const mobNums=['chill','wound','wounds','blocked','dread','chaos','noHeal','exposed','inspire','returnLane'];
  function validCombat(s){
    if(s.war!==undefined){
      if(!obj(s.war)||!Object.entries(s.war).every(([k,a])=>sources.includes(k)&&obj(a)&&number(a.damage)&&
        number(a.feat)&&count(a.crits)&&count(a.casts)&&count(a.kills)&&a.kills<=s.kills))return false;
      if(Object.values(s.war).reduce((n,a)=>n+a.kills,0)>s.kills)return false;
    }
    if(s.trackedFrom!==undefined&&(!number(s.trackedFrom)||s.trackedFrom>s.time))return false;
    if(s.run&&s.war&&Object.values(s.war).reduce((n,a)=>n+a.crits,0)>s.run.crits)return false;
    let monuments=0;
    for(const [i,u] of s.slots.entries())if(u&&u.stele!==undefined){
      if(++monuments>1||u.stele!==true||i>=FIELD||u.lv<2||!glyphs.includes(u.k)||
        s.ground[i]||!mapStats(s.path).gold.includes(i))return false;
    }
    if(!obj(s.clocks)||!Object.values(s.clocks).every(a=>obj(a)&&fields(a,clockNums)&&
      ['fury','dragon','prey','breaks','wine','toasts','refunds','crowd'].every(k=>a[k]===undefined||count(a[k]))&&
      (a.extra??0)<=2&&(a.drunk??0)<=5.5&&(a.rapidMax??0)<=3&&
      (!a.drunk||number(a.toasts)&&number(a.extra)&&number(a.versePower))&&
      (a.dragon??0)<=10&&(a.breaks??0)<=10&&(a.refunds??0)<=3&&(a.wine??0)<=5&&
      (a.verse===undefined||typeof a.verse==='boolean')))return false;
    if(!s.mobs.every(m=>m&&fields(m,mobNums)&&
      (m.returnLane===undefined||m.returnLane<s.path.length-1)&&count(m.wounds??0)&&(m.wounds??0)<=6&&(!m.burnOwner||sources.includes(m.burnOwner))&&
      (m.flame===undefined||obj(m.flame)&&['left','tick','dps'].every(k=>number(m.flame[k]))&&
        typeof m.flame.trueFire==='boolean'&&m.flame.left<=5&&m.flame.tick<=1+1e-8)))return false;
    return true;
  }
  function validZone(z,path){
    if(!obj(z)||!['x','y','r','dps'].every(k=>number(z[k])))return false;
    if(z.owner!==undefined&&!C.names.includes(z.owner))return false;
    if(z.style==='mine'){
      if(z.owner!=='韩信'||!count(z.lane)||z.lane>=path.length||typeof z.awake!=='boolean')return false;
      const at=C.point(path[z.lane]);
      return z.x===at.x&&z.y===at.y&&z.r>0;
    }
    return ['rain','ambush'].includes(z.style)&&number(z.ttl)&&number(z.tick)&&
      (z.awake===undefined||typeof z.awake==='boolean')&&(z.fallen===undefined||count(z.fallen));
  }
  const war={tally,feat,ranking,featLabels,placeStele,steleChance,validCombat,validZone};
  Object.assign(root.Changban,war);
})(globalThis);


/* --- progress.js --- */
/* 山河字谱、军功与备战。永久进度只在结算和军府操作时写入，战斗读一份开局快照。 */
(function(root){
  'use strict';
  const W=root.Changban;
  const common=false;
  const C=root.Changban;
  const {rulers,battlefields,names,bonds,bosses,glyphs,has}=C;
  const fields=Object.keys(battlefields),lords=Object.keys(rulers);
  const volumes={heroes:names,bonds:bonds.map(b=>b.name),awake:names,bosses:bosses.map(b=>b.name)};
  const titles={heroes:'名将',bonds:'羁绊',awake:'觉醒',bosses:'敌将'};
  const firstMerit={heroes:8,bonds:12,awake:15,bosses:6};
  const ranks=[40,150,360,750,1350];
  const markTotal=names.length*(2+ranks.length)+bonds.length;
  const writs=[...glyphs,'影','谋','索'];
  const trials={
    haste:{name:'急鼓',unlock:900,icon:'clock',desc:'敌将技能冷却缩短 15%，预警时长不变。',bonus:15},
    rock:{name:'险道',unlock:450,icon:'rock',desc:'多一块无法开挖的山石。',bonus:10},
    frail:{name:'孤城',unlock:1350,icon:'guard',desc:'国君体力上限减少 1 点。',bonus:20},
    exile:{name:'背水',unlock:1800,icon:'sword',desc:'禁用虎符，最后一道防线只能靠自己。',bonus:25}
  };
  // 位序固定，与按累计军功排列的解锁次序分离，历史组合记录可跨版本读取。
  const trialKeys=['haste','rock','frail','exile'],markTime=180;
  const stages=[...trialKeys].sort((a,b)=>trials[a].unlock-trials[b].unlock);
  const trialUnlock=trials[stages[0]].unlock;
  const prices={rulers:[0,60,120,210,330],fields:[55,40,80,150,240],slots:160};
  const count=x=>Number.isSafeInteger(x)&&x>=0;
  const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const empty=()=>({heroes:{},bonds:{},awake:{},bosses:{}});
  const entries=Object.entries;
  const range=(n,lo,hi)=>count(n)&&lo<=n&&n<=hi;
  const level=n=>range(n,1,5);
  const unique=(xs,pool,limit=pool.length)=>Array.isArray(xs)&&xs.length<=limit&&
    new Set(xs).size===xs.length&&xs.every(x=>pool.includes(x));
  function newProfile(){
    return {version:1,merit:0,earned:0,book:empty(),history:[],
      rulers:Object.fromEntries(lords.map(id=>[id,Number(id==='han')])),
      fields:Object.fromEntries(fields.map(id=>[id,0])),slots:1,
      plan:{pure:false,ruler:'han',field:'',picks:[],trials:[]},
      records:{normal:0,pure:0,marks:{}}};
  }
  const xp=a=>a?a.games*20+a.kills:0;
  const rank=a=>ranks.filter(need=>xp(a)>=need).length;
  function critAt(points){
    // 开篇的少量收集就能看见成长，后半程平滑收束，满谱使可会心伤害的均值提高 43.75%。
    const x=points/markTotal,progress=.6*Math.sqrt(x)+.4*x;
    return {points,rate:(5+20*progress)/100,mult:1.5+1.25*progress};
  }
  function mastery(p){
    const b=p.book;
    const seals=Object.values(b.heroes).reduce((n,a)=>n+rank(a),0);
    const collected=k=>Object.keys(b[k]).length;
    return {...critAt(seals+collected('heroes')+collected('bonds')+collected('awake')),seals};
  }
  const difficulty=ids=>ids.reduce((n,k)=>n+trials[k].bonus,100);
  const mask=ids=>trialKeys.reduce((n,id,i)=>ids.includes(id)?n|1<<i:n,0);
  const recordKey=s=>s.run?.pure===false?'normal':'pure';
  function priceFor(p,kind,id){
    if(kind==='slots')return p.slots===1?prices.slots:null;
    if(!['rulers','fields'].includes(kind)||!has(p[kind],id))return null;
    const n=p[kind][id];
    if(n===5)return null;
    return !n&&kind==='rulers'?rulers[id].price:prices[kind][n];
  }
  function purchase(p,kind,id){
    const price=priceFor(p,kind,id);
    if(price===null)return '已满级';
    if(p.merit<price)return '还差 '+(price-p.merit)+' 军功';
    if(kind==='slots')p.slots++;
    else p[kind][id]++;
    p.merit-=price;
    return '';
  }
  function equip(p,type,id){
    const plan=p.plan;
    if(type==='pure'&&typeof id==='boolean'){plan.pure=id;return '';}
    if(plan.pure)return '请先切回养成无尽';
    if(type==='ruler'&&lords.includes(id)&&p.rulers[id])plan.ruler=id;
    else if(type==='field'&&(id===''||fields.includes(id)&&p.fields[id]))plan.field=id;
    else if(type==='picks'&&writs.includes(id)){
      if(plan.picks.includes(id))plan.picks=plan.picks.filter(k=>k!==id);
      else if(plan.picks.length<p.slots)plan.picks.push(id);
      else return '请先点选已钦点的字撤下';
    }else if(type==='trials'&&trialKeys.includes(id)){
      if(p.earned<trials[id].unlock)return '再获 '+(trials[id].unlock-p.earned)+' 军功开启'+trials[id].name;
      plan.trials=trialKeys.filter(k=>plan.trials.includes(k)!==(k===id));
    }else return '尚未解锁';
    return '';
  }
  // 线索只源自实际拿到的字和已经入谱的姓名。即使两个字都见过，也只展示一个。
  function noteCards(run,cards){
    if(!run)return;
    const seen=run.seen??=[];
    for(const u of cards)if(u&&glyphs.includes(u.k)&&!seen.includes(u.k))seen.push(u.k);
  }
  function seenGlyphs(p,s){
    const known=new Set([...(p.seen||[]),...Array.from(Object.keys(p.book.heroes).join('')),...(s?.run?.seen||[])]);
    for(const u of s?.slots||[])if(u&&glyphs.includes(u.k))known.add(u.k);
    return known;
  }
  function clue(name,seen){
    if(seen.has(name[0]))return name[0]+'·□';
    if(seen.has(name[1]))return '□·'+name[1];
    return '';
  }
  function validProfile(p){
    if(!obj(p)||p.version!==1||!obj(p.plan)||!obj(p.book)||!obj(p.records)||!obj(p.records.marks))return false;
    if(p.seen!==undefined&&!unique(p.seen,glyphs))return false;
    if(!count(p.merit)||!count(p.earned)||!range(p.slots,1,2)||!Array.isArray(p.history)||
       !p.history.every(n=>range(n,1,0xffffffff))||new Set(p.history).size!==p.history.length)return false;
    const a=p.plan,r=p.records;
    if(!count(r.normal)||!count(r.pure)||!entries(r.marks).every(([k,n])=>String(+k)===k&&range(+k,1,15)&&count(n)))return false;
    let spent=p.slots===2?prices.slots:0;
    for(const [kind,allowed] of [['rulers',lords],['fields',fields]]){
      const table=p[kind];
      if(!obj(table)||Object.keys(table).length!==allowed.length)return false;
      for(const key of allowed){
        const n=table[key];
        if(!range(n,0,5))return false;
        if(n&&kind==='rulers')spent+=rulers[key].price;
        for(let i=0;i<n;i++)spent+=prices[kind][i];
      }
    }
    if(p.earned-p.merit!==spent||!p.rulers.han||typeof a.pure!=='boolean'||!lords.includes(a.ruler)||!p.rulers[a.ruler]||
       a.field!==''&&(!fields.includes(a.field)||!p.fields[a.field])||!unique(a.picks,writs,p.slots)||
       !unique(a.trials,trialKeys)||a.trials.some(id=>p.earned<trials[id].unlock))return false;
    const first=n=>range(n,1,p.history.length);
    for(const [section,keys] of entries(volumes)){
      const list=p.book[section];
      if(!obj(list)||!entries(list).every(([k,v])=>keys.includes(k)&&(section==='heroes'?
        obj(v)&&first(v.first)&&range(v.games,1,p.history.length)&&count(v.kills):first(v))))return false;
    }
    for(const b of bonds)if(p.book.bonds[b.name]&&(!p.book.heroes[b.a]||!p.book.heroes[b.b]))return false;
    return Object.keys(p.book.awake).every(n=>p.book.heroes[n]);
  }

  // 仅在战斗帧采样；预览、暂停试摆、撤销和冻结中的名字都不会增加出战。
  function noteFormation(game){
    const log=game.s.run?.log;
    const s=game.s;
    for(const t of game.towers)if(!t.disabled&&!s.war[t.k])W.tally(s,t.k);
    if(!log)return;
    let found=false;
    for(const t of game.towers)if(t.hero&&!t.disabled){
      if(!has(log.heroes,t.k)){log.heroes[t.k]=0;found=true;}
      if(t.awake&&!log.awake[t.k]){log.awake[t.k]=1;found=true;}
    }
    for(const {bond} of game.buffs)if(!log.bonds[bond.name]){log.bonds[bond.name]=1;found=true;}
    if(found)game.emit('discovery',{});
  }
  function noteKill(s,m,name){
    const log=s.run?.log;
    if(!log)return;
    if(name&&names.includes(name))log.heroes[name]=(log.heroes[name]||0)+1;
    if(m.k==='将')log.bosses[bosses[m.boss].name]=1;
  }
  function firstFinds(p,log){
    return Object.fromEntries(Object.keys(volumes).map(k=>[k,Object.keys(log[k]).filter(n=>!has(p.book[k],n))]));
  }
  const totalFinds=finds=>Object.values(finds).reduce((n,a)=>n+a.length,0);
  const baseLabels={time:'坚守',boss:'击退敌将',camp:'最长连营',awake:'觉醒名将'};
  const retireAt=60;
  function estimate(p,s){
    if(!s.run||s.phase==='setup')return null;
    const {trials,log}=s.run,finds=firstFinds(p,log);
    const parts={time:Math.floor((s.time+1e-7)/10),boss:4*s.defeated,
      camp:4*Math.max(0,(s.peakCamp||0)-1),awake:8*Object.keys(log.awake).length};
    const base=Object.values(parts).reduce((n,a)=>n+a,0);
    const first=entries(finds).reduce((n,[k,a])=>n+firstMerit[k]*a.length,0);
    const percent=difficulty(trials);
    const bonus=Math.floor(base*(percent-100)/100);
    return {finds,parts,first,base,bonus,percent,total:base+bonus+first};
  }
  // 同一地图种子的战局只可入账一次。导入旧进度、刷新战报和并行打开存档都不应叠加奖励。
  function settle(p,s,retreat=false){
    if(!s.run||s.phase!=='ended'&&!(retreat&&s.phase==='fight'&&s.time+1e-7>=retireAt))return null;
    if(p.history.includes(s.seed))return null;
    const bill=estimate(p,s),start=mastery(p),up=[],unlocked=[];
    const {log,trials:ids}=s.run,seconds=Math.floor(s.time+1e-7);
    const number=p.history.push(s.seed);
    p.seen=Array.from(seenGlyphs(p,s));
    for(const [name,kills] of entries(log.heroes)){
      const hero=p.book.heroes[name]??={first:number,games:0,kills:0};
      const prev=rank(hero);
      hero.games++;hero.kills+=kills;
      if(rank(hero)>prev)up.push({name,before:prev,now:rank(hero)});
    }
    for(const k of ['bonds','awake','bosses'])for(const name of bill.finds[k])p.book[k][name]=number;
    const old=p.earned;
    p.merit+=bill.total;p.earned+=bill.total;
    const record=recordKey(s);
    p.records[record]=Math.max(p.records[record],seconds);
    const marks=p.records.marks;
    if(ids.length){
      const key=mask(ids);
      for(const id of ids)if(seconds>=markTime&&!hasMark(p,id))unlocked.push(id);
      marks[key]=Math.max(marks[key]||0,seconds);
    }
    const opened=stages.filter(k=>old<trials[k].unlock&&p.earned>=trials[k].unlock);
    return {...bill,start,after:mastery(p),up,unlocked,opened};
  }
  function hasMark(p,id){
    const bit=mask([id]);
    return entries(p.records.marks).some(([k,t])=>(+k&bit)!==0&&t>=markTime);
  }
  const data={volumes,titles,ranks,markTotal,writs,trials,trialKeys,stages,fields,lords,prices,firstMerit,
    markTime,trialUnlock,baseLabels,retireAt,emptyLog:empty,newProfile,validProfile,unique,rank,xp,level,
    mastery,critAt,mask,hasMark,difficulty,recordKey,priceFor,purchase,equip,noteFormation,noteKill,
    firstFinds,totalFinds,estimate,settle,noteCards,seenGlyphs,clue};
  Object.assign(root.Changban,data);
})(globalThis);


/* --- expedition.js --- */
/* 开局规则与战场加成。分开抽牌、出兵、会心三套随机数；纯净局沿用旧版的每一次抽取。 */
(function(root){
  'use strict';
  const common=false;
  const C=root.Changban;
  const {unique,level,has,markTotal,writs,trialKeys,volumes,stepRandom,battlefields,LIFE}=C;

  function planFor(p,field,pure=p.plan.pure){
    const a=p.plan,ruler=pure?'han':a.ruler;
    return {pure,ruler,fixed:!pure&&!!a.field,rank:pure?1:p.rulers[ruler],
      fieldLevel:pure?1:p.fields[field]||1,
      picks:pure?[]:[...a.picks],trials:pure?[]:[...a.trials],
      points:pure?0:C.mastery(p).points};
  }
  const tactics=Object.fromEntries(Object.entries(battlefields).map(([key,source])=>
    [key,Array.from({length:5},(_,i)=>({...source,cd:source.cd-1.5*i}))]));
  function tacticFor(field,level,edict=false){
    const base=tactics[field][level-1];
    return edict?{...base,cd:base.cd*.75}:base;
  }
  function termsFor(s){
    const r=s.run,ids=r?.trials||[],lord=s.court?.ruler||'han';
    const powers=C.talents(r);
    return {...powers,hubStar:powers.rhyme?2:C.HUB_STAR,
      life:LIFE-Number(lord==='wei')-Number(ids.includes('frail')),guard:!ids.includes('exile'),
      bossRate:ids.includes('haste')?.85:1,cut:lord==='wuhou'?15:0,
      crit:r&&!r.pure?C.critAt(r.points):{rate:0,mult:1,points:0},
      get tactic(){return tacticFor(s.field,r?.fieldLevel||1,powers.edict);}};
  }
  // 地形使用独立随机流，在既有开局和四种基础地形之外加格。险道避开黄金格和开局枢纽。
  function extraTerrain(s){
    const {land,gold,edge}=C.mapStats(s.path);
    const rng={v:s.seed^0x62f15538},random=()=>stepRandom(rng,'v');
    const free=i=>!s.open[i]&&!s.ground[i];
    if(s.run.trials.includes('rock')){
      const safe=land.filter(i=>free(i)&&!gold.includes(i)&&!C.near[i].some(j=>s.slots[j]?.stele));
      const away=safe.filter(i=>!C.near[i].some(j=>s.open[j]));
      const pool=away.length?away:safe;
      const far=pool.filter(i=>!edge.includes(i));
      const i=C.pick(far.length?far:pool,random);
      if(i!==undefined)s.ground[i]='rock';
    }
    if(s.court.ruler==='wu'){
      const i=C.pick(edge.filter(free),random);
      if(i!==undefined)s.ground[i]=random()<.5?'focus':'high';
    }
  }
  // 只能对刚生成的空白状态执行一次。旧存档补记字谱时不重发牌、不替换国君或战场。
  function embark(s,p,legacy=false){
    if(s.run)return s;
    const pure=legacy||p.plan.pure;
    if(!pure&&p.plan.field)s.field=p.plan.field;
    const config=planFor(p,s.field,pure);
    s.run={...config,log:C.emptyLog(),critRng:(s.seed^0xa511e9b3)>>>0,crits:0};
    C.noteCards(s.run,s.slots);
    if(pure)return s;
    s.court.ruler=config.ruler;
    const terms=termsFor(s);
    s.food=C.startFood(config.rank);
    s.life=terms.life;
    if(config.ruler==='wu'||config.trials.includes('rock'))extraTerrain(s);
    const gift=config.ruler==='wu'?C.TOOL:config.ruler==='shu'?C.SHADOW:'';
    if(gift)s.slots[C.STASH]={k:gift,lv:1,id:++s.id};
    if(terms.cut)s.tactic=0;
    return s;
  }
  function validRun(s){
    const r=s.run;
    if(!r)return r===undefined&&(!s.court||s.court.ruler==='han');
    if(!s.court||!r.log||typeof r.pure!=='boolean'||r.ruler!==s.court.ruler||!level(r.rank)||!level(r.fieldLevel)||
      !unique(r.trials,trialKeys)||!unique(r.picks,writs,2)||!Number.isInteger(r.points)||r.points<0||r.points>markTotal||
      !Number.isInteger(r.critRng)||r.critRng<0||r.critRng>0xffffffff||!Number.isSafeInteger(r.crits)||r.crits<0)return false;
    if(r.seen!==undefined&&!unique(r.seen,C.glyphs))return false;
    if(r.hits!==undefined&&(!Number.isSafeInteger(r.hits)||r.hits<0||r.hits>s.draws*C.PACK||!r.picks.length&&r.hits))return false;
    if(r.built!==undefined&&(!C.talents(r).build||!Number.isInteger(r.built)||r.built<0||r.built>Math.min(2,s.dug)))return false;
    if(r.fixed!==undefined&&typeof r.fixed!=='boolean')return false;
    if(r.pure&&(r.fixed||r.rank!==1||r.ruler!=='han'||r.fieldLevel!==1||r.points||r.trials.length||r.picks.length||r.crits))return false;
    const terms=termsFor(s);
    if(s.life>terms.life||!terms.guard&&s.court.used)return false;
    let kills=0;
    for(const [k,allowed] of Object.entries(volumes)){
      const log=r.log[k];
      if(!log||typeof log!=='object'||Array.isArray(log))return false;
      for(const [name,v] of Object.entries(log)){
        if(!allowed.includes(name))return false;
        if(k==='heroes'){
          if(!Number.isSafeInteger(v)||v<0)return false;
          kills+=v;
        }else if(v!==1)return false;
      }
    }
    if(kills>s.kills||Object.keys(r.log.bosses).length>s.defeated)return false;
    if(C.bonds.some(b=>r.log.bonds[b.name]&&(!has(r.log.heroes,b.a)||!has(r.log.heroes,b.b))))return false;
    return Object.keys(r.log.awake).every(n=>has(r.log.heroes,n));
  }
  function planChanged(s,p){
    const intended=planFor(p,s.field);
    if(intended.fixed&&s.field!==p.plan.field)return true;
    return Object.keys(intended).some(k=>k==='fixed'?!!s.run.fixed!==intended.fixed:
      JSON.stringify(intended[k])!==JSON.stringify(s.run[k]));
  }
  const weight=3;
  function pickLetter(pool,picks,random){
    if(!picks?.length)return C.pick(pool,random);
    let total=0;
    for(const k of pool)total+=picks.includes(k)?weight:1;
    let roll=random()*total;
    for(const k of pool)if((roll-=picks.includes(k)?weight:1)<0)return k;
    return pool.at(-1);
  }
  function drawSoldier(picks,random){
    if(!picks?.includes('谋')&&!picks?.includes('索'))return C.pick(random()<.17?['谋','索']:C.frontline,random);
    const a=picks.includes('谋')?weight:1,b=picks.includes('索')?weight:1;
    const support=.085*(a+b);
    if(random()<support/(.83+support))return random()<a/(a+b)?'谋':'索';
    return C.pick(C.frontline,random);
  }
  const shadowChance=picks=>picks?.includes('影')?.013*weight/(.987+.013*weight):.013;
  const data={planFor,planChanged,tacticFor,termsFor,embark,validRun,pickLetter,drawSoldier,shadowChance,weight};
  Object.assign(root.Changban,data);
})(globalThis);


/* --- generals.js --- */
/* 武将只描述出招。伤害归属、持续效果和各自的计时器由战斗层统一处理。 */
(function(root){
  'use strict';
  const common=false;
  const C=root.Changban;
  const {point,dist2,pathAt,near,feat}=C;
  const alive=m=>m.hp>0;
  const inside=(a,b,r)=>dist2(a,b)<=r*r;
  const ahead=(a,b)=>b.d-a.d||a.id-b.id;
  const blood=(a,b)=>a.hp/a.max-b.hp/b.max||ahead(a,b);
  const around=(g,p,r)=>g.s.mobs.filter(m=>alive(m)&&inside(p,m,r));
  const line=(g,first,n,r)=>[first,...g.s.mobs.filter(m=>m!==first&&alive(m)&&Math.abs(m.d-first.d)<r)].slice(0,n);
  const crowd=(g,list,r)=>list.reduce((a,b)=>around(g,a,r).length>=around(g,b,r).length?a:b);
  const closest=(center,targets)=>targets.reduce((a,b)=>!a||dist2(center,b)<dist2(center,a)?b:a,null);
  const neighbors=(a,b)=>[a.left,a.right].some(i=>[b.left,b.right].some(j=>i===j||near[i].includes(j)));
  const front=xs=>xs.reduce((a,b)=>a.d>=b.d?a:b);
  const heroOf=xs=>xs.find(m=>m.k==='将')||xs[0];

  function arc(t,first,targets,cos){
    const vx=first.x-t.x,vy=first.y-t.y,n=Math.hypot(vx,vy);
    return targets.filter(m=>m===first||(m.x-t.x)*vx+(m.y-t.y)*vy>=cos*n*Math.sqrt(dist2(m,t)));
  }
  function* bounce(g,first,n,repeat=false){
    const hits=new Set();
    let last=first;
    // 每一弹结算后再找下一人，反复弹射时不浪费在已阵亡的目标上。
    for(let i=0;last&&i<n;i++){
      hits.add(last);
      yield last;
      const open=g.s.mobs.filter(m=>m!==last&&alive(m)&&inside(last,m,3.1));
      const fresh=open.filter(m=>!hits.has(m));
      last=closest(last,fresh)||(repeat&&(closest(last,open)||(alive(last)&&last)));
    }
  }
  function pierced(g,t,first){
    const dx=first.x-t.x,dy=first.y-t.y,len=Math.hypot(dx,dy)||1;
    const ux=dx/len,uy=dy/len;
    const along=m=>(m.x-t.x)*ux+(m.y-t.y)*uy;
    return g.s.mobs.filter(m=>alive(m)&&along(m)>0&&Math.abs((m.x-t.x)*uy-(m.y-t.y)*ux)<=.44)
      .sort((a,b)=>along(a)-along(b));
  }
  const distance=(t,m)=>1+.8*Math.min(1,Math.sqrt(dist2(t,m))/4.1);
  function breakHit(c,m){
    if(c.prey!==m.id){c.prey=m.id;c.breaks=0;}
    const power=1+.12*c.breaks;
    c.breaks=Math.min(10,c.breaks+1);
    return power;
  }

  // 追加齐射沿用真实普攻的索敌和被动。攻速计时由调用方维护。
  function heroStrike(g,t,list){
    const {s}=g,c=t.clock,d=t.def.style;
    let first=list[0],targets=[first],factor=1,pierce=false;
    switch(t.k){
      case '赵云':
        targets=line(g,first,2,1.95);pierce=true;
        c.dragon=Math.min(10,(c.dragon||0)+1);c.idle=0;
        feat(s,t,c.dragon,true);break;
      case '张飞':targets=arc(t,first,list,.2);break;
      case '关羽':targets=arc(t,first,list,-.35);break;
      case '李白':
        targets=inside(t,first,t.range)?around(g,first,1.13):[];
        if(!c.drunk)c.wine=Math.min(5,(c.wine||0)+1);
        break;
      case '李信':targets=list.slice().sort(blood).slice(0,2);break;
      case '岳飞':
        first=heroOf(list);targets=[first];factor=breakHit(c,first);break;
      case '白起':if(first.hp<=first.max*.5)factor=1.4;break;
      case '李广':factor=distance(t,first);pierce=t.awake?.5:false;break;
      case '张辽':
        first=list.find(m=>m.k==='疾')||first;targets=line(g,first,3,2);break;
      case '岳云':case '项羽':targets=around(g,first,.91);break;
      case '韩信':case '张良':targets=list.slice(0,2);break;
      case '李牧':case '李靖':targets=line(g,first,4,2.7);pierce=true;break;
      case '张角':case '杜牧':targets=Array.from(bounce(g,first,3));break;
    }
    if(targets.length)g.emit('attack',{t,targets,special:factor>1.6});
    for(const m of targets){
      if(!alive(m))continue;
      if(d==='pierce')m.armorBreak=Math.max(m.armorBreak,2.4);
      if(t.k==='李靖')m.noHeal=2;
      if(t.k==='杜甫')m.chill=g.duration(m,2);
      if(t.k==='张飞')g.stun(m,.16);
      if(d==='net'||d==='charge')m.slow=Math.max(m.slow,g.duration(m,1.3));
      if(t.k==='张辽'&&m.k==='疾')m.haste=0;
      // 岳云的三倍伤害只计在盾上。破盾后的余力按普通倍率结算。
      g.damageMob(m,t.damage,t,pierce,factor,false,'',false,t.k==='岳云'?3:1);
      if(t.k==='张良')m.mark=2;
    }
    if(t.k==='李白'&&c.drunk){
      const wave=t.awake?s.mobs.filter(alive):arc(t,first,around(g,t,t.range+.5),-.1);
      g.emit('swordWave',{t,targets:wave,first});
      for(const m of wave)g.damageMob(m,t.damage,t,true,c.versePower||.65);
    }
  }

  // 每个名将对应一个独立的技能。诗韵只作用于这次技能，持续伤害在布阵时记录倍率。
  const moves={
    赵云({g,t,c,list,p,hit}){
      c.dragon=10;c.idle=0;feat(g.s,t,10,true);
      p.targets=[];p.points=[];
      if(t.awake){
        p.points=g.s.path.map(point);
        p.targets=g.s.mobs.filter(alive);
        for(let i=0;i<7;i++)for(const m of p.targets)if(alive(m))hit(m,.96,true);
      }else{
        const leading=list.slice().sort(ahead);
        for(let i=0;i<7;i++){
          const m=leading.find(alive);
          if(!m)break;
          p.targets.push(m);p.points.push(pathAt(g.s.path,m.d+(i%2?-.54:.54)));
          hit(m,1.45,true);
        }
      }
    },
    岳云({g,t,list,p,hit}){
      p.center=crowd(g,list,1.6);
      p.targets=around(g,p.center,1.6);
      let shock=0;
      for(const m of p.targets){
        shock+=m.shield;feat(g.s,t,m.shield);g.shatter(m,t);
        if(t.awake){if(!m.armorBreak)shock+=m.armor;m.armorBreak=Math.max(5,m.armorBreak);}
        g.stun(m,1.4);
      }
      p.shock=shock;
      for(const m of p.targets){
        hit(m,3);
        if(shock&&alive(m))g.damageMob(m,shock,t,true,p.power);
      }
    },
    岳飞({g,t,c,list,p,hit}){
      const m=list.find(m=>m.k==='将')||list.reduce((a,b)=>a.hp>=b.hp?a:b);
      const factor=breakHit(c,m);
      const stacks=t.awake?c.breaks:0;
      const loss=(m.max-m.hp)*.12+m.max*.012*stacks;
      p.targets=[m];
      if(stacks){feat(g.s,t,stacks);c.breaks=0;p.stacks=stacks;}
      hit(m,6*factor,true);
      if(alive(m)&&loss)g.damageByLife(m,loss*p.power,t.k);
    },
    张飞({g,t,list,p,hit}){
      const r=(t.range+.35)*(t.awake?1.5:1);
      p.targets=around(g,t,r);p.r=r;
      // 以可触及的道路为落点，不让拉拢把敌军带过城门。
      const middle=crowd(g,list,1.4);
      const dest=Math.min(g.s.path.length-1.05,Math.round(middle.d));
      p.center=pathAt(g.s.path,dest);
      p.from=p.targets.map(m=>({x:m.x,y:m.y}));
      for(const m of p.targets){
        if(!m.rage){
          if(Math.abs(m.d-dest)>.01)feat(g.s,t);
          // 相邻的折返路段在里程上可能相差大半张地图。跨路拉到前面仅在
          // 眩晕期间生效，避免张飞替刚入场的敌人越过整道防线。
          if(Math.abs(dest-m.d)>2*r&&m.d<g.s.path.length-1)m.returnLane??=m.d;
          // 跨弯时沿里程插值会把有韧性的敌人送到弯道远端。聚拢统一落到
          // 同一格，韧性仍会缩短敌军被定身的时间。
          m.d=dest;
          Object.assign(m,pathAt(g.s.path,m.d));
        }
        g.stun(m,2.4);m.armorBreak=Math.max(4,m.armorBreak);
        if(t.awake){m.blocked=m.stun+3;m.haste=0;}
        hit(m,2.8);
      }
    },
    张辽({g,t,c,p,hit}){
      p.targets=g.s.mobs.filter(alive).sort(ahead).slice(0,t.awake?6:4);
      p.points=p.targets.map(m=>({x:m.x,y:m.y}));
      for(const m of p.targets){
        m.dread=g.duration(m,4);g.displace(m,2.4);hit(m,3.2);
      }
      feat(g.s,t,p.targets.length);
      if(t.awake)c.rapidMax=3;
    },
    张良({g,t,p}){
      const allies=g.towers.filter(a=>!a.disabled&&!a.def.support&&(t.awake||inside(t,a,2.6)));
      p.targets=allies;feat(g.s,t,allies.length);
      for(const a of allies){
        a.clock.rapid=Math.max(a.clock.rapid,4);
        if(a.hero&&a.k!==t.k)a.clock.skill=Math.max(0,a.clock.skill-1.5);
      }
      if(t.awake)for(const a of allies){
        const victims=g.targets(a);
        if(victims.length)g.attack(a,victims,true);
      }
    },
    张角({g,t,list,p,hit}){
      const start=list.find(m=>m.prep>0)||list[0];
      const route=bounce(g,start,t.awake?12:7,!!t.awake);
      p.targets=[];
      for(const m of route){
        const i=p.targets.length;
        p.targets.push(m);
        if(m.k==='将'&&m.prep>0){
          m.prep=0;m.cells=[];m.bossCd=g.bossDelay(g.bossDef(m));
          g.damageByLife(m,m.max*.1*p.power,t.k);
          p.punished=m;feat(g.s,t);
        }
        hit(m,2.1*(1+.15*i),true);
      }
    },
    李白({t,c,p}){
      // 敕令可能连续催发两次。续杯不会削弱已蓄满的剑气。
      c.versePower=Math.max(c.drunk?c.versePower:0,(.65+.1*(c.wine||0))*p.power);
      c.drunk=Math.max(c.drunk||0,3.5);
      c.extra=c.drunk-3.5;c.toasts=0;c.wine=0;
      p.targets=[t];
    },
    白起({g,t,p,hit}){
      p.targets=around(g,t,t.range+.32);
      for(const m of p.targets){
        hit(m,3.5);
        if(alive(m)&&m.hp/m.max<=(m.k==='将'?.12:.35)){
          g.damageMob(m,0,t,true,1,true);p.execute=true;
        }
      }
    },
    李广({g,t,list,p,hit}){
      const first=front(list);
      p.targets=pierced(g,t,first);
      p.target=first;
      for(const m of p.targets)hit(m,5*distance(t,m),!!t.awake);
      feat(g.s,t,p.targets.length);
      if(t.awake&&p.targets.length){
        const at=p.targets[0].d;
        p.turn=[pathAt(g.s.path,at),...g.s.path.slice(0,Math.ceil(at)).reverse().map(point)];
        for(const m of g.s.mobs)if(alive(m)&&m.d<at){
          hit(m,2.4*distance(t,m),true);feat(g.s,t);
        }
      }
    },
    李牧({g,t,list,p}){
      const r=t.awake?2.4:1.8,center=crowd(g,list,r);
      const z={style:'rain',x:center.x,y:center.y,r,ttl:4,tick:.5,dps:t.damage*1.44*p.power,
        fallen:0,owner:t.k,awake:!!t.awake};
      g.addZone(z);p.zone=z;p.targets=around(g,z,r);
      g.rain(z,t,p.targets);
    },
    李信({g,t,list,p,hit}){
      // 从射程内最靠近城门的敌人切入，沿来路杀向后续批次。
      const start=front(list).d;
      const road=g.s.mobs.filter(m=>alive(m)&&m.d<=start).sort(ahead);
      p.targets=[];p.rounds=0;
      for(let i=0;i<(t.awake?6:3);i++){
        const batch=[];
        while(road.length&&batch.length<5){
          const m=road.shift();
          if(alive(m))batch.push(m);
        }
        if(!batch.length)break;
        p.targets.push(...batch);p.rounds++;
        let kills=0;
        for(const m of batch)if(hit(m,3.4*(t.awake?1+i*.2:1),true))kills++;
        if(!kills)break;
      }
      feat(g.s,t,p.rounds,true);p.points=p.targets;
    },
    李靖({g,t,list,p,hit}){
      const army=g.s.mobs.filter(alive);
      p.targets=list.slice();
      if(t.awake){
        const more=army.filter(m=>!list.includes(m)).sort((a,b)=>dist2(t,a)-dist2(t,b));
        p.targets.push(...more.slice(0,Math.max(0,Math.ceil(army.length/2)-list.length)));
      }
      feat(g.s,t,p.targets.length);
      for(const m of p.targets){
        g.shatter(m,t);m.armorBreak=Math.max(5,m.armorBreak);m.chaos=5;
        m.weaken=Math.max(5,m.weaken);m.aura='';m.haste=0;
        if(t.awake)m.inspire=5;
      }
      g.wards();
      for(const m of p.targets)hit(m,2.5);
    },
    韩信({g,t,p}){
      p.zones=g.layMines(t,p.power);p.zone=p.zones[0];p.targets=[];
    },
    杜牧({g,t,p}){
      p.targets=around(g,t,t.range+.35);
      for(const m of p.targets)g.ignite(m,5,t.damage*1.25*p.power,!!t.awake,t);
    },
    杜甫({g,t,p}){
      const s=g.s;
      if(s.frozen.some(Boolean)){s.frozen.fill(0);g.pendingRefresh=true;}
      p.targets=[];
      for(const ally of g.towers){
        if(t.awake&&!ally.def.support)ally.clock.rapid=Math.max(ally.clock.rapid,3);
        if(!ally.hero||ally.k===t.k)continue;
        ally.clock.skill=Math.max(0,ally.clock.skill-2.5);
        if(t.awake||neighbors(t,ally)){
          if(!ally.clock.verse)feat(s,t);
          ally.clock.verse=true;p.targets.push(ally);
        }
      }
      if(t.awake)s.tactic=Math.max(0,s.tactic-3);
    },
    关羽({g,t,c,p,hit}){
      p.targets=around(g,t,t.range+.45);
      let bonus=0,boss=false;
      for(const m of p.targets)if(hit(m,4.2)){
        bonus+=t.awake?2:1;
        if(t.awake&&m.k==='将'){bonus+=15;boss=true;}
      }
      g.s.food+=bonus;p.bonus=bonus;feat(g.s,t,bonus);
      if(boss){c.skill=0;c.refunds=0;}
      else if(bonus&&(c.refunds||0)<3){c.refunds=(c.refunds||0)+1;c.skill*=.6;}
      else c.refunds=0;
    },
    项羽({g,t,p,hit}){
      p.targets=around(g,t,t.range+.3);
      p.from=p.targets.map(m=>({x:m.x,y:m.y}));
      for(const m of p.targets){hit(m,4);if(alive(m))g.displace(m,2.5,t.awake?.5:1);}
      const splashed=new Set();
      for(const m of p.targets)if(alive(m)){
        const group=around(g,m,1.1);
        if(group.length>1)for(const other of group)splashed.add(other);
      }
      for(const m of splashed)hit(m,1.65);
      feat(g.s,t,splashed.size);p.collisions=Array.from(splashed);
    }
  };

  function cast(g,t,list){
    const c=t.clock,d=t.def,ordered=!!c.order;
    c.skill=ordered?0:t.skillCd;
    if(ordered)delete c.order;
    const power=c.verse?1.25:1;
    delete c.verse;
    const p={t,targets:[],ordered,power,skillName:t.awake?.[0]||d.skillName,skillStyle:d.skillStyle};
    const hit=(m,n,pierce=false)=>g.damageMob(m,t.damage,t,pierce,n*power);
    moves[t.k]({g,t,c,list,p,hit});
    C.tally(g.s,t.k).casts++;
    g.emit('skill',p);
  }
  const api={heroStrike,cast};
  Object.assign(root.Changban,api);
})(globalThis);


/* --- battle.js --- */
/* 命中、击破、持续伤害和战斗时钟。所有战果只在这里结算一次，不依赖画面帧率。 */
(function(root){
  'use strict';
  const common=false;
  const C=root.Changban;
  const {point,dist2,pathAt,stepRandom,tally,feat,foes,bosses}=C;
  const alive=m=>m.hp>0;
  const inside=(a,b,r)=>dist2(a,b)<=r*r;
  const veteran=time=>Math.min(1,Math.max(0,(time-720)/600));
  const falling=(c,k,dt)=>{if(c[k])c[k]=Math.max(0,c[k]-dt);};
  class Battle{
    displace(m,amount,resist=1){
      if(m.rage)return;
      const push=amount*(1-m.tenacity*resist);
      if(m.returnLane!==undefined)m.returnLane=Math.max(0,m.returnLane-push);
      m.d=Math.max(0,m.d-push);
      Object.assign(m,pathAt(this.s.path,m.d));
    }
    duration(m,seconds){
      return seconds*(this.s.zones.some(z=>z.style==='rain'&&z.awake&&inside(m,z,z.r))?1.35:1);
    }
    stun(m,seconds){
      if(m.rage)return;
      m.stun=Math.max(m.stun,this.duration(m,seconds)*(1-m.tenacity));
      if(m.blocked)m.blocked=Math.max(m.blocked,m.stun+3);
    }
    rollCrit(){
      const {rate}=this.terms.crit;
      if(!rate||stepRandom(this.s.run,'critRng')>=rate)return false;
      this.s.run.crits++;
      return true;
    }
    burn(m,seconds,dps,trueFire=false,t=null){
      if(trueFire){m.fireLeft=seconds;m.fireRate=dps;return;}
      // 刀兵流血与东风、官渡火攻分开保存，以免相互抢走击破。
      m.burn=Math.max(m.burn,seconds);
      if(dps>=m.burnDps){
        if(t&&this.rollCrit()){
          dps*=this.terms.crit.mult;
          tally(this.s,t.k).crits++;
          this.emit('critical',{m,damage:0});
        }
        m.burnDps=dps;
        if(t?.hero)m.burnOwner=t.k;
        else delete m.burnOwner;
      }
    }
    ignite(m,left,dps,trueFire,t=null){
      if(!alive(m)||left<=1e-8)return false;
      const prev=m.flame;
      // 只接续原火剩余的时间。同一团火在两个目标之间传播不会重置五秒寿命。
      if(prev&&prev.dps>=dps&&prev.left>=left-1e-7)return false;
      if(t&&this.rollCrit()){
        dps*=this.terms.crit.mult;tally(this.s,t.k).crits++;this.emit('critical',{m,damage:0});
      }
      const stronger=!prev||dps>=prev.dps;
      m.flame={left:Math.max(left,prev?.left||0),tick:prev?.tick??1,
        dps:stronger?dps:prev.dps,trueFire:stronger?trueFire:prev.trueFire};
      return !prev;
    }
    spread(m,death=false){
      const f=m.flame;
      if(!f)return;
      const friends=this.s.mobs.filter(v=>v!==m&&alive(v)&&inside(m,v,death?2:1.2));
      const passed=[];
      for(const v of friends)if(!v.flame&&this.ignite(v,f.left,f.dps,f.trueFire))passed.push(v);
      if(passed.length)tally(this.s,'杜牧').feat+=passed.length;
      if(death||passed.length)this.emit('spread',{m,death,targets:passed});
      if(death)for(const v of friends)this.damageMob(v,f.dps*(f.trueFire?2:1),null,f.trueFire,1,false,'杜牧');
    }
    flames(m,dt){
      const f=m.flame;
      if(!f)return;
      const step=Math.min(dt,f.left);
      f.left=Math.max(0,f.left-step);f.tick-=step;
      this.damageMob(m,f.dps*step,null,f.trueFire,1,false,'杜牧');
      if(!alive(m))return;
      if(f.left<1e-8)delete m.flame;
      else if(f.tick<1e-8){f.tick+=1;this.spread(m);}
    }
    shatter(m,t){
      if(m.shield>0){tally(this.s,t.k).damage+=m.shield;m.shield=0;this.emit('shieldBreak',{m});}
    }
    damageMob(m,raw,t,pierce=false,bonus=1,execute=false,owner='',periodic=false,shieldMult=1){
      if(!alive(m))return false;
      const isBoss=m.k==='将';
      const crit=!!(!execute&&raw>0&&(t||periodic)&&this.rollCrit());
      let amount=raw*bonus;
      if(crit)amount*=this.terms.crit.mult;
      if(t){
        if(this.terms.hold&&m.d>=this.guardStart)amount*=1.45;
        if(isBoss)amount*=t.vsBoss;
        if(t.hunter&&(m.stun||m.slow||m.snare||m.exposed||m.dread||m.chill))amount*=1.55;
        if(t.piercing)pierce=true;
        if(t.k==='白起')amount*=1+C.furyBonus(t);
        if(t.k==='项羽'){
          amount*=1+.25*(C.LIFE-this.s.life);
          if(t.awake&&m.d>=(this.s.path.length-1)*.5)amount*=1.4;
        }
        if(m.mark)amount*=1.15;
      }
      if(pierce!==true&&!m.armorBreak&&!m.chaos)amount*=100/(100+m.armor*(pierce===.5?.5:1));
      if(m.weaken||m.chaos)amount*=1.4;
      if(m.wounds)amount*=1+.06*m.wounds;
      if(m.exposed)amount*=1.3;
      if(m.aura==='ward')amount*=.7;
      // 兼容旧档中尚未结束的伏击区域。
      if(this.s.zones.some(z=>z.style==='ambush'&&inside(m,z,z.r)))amount*=1.25;
      if(shieldMult>1&&m.shield)amount+=Math.min(amount*(shieldMult-1),m.shield*(1-1/shieldMult));
      if(execute)amount=m.hp+m.shield;
      return this.applyDamage(m,amount,t,bonus,t?.k||owner||'战法',crit,execute);
    }
    damageByLife(m,amount,owner='战法'){
      if(!alive(m))return false;
      // 战法在持久战中逐渐衰减。名将的破敌与天罚按各自固定比例扣除。
      if(owner==='战法')amount*=(m.aura==='ward'?.7:1)*(1-.5*veteran(this.s.time));
      return this.applyDamage(m,amount,null,1,owner);
    }
    applyDamage(m,amount,t=null,bonus=1,owner='',crit=false,execute=false){
      if(!alive(m))return false;
      const s=this.s,isBoss=m.k==='将',before=m.hp+m.shield,hadShield=m.shield>0;
      const key=t?.k||owner||'战法',row=tally(s,key);
      const absorbed=Math.min(m.shield,amount);
      m.shield-=absorbed;
      m.hp=Math.max(0,m.hp-(amount-absorbed));
      if(t?.k==='白起'&&t.awake&&m.hp/m.max<=(isBoss?.2:.4)){
        execute=execute||m.hp>0;
        m.hp=0;m.shield=0;
      }
      // 护盾由有到无的瞬间只报一次，含直接碎盾、伤害打穿与斩杀，供画面播放碎盾。不参与任何结算。
      if(hadShield&&m.shield===0)this.emit('shieldBreak',{m});
      // 盾和血分别按实际扣除量入账，包括斩杀的余血，不记录过量输出。
      const dealt=Math.max(0,before-(m.hp+m.shield));
      row.damage+=dealt;
      if(crit){row.crits++;this.emit('critical',{m,damage:dealt});}
      else if(t)this.emit('hit',{t,m,damage:dealt,special:bonus>=2});
      if(m.hp>0)return false;
      s.kills++;row.kills++;
      if(t?.k==='白起'){
        const c=t.clock;c.fury=(c.fury||0)+1;feat(s,t,c.fury,true);
        if(c.fury<=200&&c.fury%10===0)this.emit('charge',{t,text:'杀意 '+c.fury});
      }
      if(t?.k==='李白'&&t.clock.drunk){
        const c=t.clock;feat(s,t);c.toasts++;
        if(t.awake&&c.toasts%3===0&&c.extra<=1.5){c.extra+=.5;c.drunk+=.5;this.emit('charge',{t,text:'醉剑 +0.5'});}
      }
      for(const z of s.zones)if(z.style==='rain'&&z.fallen!==undefined&&inside(m,z,z.r)){
        if(++z.fallen%2===0)z.ttl+=.6;
      }
      if(m.inspire)for(const a of this.towers)if(!a.disabled&&!a.def.support&&inside(m,a,2.6))a.clock.rapid=Math.max(a.clock.rapid,2);
      const gain=foes[m.k].drop+(s.field==='官渡'&&s.kills%10===0?2:0);
      s.food+=gain;
      const recover=isBoss&&s.life<this.terms.life;
      if(isBoss){
        s.defeated++;
        if(recover){s.life++;if(this.terms.escort)this.pendingRefresh=true;}
        if(this.terms.cut)s.tactic=Math.max(0,s.tactic-this.terms.cut);
      }
      C.noteKill(s,m,key);
      this.emit('kill',{m,gain,recover,cut:!!(crit||execute),source:key});
      // 先记本次击破，再逐个结算殉爆。被多团火覆盖的目标只死亡一次。
      if(m.flame){
        if(this.detonations)this.detonations.push(m);
        else{
          this.detonations=[m];
          for(const v of this.detonations)this.spread(v,true);
          this.detonations=null;
        }
      }
      return true;
    }

    attack(t,list,extra=false){
      if(!list.length||t.disabled||t.def.support)return;
      const s=this.s,d=t.def,c=t.clock;
      if(!extra)c.wait=t.cd;
      c.strikes++;
      if(t.hero){C.heroStrike(this,t,list);return;}
      const first=(d.style==='charge'&&list.find(m=>m.k==='疾'))||list[0];
      const line=(n,r)=>[first,...s.mobs.filter(m=>m!==first&&alive(m)&&Math.abs(m.d-first.d)<r)].slice(0,n);
      let targets=[first],mult=1;
      if(d.style==='whirl')targets=s.mobs.filter(m=>alive(m)&&inside(first,m,c.strikes%3?1.15:1.6));
      if(d.style==='pierce')targets=line(4,2.7);
      if(d.style==='execute'&&first.hp/first.max<.35)mult=2.4;
      if(d.style==='charge')targets=line(3,2);
      this.emit('attack',{t,targets,special:mult>1.6});
      for(const m of targets){
        if(!alive(m))continue;
        if(d.style==='charge'){if(m.k==='疾')m.haste=0;m.slow=Math.max(m.slow,this.duration(m,1.8));this.displace(m,.24);}
        if(d.style==='whirl'&&c.strikes%3===0)this.burn(m,3,t.damage*.35,false,t);
        if(d.style==='pierce'){
          m.armorBreak=Math.max(m.armorBreak,2.4);
          const broken=Math.min(t.damage,m.shield*.5);
          if(broken){m.shield-=broken;tally(s,t.k).damage+=broken;}
        }
        this.damageMob(m,t.damage,t,d.style==='pierce',mult);
        if(d.style==='execute')m.mark=2;
      }
    }
    castSkill(t,list){
      if(t.disabled||!t.hero)return;
      if(t.k==='韩信'){
        if(!this.mineSpace(t))return;
      }else if(!list.length&&!(t.k==='杜甫'&&this.s.frozen.some(Boolean)))return;
      C.cast(this,t,list);
    }
    addZone(z){
      const zones=this.s.zones;
      if(zones.length>=38)zones.splice(zones.findIndex(a=>a.style!=='mine'),1);
      zones.push(z);
    }
    mineSpace(t){
      return t.coverage.length&&this.s.zones.filter(z=>z.style==='mine').length<(t.awake?6:4);
    }
    layMines(t,power){
      const s=this.s,added=[];
      const lanes=t.coverage.map(cell=>s.path.indexOf(cell));
      for(let i=0;i<(t.awake?2:1)&&this.mineSpace(t);i++){
        const mines=s.zones.filter(z=>z.style==='mine');
        const free=lanes.filter(d=>!mines.some(z=>z.lane===d));
        // 优先埋在迎面而来的敌军脚下，空场时沿道路错开，极窄弯道允许叠放。
        const lead=s.mobs.find(m=>alive(m)&&inside(m,t,t.range));
        const aim=lead?lead.d+.35:lanes[Math.floor(lanes.length/2)];
        const pool=free.length?free:lanes;
        const lane=pool.reduce((a,b)=>Math.abs(a-aim)<=Math.abs(b-aim)?a:b);
        const z={style:'mine',lane,...point(s.path[lane]),r:1.55,dps:t.damage*5*power,owner:t.k,awake:!!t.awake};
        this.addZone(z);added.push(z);
      }
      return added;
    }
    rain(z,t=null,targets=null){
      const victims=targets||this.s.mobs.filter(m=>alive(m)&&inside(m,z,z.r));
      for(const m of victims)if(alive(m)){
        if(z.fallen!==undefined){
          if((m.wounds||0)<6)tally(this.s,'李牧').feat++;
          m.wounds=Math.min(6,(m.wounds||0)+1);m.wound=3;
        }
        this.damageMob(m,z.dps*.5,t,true,1,false,z.owner,true);
      }
    }
    zones(dt){
      const s=this.s;
      for(const z of s.zones){
        if(z.style==='mine'){
          if(!s.mobs.some(m=>alive(m)&&Math.abs(m.d-z.lane)<=.55))continue;
          z.spent=true;tally(s,'韩信').feat++;
          this.emit('mine',{z});
          for(const m of s.mobs)if(alive(m)&&inside(m,z,z.r)){
            this.damageMob(m,z.dps,null,false,1,false,z.owner,true);
            m.exposed=this.duration(m,3);
            if(z.awake)this.displace(m,1);
          }
          continue;
        }
        z.ttl=Math.max(0,z.ttl-dt);z.tick=Math.max(0,z.tick-dt);
        if(z.tick<1e-8&&z.ttl>1e-8){
          z.tick=.5;
          if(z.style==='rain')this.rain(z);
          else for(const m of s.mobs)if(alive(m)&&inside(m,z,z.r))this.damageMob(m,z.dps*.5,null,false,1,false,z.owner,true);
        }
      }
      s.zones=s.zones.filter(z=>z.style==='mine'?!z.spent:z.ttl>1e-8);
    }
    wards(){
      const army=this.s.mobs;
      const wards=army.filter(m=>alive(m)&&!m.chaos&&bosses[m.boss]?.skill==='qin');
      for(const m of army)if(alive(m)){
        m.aura=m.k!=='将'&&!m.chaos&&wards.some(q=>inside(q,m,2.6))?'ward':m.haste&&!m.blocked&&!m.chaos?'haste':'';
      }
    }
    targets(t){
      const chase=t.k==='岳飞'&&t.awake,poet=t.k==='李白'&&t.awake&&t.clock.drunk;
      const list=this.s.mobs.filter(m=>alive(m)&&(inside(t,m,t.range)||chase&&m.k==='将'));
      if(!list.length&&poet){
        const first=this.s.mobs.find(alive);
        if(first)list.push(first);
      }
      return list;
    }
    fight(dt){
      const s=this.s;
      for(const t of this.towers){
        if(t.disabled||t.def.support)continue;
        const c=t.clock;
        if(t.k==='张辽'){
          c.crowd=0;
          for(const m of s.mobs)if(alive(m)&&inside(m,t,t.range))c.crowd++;
          falling(c,'rapidMax',dt);
        }
        if(t.k==='赵云'&&c.dragon&&!t.awake){
          c.idle=(c.idle||0)+dt;
          if(c.idle>=2){c.dragon--;c.idle-=.5;}
        }
        const rate=C.attackRate(t);
        falling(c,'drunk',dt);falling(c,'rapid',dt);falling(c,'wait',dt*rate);falling(c,'skill',dt);
        if(c.wait>0&&(!t.hero||c.skill>0))continue;
        const cast=t.hero&&!c.skill;
        const list=this.targets(t);
        if(cast){
          const global=t.k==='张辽'||t.k==='杜甫'||t.awake&&['赵云','李白','张良'].includes(t.k);
          let scope=global?s.mobs.filter(alive):list;
          if(t.k==='张飞'&&!list.length){
            const radius=(t.range+.35)*(t.awake?1.5:1);
            scope=s.mobs.filter(m=>alive(m)&&inside(m,t,radius));
          }
          // 中军可以远离道路。只要号令范围里有友军接敌，就能调度齐射。
          if(t.k==='张良'&&!scope.length&&!t.awake&&s.mobs.length){
            for(const ally of this.towers)if(ally!==t&&!ally.disabled&&!ally.def.support&&inside(t,ally,2.6)){
              scope=this.targets(ally);
              if(scope.length)break;
            }
          }
          if(scope.length||t.k==='韩信'||t.k==='杜甫'&&s.frozen.some(Boolean))this.castSkill(t,scope);
        }
        if(!c.wait)this.attack(t,cast?this.targets(t):list);
      }
    }
  }
  Object.assign(root.Changban,{Battle});
})(globalThis);


/* --- rules.js --- */
/* 规则层和渲染层通过事件连接。存档保存可重放的独立随机序列和每个组合的独立时钟。 */
(function(root) {
  'use strict';
  const common=false;
  const C=root.Changban;
  const {FIELD,SIZE,PACK,STASH,SHADOW,STEP,VERSION,LIFE,TOOL,MAX_STAR,point,forward,dist2,has,pick,shuffle,stepRandom,
    pathAt,connected,newMap,soldiers,heroes,frontline,glyphs,partners,foes,bosses}=C;
  const kind=k=>k===TOOL?'tool':k===SHADOW?'shadow':has(soldiers,k)?'soldier':has(partners,k)?'glyph':'';
  // 前十批沿用原价，后续平均每批涨 1.7。五张里兵、字、工具的总体比例不随时间变。
  const levelCost=n=>20+2*n+Math.floor(n/5)-Math.floor(Math.max(0,n-10)/2);
  const ramp=(t,from,to)=>Math.max(0,Math.min(1,(t-from)/(to-from)));
  const veteran=t=>ramp(t,720,1320);
  function growthAt(t,boss=false) {
    // 前 1 分钟布防，中段先施压。6 分钟起让出合星窗口，13 分钟后再加速。
    const base=(1+t/170)**1.5*Math.exp(Math.min(110,t/285));
    const middle=ramp(t,60,210)*(1-ramp(t,210,420));
    return base*(1+.16*middle)*(1-.38*ramp(t,360,700))*
      (boss?1-.08*ramp(t,100,360):1)*(1+.65*ramp(t,780,1080));
  }
  const power=[0,1,1.77,3.1,5.35,9.1,15.45,26];
  const token=(k,id,lv=1)=>({k,id,lv});
  const mergeable=(a,b)=>!!a&&!!b&&a.k!==TOOL&&a.k===b.k&&a.lv===b.lv&&a.lv<MAX_STAR;
  const alive=m=>m.hp>0;
  const inside=(a,b,r)=>dist2(a,b)<=r*r;

  function fresh(seed,profile=null) {
    seed=seed>>>0||1;
    const bag={v:seed},random=()=>stepRandom(bag,'v');
    for(let i=0;i<6;i++)random();
    const map=newMap(random),{path,open,starts}=map;
    const battlefield=C.generate(map,random);
    const slots=Array(SIZE).fill(null);
    let id=0;
    const give=(i,k)=>{slots[i]=token(k,++id);};
    const first=pick(['赵云','岳飞','张飞','岳云','关羽','项羽','李白','白起','韩信','李牧'],random);
    const which=random()<.5?0:1;
    give(starts[which],first[which]);
    give(starts[2],pick(['刀','枪','骑'],random));
    give(starts[3],'弓');
    const hand=['弓',pick(frontline,random),pick(frontline,random),
      random()<.36?first[1-which]:pick(glyphs,random),random()<.44?TOOL:pick(frontline,random)];
    shuffle(hand,random).forEach((k,i)=>give(FIELD+i,k));
    const s={
      ...battlefield,court:C.newCourt(),war:{},ver:VERSION,seed,phase:'setup',path,open,slots,id,clocks:{},
      drawRng:bag.v,enemyRng:(seed^0x135a981d)>>>0,food:22,draws:0,dry:0,dug:0,merges:0,
      time:0,life:LIFE,kills:0,defeated:0,peakCamp:0,peakAwake:0,mobs:[],zones:[],frozen:Array(FIELD).fill(0),
      spawnIn:0,freeIn:5,nextId:0,bossAt:54+Math.floor(random()*9),bossId:Math.floor(random()*bosses.length)
    };
    C.placeStele(s);
    return profile?C.embark(s,profile):s;
  }

  // 按方向枚举“边”，不标记字已使用。一个交叉点可同时是多个名字的首字或末字。
  function formation(slots,path,state={}) {
    const towers=[],byCell=Array.from({length:FIELD},()=>[]);
    function add(i,j) {
      const a=slots[i],b=slots[j],hero=i!==j,k=hero?a.k+b.k:a.k;
      const def=hero?heroes[k]:soldiers[k];
      if(!def)return;
      const p=point(i),q=point(j);
      const avg=(a.lv+b.lv)/2;
      const t={left:i,right:j,k,hero,def,key:hero?a.id+'.'+b.id:String(a.id),
        x:(p.x+q.x)/2,y:(p.y+q.y)/2,vertical:p.x===q.x&&hero,
        range:def.range,damage:def.atk*(power[a.lv]+power[b.lv])/2,
        cd:def.cd/(1+.053*(avg-1)),skillCd:hero?def.skillCd/(1+.052*(Math.min(a.lv,b.lv)-1)):0};
      // 升星后的原始数值。羁绊、地形、连营和支援的净增量据此显示。
      t.base={damage:t.damage,range:t.range,cd:t.cd,skillCd:t.skillCd};
      towers.push(t);byCell[i].push(t);if(i!==j)byCell[j].push(t);
    }
    for(let i=0;i<FIELD;i++){
      const a=slots[i];
      if(!a)continue;
      if(has(soldiers,a.k))add(i,i);
      else if(has(partners,a.k))for(const j of forward(i)){
        if(slots[j]&&has(heroes,a.k+slots[j].k))add(i,j);
      }
    }
    return C.evaluate(towers,byCell,slots,path,state,C.termsFor(state));
  }
  function validate(s) {
    if(!s||s.ver!==VERSION||!['setup','fight','ended'].includes(s.phase))return false;
    const uint=x=>Number.isSafeInteger(x)&&x>=0;
    const nums=(o,keys)=>o&&keys.every(k=>Number.isFinite(o[k])&&o[k]>=0&&o[k]<1e90);
    if(!['seed','drawRng','enemyRng','id','food','draws','dry','dug','merges','life','kills','defeated','nextId','bossId'].every(k=>uint(s[k])))return false;
    if([s.peakCamp,s.peakAwake].some(v=>v!==undefined&&(!uint(v)||v>FIELD*2)))return false;
    if(!s.seed||s.seed>0xffffffff||s.life>LIFE||(s.life===0)!==(s.phase==='ended')||s.bossId>=bosses.length)return false;
    if(!nums(s,['time','spawnIn','freeIn','bossAt'])||!connected(s.path)||s.path.length<20)return false;
    if(s.court!==undefined&&!C.validCourt(s.court,s.path.length-1))return false;
    if(!C.validRun(s))return false;
    const array=(v,n)=>Array.isArray(v)&&v.length===n;
    if(!array(s.open,FIELD)||!s.open.every(v=>typeof v==='boolean')||s.path.some(i=>s.open[i]))return false;
    if(!has(C.battlefields,s.field)||typeof s.field!=='string'||!nums(s,['tactic']))return false;
    if(!array(s.ground,FIELD)||!s.ground.every((v,i)=>typeof v==='string'&&(!v||
      has(C.terrain,v)&&!s.path.includes(i)&&(!s.open[i]||!['rock','chest'].includes(v)))))return false;
    if(!array(s.frozen,FIELD)||!s.frozen.every(v=>Number.isFinite(v)&&v>=0))return false;
    if(!array(s.slots,SIZE)||!s.clocks||typeof s.clocks!=='object')return false;
    const ids=new Set();
    for(const [i,u] of s.slots.entries()) {
      if(u===null)continue;
      if(!u||typeof u.k!=='string'||!kind(u.k)||!uint(u.id)||u.id<1||u.id>s.id||ids.has(u.id))return false;
      if(!uint(u.lv)||u.lv<1||u.lv>MAX_STAR||u.k===TOOL&&u.lv!==1)return false;
      if(u.writ!==undefined&&(u.writ!==u.k||!s.run?.picks.includes(u.writ)))return false;
      if(i<FIELD&&(!s.open[i]||u.k===TOOL))return false;
      ids.add(u.id);
    }
    if(!Object.values(s.clocks).every(c=>nums(c,['wait','skill','rapid'])&&uint(c.strikes)&&
        (c.order===undefined||c.order===true&&C.talents(s.run).order&&c.skill===0)))return false;
    if(!Array.isArray(s.zones)||s.zones.length>40||!s.zones.every(z=>C.validZone(z,s.path))||s.zones.filter(z=>z.style==='mine').length>6)return false;
    if(!Array.isArray(s.mobs)||s.mobs.length>512||!C.validCombat(s))return false;
    return s.mobs.every(m=>m&&typeof m.k==='string'&&has(foes,m.k)&&
      nums(m,['id','hp','max','d','speed','slow','stun','shield','armorBreak','bossCd','rage','prep','haste',
        'burn','burnDps','weaken','armor','tenacity','pulse','snare','ropeSlow','mark','fireLeft','fireRate'])&&m.tenacity<=1&&m.hp>0&&m.hp<=m.max&&m.d<s.path.length-1&&m.speed>0&&
      Array.isArray(m.cells)&&m.cells.every(i=>uint(i)&&i<FIELD)&&
      (m.k==='将'?uint(m.boss)&&m.boss<bosses.length:m.boss===-1));
  }

  // 只在读档时将 v1.0 的格式 4 转为格式 5。旧档保留，地形不消耗抽牌和出兵的随机序列。
  function loadSave(s) {
    if(validate(s))return s;
    if(s?.ver!==4||VERSION!==5||!Array.isArray(s.slots)||s.slots.length!==STASH||
      !Array.isArray(s.mobs)||s.mobs.length>512)return null;
    const oldBosses=['lubu','dongzhuo','caocao','sima','qin'];
    const remap=i=>Number.isInteger(i)?bosses.findIndex(b=>b.skill===oldBosses[i]):-1;
    const next={...s,ver:VERSION,slots:[...s.slots,null],ground:Array(FIELD).fill(''),field:'官渡',tactic:16,
      bossId:remap(s.bossId),mobs:s.mobs.map(m=>({...m,boss:m?.k==='将'?remap(m.boss):m?.boss,
        snare:0,ropeSlow:0,mark:0,fireLeft:0,fireRate:0}))};
    if(!validate(next))return null;
    const rng={v:s.seed};
    return {...next,...C.generate(next,()=>stepRandom(rng,'v'))};
  }

  class Game extends C.Battle {
    constructor(seed=Date.now(),emit=()=>{},state=null,profile=null) {
      super();
      this.s=validate(state)?state:fresh(seed,profile);
      // 兼容上个版本的在途战局。只给缺少新字段的旧档补一次虎符。
      this.s.court??=C.newCourt();
      if(!this.s.war){this.s.war={};if(this.s.phase==='fight')this.s.trackedFrom=this.s.time;}
      if(profile&&!this.s.run)C.embark(this.s,profile,true);
      this.terms=C.termsFor(this.s);
      this.emit=emit;
      this.road=new Set(this.s.path);
      this.rebuild();
      for(const m of this.s.mobs)Object.assign(m,pathAt(this.s.path,m.d));
    }
    rebuild(after=formation(this.s.slots,this.s.path,this.s)) {
      Object.assign(this,after);
      const s=this.s,prev=s.clocks;
      s.clocks={};
      for(const t of this.towers){
        // 两将共用同一枚字也不能互相重置普攻或技能冷却。
        t.clock=s.clocks[t.key]=prev[t.key]||{wait:s.phase==='fight'?.28:0,skill:t.skillCd*.55,rapid:0,strikes:0};
      }
      // 暂时移走白或起再复位，仍是同一对实体牌。保留杀意，不能借重排复制给另一将。
      for(const [key,old] of Object.entries(prev))if(old.fury&&!s.clocks[key]){
        const [a,b]=key.split('.').map(Number);
        if(s.slots.some(u=>u?.id===a&&u.k==='白')&&s.slots.some(u=>u?.id===b&&u.k==='起'))
          s.clocks[key]=old;
      }
      this.checkLog=true;
      this.awakeCount=this.towers.filter(t=>t.awake).length;
      this.locked=s.open.filter((v,i)=>!v&&this.onLand(i)).length;
    }
    refreshField(){
      this.rebuild();
      this.emit('fieldChanged',{});
    }
    get telegraph(){
      return this.s.mobs.find(m=>m.hp>0&&m.prep>0&&m.cells.length);
    }
    bossDef(m){return bosses[m.boss];}
    useTactic(){
      const cast=C.useTactic(this);
      if(cast&&this.pendingRefresh){this.pendingRefresh=false;this.refreshField();}
      return cast;
    }
    get guardStart(){return this.terms.hold?Math.ceil((this.s.path.length-1)*.75):Infinity;}
    get buildsLeft(){return this.terms.build?2-(this.s.run.built||0):0;}
    get rebateDue(){return this.terms.rebate&&(this.s.draws+1)%3===0;}
    get ruler(){return C.rulers[this.s.court.ruler];}
    get cost(){
      const n=this.s.draws,price=levelCost(n);
      if(this.s.court.ruler!=='wei')return price;
      return n<10?20:Math.min(price,20+4*(n-9));
    }
    bossDelay(def){return def.cd*this.terms.bossRate;}
    get active(){return this.s.phase!=='ended';}
    get boss(){return this.s.mobs.find(m=>m.k==='将'&&alive(m));}
    get risk(){return Math.max(0,this.s.bossAt-this.s.time);}
    get ready(){return this.towers.some(t=>!t.def.support&&!t.disabled&&t.coverage.length);}
    onLand(i){return Number.isInteger(i)&&i>=0&&i<FIELD&&!this.road.has(i)&&this.s.ground[i]!=='rock';}
    available(i){return Number.isInteger(i)&&i>=0&&i<SIZE&&(i>=FIELD||this.s.open[i]);}
    random(){return stepRandom(this.s,'drawRng');}
    traffic(){return stepRandom(this.s,'enemyRng');}
    drawType(tools=0) {
      const s=this.s;
      if(this.locked>tools&&(s.dry>=11||this.random()<.115)){
        s.dry=0;return TOOL;
      }
      s.dry++;
      const picks=s.run?.picks;
      if(this.random()<C.shadowChance(picks))return SHADOW;
      if(this.random()>=.185)return C.drawSoldier(picks,()=>this.random());
      // 先抽中一张字牌才有机会偏向已出战的组合。不会补出第一个武将。
      const phase=ramp(s.time,90,360);
      if(phase>0&&this.random()<.32*phase){
        const choices=[];
        for(const t of this.towers)if(t.hero&&!t.disabled){
          for(const i of [t.left,t.right]){
            const u=s.slots[i];
            if(t.hubs.includes(i)&&u.lv<this.terms.hubStar)choices.push(u.k,u.k,u.k);
            else for(const name of partners[u.k])if(name!==t.k)choices.push(name.replace(u.k,''));
          }
        }
        if(choices.length)return C.pickLetter(choices,picks,()=>this.random());
      }
      const pool=this.random()<.22+.1*phase?['张','李','岳','飞','云','白','羽','信','牧']:glyphs;
      return C.pickLetter(pool,picks,()=>this.random());
    }
    recruit() {
      const s=this.s;
      if(!this.active)return '本局已结束';
      if(s.food<this.cost)return '桃子不足，击破敌军可获得补给';
      const price=this.cost;
      let tools=Number(s.slots[STASH]?.k===TOOL);
      const cards=[],twoStar=.27*ramp(s.time,150,480);
      for(let i=0;i<PACK;i++) {
        const k=this.drawType(tools);
        if(k===TOOL)tools++;
        const lv=twoStar>0&&has(partners,k)&&this.random()<twoStar?2:1;
        cards.push(token(k,++s.id,lv));
      }
      const due=this.rebateDue,refund=due?Math.floor(price/2):0;
      const chosen=u=>s.run?.picks.includes(u.k);
      const hits=cards.filter(chosen);
      const trained=[];
      if(due&&this.terms.drill){
        // 先抽满五张，再按钦点优先与原有次序升星，不改概率和随机序列。
        for(const u of [...hits,...cards.filter(u=>!chosen(u))]){
          if(u.k===TOOL||u.k===SHADOW||u.lv>=MAX_STAR)continue;
          u.lv++;trained.push(u);
          if(trained.length===2)break;
        }
      }
      s.slots.splice(FIELD,PACK,...cards);s.food+=refund-price;s.draws++;
      for(const u of hits)u.writ=u.k;
      if(hits.length)s.run.hits=(s.run.hits||0)+hits.length;
      C.noteCards(s.run,cards);
      this.emit('draw',{price,cards,refund,hits,trained});
      if(due)this.emit('perk',{key:'rebate',refund,trained});
      return '';
    }
    probe(a,b) {
      const s=this.s,from=s.slots[a],to=s.slots[b];
      if(!this.active||!this.available(a)||!from||!Number.isInteger(b)||b<0||b>=SIZE||a===b)return {error:'请选择另一格'};
      if(from.stele)return {error:'古碑固定在此，可向碑上合星'};
      if(to?.stele&&from.k!==SHADOW&&!mergeable(from,to))return {error:'古碑不可换位，仅收同字同星牌'};
      if(this.road.has(b))return {error:'行军道路不能布阵'};
      if(s.ground[b]==='rock')return {error:'山石无法开挖'};
      if(from.k===TOOL&&b<FIELD) {
        if(s.open[b])return {error:'这个阵位已经开放'};
        // 预览和实际落铲用同一个判定。划过普通地时不消耗筑台次数。
        const dig={type:'dig',a,b};
        if(this.buildsLeft&&!s.ground[b])dig.built=true;
        return dig;
      }
      if(!this.available(b))return {error:'先用铲子开格'};
      if(a<FIELD&&to?.k===TOOL)return {error:'铲子只能用来开地'};
      const slots=s.slots.slice();
      let type=to?'swap':'move';
      if(from.k===SHADOW&&to&&to.k!==SHADOW&&to.k!==TOOL){
        if(from.lv!==to.lv)return {error:'影只能复制同星牌'};
        type='copy';slots[a]=token(to.k,from.id,from.lv);
      }else if(mergeable(from,to)){
        type='merge';slots[a]=null;slots[b]={...to,lv:to.lv+1};
      }else{
        slots[a]=to;slots[b]=from;
      }
      const after=formation(slots,s.path,s);
      const missing=(t,arr)=>t.hero&&!arr.some(u=>u.key===t.key);
      const formed=after.towers.filter(t=>missing(t,this.towers));
      const lost=this.towers.filter(t=>missing(t,after.towers));
      return {type,a,b,slots,after,formed,lost};
    }
    put(a,b) {
      const r=this.probe(a,b);
      if(r.error)return r;
      const s=this.s,source=s.slots[a];
      const previous={camps:new Map(this.towers.filter(t=>t.hero).map(t=>[t.key,t.camp])),
        bonds:this.buffs.map(p=>p.bond.name),
        awake:this.towers.filter(t=>t.awake).map(t=>t.key)};
      if(r.type==='dig'){
        s.slots[a]=null;s.open[b]=true;s.dug++;
        if(r.built){
          s.ground[b]='high';s.run.built=(s.run.built||0)+1;
          this.emit('perk',{key:'build',cell:b});
        }
        if(s.ground[b]==='chest'){
          r.treasure=Math.floor(this.cost/2);s.food+=r.treasure;
          s.tactic=Math.max(0,s.tactic-8);s.ground[b]='';
        }
      }else{
        s.slots=r.slots;
        if(r.type==='merge'){
          s.merges++;
          // 如果把出战中的白或起拖去合星，杀意随这枚字迁到存活的牌上。
          // 两对相同的组合合成一对时取较高层数，不能通过反复拆装复制层数。
          const keep=s.slots[b];
          if(keep.k==='白'||keep.k==='起'){
            const part=keep.k==='白'?0:1;
            for(const [key,c] of Object.entries(s.clocks))if(c.fury){
              const ids=key.split('.').map(Number);
              if(ids[part]!==source.id)continue;
              ids[part]=keep.id;
              const moved=ids.join('.');
              if(s.clocks[moved])s.clocks[moved].fury=Math.max(s.clocks[moved].fury||0,c.fury);
              else s.clocks[moved]=c;
              delete s.clocks[key];
            }
          }
        }
      }
      this.rebuild(r.after);
      this.emit(r.type,r);
      const newBonds=this.buffs.filter(p=>!previous.bonds.includes(p.bond.name));
      const awakened=this.towers.filter(t=>t.awake&&!previous.awake.includes(t.key));
      // 新连成的小队也有自己的反馈，不能总是把特效画在全场最大的一队上。
      const group=this.groups.find(team=>team.length>1&&team.some(t=>(previous.camps.get(t.key)||1)<team.length));
      if(group||newBonds.length||awakened.length)this.emit('formation',{newBonds,awakened,group});
      return r;
    }
    start() {
      if(this.s.phase!=='setup'||!this.ready)return false;
      this.s.phase='fight';this.spawn();this.emit('start',{});return true;
    }
    spawn(boss=false,forced=null,atDist=0) {
      const s=this.s,t=s.time,roll=this.traffic();
      const k=forced||(boss?'将':t>83&&roll<.09?'医':t>33&&roll<.28?'盾':t>15&&roll<.5?'疾':'卒');
      const def=foes[k],idx=boss?s.bossId:-1,leader=bosses[idx];
      const growth=growthAt(t,boss);
      const hp=Math.round(growth*def.hp*(leader?.hp??1));
      const speed=def.speed*(leader?.speed??1)*(1+.36*(1-Math.exp(-t/315)))*(s.path.length/39)**.41;
      const d=Math.max(0,Math.min(s.path.length-1.5,atDist));
      const m={k,id:++s.nextId,boss:idx,d,hp,max:hp,speed,armor:leader?.armor??def.armor,tenacity:def.tenacity+(1-def.tenacity)*.4*veteran(t),
        slow:0,stun:0,shield:k==='盾'?Math.round(hp*.2):0,armorBreak:0,haste:0,rage:0,aura:'',
        burn:0,burnDps:0,fireLeft:0,fireRate:0,weaken:0,mark:0,snare:0,ropeSlow:0,pulse:k==='医'?4:5,bossCd:boss?this.bossDelay(leader)*.64:0,prep:0,cells:[],...pathAt(s.path,d)};
      s.mobs.push(m);
      if(boss){
        s.bossAt=t+56+Math.floor(this.traffic()*13);
        s.bossId=(idx+1+Math.floor(this.traffic()*(bosses.length-1)))%bosses.length;
        this.emit('boss',{mob:m});
      }
      if(!forced)s.spawnIn=(.6+1.18*Math.exp(-t/260))*(.82+.36*this.traffic())*(boss?1.45:1);
      return m;
    }
    windUp(boss,def) {
      boss.prep=def.wind;
      boss.cells=C.targetCells(this,def.skill);
      this.emit('warning',{boss,name:def.tag,cells:boss.cells});
    }
    triggerBossSkill(boss,dt) {
      const s=this.s,def=bosses[boss.boss],skill=def.skill;
      if(boss.prep<=0) {
        boss.bossCd=Math.max(0,boss.bossCd-dt);
        if(!boss.bossCd)this.windUp(boss,def);
        return;
      }
      boss.prep=Math.max(0,boss.prep-dt);
      if(boss.prep>0)return;
      boss.bossCd=this.bossDelay(def);
      const p={boss,skill,name:def.tag,cells:boss.cells,hitCells:C.atRisk(s.slots,skill,boss.cells)};
      if(skill==='lubu'){
        p.from={x:boss.x,y:boss.y};
        if(!boss.blocked){boss.d=Math.min(s.path.length-1,boss.d+3.3);boss.rage=2;}
        boss.stun=boss.slow=0;
        p.to=pathAt(s.path,boss.d);Object.assign(boss,p.to);
      }else if(skill==='dongzhuo'){
        boss.shield=Math.min(boss.max*.5,boss.shield+Math.ceil(boss.max*.21));
      }else if(skill==='caocao'){
        for(const [i,k] of ['疾','疾','盾'].entries())this.spawn(false,k,boss.d+.6-i*.66);
        for(const m of s.mobs)if(inside(boss,m,3.1)&&!m.chaos&&!m.blocked)m.haste=4;
      }else if(['sima','riot','blaze','howl'].includes(skill)){
        C.disrupt(this,skill,boss.cells);
      }else if(skill==='qin'){
        const victims=s.mobs.filter(m=>m.k!=='将'&&alive(m)&&inside(boss,m,3.4)).slice(0,3);
        p.lines=victims;
        for(const m of victims){
          m.hp=0;boss.hp=Math.min(boss.max,boss.hp+boss.max*.07);
          boss.speed*=1.12;
        }
      }
      boss.cells=[];
      this.emit('bossSkill',p);
    }
    march(dt) {
      const s=this.s;
      // 本帧新传出的火从下一帧开始计时，保证前后相邻两人接火的时长一致。
      if(s.mobs.some(m=>m.flame)){
        const burning=s.mobs.filter(m=>m.flame);
        for(const m of burning)if(alive(m))this.flames(m,dt);
      }
      for(const m of s.mobs) {
        if(!alive(m))continue;
        if(m.fireLeft>0){
          this.damageByLife(m,m.fireRate*Math.min(dt,m.fireLeft));
          m.fireLeft=Math.max(0,m.fireLeft-dt);
        }
        if(m.burn>0){
          this.damageMob(m,m.burnDps*Math.min(dt,m.burn),null,false,1,false,m.burnOwner||'刀');
          m.burn=Math.max(0,m.burn-dt);
          if(!m.burn){m.burnDps=0;delete m.burnOwner;}
        }
        if(!alive(m))continue;
        if(m.k==='将'&&!m.stun&&(!m.dread||m.prep))this.triggerBossSkill(m,dt);
        if(m.k==='医'||m.k==='疾'){
          m.pulse=Math.max(0,m.pulse-dt);
          if(!m.pulse){
            if(m.k==='医'){
              m.pulse=4;if(m.chaos)continue;
              for(const other of s.mobs)if(other!==m&&alive(other)&&!other.burn&&!other.fireLeft&&!other.flame&&!other.noHeal&&!other.chaos&&inside(m,other,2))
                other.hp=Math.min(other.max,other.hp+other.max*.08*(other.chill?.65:1));
              this.emit('heal',{m});
            }else{m.pulse=5;if(!m.blocked&&!m.chaos)m.haste=1.3;}
          }
        }
      }
      this.wards();
      for(const m of s.mobs){
        if(!alive(m))continue;
        for(const rope of this.ropes)if(rope.crossing.some(n=>Math.abs(m.d-n)<.48)){
          if(!m.snare)this.emit('snare',{m});
          m.snare=this.duration(m,2.4);m.ropeSlow=Math.max(m.ropeSlow,rope.slow);
        }
        if(!m.snare)m.ropeSlow=0;
        if(!m.stun&&!m.prep)m.d+=dt*C.marchSpeed(s,m);
        for(const k of ['slow','stun','haste','rage','armorBreak','weaken','mark','snare',
          'chill','wound','dread','blocked','noHeal','exposed','chaos','inspire'])if(m[k])m[k]=Math.max(0,m[k]-dt);
        if(!m.stun&&m.returnLane!==undefined){
          m.d=m.returnLane;
          delete m.returnLane;
        }
        if(!m.wound&&m.wounds)m.wounds=0;
        Object.assign(m,pathAt(s.path,m.d));
      }
      s.mobs.sort((a,b)=>b.d-a.d);
    }
    tick(dt=STEP) {
      const s=this.s;
      if(s.phase!=='fight')return;
      // 只统计实际参与战斗的阵势，暂停时反复试摆不会计入战报。
      if(this.checkLog){C.noteFormation(this);this.checkLog=false;}
      if(this.longest>1&&this.longest>(s.peakCamp||0))s.peakCamp=this.longest;
      if(this.awakeCount>(s.peakAwake||0))s.peakAwake=this.awakeCount;
      s.time+=dt;s.tactic=Math.max(0,s.tactic-dt);
      s.freeIn-=dt;if(s.freeIn<=0){s.food++;s.freeIn+=5;}
      s.spawnIn-=dt;
      if(s.time>=s.bossAt)this.spawn(true);
      else if(s.spawnIn<=0)this.spawn();
      for(let i=0;i<FIELD;i++)if(s.frozen[i]){
        s.frozen[i]=Math.max(0,s.frozen[i]-dt);
        if(!s.frozen[i])this.pendingRefresh=true;
      }
      if(this.pendingRefresh){this.pendingRefresh=false;this.refreshField();}
      this.zones(dt);this.march(dt);
      // 解冻或冲散可能在行军阶段改写阵势，在同帧开火前重新采样。
      if(this.checkLog){C.noteFormation(this);this.checkLog=false;}
      this.fight(dt);
      if(this.pendingRefresh){this.pendingRefresh=false;this.refreshField();}
      C.defend(this,dt);
      if(!s.life){s.phase='ended';this.emit('lost',{});}
    }
  }
  Object.assign(C,{kind,levelCost,growthAt,token,mergeable,formation,validate,loadSave,fresh,Game});
  
})(globalThis);


const ChangbanRules = (globalThis as any).Changban;
export default ChangbanRules;
