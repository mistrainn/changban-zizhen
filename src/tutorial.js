/* 首战沿用正常的发牌、出兵和结算。指令只描述操作和目标，和绘制、手势及存档介质无关。 */
(function(root){
  'use strict';
  const common=typeof module!=='undefined'&&module.exports;
  const C=common?require('./rules.js'):root.Changban;
  const seed=392508;
  // 这张虎牢关的起手有「白」和铲，首次征兵自然抽到「起」，无需改牌或加钱。
  const moves=[
    {from:93,to:65,card:'枪',title:'沿路布兵',aim:'弯道边的空格',why:'兵牌能独自出战，守在弯道能多打几次。'},
    {from:91,to:44,card:'弓',title:'叠牌升星',aim:'场上的「弓」',why:'同字同星才能合并。合完弓兵升到二星。'},
    {from:94,to:16,card:'白',title:'横排成将',aim:'「李」右边的空格',why:'单字不能出战。左右紧挨，按顺序拼出李白。'},
    {from:90,to:26,card:'铲',title:'开出新阵位',aim:'「白」正下方的地格',why:'李白成将！随机抽到的铲子能开一格。'},
    {from:92,to:C.STASH,card:'刀',title:'留住好牌',aim:'最右边的「留」',why:'换牌会舍弃兵营余牌。留牌位能保住一张。'}
  ];
  const draw={button:'recruit',title:'补充兵营',action:'花 20 桃，点「换五张」',why:'击破敌军赚桃子。换牌越来越贵，先用好手牌。'};
  const chain={from:93,to:26,card:'起',title:'竖排连营',aim:'「白」下方的新格',why:'上姓下名也成将。两将共用一个「白」。'};
  const march={button:'primary',title:'守住城门',action:'点「开战」，拦住敌军',why:'连营伤害 ×1.28，「诗剑双绝」让两人无视护甲。'};
  const wait={button:'speed',title:'战法蓄力',action:'可点 3× 加快战斗',why:'武将自动放技能。落石就绪时，会暂停等你出手。'};
  const cast={button:'tactic',title:'释放战法',action:'点亮起的「落石」',why:'战斗已暂停。落石可击溃最靠前的 7 名普通敌人。'};
  const pages=['book','rulers','fields','picks','trials','home'];
  const hallStep=key=>pages.includes(key)?'hall/'+key:'';
  const hallPage=step=>pages.find(key=>hallStep(key)===step);
  // 用棋盘推导下一步，刷新、撤销或取消选中都不依赖另外保存的步数。
  function task(s){
    if(s.seed!==seed||s.field!=='虎牢关'||!s.run||s.phase==='ended')return null;
    let item,index;
    if(s.phase==='setup'){
      if(!s.draws){
        index=moves.findIndex(m=>s.slots[m.from]);
        if(index<0){index=5;item=draw;}
        else item=moves[index];
      }else if(s.draws===1){
        if(s.slots[chain.to]?.k==='起'){index=7;item=march;}
        else {index=6;item=chain;}
      }
      if(!item||(item.card&&s.slots[item.from]?.k!==item.card)||(item===draw&&s.food<20))return null;
    }else{
      index=8;
      // 点过落石后仍暂停，冷却刚好回满。用战场配置判断，避免依赖首轮蓄力时长。
      if(s.tactic===C.tacticFor(s.field,s.run.fieldLevel).cd){
        return {index,done:true,button:'primary',title:'初战入门',action:'点「继续」，自由布阵',why:'长按牌看详情。守满 60 秒可换图结算，失守自动结算。'};
      }
      item=s.tactic||!s.mobs.length?wait:cast;
    }
    return {...item,index};
  }
  function initial(local,returning){
    if(!local)return returning?'':'welcome';
    const {lesson,state,profile}=local;
    if(hallPage(lesson))return lesson;
    if(lesson==='first')return 'first';
    if(!profile.history.length&&(lesson==='welcome'||lesson==='board')&&task(state))return lesson;
    return '';
  }
  function accepts(t,id){
    if(!t)return true;
    if(id==='sound')return true;
    if(id==='undo')return t.index<8;
    if(t.button==='speed')return id==='primary'||id==='speed';
    return t.button===id;
  }
  // 重温军府时用相同开局跑完一战。演练档从不接收正式档案，也不能向正式档案结算。
  function example(){
    const profile=C.newProfile(),game=new C.Game(seed,()=>{},null,profile);
    for(const action of [...moves,draw,chain]){
      const error=action===draw?game.recruit():game.put(action.from,action.to).error;
      if(error)throw Error(error);
    }
    if(!game.start())throw Error('演练未能开战');
    let castOnce=false;
    while(game.active&&game.s.time<600){
      if(!castOnce&&task(game.s)?.button==='tactic')castOnce=game.useTactic();
      game.tick();
    }
    const receipt=C.settle(profile,game.s);
    return {game,profile,receipt};
  }
  const tutorial={seed,task,initial,accepts,hallStep,hallPage,pages,example};
  if(common)module.exports=tutorial;
  else root.Changban.tutorial=tutorial;
})(globalThis);
