/* 波次界面只读导演已经排好的队列。军情预览、编队进度与实战共用同一份计划。 */
(function(C){
  'use strict';
  const $=id=>document.getElementById(id);
  function text(id,value){
    const node=$(id);
    if(node.textContent!==value)node.textContent=value;
  }
  const percent=n=>Math.min(1,Math.max(0,n)).toFixed(3);
  const mark={blaze:'火',howl:'压',riot:'断',sima:'封'};

  class WaveHUD{
    constructor(){
      this.timers=[];
      this.locks=[];
    }
    clearBanner(){
      clearTimeout(this.timer);
      $('waveBanner').hidden=true;
    }
    banner(message,clear=false){
      this.clearBanner();
      const node=$('waveBanner');
      node.textContent=message;
      node.classList.toggle('reward',clear);
      void node.offsetWidth;
      node.hidden=false;
      this.timer=setTimeout(()=>node.hidden=true,clear?1650:800);
    }
    // 按格计时，不把倒计时写入牌本身。调位时只重建仍存在的状态。
    board(s,slots){
      this.timers=[];
      for(const [i,node] of slots.entries()){
        const h=s.hexes[i];
        if(!h){
          if(node.hasAttribute('data-hex')){
            delete node.dataset.hex;
            node.removeAttribute('aria-description');
            node.querySelector('.hex')?.remove();
          }
          continue;
        }
        const u=s.slots[i],def=C.hexDefs[h.skill];
        node.dataset.hex=h.skill;
        let badge=node.querySelector('.hex');
        if(!badge){
          badge=document.createElement('span');
          badge.className='hex';
          badge.innerHTML='<b></b><small></small><i></i>';
          node.append(badge);
        }
        badge.firstElementChild.textContent=mark[h.skill];
        const rank=badge.querySelector('small');
        rank.textContent=u&&h.skill==='howl'&&u.lv>1?u.lv+'→'+C.effectiveLevel(u,h):'';
        badge.setAttribute('aria-hidden','true');
        node.setAttribute('aria-description',def.name+'，'+def.desc+(rank.textContent?'，'+rank.textContent:''));
        this.timers.push({h,badge,seconds:def.seconds});
      }
      this.countdown();
    }
    countdown(){
      for(const {h,badge,seconds} of this.timers){
        const left=Math.ceil(h.left);
        if(badge.lastElementChild.textContent!==String(left))badge.lastElementChild.textContent=left;
        badge.style.setProperty('--left',percent(h.left/seconds));
      }
    }
    alarm(game,slots,selected,breathLeft,startedOnce){
      const {s,wave:w}=game,prep=s.phase==='prep',boss=game.telegraph||game.boss;
      const def=boss?game.bossDef(boss):w.boss,warning=boss?.prep>0;
      const aimed=warning&&boss.cells.length>0;
      const locked=aimed?C.atRisk(s.slots,def.skill,boss.cells):[];
      if(locked.join()!==this.locks.join()){
        for(const i of this.locks)slots[i].classList.remove('in-danger');
        for(const i of locked)slots[i].classList.add('in-danger');
        this.locks=locked;
      }
      const alarm=$('alarm');
      const future=def&&!boss&&w.events.some((e,i)=>i>=game.cursor&&e.k==='将');
      const forecast=!!def&&!boss&&(prep||future);
      alarm.classList.toggle('forecast',forecast);
      alarm.classList.toggle('live',!!boss);
      alarm.classList.toggle('warning',warning);
      alarm.classList.toggle('avoided',!!aimed&&!locked.length);
      if($('troops').hidden===prep)$('troops').hidden=!prep;
      const fraction=boss?boss.hp/boss.max:prep?1:1-game.remaining/Math.max(1,w.events.length);
      alarm.style.setProperty('--hp',percent(fraction));
      if(boss)alarm.style.setProperty('--cast',percent(1-(warning?boss.prep/def.wind:boss.bossCd/game.bossDelay(def))));
      const breathing=prep&&startedOnce&&breathLeft>0;
      text('leader',boss?def.name:breathing?'下波将至':prep?'下波 · '+w.name:def&&!forecast?'清剿残军':w.name);
      text('trait',boss?def.tag:breathing?'点此速开':forecast?def.name+' · '+def.tag:'');
      text('eta',boss?warning?boss.prep.toFixed(1)+' 秒':Math.ceil(fraction*100)+'% · '+Math.ceil(boss.bossCd)+'秒':
        breathing?Math.ceil(breathLeft)+' 秒后自动迎敌':prep?'':forecast?'敌将将至':s.dispersedAt!==undefined?'援军溃散':'');
      const order=locked.includes(selected)?'点亮格撤离':locked.some(i=>!s.slots[i]?.stele)?'点牌闪避':'古碑被锁';
      text('order',aimed?locked.length?order:'已避开':'');
      const label=[$('leader').textContent,$('trait').textContent,$('geoHint').textContent,
        prep?w.kinds.map(k=>C.foes[k].name).join('、'):'',
        $('eta').textContent,$('order').textContent].filter(Boolean).join('，');
      if(alarm.getAttribute('aria-label')!==label)alarm.setAttribute('aria-label',label);
    }
    render(game,slots,rate,breathLeft,danger,speed,selected=-1,startedOnce=false,breathBusy=false){
      const {s,wave:w}=game,prep=s.phase==='prep',fight=s.phase==='fight';
      if(this.wave!==w){
        this.wave=w;
        text('waveNo','第 '+w.n+' 波');
        $('troops').innerHTML=w.kinds.filter(k=>k!=='将').map(k=>'<b>'+k+'</b>').join('');
        this.team=-1;
      }
      if($('app').dataset.phase!==s.phase){
        $('app').dataset.phase=s.phase;
        text('stateTitle',prep?'整备':fight?'迎敌':'失守');
        $('tactic').hidden=!prep;
        $('march').hidden=!fight;
      }
      this.alarm(game,slots,selected,breathLeft,startedOnce);
      this.countdown();
      const tactic=game.terms.tactic,ready=fight&&s.tactic<=0&&s.mobs.length>0;
      const firstPrep=prep&&!startedOnce&&s.wave===1;
      const tacticReady=!s.tactic;
      const command=$('primary');
      const effect=firstPrep?'#i-play':$('tacticIcon').getAttribute('href');
      if($('commandIcon').getAttribute('href')!==effect)$('commandIcon').setAttribute('href',effect);
      text('command',firstPrep?'迎敌':tactic.name);
      text('commandHint',firstPrep?'第 '+w.n+' 波':fight?(ready?danger?'急令':'释放':s.tactic?Math.ceil(s.tactic)+'秒':'待敌'):
        breathLeft>0?'自动迎敌 · '+Math.ceil(breathLeft)+'秒':'自动迎敌');
      command.classList.toggle('charging',fight&&!ready);
      command.classList.toggle('cast',ready||(!firstPrep&&tacticReady));
      command.classList.toggle('urgent',ready&&!!danger);
      const disabled=String(fight&&!ready);
      if(command.getAttribute('aria-disabled')!==disabled)command.setAttribute('aria-disabled',disabled);
      command.style.setProperty('--charge',percent(1-s.tactic/tactic.cd));
      if(prep){
        text('fieldName',s.field);
        text('tacticState',tactic.name);
        text('tacticClock',s.tactic?Math.ceil(s.tactic)+' 秒':'就绪');
        $('tactic').classList.toggle('available',!s.tactic);
        $('tactic').style.setProperty('--charge',percent(1-s.tactic/tactic.cd));
      }
      if(fight){
        text('squadHint',danger||(this.locks.length?$('order').textContent:
          s.dispersedAt!==undefined?'清剿残军':''));
        $('march').classList.toggle('urgent',!!danger);
      }
      const slow=fight&&rate<speed;
      $('speed').classList.toggle('caution',slow);
      text('tempo',breathLeft>0?(selected>=0||breathBusy?'布阵中':breathLeft.toFixed(1)+' 秒'):slow?rate+'×':'倍速');
      this.geography(game,startedOnce);
    }
    geography(game,startedOnce){
      const s=game.s,terrain=s.phase==='prep'&&s.wave===1&&s.landform&&!startedOnce;
      $('alarm').classList.toggle('geography',!!terrain);
      text('geoHint',terrain?s.field+' · '+game.terms.tactic.hint:'');
    }
  }
  C.WaveHUD=WaveHUD;
})(window.Changban);
