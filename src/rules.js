/* 规则层和渲染层通过事件连接。存档保存可重放的独立随机序列和每个组合的独立时钟。 */
(function(root) {
  'use strict';
  const common=typeof module!=='undefined'&&module.exports;
  const C=common?{...require('./field.js'),...require('./units.js'),...require('./camps.js'),...require('./court.js'),
    ...require('./progress.js'),...require('./expedition.js')}:root.Changban;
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
  const orders=(a,b)=>Number(b.k==='将')-Number(a.k==='将')||b.hp-a.hp;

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
      ...battlefield,court:C.newCourt(),ver:VERSION,seed,phase:'setup',path,open,slots,id,clocks:{},
      drawRng:bag.v,enemyRng:(seed^0x135a981d)>>>0,food:22,draws:0,dry:0,dug:0,merges:0,
      time:0,life:LIFE,kills:0,defeated:0,peakCamp:0,peakAwake:0,mobs:[],zones:[],frozen:Array(FIELD).fill(0),
      spawnIn:0,freeIn:5,nextId:0,bossAt:54+Math.floor(random()*9),bossId:Math.floor(random()*bosses.length)
    };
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
    if(!Array.isArray(s.zones)||s.zones.length>40||!s.zones.every(z=>nums(z,['x','y','r','ttl','dps','tick'])&&['rain','ambush'].includes(z.style)&&(!z.owner||C.names.includes(z.owner))))return false;
    if(!Array.isArray(s.mobs)||s.mobs.length>512)return false;
    return s.mobs.every(m=>m&&typeof m.k==='string'&&has(foes,m.k)&&
      nums(m,['id','hp','max','d','speed','slow','stun','shield','armorBreak','bossCd','rage','prep','haste',
        'burn','burnDps','weaken','armor','tenacity','pulse','snare','ropeSlow','mark','fireLeft','fireRate'])&&m.tenacity<=1&&m.hp>0&&m.hp<=m.max&&(!m.burnOwner||C.names.includes(m.burnOwner))&&m.d<s.path.length-1&&m.speed>0&&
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

  class Game {
    constructor(seed=Date.now(),emit=()=>{},state=null,profile=null) {
      this.s=validate(state)?state:fresh(seed,profile);
      // 兼容上个版本的在途战局。只给缺少新字段的旧档补一次虎符。
      this.s.court??=C.newCourt();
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
      this.checkLog=!!s.run;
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
      const s=this.s;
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
        if(r.type==='merge')s.merges++;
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
    displace(m,amount) {
      if(m.rage>0)return;
      m.d=Math.max(0,m.d-amount*(1-m.tenacity));
      Object.assign(m,pathAt(this.s.path,m.d));
    }
    stun(m,seconds) {if(!m.rage)m.stun=Math.max(m.stun,seconds*(1-m.tenacity));}
    rollCrit(){
      const {rate}=this.terms.crit;
      if(!rate||stepRandom(this.s.run,'critRng')>=rate)return false;
      this.s.run.crits++;
      return true;
    }
    burn(m,seconds,dps,trueFire=false,t=null) {
      if(trueFire){m.fireLeft=seconds;m.fireRate=dps;return;}
      // 灼烧、流血只在施加时判定一次，不随刷新率掷骰。重叠时沿用实际生效的最高伤害来源。
      m.burn=Math.max(m.burn,seconds);
      if(dps>=m.burnDps){
        if(t&&this.rollCrit()){
          dps*=this.terms.crit.mult;
          this.emit('critical',{m,damage:0});
        }
        m.burnDps=dps;
        if(this.s.run)m.burnOwner=t?.hero?t.k:'';
      }
    }
    damageMob(m,raw,t,pierce=false,bonus=1,execute=false,owner='',periodic=false) {
      if(!alive(m))return false;
      const s=this.s,isBoss=m.k==='将';
      // 战法、比例扣血和直接斩杀不参与会心，也不消耗会心随机数。
      const crit=!execute&&raw>0&&(t||periodic)&&this.rollCrit();
      let amount=raw*bonus;
      if(crit)amount*=this.terms.crit.mult;
      if(t){
        if(this.terms.hold&&m.d>=this.guardStart)amount*=1.45;
        if(isBoss)amount*=t.vsBoss;
        if(t.hunter&&(m.stun||m.slow||m.snare))amount*=1.55;
        if(t.piercing)pierce=true;
        if(m.mark)amount*=1.15;
      }
      if(!pierce&&!m.armorBreak)amount*=100/(100+m.armor);
      if(m.weaken)amount*=1.4;
      if(m.aura==='ward')amount*=.7;
      if(s.zones.some(z=>z.style==='ambush'&&inside(m,z,z.r)))amount*=1.25;
      if(execute)amount=m.hp+m.shield;
      return this.applyDamage(m,amount,t,bonus,t?.hero?t.k:owner,crit);
    }
    // 比例伤害不再乘易伤与伏击。后段抗性只影响比例部分，不削减正常攻击和技能。
    damageByLife(m,amount,owner='') {
      if(!alive(m))return false;
      const ward=m.aura==='ward'?.7:1;
      return this.applyDamage(m,amount*ward*(1-.5*veteran(this.s.time)),null,1,owner);
    }
    applyDamage(m,amount,t=null,bonus=1,owner='',crit=false) {
      const s=this.s,isBoss=m.k==='将';
      const absorbed=Math.min(m.shield,amount);
      m.shield-=absorbed;
      m.hp-=amount-absorbed;
      if(crit)this.emit('critical',{m,damage:amount});
      else if(t)this.emit('hit',{t,m,damage:amount,special:bonus>=2});
      if(t?.awake?.[2]==='execute'&&m.hp/m.max<=(isBoss?.22:.45))m.hp=0;
      if(m.hp>0)return false;
      s.kills++;
      const gain=foes[m.k].drop+(s.field==='官渡'&&s.kills%10===0?2:0);
      s.food+=gain;
      const recover=isBoss&&s.life<this.terms.life;
      if(isBoss){
        s.defeated++;
        if(recover){s.life++;if(this.terms.escort)this.pendingRefresh=true;}
        if(this.terms.cut)s.tactic=Math.max(0,s.tactic-this.terms.cut);
      }
      C.noteKill(s,m,owner);
      this.emit('kill',{m,gain,recover});return true;
    }
    attack(t,inRange) {
      const s=this.s,d=t.def,clock=t.clock;
      const first=(d.style==='hunt'&&inRange.find(m=>m.k==='将'))||
        (d.style==='charge'&&inRange.find(m=>m.k==='疾'))||inRange[0];
      if(!first)return;
      clock.wait=t.cd;clock.strikes++;
      const around=r=>s.mobs.filter(m=>alive(m)&&inside(first,m,r));
      const line=(n,r)=>[first,...s.mobs.filter(m=>m!==first&&alive(m)&&Math.abs(m.d-first.d)<r)].slice(0,n);
      let targets=[first],mult=1,pierce=false;
      switch(d.style) {
        case 'whirl':targets=around(clock.strikes%3?1.15:1.6);break;
        case 'roar':case 'sweep':targets=around(1.13);break;
        case 'smash':targets=around(.91);break;
        case 'pierce':targets=line(4,2.7);pierce=true;break;
        case 'execute':if(first.hp/first.max<.35)mult=2.4;break;
        case 'arrow':if(clock.strikes%4===0)mult=2;break;
        case 'charge':targets=line(3,2);break;
        case 'spear':targets=line(2,1.95);pierce=true;break;
        case 'net':targets=inRange.slice(0,2);break;
        case 'arc':targets=line(3,3.1);break;
        case 'hunt':if(first.k==='将')mult=1.65;break;
      }
      this.emit('attack',{t,targets,special:mult>1.6});
      for(const m of targets){
        if(d.style==='charge'){if(m.k==='疾')m.haste=0;m.slow=Math.max(m.slow,1.8);this.displace(m,.24);}
        if(d.style==='net')m.slow=Math.max(m.slow,1.3);
        if(d.style==='whirl'&&clock.strikes%3===0)this.burn(m,3,t.damage*.35,false,t);
        if(d.style==='pierce'){
          m.armorBreak=Math.max(m.armorBreak,2.4);
          m.shield=Math.max(0,m.shield-Math.min(t.damage,m.shield*.5));
        }
        this.damageMob(m,t.damage,t,pierce,mult);
        if(d.style==='execute')m.mark=2;
      }
      if(t.awake?.[2]==='bounce'){
        const echoes=s.mobs.filter(m=>alive(m)&&!targets.includes(m)).slice(0,3);
        for(const m of echoes)this.damageMob(m,t.damage,t,true,.9);
        if(echoes.length)this.emit('echo',{t,targets:echoes});
      }
    }

    castSkill(t,inRange) {
      const s=this.s,d=t.def,style=d.skillStyle,first=inRange[0];
      if(!first)return;
      const ordered=!!t.clock.order;
      t.clock.skill=ordered?0:t.skillCd;
      if(ordered)delete t.clock.order;
      const nearby=r=>s.mobs.filter(m=>alive(m)&&inside(m,t,t.range+r));
      const group=(m,r)=>s.mobs.filter(v=>alive(v)&&inside(v,m,r));
      const hit=(m,n,pierce=false)=>this.damageMob(m,t.damage,t,pierce,n);
      const dense=()=>inRange.reduce((a,b)=>group(a,1.6).length>=group(b,1.6).length?a:b);
      const awake=t.awake?.[2];
      let targets=inRange.slice(),extra={};
      switch(style) {
        case 'dash':
        case 'volley': {
          if(awake==='path'){
            for(let n=0;n<7;n++)for(const m of targets)if(alive(m))hit(m,1.1,true);
            extra.points=s.path.map(point);break;
          }
          const rush=style==='dash';
          targets=[];
          for(let n=0;n<(rush?7:6);n++){
            const live=inRange.filter(alive);
            if(!live.length)break;
            const m=live[n%live.length];
            targets.push(m);hit(m,rush?1.55:1.65,true);
          }
          extra.points=targets;
          break;
        }
        case 'roar':
          targets=nearby(.35);
          for(const m of targets){this.stun(m,2.3);m.armorBreak=4;hit(m,3);}
          break;
        case 'hammer': {
          const center=dense();
          targets=group(center,1.6);
          for(const m of targets){m.shield=0;this.stun(m,1.6);hit(m,4);}
          extra.center=center;break;
        }
        case 'pillar':
        case 'reap': {
          const single=style==='pillar';
          targets=single?[inRange.slice().sort(orders)[0]]:nearby(.32);
          for(const m of targets){
            if(awake==='falcon'&&m.k==='将')this.damageByLife(m,m.max*.1,t.k);
            hit(m,single?7:3.5,single);
            if(alive(m)&&m.hp/m.max<=(single?.2:m.k==='将'?.12:.35)){
              this.damageMob(m,0,t,true,1,true);extra.execute=true;
            }
          }
          break;
        }
        case 'raid':
          targets=s.mobs.filter(alive).slice(0,4);
          for(const m of targets){this.displace(m,2.4);hit(m,3.5);}
          extra.points=targets;break;
        case 'order':
          for(const ally of this.towers)if(awake==='guide'||inside(ally,t,2.6))
            ally.clock.rapid=Math.max(ally.clock.rapid,awake==='guide'?6:4);
          if(awake==='guide')s.tactic=Math.max(0,s.tactic-5);
          break;
        case 'thunder':
          targets=nearby(.6).slice(0,6);
          for(const m of targets){
            if(m.prep>0){m.prep=0;m.cells=[];m.bossCd=this.bossDelay(bosses[m.boss]);}
            hit(m,3.8,true);
          }
          break;
        case 'poem':
          for(let n=0;n<5;n++)for(const m of targets)hit(m,.9);
          t.clock.rapid=2;break;
        case 'rain':
        case 'ambush': {
          const rain=style==='rain',p=rain?dense():first;
          const zone={x:p.x,y:p.y,r:rain?1.8:1.7,ttl:rain?3:4,dps:t.damage*(rain?1.7:1.05),tick:.5,style};
          // 第一跳立即结算，随后每半秒一次。
          if(s.run)zone.owner=t.k;
          if(s.zones.length>=32)s.zones.shift();
          s.zones.push(zone);targets=group(p,zone.r);
          for(const m of targets)hit(m,zone.dps*.5/t.damage,rain);
          extra={zone,center:p,r:zone.r};break;
        }
        case 'rush':
          targets=s.mobs.filter(m=>alive(m)&&Math.abs(m.d-first.d)<5).slice(0,6);
          if(targets.map(m=>hit(m,3.6,true)).some(Boolean))for(const m of targets)hit(m,3.6,true);
          extra.points=targets;break;
        case 'breach':
          for(const m of targets){m.shield=0;m.weaken=Math.max(4,m.weaken);hit(m,3);}
          break;
        case 'fire':
          targets=nearby(.35);
          for(const m of targets)this.burn(m,5,t.damage*1.6,false,t);
          break;
        case 'spring':
          for(const m of targets)hit(m,3);
          if(awake==='spring')for(const ally of this.towers)ally.clock.rapid=Math.max(ally.clock.rapid,3);
          if(s.frozen.some(Boolean)){s.frozen.fill(0);this.pendingRefresh=true;}
          for(const ally of this.towers)if(ally.hero&&ally.def.skillStyle!=='spring')ally.clock.skill=Math.max(0,ally.clock.skill-2);
          break;
        case 'crescent':
          targets=nearby(.45);
          for(const m of targets)if(hit(m,4.2))s.food++;
          break;
        case 'quake':
          targets=nearby(.3);
          for(const m of targets){this.displace(m,2);m.slow=Math.max(m.slow,2);hit(m,4);}
          break;
      }
      if(awake==='shock')for(const m of s.mobs)if(alive(m)){this.stun(m,1);hit(m,2);}
      this.emit('skill',{t,targets,ordered,skillName:t.awake?.[0]||d.skillName,skillStyle:style,...extra});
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
        boss.d=Math.min(s.path.length-1,boss.d+3.3);boss.rage=2;
        boss.stun=boss.slow=0;
        p.to=pathAt(s.path,boss.d);Object.assign(boss,p.to);
      }else if(skill==='dongzhuo'){
        boss.shield=Math.min(boss.max*.5,boss.shield+Math.ceil(boss.max*.21));
      }else if(skill==='caocao'){
        for(const [i,k] of ['疾','疾','盾'].entries())this.spawn(false,k,boss.d+.6-i*.66);
        for(const m of s.mobs)if(inside(boss,m,3.1))m.haste=4;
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
    zones(dt) {
      const s=this.s;
      for(const z of s.zones){
        z.ttl=Math.max(0,z.ttl-dt);z.tick=Math.max(0,z.tick-dt);
        if(z.tick<1e-8&&z.ttl>1e-8){
          z.tick=.5;
          for(const m of s.mobs)if(alive(m)&&inside(m,z,z.r))this.damageMob(m,z.dps*.5,null,z.style==='rain',1,false,z.owner,true);
        }
      }
      s.zones=s.zones.filter(z=>z.ttl>1e-8);
    }
    march(dt) {
      const s=this.s;
      for(const m of s.mobs) {
        if(!alive(m))continue;
        if(m.fireLeft>0){
          this.damageByLife(m,m.fireRate*Math.min(dt,m.fireLeft));
          m.fireLeft=Math.max(0,m.fireLeft-dt);
        }
        if(m.burn>0){
          this.damageMob(m,m.burnDps*Math.min(dt,m.burn),null,false,1,false,m.burnOwner);
          m.burn=Math.max(0,m.burn-dt);
          if(!m.burn){m.burnDps=0;delete m.burnOwner;}
        }
        if(!alive(m))continue;
        if(m.k==='将'&&!m.stun)this.triggerBossSkill(m,dt);
        if(m.k==='医'||m.k==='疾'){
          m.pulse=Math.max(0,m.pulse-dt);
          if(!m.pulse){
            if(m.k==='医'){
              m.pulse=4;
              for(const other of s.mobs)if(other!==m&&alive(other)&&!other.burn&&!other.fireLeft&&inside(m,other,2))
                other.hp=Math.min(other.max,other.hp+other.max*.08);
              this.emit('heal',{m});
            }else{m.pulse=5;m.haste=1.3;}
          }
        }
      }
      const wards=s.mobs.filter(m=>alive(m)&&bosses[m.boss]?.skill==='qin');
      for(const m of s.mobs){
        if(!alive(m))continue;
        m.aura=m.k!=='将'&&wards.some(q=>inside(q,m,2.6))?'ward':m.haste?'haste':'';
        for(const rope of this.ropes)if(rope.crossing.some(n=>Math.abs(m.d-n)<.48)){
          if(!m.snare)this.emit('snare',{m});
          m.snare=2.4;m.ropeSlow=Math.max(m.ropeSlow,rope.slow);
        }
        if(!m.snare)m.ropeSlow=0;
        if(!m.stun&&!m.prep)m.d+=dt*C.marchSpeed(s,m);
        for(const k of ['slow','stun','haste','rage','armorBreak','weaken','mark','snare'])if(m[k])m[k]=Math.max(0,m[k]-dt);
        Object.assign(m,pathAt(s.path,m.d));
      }
      s.mobs.sort((a,b)=>b.d-a.d);
    }
    fight(dt) {
      const s=this.s;
      for(const t of this.towers){
        if(t.disabled||t.def.support)continue;
        const c=t.clock;
        const rate=C.attackRate(t);
        c.rapid=Math.max(0,c.rapid-dt);c.wait=Math.max(0,c.wait-dt*rate);
        c.skill=Math.max(0,c.skill-dt);
        if(c.wait>0&&(!t.hero||c.skill>0))continue;
        const range=()=>s.mobs.filter(m=>alive(m)&&inside(t,m,t.range));
        const list=range();
        const awake=t.awake?.[2];
        const global=awake==='path'||awake==='poet'||awake==='spring';
        const cast=t.hero&&!c.skill;
        const scope=cast&&global?s.mobs.filter(alive):cast&&awake==='falcon'&&this.boss?[this.boss,...list.filter(m=>m.k!=='将')]:list;
        if(cast&&scope.length)this.castSkill(t,scope);
        if(!c.wait&&list.length)this.attack(t,cast?range():list);
      }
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
  if(common)module.exports=C;
})(globalThis);
