/* 微信只播本地文件，重复利用六个声道。 */
(function(C){
  'use strict';
  const files=new Set('attack arrow charge sweep critical seal special skill quake urgent guard warning bossSkill kill draw move merge copy dig formation awake boss victory tactic lost ui'.split(' '));
  const gaps={attack:135,critical:280,skill:220,kill:190,warning:250,bossSkill:160,urgent:2000};
  class Pool {
    constructor(){this.pool=[];this.cursor=0;this.last={};this.hush=0;}
    unlock(){}
    stop(){for(const a of this.pool)a.stop();}
    configure(on,volume){this.on=on;this.volume=volume;if(!on)this.stop();}
    play(action,p={}){
      const now=Date.now();
      if(!this.on||!this.volume||now-this.last[action]<(gaps[action]||65))return;
      let key=({swap:'move',start:'boss',leak:'lost'})[action]||action;
      if(action==='attack'){
        const style=p.t.def.style;
        if(['execute','arrow'].includes(style))key='arrow';
        if(['whirl','sweep','smash','roar'].includes(style))key='sweep';
        if(style==='charge')key='charge';
      }
      if(action==='skill')key=p.t.awake?'special':['quake','hammer','roar'].includes(p.skillStyle)?'quake':'skill';
      if(action==='kill'&&p.m.k==='将')key='victory';
      if(action==='formation'&&p.awakened.length)key='awake';
      if(!files.has(key)||now<this.hush&&['attack','skill','critical','kill'].includes(action)&&key!=='victory')return;
      if(['warning','guard','boss','tactic','lost','victory'].includes(key))this.hush=now+320;
      this.last[action]=now;
      try{
        const i=this.cursor++%6;
        const a=this.pool[i]??=C.platform.api.createInnerAudioContext();
        a.stop();a.volume=this.volume;a.src='assets/audio/'+key+'.mp3';a.play();
      }catch{} // 无音频设备仍可出战
    }
  }
  C.makeAudio=()=>C.platform.api?new Pool():new C.Effects();
})(globalThis.Changban);
