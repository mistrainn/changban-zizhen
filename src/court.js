/* 字镇山河 · 国君、虎符与战法提示。所有距离都沿路线计，不按直线距离判断危机。 */
(function(root){
  'use strict';
  const common=typeof module!=='undefined'&&module.exports;
  const {has,foes,bosses,atRisk,dist2}=common?
    {...require('./field.js'),...require('./units.js'),...require('./camps.js')}:root.Changban;
  const rulers={
    han:{name:'刘邦',title:'汉高祖',price:0,style:'驰援',icon:'guard',desc:'每失去 1 点体力，按换牌价的三分之一补给桃子。其他国君为四分之一。'},
    shu:{name:'刘备',title:'汉昭烈',price:90,style:'结义',icon:'knot',desc:'留牌位自带一张「影」，可复制任意同星字牌或兵牌。'},
    wei:{name:'曹操',title:'魏武帝',price:130,style:'屯田',icon:'camp',desc:'基础体力 4 点。前 10 批固定 20 桃，之后每批加 4 桃，涨至常价为止。'},
    wu:{name:'孙权',title:'吴大帝',price:150,style:'拓土',icon:'shovel',desc:'留牌位自带一把铲子。道路旁额外生成一处高台或聚灵格。'},
    wuhou:{name:'诸葛亮',title:'武侯',price:180,style:'奇策',icon:'fan',desc:'战法开战即就绪。每击退一名敌将，当前战法冷却再减 15 秒。'}
  };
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
  const reliefPerLife=(price,ruler='han')=>Math.ceil(price/(ruler==='han'?3:4));
  function defend(game,dt){
    const {s}=game,c=s.court,last=s.path.length-1;
    // 用路程位置保存卫队前锋。高速、转角、读档或同帧多敌抵达都只触发一次。
    if(c.line!==null)c.line=Math.max(0,c.line-last*dt/GUARD_TIME);
    const routed=[];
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
      const aid=harm*reliefPerLife(game.cost,c.ruler);
      s.life-=harm;s.food+=aid;c.aid+=aid;
      game.emit('leak',{m,harm,aid});
      return false;
    });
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
    if(skill==='lubu'&&m.hp<=m.max*.5)speed*=1.35;
    if(skill==='dongzhuo'&&m.shield)speed*=1.3;
    if(m.haste)speed*=m.k==='疾'?1.45:1.4;
    if(!m.rage){
      const trap=s.zones.some(z=>z.style==='ambush'&&dist2(m,z)<=z.r*z.r);
      speed*=1-Math.max(m.ropeSlow,trap?.6:m.slow?.45:0)*(1-m.tenacity);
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
      if(last-m.d>seconds*m.speed*2+3.3)continue;
      const jump=skill==='lubu'&&m.prep?3.3:0;
      const left=Math.max(0,last-m.d-jump),wait=m.stun+m.prep;
      const speed=marchSpeed(s,m);
      // 加速只能持续到增益结束。避免把转瞬即逝的冲刺当作全程疾走。
      const base=m.haste?speed/(m.k==='疾'?1.45:1.4):speed;
      const fast=Math.max(0,m.haste-wait),sprint=Math.min(fast,left/speed);
      const eta=wait+sprint+Math.max(0,left-sprint*speed)/base;
      // 警报已经出现时，同一波敌军被短时减速也要留出点按时间。
      // 退到安全距离、被击杀或移出拆阵目标后，提示立即解除。
      if(eta<=seconds||approaching&&wait+left/m.speed<=seconds+1.6)return '敌军逼城';
    }
    return '';
  }
  const court={rulers,newCourt,validCourt,GUARD_TIME,reliefPerLife,defend,marchSpeed,tacticHint};
  if(common)module.exports=court;
  else Object.assign(root.Changban,court);
})(globalThis);
