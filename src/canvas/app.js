(function(C){
  'use strict';
  const {platform:P,tutorial:T,STEP,FIELD,STASH}=C;
  const prefKey='shanhe.canvas.settings';
  class CanvasGame {
    constructor(config){
      this.ui=new C.UI(P.screen.getContext('2d'));
      this.ads=new C.Ads(P.api,config);this.audio=C.makeAudio();
      this.archive=new C.Archive(P.storage);
      const local=this.archive.open();
      this.profile=local?.profile||C.newProfile();
      this.lesson=T.initial(local,!!this.archive.last);
      let opts;
      try{opts=JSON.parse(P.storage.getItem(prefKey));}catch{}
      this.pref={sound:opts?.sound!==false,numbers:opts?.numbers!==false,reduced:!!opts?.reduced,
        speed:[1,2,3,5].includes(opts?.speed)?opts.speed:1,volume:[.3,.68,1].includes(opts?.volume)?opts.volume:.68};
      this.audio.configure(this.pref.sound,this.pref.volume);
      this.pages=[];this.board=new C.Board(this);
      this.install(new C.Game(this.lesson==='welcome'?T.seed:Date.now(),this.emit.bind(this),local?.state,this.profile));
      if(this.lesson==='welcome')this.open('welcome',null,true);
      else if(!this.game.active)this.end();
      else if(T.hallPage(this.lesson))this.open(T.hallPage(this.lesson));
      this.save();
      if(this.archive.failure)this.message(this.archive.failure);
      P.bind(this);
    }
    get page(){return this.pages[this.pages.length-1];}
    get task(){return this.lesson==='board'?T.task(this.game.s):null;}
    get commercial(){
      return !this.practice&&!this.game.s.run.pure&&!this.profile.plan.pure&&this.ads.enabled&&!this.archive.conflict;
    }
    get canSupply(){return this.commercial&&this.game.active&&!this.game.s.run.supplied&&!this.task;}
    get canTacticSupply(){
      const s=this.game.s;
      return this.commercial&&this.game.active&&s.phase==='fight'&&!this.game.s.run.tacticSupplied&&s.tactic>0&&!this.task;
    }
    get canEmergency(){return this.canSupply||this.canTacticSupply;}
    get canRevive(){
      const s=this.game.s;
      return this.commercial&&s.phase==='ended'&&s.court.used&&!s.run.revived&&!this.profile.history.includes(s.seed);
    }
    install(g){
      this.game=g;this.paused=g.s.phase==='fight';this.pages=[];this.undo=[];
      this.selected=this.target=-1;this.probe=this.pointer=null;
      this.last=this.delta=this.sinceSave=0;this.notice=null;
      if(this.scene)this.scene.reset(g);
      else this.scene=new C.Scene(g,this.pref.reduced);
      this.dirty=true;
    }
    fresh(trial){
      let p=this.profile,seed;
      if(trial){
        p=C.clone(p);p.rulers[trial]=1;p.plan.ruler=trial;
      }
      do{seed=1+Math.floor(Math.random()*0xffffffff);}
      while(seed===this.game.s.seed||p.history.includes(seed)||seed===T.seed);
      this.lesson='';
      const game=new C.Game(seed,this.emit.bind(this),null,p);
      if(trial)game.s.run.trial=trial;
      this.install(game);this.save();
    }
    save(){
      if(this.practice)return true;
      this.sinceSave=0;
      const ok=this.archive.save(this.profile,this.game.s,this.lesson);
      if(!ok){
        this.paused=true;
        this.message(this.archive.conflict?'另一页面更新了存档，请重新载入':'本机存档失败，请检查存储空间');
      }
      return ok;
    }
    setting(k){
      const p=this.pref;
      if(k==='speed')p.speed=({1:3,2:3,3:5,5:1})[p.speed];
      else if(k==='volume')p.volume=p.volume===.68?1:p.volume===1?.3:.68;
      else p[k]=!p[k];
      this.scene.reduced=p.reduced;this.audio.configure(p.sound,p.volume);
      try{P.storage.setItem(prefKey,JSON.stringify(p));}catch{this.message('设置未保存');}
      this.dirty=true;
    }
    hide(){this.hidden=true;this.paused=true;this.audio.stop?.();this.save();}
    show(){this.hidden=false;this.last=this.delta=0;this.dirty=true;}
    resize(){this.board.resize();this.scene.resize();this.dirty=true;}
    message(text){this.notice={text,until:Date.now()+1950};this.dirty=true;}
    open(id,data,small=false){
      this.cancel();this.pages.push(new C.ScrollView(id,data,small));this.dirty=true;
    }
    back(){this.pages.pop();this.dirty=true;this.last=0;}
    confirm(title,body,label,action){this.open('confirm',{title,body,label,action},true);}
    emit(ev,p){
      this.scene.event(ev,p,this.pref.numbers);
      this.audio.play(ev,p);
      if(ev==='fieldChanged'){
        this.cancel();this.select(-1);
      }
      if(ev==='guard')this.message('虎符出阵 · 驱退来敌');
      if(ev==='leak')this.message(this.game.ruler.name+' 体力 −'+p.harm+'　桃子 +'+p.aid);
      if(ev==='boss')this.message(C.bosses[p.mob.boss].name+' 入阵');
      if(ev==='warning')this.message('敌将蓄力 · '+p.name);
      if(ev==='kill'&&p.m.k==='将')this.message('击退'+C.bosses[p.m.boss].name+'　桃子 +'+p.gain);
    }
    end(){
      this.cancel();this.select(-1);this.paused=true;this.pages=[];
      if(this.canRevive){this.save();this.open('revive',null,true);}
      else this.settle();
    }
    settle(retreat=false){
      const s=this.game.s,bill=C.settle(this.profile,s,retreat);
      if(retreat&&!bill)return;
      if(bill){
        s.run.report=bill;
        if(retreat){s.phase='ended';s.life=0;s.run.retired=true;}
        if(this.lesson==='first')this.lesson=T.hallStep('book');
      }
      this.pages=[];this.undo=[];this.paused=true;this.save();this.open('report');
    }
    async reward(kind,trial){
      const g=this.game,s=g.s,r=s.run,p=this.profile,bill=r.report;
      if(this.busy||!this.commercial)return;
      const allowed=()=>{
        if(kind==='revive')return this.canRevive;
        if(kind==='double')return !g.active&&p.history.includes(s.seed)&&!r.doubled&&Number.isSafeInteger(bill?.total)&&bill.total>0;
        if(kind==='trial')return C.lords.includes(trial)&&!p.rulers[trial]&&s.phase!=='fight';
        if(kind==='tactic')return this.canTacticSupply;
        if(kind==='draw'||kind==='tool')return this.canSupply&&(kind==='draw'||s.slots.slice(FIELD).includes(null));
        return false;
      };
      if(!allowed()){this.message('请先空出一个兵营或留牌位');return;}
      if(!this.save())return;
      this.busy=true;this.audio.stop?.();this.dirty=true;
      const complete=await this.ads.watch();
      this.busy=false;this.dirty=true;
      if(!complete||this.game!==g||!allowed()){this.message('视频未完成，未消耗次数');return;}
      if(!this.save())return;
      this.undo=[];
      if(kind==='trial'){this.fresh(trial);return;}
      if(kind==='double'){
        p.merit+=bill.total;p.earned+=bill.total;r.doubled=true;
        this.message('额外军功 +'+bill.total);
      }else if(kind==='revive'){
        r.revived=true;s.life=Math.min(2,g.terms.life);s.phase='fight';
        s.court.used=false;s.court.line=null;s.court.revive=true;
        for(const m of s.mobs)m.stun=Math.max(3,m.stun);
        g.rebuild();this.install(g);this.message('援军抵达，点继续守城');
      }else if(kind==='tactic'){
        s.tactic=0;r.tacticSupplied=true;this.message('战法已刷新');
      }else{
        if(kind==='draw')g.recruit(true);
        else s.slots[s.slots.indexOf(null,FIELD)]=C.token(C.TOOL,++s.id);
        r.supplied=true;this.pages=[];this.select(-1);this.message('补给已送到兵营');
      }
      this.save();
    }
    practiceStart(hall=false){
      this.practice={profile:this.profile,game:this.game,lesson:this.lesson,undo:this.undo};
      this.profile=C.newProfile();this.lesson='board';
      if(hall){
        const ex=T.example();this.profile=ex.profile;ex.game.s.run.report=ex.receipt;
        this.install(ex.game);this.lesson=T.hallStep('book');this.open('book');
      }else this.install(new C.Game(T.seed,this.emit.bind(this),null,this.profile));
    }
    leavePractice(){
      const old=this.practice;this.practice=null;
      this.profile=old.profile;this.lesson=old.lesson;this.install(old.game);this.undo=old.undo;
      if(!this.game.active)this.end();
      this.message('已返回正式战局');
    }
    select(i){
      this.selected=i;this.target=-1;this.probe=null;
      this.scene.preview(this.game.byCell[i]);this.dirty=true;
    }
    put(i,j){
      if(this.task&&(i!==this.task.from||j!==this.task.to))return this.message('请按指引移动亮框中的牌');
      const g=this.game,s=g.s,before=s.phase==='setup'||this.paused?C.clone(s):null;
      const result=g.put(i,j);
      if(result.error)return this.message(result.error);
      if(before){this.undo.push(before);if(this.undo.length>24)this.undo.shift();}
      if(result.treasure)this.message('藏宝 · 桃子 +'+result.treasure+'　战法冷却 −8 秒');
      else if(result.formed?.length)this.message(result.formed.map(t=>t.k).join('、')+' 成将');
      else if(result.type==='merge')this.message(s.slots[j].k+' 升至 '+s.slots[j].lv+' 星');
      this.select(-1);this.save();
    }
    recruit(){
      const error=this.game.recruit();
      if(error)return this.message(error);
      this.undo=[];this.select(-1);this.save();
    }
    command(id){
      const g=this.game,s=g.s,t=this.task;
      if(id==='skip'){
        if(this.practice)return this.leavePractice();
        this.lesson='';this.select(-1);this.save();return;
      }
      if(!T.accepts(t,id))return this.message(t.action||t.title+' · '+t.aim);
      switch(id){
        case 'hall':this.open('home');break;
        case 'menu':case 'ruler':case 'stats':case 'enemy':this.open(id);break;
        case 'sound':case 'speed':this.setting(id);break;
        case 'supply':this.open(this.canEmergency?'supply':'stats');break;
        case 'undo':{
          if(this.selected>=0)return this.select(-1);
          if(!this.undo.length)return this.message('布阵或暂停时移动牌后可以撤销');
          const undo=this.undo,state=undo.pop();
          this.install(new C.Game(1,this.emit.bind(this),state,this.profile));this.undo=undo;break;
        }
        case 'primary':
          if(t?.done){
            if(this.practice)return this.leavePractice();
            this.lesson='first';
          }
          if(s.phase==='setup'){
            if(!g.start())return this.message('请先布下一名能打到道路的兵将');
            this.paused=false;
          }else this.paused=!this.paused;
          if(!this.paused)this.undo=[];
          this.delta=0;this.last=0;this.select(-1);break;
        case 'tactic':
          if(!g.useTactic())return this.open('tactic');
          this.undo=[];this.select(-1);break;
        case 'recruit':{
          const hand=s.slots.slice(FIELD,STASH).filter(Boolean);
          if(s.food<g.cost)return this.canSupply?this.open('supply'):this.message('桃子不足，击破敌军可获得补给');
          if(hand.length&&(!s.draws||hand.some(u=>u.lv>1)))
            return this.confirm('替换兵营','将舍弃余下的 '+hand.length+' 张牌，留牌位不受影响。','花 '+g.cost+' 桃换牌',()=>this.recruit());
          return this.recruit();
        }
        case 'restart':{
          const retire=s.phase==='fight'&&s.time+1e-7>=C.retireAt;
          this.confirm('换一张地图',retire?'结算本局军功，查看战报后重新出征。':'当前布局将被替换。坚守不足 60 秒没有军功。',retire?'结算本局':'重新布阵',()=>retire?this.settle(true):this.fresh());break;
        }
      }
      this.dirty=true;this.save();
    }
    cancel(){
      this.pointer=null;this.target=-1;this.probe=null;
      this.scene.preview(this.game.byCell[this.selected]);this.dirty=true;
    }
    scroll(d){if(this.page){this.page.y=C.clamp(this.page.y+d,0,this.page.max);this.dirty=true;}}
    input(kind,x,y){
      if(this.busy||this.hidden)return;
      const hit=this.ui.find(x,y),slot=this.page?-1:this.board.slot(x,y),now=Date.now(),s=this.game.s;
      this.dirty=true;
      if(kind==='down'){
        this.audio.unlock();
        if(this.page)this.page.v=0;
        this.pointer={x,y,sx:x,sy:y,hit,slot,time:now,last:now,card:s.slots[slot]?.id,
          scroll:this.page&&y>=this.page.top&&y<=this.page.end};
        return;
      }
      const p=this.pointer;if(!p)return;
      if(Math.hypot(x-p.sx,y-p.sy)>6)p.moved=true;
      if(p.scroll&&p.moved)this.page.drag(p.y-y,now-p.last);
      p.x=x;p.y=y;p.last=now;
      if(kind==='move'){
        if(!p.moved||!p.card||this.page||s.slots[p.slot]?.stele||this.task&&p.slot!==this.task.from)return;
        if(!p.drag){this.select(p.slot);p.drag=true;}
        if(this.target!==slot){
          this.target=slot;const r=this.probe=slot>=0&&slot!==p.slot?this.game.probe(p.slot,slot):null;
          this.scene.preview(r?.after?.byCell[slot],r?.after);
        }
        return;
      }
      this.pointer=null;
      if(p.drag){
        this.cancel();
        if(slot>=0&&slot!==p.slot&&s.slots[p.slot]?.id===p.card)this.put(p.slot,slot);
      }else if(!p.moved){
        if(hit&&hit.id===p.hit?.id){this.audio.play('ui');hit.fn();}
        else if(!this.page&&slot>=0&&p.slot===slot){
          if(this.selected>=0&&slot!==this.selected)this.put(this.selected,slot);
          else if(this.task&&this.task.from!==slot)this.message(this.task.title);
          else if(this.selected===slot)this.select(-1);
          else if(s.slots[slot]&&!s.slots[slot].stele)this.select(slot);
          else if(slot===s.path[s.path.length-1])this.open('ruler');
          else if(this.game.road.has(slot))this.open('enemy');
          else this.open('detail',slot);
        }
      }
    }
    tick(dt){
      const g=this.game,scene=this.scene,s=g.s;
      const fighting=s.phase==='fight'&&!this.paused;
      if(fighting){
        const hold=Math.min(dt,scene.impact);scene.impact-=hold;dt-=hold;
        const slow=!!(this.pointer?.drag||g.telegraph||s.court.line!==null);
        scene.tempo=slow?1:this.pref.speed;this.delta+=dt*scene.tempo;
        while(this.delta>=STEP&&g.active){
          this.delta-=STEP;g.tick();
          if(!g.active){this.end();break;}
          if(this.task?.button==='tactic'){this.paused=true;this.delta=0;this.save();break;}
          if(!slow&&(g.telegraph||s.court.line!==null)){this.delta=0;break;}
          if(scene.impact>0)break;
        }
        this.sinceSave+=dt;if(this.sinceSave>=1)this.save();
      }else scene.tempo=1;
      if(fighting||scene.needsClear||scene.fx.length||scene.particles.length){scene.draw(dt);this.dirty=true;}
    }
    frame(now){
      if(this.hidden)return;
      const dt=this.last?C.clamp((now-this.last)/1000,0,.12):0;this.last=now;
      const p=this.pointer;
      if(!this.page){
        if(p&&!p.moved&&!this.task&&Date.now()-p.time>460){
          if(p.slot>=0)this.open('detail',p.slot);
          else if(p.hit?.id==='tactic')this.open('tactic');
        }
        if(!this.page)this.tick(dt);
      }else if(!p&&this.page.tick(dt))this.dirty=true;
      if(this.notice&&Date.now()>this.notice.until){this.notice=null;this.dirty=true;}
      if(this.dirty)this.paint();
    }
    paint(){
      const {ratio,scale,x,y,H}=P.view,{ui}=this,c=ui.c;
      c.setTransform(1,0,0,1,0,0);c.fillStyle='#102722';c.fillRect(0,0,P.screen.width,P.screen.height);
      c.setTransform(ratio*scale,0,0,ratio*scale,x*ratio,y*ratio);
      ui.begin();ui.pointer=this.pointer;this.board.draw();if(this.page)C.panel(this);
      if(this.notice||this.busy){
        const y=this.page?H-104:this.board.bench-48;
        ui.box(29,y,332,39,'#132c29',C.colors.gold,6);
        ui.text(this.busy?'正在播放视频…':this.notice.text,195,y+20,15,C.colors.ivory,'center',312);
      }
      this.dirty=false;
    }
  }
  C.startCanvas=config=>{
    const app=new CanvasGame(config);
    function frame(t){app.frame(t);requestAnimationFrame(frame);}
    frame(0);return app;
  };
  C.CanvasGame=CanvasGame;
})(globalThis.Changban);
