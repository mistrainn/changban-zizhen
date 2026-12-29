/* 规则层和渲染层通过事件连接。存档保存可重放的独立随机序列和每个组合的独立时钟。 */
(function(root) {
  'use strict';
  const common=typeof module!=='undefined'&&module.exports;
  const C=common?{...require('./field.js'),...require('./units.js'),...require('./camps.js'),...require('./court.js'),
    ...require('./progress.js'),...require('./expedition.js'),...require('./war.js'),...require('./battle.js')}:root.Changban;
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
      this.s.court.revive??=false;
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
    recruit(free=false) {
      const s=this.s;
      if(!this.active)return '本局已结束';
      if(!free&&s.food<this.cost)return '桃子不足，击破敌军可获得补给';
      const price=free?0:this.cost;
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
  if(common)module.exports=C;
})(globalThis);
