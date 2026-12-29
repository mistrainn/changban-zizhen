/* 军府、兵书、详情与战报共享一套排版和返回栈。 */
(function(C){
  'use strict';
  const {ink,jade,red}=C.colors,{tutorial:T,FIELD,STASH}=C;
  const titles={welcome:'初战守城',home:'军府',book:'山河字谱',rulers:'国君',fields:'战场',picks:'点将',trials:'试炼',
    report:'守城战报',stats:'战功榜',detail:'阵位详情',menu:'兵书与设置',guide:'用兵之道',enemy:'敌情',ruler:'王城',
    tactic:'战法',revive:'王城失守',supply:'军需补给',bonds:'羁绊',heroes:'名将录',awake:'觉醒',bosses:'敌将录'};
  const lessons={book:'实战成将后入谱，收集与熟练度会提升会心。',rulers:'用军功提升国君，三级与五级各解锁一项专长。',
    fields:'解锁后可指定战场，升级可缩短战法冷却。',picks:'点将提高抽中字牌的权重，不保证每次出现。',trials:'试炼增加难度与军功，坚守三分钟可留印。',home:'备战只影响下一局。可随时切换纯净无尽。'};
  function introFormation(ui,x,y){
    const c=ui.c;
    c.save();
    c.strokeStyle='#d3c18d';c.lineWidth=1.5;c.globalAlpha=.58;
    c.beginPath();c.moveTo(x-145,y);c.lineTo(x+145,y);c.stroke();
    c.globalAlpha=1;
    for(const [dx,label,color] of [[-55,'李','#f2c978'],[55,'白','#f2c978']]){
      ui.box(x+dx-34,y-34,68,68,'#ffe2a1', '#93652e',9,2.5);
      ui.box(x+dx-29,y-29,58,58,null,color,6,1.5);
      ui.text(label,x+dx,y+1,45,color==='#f2c978'?'#6b351f':'#203b35','center',58,true);
    }
    c.fillStyle='#a3402b';c.strokeStyle='#f4d58c';c.lineWidth=2;
    c.beginPath();c.arc(x,y,20,0,Math.PI*2);c.fill();c.stroke();
    ui.text('将',x,y+1,20,'#fff2cc','center',30,true);
    c.restore();
  }
  C.panel=function(a){
    const {ui,page,profile:p,game:g}=a,{id,data}=page,s=g.s,r=s.run,plan=p.plan;
    let y=0,footer,close=()=>a.back();
    const open=(id,data)=>a.open(id,data);
    function line(str,color=ink,size=14){
      y=ui.paragraph(str,36,y,318,size,color)+7;
    }
    function title(str){
      ui.box(35,y+1,320,30,'#c2a36340',null,3);
      ui.box(35,y+1,4,30,red,null,1);
      ui.text(str,47,y+16,18,jade,'left',302,true);y+=39;
    }
    function row(...items){
      const w=(318-8*(items.length-1))/items.length;
      items.forEach(([key,label,fn,style],i)=>ui.button(key,label,36+(w+8)*i,y,w,38,fn,style,15));
      y+=49;
    }
    const link=key=>[key,titles[key],()=>open(key)];
    function actions(...items){
      footer=at=>{y=at;row(...items);};
    }
    function update(error){
      if(error)return a.message(error);
      a.save();a.dirty=true;
    }
    const equip=(kind,key)=>update(C.equip(p,kind,key));
    function buy(kind,key){
      const price=C.priceFor(p,kind,key);
      if(price==null)return ['max'+key,'已满级',null,'off'];
      const label=kind==='slots'?'开启第二席':p[kind][key]?'升级':'解锁';
      return ['buy'+key,label+' · '+price,()=>a.confirm(label+'确认','花费 '+price+' 军功'+label+
        (kind==='rulers'?C.rulers[key].name:kind==='fields'?key:'')+'？',label,()=>update(C.purchase(p,kind,key))),p.merit>=price?'jade':'paper'];
    }
    function benefits(k,t){
      const def=C.soldiers[k]||C.heroes[k];
      title(k+'  ·  '+(def.tag||def.skillName)+(t?.awake?'  /  已觉醒':''));
      if(t){
        line('攻击 '+Math.round(t.damage*(1+C.furyBonus(t)))+'   间隔 '+(t.cd/C.attackRate(t)).toFixed(2)+' 秒   射程 '+t.range.toFixed(2)+' 格',jade);
        if(t.disabled)line('当前阵位封冻中',red);
        else if(!t.def.support&&!t.coverage.length)line('射程未覆盖道路',red);
        const bonus=C.bonuses(t).map(b=>b.label+b.value);
        if(bonus.length)line(bonus.join(' · '),red);
        if(t.hero)line('技能剩余 '+t.clock.skill.toFixed(1)+' 秒  ·  连营 '+t.camp+' 将');
      }
      line(def.desc);
      if(C.heroes[k]){
        const [name,desc]=C.awakening({k});line('觉醒 · '+name+'　'+desc,jade);
      }
    }
    function ranking(){
      const list=C.ranking(s);
      title('战功榜  ·  按伤害排序');
      if(!list.length)line('开战后将在此记录出战兵将的表现。');
      for(const [i,v] of list.entries()){
        line((i+1)+'　'+v.name+'　伤害 '+Math.round(v.damage)+'　击破 '+v.kills,i?ink:red,16);
        line('会心 '+v.crits+'　施法 '+v.casts+(C.featLabels[v.name]?'　'+C.featLabels[v.name]+' '+Math.round(v.feat):''),jade,13);
      }
    }
    function overview(){
      line(s.field+'   /   '+g.ruler.name+'   /   '+(r.pure?'纯净无尽':'养成无尽')+(r.trial?' · 试用':''),jade,16);
      line('坚守 '+C.clock(s.time)+'　击破 '+s.kills+'　击退敌将 '+s.defeated+'\n最长连营 '+s.peakCamp+'　觉醒 '+s.peakAwake+'　会心 '+r.crits);
    }
    function catalog(){
      const known=C.seenGlyphs(p,s);
      for(const k of C.volumes[id]){
        const entry=p.book[id][k];
        if(!entry){
          const hint=id==='heroes'?C.clue(k,known):'';
          line((hint||'尚未入谱')+'　·　'+titles[id],'#766649');continue;
        }
        if(id==='heroes'){
          benefits(k);line('第 '+entry.first+' 局入谱　出战 '+entry.games+'　击破 '+entry.kills+'　熟练 '+C.rank(entry),red);
        }else if(id==='bonds'){
          const b=C.bonds.find(b=>b.name===k);title(k+'  ·  '+b.a+' × '+b.b);line(b.desc);
        }else if(id==='awake'){
          const [name,desc]=C.awakening({k});title(k+'  ·  '+name);line(desc);
        }else{
          const boss=C.bosses.find(b=>b.name===k);title(k+'  ·  '+boss.tag);line(boss.desc);
        }
      }
    }
    function hall(){
      line((a.practice?'演练 · ':'')+'军功 '+p.merit+'　累计 '+p.earned+'　出征 '+p.history.length+' 次',red,15);
      if(T.hallPage(a.lesson)===id)line(lessons[id],jade,16);
      if(id==='home'){
        title('下次出征');
        line(plan.pure?'纯净无尽 · 无养成加成，无广告':C.rulers[plan.ruler].name+'　'+(plan.field||'随机战场')+'　点将 '+(plan.picks.join('、')||'无')+'\n试炼 '+(plan.trials.map(k=>C.trials[k].name).join('、')||'无'));
        row(...[false,true].map(v=>['mode'+v,v?'纯净无尽':'养成无尽',()=>equip('pure',v),plan.pure===v?'jade':'paper']));
        row(link('rulers'),link('fields'));row(link('picks'),link('trials'));row(link('book'),link('stats'));
        line('最佳坚守　养成 '+C.clock(p.records.normal)+'　纯净 '+C.clock(p.records.pure));
        if(s.phase==='fight')line('备战已保存，当前战局保持原配置。',red);
        else if(!a.practice)row(['apply','按当前配置出征',()=>s.phase==='ended'?a.fresh():
          a.confirm('出征','将按新配置生成地图，替换当前布局。','出征',()=>a.fresh()),'red']);
      }else if(id==='book'){
        const m=C.mastery(p);
        title('会心 '+(m.rate*100).toFixed(1)+'%  ·  伤害 ×'+m.mult.toFixed(2));
        line('字谱 '+m.points+' / '+C.markTotal+'　熟练印 '+m.seals+' 枚');
        for(const key of Object.keys(C.volumes))row([key,titles[key]+'   '+Object.keys(p.book[key]).length+' / '+C.volumes[key].length,()=>open(key)]);
      }else if(id==='rulers'){
        for(const key of C.lords){
          const def=C.rulers[key],lv=p.rulers[key];
          title(def.name+'  ·  '+def.title+'  /  '+(lv?lv+' 级':'未解锁'));
          line(def.desc);line('三级 · '+def.third.join('　')+'\n五级 · '+def.fifth.join('　'),jade);
          const options=[buy('rulers',key)];
          if(lv)options.push(['lord'+key,plan.ruler===key?'已选':'选用',()=>equip('ruler',key),plan.ruler===key?'jade':'paper']);
          else if(a.commercial&&s.phase!=='fight')options.push(['trial'+key,'免费试驾 · 看视频',()=>a.confirm('试用'+def.name,'完整观看视频后，以一级国君立即开新局，替换当前布局。不会永久解锁。','看视频出征',()=>a.reward('trial',key))]);
          row(...options);
        }
      }else if(id==='fields'){
        row(['random','随机战场',()=>equip('field',''),!plan.field?'jade':'paper']);
        for(const key of C.fields){
          const lv=p.fields[key],def=C.tacticFor(key,lv||1);
          title(key+'  ·  '+def.name+'  /  '+(lv?lv+' 级':'未解锁'));
          line(def.passive);line(def.effect+' 冷却 '+def.cd+' 秒。',jade);
          const options=[buy('fields',key)];
          if(lv)options.push(['field'+key,plan.field===key?'已选':'选用',()=>equip('field',key),plan.field===key?'jade':'paper']);
          row(...options);
        }
      }else if(id==='picks'){
        title('钦点 '+plan.picks.length+' / '+p.slots+'  ·  权重 ×'+C.weight);
        line('点选任意字，再点一次撤下。下一局生效。');
        for(let i=0;i<C.writs.length;i+=6)row(...C.writs.slice(i,i+6).map(k=>['pick'+k,k,()=>equip('picks',k),plan.picks.includes(k)?'jade':'paper']));
        if(p.slots<2)row(buy('slots'));
      }else if(id==='trials'){
        title('基础军功 ×'+(C.difficulty(plan.trials)/100).toFixed(2));
        for(const k of C.stages){
          const d=C.trials[k],on=plan.trials.includes(k);
          line(d.name+'  +'+d.bonus+'%'+(C.hasMark(p,k)?'  已留印':'')+'　'+d.desc);
          row(['trial'+k,p.earned<d.unlock?'累计 '+d.unlock+' 军功解锁':on?'已启用':'启用',()=>equip('trials',k),on?'jade':'paper']);
        }
        for(const [mask,time] of Object.entries(p.records.marks))
          line(C.trialKeys.filter((_,i)=>mask&(1<<i)).map(k=>C.trials[k].name).join(' · ')+'　'+C.clock(time));
      }
    }
    function contents(){
      switch(id){
        case 'welcome':
          introFormation(ui,195,56);
          y=112;
          line('敌军正向阿斗进军。在弯道旁布兵，把相邻的字拼成名将，守住城门。',ink,16);
          line('跟着亮框点选或拖动，战后再学怎么用军功。',jade,15);
          break;
        case 'confirm':line(data.body,ink,17);break;
        case 'revive':
          overview();line('虎符已用尽。完整观看视频可恢复 2 点体力，召回一次虎贲并令敌军停步 3 秒。每局一次。',red,16);break;
        case 'report':{
          const bill=r.report;
          overview();title((r.retired?'撤军':'失守')+'  ·  军功 +'+(bill?bill.total*(r.doubled?2:1):0));
          if(bill){
            line('基础 '+bill.base+'　试炼 +'+bill.bonus+'　首次入谱 +'+bill.first+(r.doubled?'　视频 ×2':''));
            if(a.commercial&&!r.doubled&&bill.total>0)row(['double','看视频 · 军功 ×2',()=>a.reward('double'),'red']);
            for(const [key,items] of Object.entries(bill.finds))if(items.length)line('新'+C.titles[key]+'　'+items.join('、'),jade);
            for(const item of bill.up)line(item.name+' 熟练升至 '+item.now+' 阶');
            for(const k of bill.unlocked)line('试炼留印 · '+C.trials[k].name);
          }
          ranking();break;
        }
        case 'supply':
          line('完整观看视频，领取一项局内应急。补给与刷新战法各限一次。免费换牌会舍弃兵营余牌，留牌不变。');
          if(a.canSupply){
            row(['draw','看视频 · 免费换五张',()=>a.reward('draw'),'jade']);
            row(['tool','看视频 · 空位领铲子',()=>a.reward('tool')]);
          }else line('本局换牌与铲子补给已用完。',jade);
          if(a.canTacticSupply)row(['tactic','看视频 · 刷新战法',()=>a.reward('tactic'),'red']);
          else if(s.phase==='fight'&&!r.tacticSupplied)line(s.tactic?'战法刷新可在冷却中使用。':'战法已经就绪。',jade);
          else if(r.tacticSupplied)line('本局战法刷新已用完。',jade);
          row(link('stats'));break;
        case 'stats':
          overview();
          if(g.buffs.length)line('羁绊　'+g.buffs.map(b=>b.bond.name).join('、'),red);
          ranking();for(const t of g.towers)benefits(t.k,t);break;
        case 'detail':{
          const i=data,u=s.slots[i],land=C.terrain[s.ground[i]];
          if(land){title(land.title);line(land.desc);}
          if(!u){line(i===STASH?'留住一张牌，换牌时不丢弃。':g.road.has(i)?'道路不能布阵。':g.available(i)?'拖入手牌，或点选牌后再点这里。':'需要铲子开出阵位。');break;}
          line(u.k+'  ·  '+u.lv+' 星'+(u.stele?'  /  古碑不可移动，可合星':''),red,18);
          if(u.k===C.TOOL)line('拖至未开放的地格开出新阵位。');
          if(u.k===C.SHADOW)line('拖到同星兵牌或将字上，将影变为该字。');
          if(C.partners[u.k])line('可成将　'+C.partners[u.k].join('、'));
          if(i>=FIELD&&C.soldiers[u.k])benefits(u.k);
          for(const t of g.byCell[i]||[])benefits(t.k,t);
          break;
        }
        case 'ruler':
          title(g.ruler.name+'  ·  '+r.rank+' 级'+(r.trial?'  /  本局试用':''));
          line('体力 '+s.life+' / '+g.terms.life+'　驰援 '+s.court.aid+' 桃　驱退 '+s.court.routed+' 敌');
          line(g.terms.guard?'首次致命伤会消耗虎符，卫队沿路驱退敌军。':'背水试炼 · 虎符禁用');
          for(let lv=1;lv<=r.rank;lv++)line(C.promotion(r.ruler,lv).join('　'));break;
        case 'enemy':{
          const m=g.telegraph||g.boss,boss=m?g.bossDef(m):C.bosses[s.bossId];
          title(boss.name+'  ·  '+boss.tag);line(boss.desc);
          for(const foe of Object.values(C.foes))line(foe.name+'　伤城 '+foe.harm+'　'+foe.desc);break;
        }
        case 'tactic':
          title(s.field+'  ·  '+g.terms.tactic.name);line(g.terms.tactic.passive);line(g.terms.tactic.effect);
          line('战法冷却 '+g.terms.tactic.cd+' 秒。开战后有敌军且蓄力完成时可施放。');break;
        case 'menu':
          row(link('guide'),link('stats'));row(link('enemy'),link('tactic'));row(link('book'),link('ruler'));
          title('设置  ·  本机自动存档');
          for(const [k,name] of [['sound','音效'],['volume','音量'],['numbers','伤害数字'],['reduced','精简特效']])
            row([k,name+'　'+(k==='volume'?Math.round(a.pref.volume*100)+'%':a.pref[k]?'开':'关'),()=>a.setting(k)]);
          row(['practice','重温首战',()=>a.practiceStart()],['practiceHall','军府演练',()=>a.practiceStart(true)]);
          line('演练使用独立临时进度，不影响正式战局。');break;
        case 'guide':
          title('布阵与合星');
          line('拖牌入空位，或先点牌再点目标。相同字、相同星级可合星，最高七星。古碑固定，可向碑上合星。长按查看牌面。');
          line('铲可开格。影可复制同星兵牌与将字。换五张会舍弃兵营余牌，可先把一张放进留牌位。');
          title('成将与连营');
          line('横向从左到右、纵向从上到下拼出将名。共享字可连营，每多一将伤害乘 1.28。不同名将共用三星字或两字皆满星即可觉醒。');
          title('守城与结算');
          line('敌军沿路攻城，体力耗尽即失守。虎符可挡一次致命伤。坚守 60 秒后可换图结算。军府配置下局生效，纯净无尽无广告、无养成加成。');
          for(const d of Object.values(C.terrain))line(d.title+'　'+d.desc);
          for(const k of C.basics)benefits(k);break;
        default:if(C.volumes[id])catalog();else hall();
      }
    }
    if(id==='welcome'){
      close=null;
      footer=at=>{
        // 导入提示放在按钮上方，避免小屏底边与按钮发生重叠。
        ui.text('已有存档？  前往导入',195,at-18,13,'#8d5b3e','center',180);
        y=at;
        row(['skip','跳过教程',()=>a.fresh(),'paper'],['learn','开始首战',()=>{a.back();a.lesson='board';a.save();},'jade']);
      };
    }else if(id==='confirm'){
      actions(['no','取消',close],['yes',data.label,()=>{a.back();data.action();},'red']);
    }else if(id==='revive'){
      close=null;actions(['settle','直接结算',()=>a.settle()],['revive','看视频续命',()=>a.reward('revive'),'red']);
    }else if(id==='report'){
      close=null;
      const next=T.hallPage(a.lesson);
      actions(['hall',next?'军府指引':'军府',()=>open(next||'home'),'jade'],['again','再战一局',()=>{
        if(!r.pure&&!plan.pure&&!a.practice&&p.history.length%3===0)a.ads.intermission();
        a.fresh();
      },'red']);
    }else if(T.hallPage(a.lesson)===id){
      close=null;
      const next=T.pages[T.pages.indexOf(id)+1];
      const advance=key=>{
        a.back();a.lesson=T.hallStep(key);
        if(key)open(key);
        else if(a.practice)return a.leavePractice();
        else if(!a.page&&!g.active)a.open('report');
        a.save();
      };
      actions(['skip','结束指引',()=>advance()],['next',next?'下一步 · '+titles[next]:'完成',()=>advance(next),'jade']);
    }
    ui.modal(page,(a.practice?'演练 · ':'')+(titles[id]||data.title),start=>{y=start;contents();return y;},close,footer);
  };
})(globalThis.Changban);
