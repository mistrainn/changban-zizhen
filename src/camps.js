/* 只依赖当前阵位，不把临时加成累乘进存档。改变任一字、破阵与恢复都重新计算。 */
(function(root) {
  'use strict';
  const common=typeof module!=='undefined'&&module.exports;
  const F=common?require('./field.js'):root.Changban;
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
      if(!t.hero||t.disabled||t.isolated||seen.has(t))continue;
      const team=[t];seen.add(t);
      for(let q=0;q<team.length;q++){
        const h=team[q];
        for(const i of [h.left,h.right])for(const u of byCell[i]){
          if(u.hero&&!u.disabled&&!u.isolated&&!seen.has(u)){seen.add(u);team.push(u);}
        }
      }
      const mult=1.28**(team.length-1);
      groups.push(team);
      longest=Math.max(longest,team.length);
      for(const v of team){
        v.camp=team.length;v.mult=mult;v.damage*=mult;
      }
    }
    // 失联只切断倍率和羁绊，武将仍在原地攻击；压星按当前有效星级判定觉醒。
    for(const v of towers)if(v.hero&&!v.disabled){
      const ends=[v.left,v.right];
      v.hubs=ends.filter(i=>new Set(byCell[i].filter(u=>u.hero&&!u.disabled).map(u=>u.k)).size>=2);
      if(v.hubs.some(i=>slots[i].lv>=hubStar)||ends.every(i=>slots[i].lv===MAX_STAR)){
        v.awake=awakening(v);
        v.skillCd*=.8;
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
    return [...edges.values()];
  }
  function evaluate(towers,byCell,slots,path,state={},terms={}) {
    const {ground=[],hexes=[],field}=state;
    const live=new Set(),buffs=[],advisors=[];
    for(const t of towers) {
      const a=hexes[t.left]?.skill,b=hexes[t.right]?.skill;
      t.disabled=a==='sima'||b==='sima'||a==='blaze'||b==='blaze';
      t.isolated=a==='riot'||b==='riot';
      t.bonds=[];t.hubs=[];t.camp=1;t.mult=1;t.vsBoss=field==='虎牢关'?1.25:1;
      t.ground=[...new Set([ground[t.left],ground[t.right]].filter(Boolean))];
      if(terms.join&&t.ground.some(k=>k==='high'||k==='focus')){
        t.ground=['high','focus'];t.royal='榫卯';
      }
      if(t.ground.includes('high'))t.range+=.65;
      if(t.ground.includes('focus')){t.cd/=field==='八卦阵'?2:1.35;t.skillCd/=1.2;}
      if(t.disabled)continue;
      if(t.hero&&!t.isolated)live.add(t.k);
      if(t.def.style==='advisor')advisors.push(t);
    }
    const camps=components(towers,byCell,slots,terms.hubStar||HUB_STAR);
    for(const bond of bonds){
      if(!live.has(bond.a)||!live.has(bond.b))continue;
      const half=towers.filter(t=>!t.disabled&&!t.isolated&&(t.k===bond.a||t.k===bond.b));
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

  // 干扰跟随地格；实体牌的身份、位置和真实星级只由玩家操作改变。
  const hexDefs={
    blaze:{name:'火笼',seconds:6,desc:'暂停出战与连营'},
    howl:{name:'震慑',seconds:7,desc:'暂时压星，合星仍按原星级'},
    riot:{name:'失联',seconds:6,desc:'连营倍率与羁绊暂失，仍可攻击'},
    sima:{name:'霜封',seconds:4.5,desc:'暂停出战，春雨或定军可提前解除'}
  };
  function effectiveLevel(u,hex){
    return hex?.skill==='howl'?Math.max(1,u.lv-(u.lv>=6?2:1)):u.lv;
  }
  function isFrost(h){return h?.skill==='sima';}
  function thaw(s){
    let changed=false;
    for(let i=0;i<FIELD;i++)if(isFrost(s.hexes[i])){s.hexes[i]=null;changed=true;}
    return changed;
  }
  function targetCells(game,skill) {
    if(!F.has(hexDefs,skill))return [];
    const s=game.s;
    const active=game.byCell.flatMap((ts,i)=>ts.some(t=>!t.disabled)&&(skill==='sima'||!s.slots[i]?.stele)?[i]:[]);
    const cells=shuffle(active,()=>game.traffic());
    if(skill==='blaze'){
      const rank=i=>game.byCell[i].filter(t=>t.hero&&!t.disabled).length*10+s.slots[i].lv;
      return cells.sort((a,b)=>rank(b)-rank(a)).slice(0,1);
    }
    if(skill==='howl')return cells.filter(i=>s.slots[i].lv>1).sort((a,b)=>s.slots[b].lv-s.slots[a].lv).slice(0,4);
    if(skill==='riot')return cells.sort((a,b)=>game.byCell[b].length-game.byCell[a].length).slice(0,4);
    return cells.slice(0,2);
  }
  function atRisk(slots,skill,targets) {
    return targets.filter(i=>slots[i]&&(skill==='sima'||!slots[i].stele)&&(skill!=='howl'||slots[i].lv>1));
  }
  function disrupt(game,skill,targets) {
    const def=hexDefs[skill],s=game.s;
    if(!def)return;
    const cells=atRisk(s.slots,skill,targets);
    for(const i of cells)s.hexes[i]={skill,left:def.seconds};
    if(cells.length)game.refreshField();
  }
  function useTactic(game) {
    const s=game.s,def=game.terms.tactic;
    if(!game.canCast)return false;
    const targets=s.mobs.filter(m=>m.hp>0);
    s.tactic=def.cd;
    if(s.field==='官渡'){
      for(const m of targets)game.burn(m,4,m.max*(m.k==='将'?.14:.75)/4,true);
    }else if(s.field==='八卦阵'){
      thaw(s);
      for(const m of targets){
        if(m.k==='将'&&m.prep){m.prep=0;m.cells=[];m.bossCd=game.bossDelay(game.bossDef(m));}
        m.rage=0;m.stun=Math.max(game.duration(m,3),m.stun);
      }
      game.refreshField();
    }else{
      // 行军排序后还会有击退和聚拢，落石要看按下时的里程。
      targets.sort((a,b)=>b.d-a.d);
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
  const camps={HUB_STAR,terrain,battlefields,generate,evaluate,attackRate,furyBonus,bonuses,hexDefs,effectiveLevel,isFrost,thaw,targetCells,atRisk,disrupt,useTactic,bonds,awakening};
  if(common)module.exports=camps;
  else Object.assign(root.Changban,camps);
})(globalThis);
