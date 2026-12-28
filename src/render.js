/* 字阵显示层。地图只在开局和缩放时绘制，战斗坐标始终以格为单位。 */
(function(C) {
  'use strict';
  const {COLS,ROWS,FIELD,point,bosses,foes,pathAt}=C;
  const el=id=>document.getElementById(id);
  const P=96, W=COLS*P, H=ROWS*P, tau=2*Math.PI;
  const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
  const xy=q=>({x:q.x*P,y:q.y*P});
  const at=i=>xy(point(i));
  function rect(c,x,y,w,h,r,fill,stroke,width=1) {
    c.beginPath();c.roundRect(x,y,w,h,r);
    if (fill){c.fillStyle=fill;c.fill();}
    if (stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
  }
  function circle(c,x,y,r,fill,stroke,width=1) {
    c.beginPath();c.arc(x,y,r,0,tau);
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
  }
  function line(c,x,y,u,v,color,w=1) {
    c.lineWidth=w;c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  function text(c,x,y,str,size,color,edge='',font='Zhen') {
    c.textAlign='center';c.textBaseline='middle';
    const fam=font==='Zhen'?"Zhen, 'STKaiti', 'KaiTi', serif":font+', serif';
    c.font=(font==='Zhen'?'':'bold ')+size+'px '+fam;
    if(edge){c.lineWidth=size*.135;c.strokeStyle=edge;c.strokeText(str,x,y);}
    c.fillStyle=color;c.fillText(str,x,y);
  }
  function road(c,path,width,color) {
    c.beginPath();
    for(const [index,i] of path.entries()){
      const a=at(i);
      if(index===0)c.moveTo(a.x,a.y);else c.lineTo(a.x,a.y);
    }
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  }
  function stamp(c,p,k,ink) {
    const {x,y}=p;
    c.save();c.translate(x,y);
    const r=35;
    rect(c,-r,-r+3,2*r,2*r,9,'#65421e66');
    rect(c,-r,-r,2*r,2*r,9,ink,'#fff1bc',2.5);
    rect(c,-r+5,-r+5,2*r-10,2*r-10,5,null,'#ffedb783',1.5);
    for(const a of [-1,1])for(const b of [-1,1])circle(c,a*26,b*26,2.1,'#ffce73');
    text(c,0,3,k,51,'#fff1c9');
    c.restore();
  }
  function chevron(c,x,y,angle,size,color) {
    c.save();c.translate(x,y);c.rotate(angle);
    c.beginPath();c.moveTo(-size*.47,-size*.72);c.lineTo(size*.3,0);c.lineTo(-size*.47,size*.72);
    c.lineWidth=size*.32;c.strokeStyle=color;c.stroke();c.restore();
  }
  function setCanvas(c,ratio) {
    c.canvas.width=Math.round(W*ratio);c.canvas.height=Math.round(H*ratio);
    c.setTransform(c.canvas.width/W,0,0,c.canvas.height/H,0,0);
    c.lineCap='round';c.lineJoin='round';
  }
  function boardArt(c,g) {
    const path=g.s.path; c.clearRect(0,0,W,H);
    const paper=c.createLinearGradient(0,0,W,H);
    paper.addColorStop(0,'#e1d2aa');paper.addColorStop(.52,'#ecdebc');paper.addColorStop(1,'#d6c297');
    c.fillStyle=paper;c.fillRect(0,0,W,H);
    // 不动抽牌序列。山纹、云纹与纸纤维只在地图初始化和缩放时绘制一次。
    for(let i=0;i<FIELD;i++) {
      const {x,y}=at(i);
      if(g.road.has(i))continue;
      const tint=(Math.cos(81*i+g.s.seed)*.5+.5);
      rect(c,x-47.5,y-47.5,95,95,2.4,'rgba(255,249,217,'+(.025+.15*tint)+')','#80683d50',1.3);
      line(c,x-44,y-45,x+44,y-45,'#fff3d486',1.4);
      line(c,x-45,y-44,x-45,y+44,'#fff3d452',1.4);
      c.save();c.translate(x,y);
      const shade='#826a411f';
      if(tint<.38){
        for(let j=0;j<3;j++){
          const l=-38+5*j,h=15+5*j;
          c.beginPath();c.moveTo(l,h);
          c.lineTo(-14,-12+5*j);c.lineTo(-6,-5+5*j);c.lineTo(8,-23+5*j);
          c.lineTo(32-3*j,h);c.lineWidth=1.8;c.strokeStyle=shade;c.stroke();
        }
        circle(c,-21,-19,6,shade);
      }else if(tint>.75){
        for(let j=0;j<3;j++){
          const h=j*6;
          c.beginPath();c.moveTo(-34,h+4);c.lineTo(-20,h+4);
          c.bezierCurveTo(-18,h-8,-11,h-5,-7,h-6);
          c.bezierCurveTo(-8,h-21,12,h-21,12,h-8);
          c.bezierCurveTo(22,h-9,21,h+2,28,h+2);
          c.lineTo(34,h+2);c.strokeStyle=shade;c.lineWidth=1.9;c.stroke();
        }
      }else{
        for(let p=-1;p<2;p++)for(let q=-1;q<2;q++)circle(c,p*22,q*22,1.3,'#8b713a28');
      }
      c.restore();
    }
    road(c,path,93,'#6e583e63');
    road(c,path,89,'#ad8151');
    road(c,path,86,'#ffebbc');
    road(c,path,78,'#f1d499');
    road(c,path,72,'#f4dca9');
    road(c,path,62,'#f8e6bb');
    if(g.terms.hold)road(c,path.slice(g.guardStart),66,'#3b98795c');
    c.setLineDash([1,10]);road(c,path,79,'#8c533018');c.setLineDash([]);
    // 窄小的石板接缝比大面积纹理更容易和开地格区分。
    for(let j=1;j<path.length;j++){
      const a=at(path[j-1]),b=at(path[j]);
      const x=(a.x+b.x)*.5,y=(a.y+b.y)*.5,dx=(b.y-a.y)*.37,dy=(b.x-a.x)*.37;
      line(c,x-dx,y-dy,x+dx,y+dy,'#9c633322',2.3);
      line(c,x-dx+1.8,y-dy+1.8,x+dx+1.8,y+dy+1.8,'#fff3dd7d',1.5);
    }
    c.setLineDash([3,11]);road(c,path,2.6,'#b9855269');c.setLineDash([]);
    for(let j=1;j<path.length-1;j++) {
      const p=at(path[j]),n=at(path[j+1]);
      const theta=Math.atan2(n.y-p.y,n.x-p.x);
      const turn=path[j+1]-path[j]!==path[j]-path[j-1];
      if(j===g.guardStart){stamp(c,p,'守','#155e49');continue;}
      if(turn||j%2===1){
        const x=p.x+Math.cos(theta)*(turn?16:3),y=p.y+Math.sin(theta)*(turn?16:3);
        circle(c,x,y,18,'#f8e6bb');
        chevron(c,x,y,theta,17,j>g.guardStart?'#1b735c':turn?'#98502ae8':'#a46632b8');
      }
    }
    stamp(c,at(path[0]),'敌','#9f311e');
    const end=at(path.at(-1));
    circle(c,end.x,end.y,44,'#ffecb2','#986335',3);
  }
  class Scene {
    constructor(game) {
      this.map=el('map').getContext('2d');this.aim=el('aim').getContext('2d');this.fg=el('battle').getContext('2d');
      this.reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
      this.shake=0;
      this.reset(game);
    }
    reset(game) {
      this.game=game;this.tempo=1;this.needsClear=false;this.fx=[];this.particles=[];this.damaged=new Map();this.t=0;this.range=null;this.shake=0;
      this.resize();
    }
    resize() {
      const box=el('board').getBoundingClientRect();
      this.p=box.width/COLS;
      const scale=Math.min(2.65,this.p/P*Math.max(1.5,devicePixelRatio||1));
      for(const ctx of [this.map,this.aim,this.fg])setCanvas(ctx,scale);
      boardArt(this.map,this.game);this.preview(this.range);this.draw(0);
    }
    preview(input,plan=this.game) {
      this.range=input;
      const c=this.aim;c.clearRect(0,0,W,H);
      const list=Array.isArray(input)?input:input?[input]:[];
      for(const t of list){
        const {x,y}=xy(t),r=t.range*P;
        c.save();
        const ok=t.def.support||t.coverage.length>0;
        if(t.def.style==='rope'){
          for(const rope of plan.ropes)if(rope.start===t.left||rope.end===t.left){
            const a=at(rope.start),b=at(rope.end);
            line(c,a.x,a.y,b.x,b.y,'#206857',9);
            for(const j of rope.crossing){
              const target=at(this.game.s.path[j]);
              circle(c,target.x,target.y,15,'#fff0ad','#185947',5);
            }
          }
          c.restore();continue;
        }
        c.setLineDash([8,6]);
        circle(c,x,y,r,ok?'#40836621':'#b3352323',ok?'#156855cc':'#b33622',3.1);
        c.setLineDash([]);
        if(t.def.style==='advisor'){
          for(const ally of plan.towers)if(!ally.disabled&&!ally.def.support&&C.dist2(t,ally)<=t.range*t.range){
            for(const i of new Set([ally.left,ally.right])){
              const p=at(i);
              rect(c,p.x-45,p.y-46,90,90,12,null,'#624599',6);
            }
          }
          c.restore();continue;
        }
        c.beginPath();c.arc(x,y,r,0,tau);c.clip();
        road(c,this.game.s.path,54,'#399e7355');
        road(c,this.game.s.path,5,'#13745ee6');
        c.restore();
      }
    }
    bursts(p,n,color) {
      if(this.reduced)return;
      const budget=this.tempo>=3?58:128;
      n=Math.min(Math.ceil(n/Math.sqrt(this.tempo)),budget-this.particles.length);
      for(let i=0;i<n;i++) {
        const a=Math.random()*tau,v=66+Math.random()*140;
        this.particles.push({x:p.x,y:p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-42,r:1.4+Math.random()*3,ttl:.18+Math.random()*.24,t:0,color:i%3?color:'#ffecae'});
      }
    }
    add(type,p,d,props) {
      const fast=this.tempo>=3,busy=fast||this.game.s.mobs.length>18;
      const message=['seal','skillTag','tag','damage','money','critical'].includes(type);
      if(this.reduced&&!message)return;
      if(type==='money'&&(busy||this.reduced))return;
      if(type==='skillTag'&&!props.bad&&this.fx.some(f=>f.type==='skillTag'&&
          (busy||Math.abs(f.x-p.x)<160&&Math.abs(f.y-p.y)<68)))return;
      if(type==='damage'&&this.fx.filter(f=>f.type==='damage').length>=(busy?4:9))return;
      if(!message&&this.fx.length>=(busy?35:68))return;
      if(this.fx.length>=80)this.fx.shift();
      const duration=message?(busy&&type!=='seal'?d*.74:d):d/Math.sqrt(this.tempo);
      this.fx.push({type,...p,d:duration,t:0,...props});
    }
    event(ev,p,numbers) {
      if(ev==='formation'){
        const {group=[],newBonds,awakened}=p;
        for(const t of group){
          if(t.camp>=2)this.add('ring',xy(t),.55,{color:'#18745b',span:59});
        }
        for(const {bond,from,to} of newBonds){
          this.add('silk',xy(from),1.15,{to:xy(to)});
          for(const t of [from,to])this.bursts(xy(t),10,'#c93622');
          const pt=xy({x:(from.x+to.x)/2,y:(from.y+to.y)/2});
          this.add('skillTag',pt,1.28,{text:bond.name});
        }
        for(const t of awakened){
          this.add('pillar',xy(t),.61,{});
          this.add('ring',xy(t),.88,{color:'#8b4599',span:120});
          this.bursts(xy(t),18,'#9564ac');
        }
        if(awakened.length){
          const anchor=awakened[0];
          const focus=anchor.hubs.find(i=>this.game.s.slots[i].lv>=C.HUB_STAR);
          const spot=focus===undefined?xy(anchor):at(focus);
          this.add('seal',spot,1.14,{text:awakened.length===1?anchor.k+'觉醒':awakened.length+' 将觉醒'});
        }else if(group.length>1&&!newBonds.length){
          this.add('skillTag',xy(group[0]),1,{text:group.length+' 将连营',color:'#1f6f55'});
        }
      }else if(ev==='copy'){
        if(p.a<FIELD||p.b<FIELD)this.add('ring',at(p.a<FIELD?p.a:p.b),.52,{color:'#755198',span:69});
      }else if(ev==='echo'){
        this.add('dashTrail',xy(p.t),.32,{pts:[xy(p.t),...p.targets.map(xy)],color:'#874fa6'});
      }else if(ev==='guard'){
        const gate=at(this.game.s.path.at(-1));
        this.add('ring',gate,.82,{color:'#db9424',span:148});
        this.add('skillTag',gate,1.38,{text:'虎符 · 虎贲出城',color:'#dda02c'});
        this.bursts(gate,27,'#cf661b');
      }else if(ev==='rout'){
        for(const m of p.targets.slice(0,5)){
          this.bursts(xy(m),6,'#ffc64c');
          this.add('ring',xy(m),.27,{color:'#d28326',span:37});
        }
      }else if(ev==='tactic'){
        this.add('skillTag',{x:W/2,y:H*.34},1,{text:p.field+' · '+p.name});
        if(p.field==='虎牢关'){
          const hit=[...p.targets.filter(m=>m.k==='将'),...p.targets.filter(m=>m.k!=='将').slice(0,7)];
          hit.slice(0,11).forEach((m,i)=>this.add('stone',xy(m),.69,{delay:i*.025}));
        }else if(p.field==='八卦阵'){
          const focus=p.targets.find(m=>m.k==='将')||p.targets[0];
          this.add('sigil',xy(focus),1.13,{});
          for(const m of p.targets.slice(0,10))this.add('ring',xy(m),.73,{color:'#147878',span:48});
        }else{
          this.add('flames',{x:0,y:0},1.46,{pts:this.game.s.path.map(at)});
        }
      }else if(ev==='snare'){
        this.add('ring',xy(p.m),.31,{color:'#215493',span:35});
      }else if(ev==='charge'){
        this.add('skillTag',xy(p.t),.85,{text:p.text,color:p.t.def.color});
      }else if(ev==='mine'){
        const spot=xy(p.z);
        this.add('quake',spot,.38,{r:p.z.r*P});
        this.add('ring',spot,.62,{color:'#156657',span:p.z.r*P});
        this.bursts(spot,15,'#f9b437');
      }else if(ev==='spread'){
        const spot=xy(p.m);
        for(const m of p.targets.slice(0,4))this.add('dashLine',spot,.32,{to:xy(m),color:'#be4219'});
        if(p.death){
          this.add('ring',spot,.37,{color:'#c64b1e',span:2*P});
          this.bursts(spot,12,'#e8611f');
        }
      }else if(ev==='swordWave'){
        const {t,first,targets}=p;
        this.add('crescent',xy(t),.28,{r:(t.range+.45)*P,angle:Math.atan2(first.y-t.y,first.x-t.x)-.5,color:'#237f90'});
        if(t.awake)for(const m of targets.slice(0,6))this.add('slash',xy(t),.26,{q:xy(m),color:'#1f8894'});
      }else if(ev==='attack') {
        const {t,targets,special}=p;
        if(this.reduced||this.fx.length>=(this.tempo>=3?18:42))return;
        const src=xy(t),a=t.def.style,cut=['whirl','sweep','roar','smash'].includes(a);
        if(a==='arc'){
          this.add('dashTrail',src,.28,{pts:[src,...targets.map(xy)],color:t.def.color});
          return;
        }
        const type=cut?'slash':['arrow','execute','hunt'].includes(a)?'arrow':'stab';
        for(const m of targets.slice(0,cut?1:special?4:2)) {
          const q=xy(m);this.add(type,src,type==='slash'?.22:.16,{q,special,color:t.def.color});
        }
      } else if(ev==='skill') {
        const {t,targets,skillName,skillStyle}=p;
        const src=xy(t);
        const detail=p.punished?' · 天罚':p.bonus?' +'+p.bonus+'桃':p.rounds>1?' ×'+p.rounds:
          p.shock?' · 震爆':p.stacks?' · '+p.stacks+'层':p.execute?' · 斩':p.power>1?' · 诗韵':'';
        this.add('skillTag',src,.95,{text:(p.ordered?'敕令 · ':'')+skillName+detail,color:p.ordered?'#813c16':t.awake?'#703377':t.def.color});
        if(t.awake)this.add('ring',src,.52,{color:'#9859b8',span:69});
        if(!this.reduced && ['roar','quake','pillar','crescent'].includes(skillStyle)) this.shake=Math.max(this.shake,.22);
        if(['dash','raid','rush'].includes(skillStyle)) {
          const pts=p.points.map(xy);
          if(pts.length){
            if(skillStyle==='dash'&&t.awake)this.add('dashTrail',src,1.34,{pts,passes:7,color:'#188abe'});
            else this.add('dashTrail',src,skillStyle==='dash'?.79:.53,{pts:[src,...pts],color:t.def.color});
          }
          for(const spot of pts.slice(0,8))this.bursts(spot,5,t.def.color);
        }else if(skillStyle==='roar'){
          const end=xy(p.center);
          for(const a of p.from.slice(0,8))this.add('dashLine',xy(a),.38,{to:end,color:'#a4321e'});
          this.add('ring',src,.53,{color:'#ca4528',span:p.r*P});
          this.bursts(end,20,'#ea6233');
        }else if(skillStyle==='thunder'){
          // 雷法的最后一弹更亮。同一目标连中时交替劈落，避免画成一束静止的线。
          this.add('thunder',src,.33+targets.length*.051,{pts:targets.map(xy)});
          if(p.punished)this.add('pillar',xy(p.punished),.56,{});
        } else if(skillStyle==='hammer'){
          const spot=xy(p.center);
          this.add('quake',spot,.58,{r:1.6*P});this.add('pillar',spot,.36,{});
          if(p.shock)this.add('ring',spot,.67,{color:'#ffcc49',span:1.6*P});
        } else if(skillStyle==='poem'){
          this.add('ring',src,.5,{color:'#289ca7',span:94});
        } else if(['order','spring','breach','fire','reap'].includes(skillStyle)){
          const color=t.def.color;
          this.add('ring',src,.6,{color,span:(skillStyle==='order'?2.6:t.range)*P});
          for(const m of targets.slice(0,7)){
            this.bursts(xy(m),7,color);
            if(skillStyle==='fire')this.add('ring',xy(m),.42,{color:'#db491e',span:45});
            if(skillStyle==='reap')this.add('slash',src,.29,{q:xy(m),special:true,color});
            if(skillStyle==='spring')this.add('silk',src,.59,{to:xy(m),cool:true});
          }
          if(skillStyle==='spring')this.add('rain',t.awake?{x:W/2,y:H/2}:src,.7,{r:t.awake?W*.55:t.range*P});
          if(skillStyle==='order')for(const ally of targets)this.add('dashLine',src,.44,{to:xy(ally),color:'#ba872a'});
        } else if(skillStyle==='pillar') {
          const tgt=xy(p.target||targets[0]||t);
          this.add('pillar',tgt,.52,{});
          this.bursts(tgt,p.stacks?28:18,'#ffd059');
        } else if(skillStyle==='crescent') {
          this.add('crescent',src,.46,{r:(t.range+.38)*P,color:'#1e9c6e'});
          this.bursts(src,16,'#62e6a5');
        } else if(skillStyle==='quake') {
          this.add('quake',src,.55,{r:(t.range+.3)*P});
          this.bursts(src,22,'#d98b26');
          for(const [i,m] of targets.slice(0,8).entries())this.add('dashLine',xy(p.from[i]),.31,{to:xy(m),color:'#a84116'});
          for(const m of p.collisions.slice(0,4))this.add('ring',xy(m),.45,{span:82,color:'#dc7c26'});
        } else if(skillStyle==='ambush') {
          for(const z of p.zones)this.add('ring',xy(z),.55,{color:'#1a8a78',span:44});
        } else if(skillStyle==='volley') {
          const a=Math.atan2(p.target.y-t.y,p.target.x-t.x);
          const dx=Math.cos(a),dy=Math.sin(a);
          const len=Math.min((dx>0?W-src.x:src.x)/Math.abs(dx),(dy>0?H-src.y:src.y)/Math.abs(dy));
          this.add('sunArrow',src,.48,{a,len});
          if(p.turn?.length>1)this.add('dashTrail',src,.77,{pts:p.turn.map(xy),color:'#c8801e',delay:.25});
        } else if(skillStyle==='rain') {
          const ctr=xy(p.zone);
          this.add('rain',ctr,.55,{r:p.zone.r*P});
          this.bursts(ctr,16,'#40b384');
        }
      } else if(ev==='heal'){
        this.add('ring',xy(p.m),.6,{color:'#669e38',span:P*2});
      } else if(ev==='warning'){
        this.add('ring',xy(p.boss),.55,{color:'#b62826',span:P});
      } else if(ev==='bossSkill') {
        const b=p.boss,pt=xy(b);
        const missed=p.cells.length&&!p.hitCells.length;
        this.add('skillTag',pt,1.1,{text:missed?'避开':p.name,bad:!missed,color:'#1f6b52'});
        if(['blaze','riot','howl'].includes(p.skill)){
          for(const i of p.hitCells){
            const target=at(i);
            this.add('dashLine',pt,.36,{to:target,color:'#9f2316'});
            if(p.skill==='blaze')this.add('pillar',target,.44,{});
            this.add('ring',target,.5,{color:'#be2e15',span:70});
            this.bursts(target,12,'#b82412');
          }
        } else if(p.skill==='lubu'&&!p.prep) {
          this.add('dashLine',xy(p.from),.42,{to:xy(p.to),color:'#d9331f'});
          if(!this.reduced) this.shake=.2;
        } else if(p.skill==='dongzhuo') {
          this.add('ring',pt,.5,{color:'#e8e0c8',span:74});
        } else if(p.skill==='caocao') {
          this.add('ring',pt,.6,{color:'#eb7a28',span:2.6*P});
        } else if(p.skill==='sima') {
          for(const c of p.cells||[]) {
            this.add('freezeBolt',pt,.5,{to:at(c)});
          }
        } else if(p.skill==='qin') {
          for(const ln of p.lines||[]) {
            this.add('dashLine',xy(ln),.46,{to:pt,color:'#b81d2c'});
          }
        }
      } else if(ev==='critical'){
        const pt=xy(p.m);this.damaged.set(p.m.id,this.t);
        this.bursts(pt,7,'#e3271a');
        if(!numbers)return;
        // 多段技能只合并同一受击者的数字，避免高倍速下整条路被遮住。
        const old=this.fx.find(e=>e.type==='critical'&&e.id===p.m.id&&e.t<.21);
        if(old){old.amount+=p.damage;return;}
        const active=this.fx.filter(e=>e.type==='critical');
        if(active.length>=(this.tempo>=3?3:5)||active.some(e=>e.t<.26&&Math.abs(e.x-pt.x)<120&&Math.abs(e.y-pt.y)<62))return;
        this.add('critical',pt,.77,{id:p.m.id,amount:p.damage});
      } else if(ev==='hit') {
        const {m,damage,special}=p,pt=xy(m);this.damaged.set(m.id,this.t);
        this.bursts(pt,special?5:2,'#9e4a27');
        if(!numbers||damage<=0||this.tempo>=3&&!special&&m.k!=='将')return;
        const old=this.fx.find(e=>e.type==='damage'&&e.t<.25&&Math.abs(e.x-pt.x)<66&&Math.abs(e.y-pt.y)<50);
        if(old&&old.id===m.id) {old.amount+=damage;old.special=old.special||special;}
        else if(!old&&this.fx.length<38)this.add('damage',pt,.5,{id:m.id,amount:damage,special});
      } else if(ev==='kill') {
        const pt=xy(p.m);
        this.bursts(pt,p.m.k==='将'?24:6,'#bc7920');
        if(numbers&&this.fx.length<34)this.add('money',pt,.75,{amount:p.gain});
      } else if(ev==='dig'||ev==='merge'||ev==='move'||ev==='swap') {
        if(p.b<FIELD) {
          const pt=at(p.b),strong=ev==='merge'||ev==='dig';
          this.bursts(pt,strong?18:5,'#c48d2e');
          if(strong)this.add('ring',pt,.36,{color:'#bb751e',span:66});
        }
        if (p.formed)for (const f of p.formed) {
          this.bursts(xy(f),24,'#bb6117');this.add('tag',xy(f),.86,{text:f.k+'出阵'});
        }
      } else if(ev==='leak')this.add('tag',at(this.game.s.path.at(-1)),.92,{text:'−'+p.harm,bad:true});
    }
    drawZones(c) {
      for(const z of this.game.s.zones||[]) {
        const {x,y}=xy(z),r=z.r*P;
        if(z.style==='mine'){
          c.save();c.translate(x,y);c.rotate(-.12);
          circle(c,0,0,32,'#164f44e6',z.awake?'#eab0ff':'#ffe398',3);
          circle(c,0,0,26,null,'#f8dd937d',2);
          text(c,0,0,'伏',38,'#fff1c7');
          c.restore();continue;
        }
        const alpha=Math.min(1,z.ttl*.8);
        c.save();c.translate(x,y);c.globalAlpha=alpha*.85;
        circle(c,0,0,r,'#1b7a6b24','#1d8d78cc',2.8);
        if(z.style==='rain'&&!this.reduced){
          for(let n=0;n<9;n++){
            const fall=(this.t*2.5+n*.47)%1;
            const ax=Math.cos(n*2.4)*r*.64,ay=(fall-.5)*r;
            line(c,ax+9,ay-22,ax,ay,'#227459bb',3.4);
          }
        }
        if(!this.reduced)c.rotate(this.t*.9);
        c.beginPath();
        for(let i=0;i<8;i++){
          const a=i*tau/8,rx=Math.cos(a)*(r*.88),ry=Math.sin(a)*(r*.88);
          if(i===0)c.moveTo(rx,ry);else c.lineTo(rx,ry);
        }
        c.closePath();c.strokeStyle='#e8d27acc';c.lineWidth=2;c.stroke();
        c.restore();
      }
    }
    drawRopes(c) {
      for(const rope of this.game.ropes) {
        const a=at(rope.start),b=at(rope.end);
        const dx=Math.sign(b.x-a.x)*37,dy=Math.sign(b.y-a.y)*37;
        c.save();
        line(c,a.x+dx,a.y+dy,b.x-dx,b.y-dy,'#623415',6);
        c.setLineDash([5,5]);
        line(c,a.x+dx,a.y+dy,b.x-dx,b.y-dy,'#ffd175',3);
        c.restore();
        for(const j of rope.crossing){
          const p=at(this.game.s.path[j]);circle(c,p.x,p.y,6,'#c17839','#fff6c3',2);
        }
      }
    }
    drawGuard(c) {
      const {path,court}=this.game.s;
      if(court.line===null)return;
      const loc=d=>xy(pathAt(path,clamp(d,0,path.length-1)));
      const a=loc(court.line),b=loc(court.line+.18),v=loc(court.line-.18);
      c.save();
      if(!this.reduced){
        const end=Math.min(path.length-1,court.line+3.65);
        c.beginPath();c.moveTo(a.x,a.y);
        for(let j=Math.ceil(court.line);j<end;j++){const p=loc(j);c.lineTo(p.x,p.y);}
        const tail=loc(end);c.lineTo(tail.x,tail.y);
        for(const [w,ink] of [[55,'#bc651331'],[32,'#ffc35691'],[11,'#fff6acdf']]){
          c.lineWidth=w;c.strokeStyle=ink;c.stroke();
        }
        for(const d of [1.6,.87]){
          if(court.line+d>path.length-1)continue;
          const p=loc(court.line+d);
          circle(c,p.x,p.y,24,'#1b5147','#916026',4);
          circle(c,p.x,p.y,20,null,'#ffd884',2);
          text(c,p.x,p.y+1,'卫',29,'#ffefb5');
        }
      }
      c.translate(a.x,a.y);
      c.save();c.rotate(Math.atan2(v.y-b.y,v.x-b.x));
      for(const dy of [-1,1]){
        line(c,-33,dy*30,33,dy*30,'#644124',6);
        line(c,-33,dy*30,33,dy*30,'#ffda7e',2);
        chevron(c,38,dy*30,0,13,'#af5b1d');
        if(!this.reduced){
          line(c,-56,dy*20,-22,dy*20,'#ffec86',4);
          line(c,-41,dy*38,-12,dy*38,'#a85824',3);
        }
      }
      c.restore();
      const radius=this.reduced?35:35+Math.sin(this.t*14)*1.7;
      circle(c,0,0,radius+5,'#fff4b8','#ab5e17',3);
      circle(c,0,0,radius,'#75341c','#fac859',5);
      text(c,0,1,'卫',46,'#fff4bb');
      c.restore();
    }
    drawWarnings(c) {
      const s=this.game.s;
      for(const boss of s.mobs){
        if(!boss.prep)continue;
        const def=bosses[boss.boss],part=1-boss.prep/def.wind;
        c.save();
        if(def.skill==='lubu'){
          c.beginPath();
          for(let d=0;d<=3.31;d+=.1){
            const a=xy(pathAt(s.path,boss.d+d));
            if(d===0)c.moveTo(a.x,a.y);else c.lineTo(a.x,a.y);
          }
          c.strokeStyle='#a8212377';c.lineWidth=44;c.stroke();
        }
        const targets=C.atRisk(s.slots,def.skill,boss.cells);
        for(const i of boss.cells){
          const {x,y}=at(i);
          if(!targets.includes(i)){
            c.save();c.setLineDash([7,6]);
            circle(c,x,y,41,'#22886315','#247654',4);
            c.restore();
            const px=x+26,py=y-27;
            circle(c,px,py,14,'#166746','#fbf2cd',2);
            line(c,px-6,py,px-1,py+5,'#fcffe0',3);
            line(c,px-1,py+5,px+6,py-5,'#fcffe0',3);
            continue;
          }
          // 中央留给牌面与星级，倒计时沿外圈收缩，数值由军情栏显示。
          const pulse=this.reduced?0:Math.sin(this.t*11)*2;
          circle(c,x,y,41+pulse,'#ce1b1b16','#8c1c12',7);
          c.beginPath();c.arc(x,y,41+pulse,-tau*.25,tau*(.75-part));
          c.strokeStyle='#fff1a4';c.lineWidth=3.8;c.stroke();
          for(const a of [-1,1])for(const b of [-1,1]){
            const px=x+a*43,py=y+b*43;
            line(c,px,py,px-a*17,py,'#b31d11',6);
            line(c,px,py,px,py-b*17,'#b31d11',6);
          }
        }
        c.restore();
      }
    }
    enemy(c,m) {
      const {x,y}=xy(m),boss=m.k==='将',def=foes[m.k],info=bosses[m.boss];
      const k=boss?info.name:m.k;
      const r=boss?34:m.k==='盾'?28:24,wide=boss?(k.length===3?86:76):r*2;
      c.save();c.translate(x,y);
      if(m.prep>0) {
        circle(c,0,0,r+12+(this.reduced?0:Math.sin(this.t*10)*3),'#e03e2230','#ff4d2e',4);
      } else if(m.rage>0||(boss&&info.skill==='lubu'&&m.hp<=m.max*.5)) {
        circle(c,0,0,r+8,'#c924182a','#ff5e3a',3);
      } else if(m.aura||m.slow>0||m.armorBreak>0||boss) {
        circle(c,0,0,r+4,null,m.aura==='ward'?'#b57e22':m.aura==='haste'?'#e67322':m.slow>0?'#459bd4':m.armorBreak>0?'#d9a520':boss?'#aa301bab':'#cd7626',3);
      }
      const fill=this.damaged.has(m.id)?'#cd6839':def.color;
      if(boss) {
        rect(c,-wide*.5,-r+3,wide,r*2,12,'#6f2117','#6f301b',3);
        rect(c,-wide*.5,-r,wide,r*2,12,fill,'#ffce69',3);
      } else {
        circle(c,0,3,r,'#633722');
        circle(c,0,0,r,fill,'#fff0c7',2.6);
        if (m.k==='盾')circle(c,0,0,r-5,null,'#d4bc7a',1.8);
      }
      text(c,0,1,k,boss?(k.length===3?24:31):33,'#fff4cf');
      if(m.snare)circle(c,0,0,r+7,null,'#2c7fbf',4);
      if(m.mark)circle(c,0,r+6,4,'#da940b','#fff4a9',1);
      if(m.burn>0||m.fireLeft>0||m.flame)circle(c,0,0,r+5,null,m.flame?.trueFire?'#d73720':'#f8752c',4);
      if(m.wounds)for(let j=0;j<m.wounds;j++){
        const a=tau*(.06+j*.08);circle(c,Math.cos(a)*(r+4),Math.sin(a)*(r+4),3.8,'#177758','#ffe896',1.1);
      }
      if(m.stun>0)text(c,0,-r-20,'晕',22,'#fff385','#682c17');
      else if(m.chaos||m.dread||m.exposed||m.flame)text(c,0,-r-21,m.chaos?'乱':m.dread?'寒':m.exposed?'伏':'燃',23,m.flame?'#ffd178':'#d3fcff','#59270e');
      else if(m.armorBreak>0)text(c,0,-r-20,'破',20,'#ffd270','#5c2610');
      if(m.hp<m.max||m.shield>0||boss) {
        const top=-r-11;
        rect(c,-wide*.5,top,wide,7,2,'#522d1b');
        rect(c,-wide*.5+1,top+1,(wide-2)*Math.max(0,m.hp/m.max),5,1,boss?'#ffc751':'#ee5431');
        if(m.shield>0) {
          const sw=(wide-2)*Math.min(1,m.shield/m.max);
          rect(c,-wide*.5+1,top+1,sw,5,1,'#f2f7ffde');
        }
      }
      c.restore();
    }
    shot(c,f,q) {
      const {x,y,color,special}=f,dx=f.q.x-x,dy=f.q.y-y,len=Math.hypot(dx,dy);
      c.translate(x,y);c.rotate(Math.atan2(dy,dx));
      if (f.type==='slash') {
        const r=special?70:46;
        c.translate(len,0);c.rotate(q*2.2-1.1);
        c.beginPath();c.moveTo(-r*.44,-r);
        c.bezierCurveTo(r*.92,-r*.43,r*.85,r*.51,-r*.36,r);
        c.bezierCurveTo(r*.48,r*.35,r*.58,-r*.2,-r*.44,-r);
        c.fillStyle=special?'#bc511db3':color+'aa';c.fill();
        c.lineWidth=2.6;c.strokeStyle='#fff6c985';c.stroke();
      } else if(f.type==='arrow'){
        const end=q*len;
        c.translate(end,-Math.sin(Math.PI*q)*17);
        line(c,-34,0,1,0,'#372d19',2.8);line(c,-34,0,-27,0,color,5);
        line(c,-9,-4,0,0,color,3);line(c,-9,4,0,0,color,3);
      } else {
        const end=len*Math.min(1,q*3.6),start=Math.min(end,Math.max(18,len*(q-.18)));
        line(c,start,0,end,0,color+'cc',special?9:5);
        line(c,start,0,end,0,'#fff6d6',special?3:1.6);
        line(c,end-11,-5,end+3,0,color,3);line(c,end-11,5,end+3,0,color,3);
      }
    }
    drawFx(c,f,r) {
      const {x,y}=f;
      if(f.type==='silk'){
        const {x:u,y:v}=f.to;
        const bend=Math.min(1,r*2.4),mx=(x+u)*.5+(v-y)*.16,my=(y+v)*.5-(u-x)*.16;
        c.beginPath();c.moveTo(x,y);
        for(let n=1;n<=24;n++){
          const k=bend*n/24;
          c.lineTo((1-k)**2*x+2*k*(1-k)*mx+k*k*u,(1-k)**2*y+2*k*(1-k)*my+k*k*v);
        }
        c.strokeStyle=f.cool?'#316d85':'#a52d16';c.lineWidth=8;c.stroke();
        c.setLineDash([13,9]);c.lineDashOffset=-r*92;c.strokeStyle='#ffe4a1';c.lineWidth=4;c.stroke();
        for(const [dx,dy] of [[x,y],[u,v]])circle(c,dx,dy,24+Math.sin(r*Math.PI)*12,null,f.cool?'#50aace':'#c83424',4);
      }else if(f.type==='stone'){
        const k=clamp((r-f.delay)/.43,0,1),land=clamp((r-.43-f.delay)/.3,0,1);
        if(!k)return;
        if(k<1){
          c.translate(x+84*(1-k),y-217*(1-k*k));c.rotate(k*1.1);
          for(const dx of [-16,1,16])line(c,dx+12,-72,dx,0,'#ffc259ba',8);
          c.beginPath();c.moveTo(-29,-12);c.lineTo(-8,-32);c.lineTo(20,-24);
          c.lineTo(31,10);c.lineTo(10,30);c.lineTo(-26,20);c.closePath();
          c.fillStyle='#62432f';c.fill();c.strokeStyle='#ffe6a1';c.lineWidth=4;c.stroke();
          c.beginPath();c.moveTo(-25,-11);c.lineTo(-6,-27);c.lineTo(14,-21);c.lineTo(-7,1);c.closePath();
          c.fillStyle='#c49457';c.fill();
        }else{
          circle(c,x,y,10+44*land,'#c18c461e','#ffcc69',6*(1-land)+.5);
          for(let j=0;j<7;j++){
            const a=j*tau/7,d=12+land*(46+j*4);
            circle(c,x+Math.cos(a)*d,y+Math.sin(a)*d,1+6*(1-land),j%2?'#80502e':'#edb856');
          }
        }
      }else if(f.type==='sigil'){
        c.translate(x,y);c.rotate(r*.78);
        const d=68+Math.sin(Math.PI*r*.72)*82;
        circle(c,0,0,d,'#388e8915','#134f4b',6);circle(c,0,0,d-8,null,'#fff1b5',3);
        for(let n=0;n<8;n++){
          c.rotate(tau/8);
          for(let j=0;j<3;j++){
            const p=d-21-j*10;
            if(n&(1<<j)){
              line(c,p,-23,p,-5,'#204e49',6);line(c,p,5,p,23,'#204e49',6);
            }else line(c,p,-23,p,23,'#cf861e',6);
          }
        }
      }else if(f.type==='flames'){
        for(const [i,p] of f.pts.entries()){
          const k=r*1.9-i/f.pts.length;
          if(k<0||k>1)continue;
          const h=42*Math.sin(k*Math.PI);
          c.save();c.translate(p.x,p.y+14);
          c.beginPath();c.moveTo(0,11);c.quadraticCurveTo(-34,4,-15,-h*.63);
          c.quadraticCurveTo(-3,-7,8,-1.6*h);c.bezierCurveTo(4,-h*.5,48,-8,0,11);
          c.fillStyle='#d34024bb';c.fill();circle(c,0,-.3*h,h*.28,'#ffdc81');c.restore();
        }
      }else if(f.type==='seal'){
        const n=Math.min(1,r*4),fade=Math.min(1,3-r*3);
        if(!this.reduced){
          for(let i=0;i<10;i++){
            const a=tau*i/10+r*.64,inner=42+66*r,outer=inner+23*fade;
            const draw=(radius)=>[x+Math.cos(a)*radius,y+Math.sin(a)*radius];
            line(c,...draw(inner),...draw(outer),i%2?'#ffe9a4':'#874980',4);
          }
        }
        c.translate(clamp(x,106,W-106),clamp(y<120?y+88:y-88,40,H-40));
        c.scale(.83+.17*n,.83+.17*n);
        rect(c,-101,-28,202,56,10,'#51285efa','#ffd779',3);
        rect(c,-95,-22,190,44,6,null,'#ffdd9377',1.6);
        text(c,0,2,f.text,35,'#fff0ae');
      }else if(f.type==='tag') text(c,clamp(x,67,W-67),clamp(y-40-42*r,24,H-18),f.text,29,f.bad?'#ffb086':'#ffedac','#5e2d10');
      else if(f.type==='skillTag'){
        const hw=Math.min(218,f.text.length*16+11);
        c.translate(clamp(x,hw+4,W-hw-4),clamp(y-57-31*r,26,H-27));
        rect(c,-hw,-20,hw*2,41,7,f.bad?'#932817ee':'#142d2be6',f.bad?'#ffd4aa':'#f1d298',1.8);
        if(f.color)rect(c,-hw+3,-12,5,24,2,f.color);
        text(c,1,2,f.text,30,f.bad?'#fff6d1':'#ffe9b7');
      }
      else if(f.type==='critical'){
        const str=f.amount>=1e4?(f.amount/1e4).toFixed(1)+'万':Math.ceil(f.amount);
        const scale=this.reduced?1:1+.19*Math.sin(Math.min(1,r*3)*Math.PI);
        c.translate(clamp(x,113,W-113),clamp(y-40-61*r,36,H-34));
        c.scale(scale,scale);c.rotate(-.085);
        if(f.amount){
          const hw=Math.min(66,str.length*11);
          rect(c,-hw-38,-20,40,40,5,'#a01c0a','#fff1b8',2.5);
          text(c,-hw-18,2,'会',32,'#ffefbb');
          text(c,21,3,str,43,'#bb160d','#fff6cc','Georgia');
        }else text(c,0,2,'会心',39,'#b0190e','#fff6cc');
      }
      else if(f.type==='money') text(c,clamp(x+19,36,W-36),Math.max(17,y-12-49*r),'+'+f.amount,21,'#ffe57b','#694014','Georgia');
      else if(f.type==='damage') text(c,clamp(x-5,28,W-28),Math.max(18,y-33-51*r),f.amount>=1e4?(f.amount/1e4).toFixed(1)+'万':Math.round(f.amount),f.special?29:22,f.special?'#ffd87c':'#fff8e6','#5d321b','Georgia');
      else if(f.type==='ring') circle(c,x,y,6+f.span*(1-(1-r)**2),null,f.color+'bb',5*(1-r)+1);
      else if(f.type==='sunArrow'){
        const head=f.len*Math.min(1,r*1.6);
        c.translate(x,y);c.rotate(f.a);
        line(c,0,0,head,0,'#833e08a8',20*(1-r)+4);
        line(c,0,0,head,0,'#ffcd55',13*(1-r)+2);
        line(c,0,0,head,0,'#fffbe3',4);
        c.translate(head,0);c.beginPath();c.moveTo(20,0);c.lineTo(-29,17);c.lineTo(-18,0);c.lineTo(-29,-17);
        c.closePath();c.fillStyle='#fff4af';c.fill();c.lineWidth=3;c.strokeStyle='#b96518';c.stroke();
      } else if(f.type==='thunder'){
        const n=f.pts.length;
        for(let i=0;i<n;i++){
          const age=r*(n+2)-i;
          if(age<0||age>3)continue;
          const b=f.pts[i],from=f.pts[i-1];
          const a=from&&Math.hypot(from.x-b.x,from.y-b.y)>12?from:{x:b.x+(i%2?1:-1)*34,y:Math.max(0,b.y-250)};
          c.beginPath();c.moveTo(a.x,a.y);
          for(let j=1;j<5;j++)c.lineTo(a.x+(b.x-a.x)*j/5+(j%2?15:-15),a.y+(b.y-a.y)*j/5+(j%2?-9:9));
          c.lineTo(b.x,b.y);c.strokeStyle='#6a46b0';c.lineWidth=8+i*.68;c.stroke();
          c.strokeStyle='#fff4ff';c.lineWidth=3+i*.24;c.stroke();
          circle(c,b.x,b.y,10+age*9,null,'#cfa5ff',4);
        }
      } else if(f.type==='dashTrail') {
        const pts=f.pts;
        if(pts.length<2)return;
        // 让剑光沿实际攻击顺序扫过目标，长路径只保留移动中的一段尾迹。
        if(f.delay&&r<f.delay)return;
        const phase=f.delay?(r-f.delay)/(1-f.delay):r;
        const pass=Math.min(1,phase)*(f.passes||1);
        const progress=f.passes?1-Math.abs(1-pass%2):Math.min(1,phase*1.35);
        const end=(pts.length-1)*progress;
        const tailSize=pts.length>10?8:pts.length;
        const start=f.passes&&Math.floor(pass)%2?Math.min(pts.length-1,end+tailSize):Math.max(0,end-tailSize);
        const along=v=>{
          const i=Math.min(pts.length-2,Math.floor(v)),a=pts[i],b=pts[i+1];
          return {x:a.x+(b.x-a.x)*(v-i),y:a.y+(b.y-a.y)*(v-i)};
        };
        const tail=along(start),head=along(end);
        c.beginPath();c.moveTo(tail.x,tail.y);
        if(start<=end)for(let i=Math.ceil(start);i<end;i++)c.lineTo(pts[i].x,pts[i].y);
        else for(let i=Math.floor(start);i>end;i--)c.lineTo(pts[i].x,pts[i].y);
        c.lineTo(head.x,head.y);
        c.strokeStyle=f.color;c.lineWidth=11*(1-r)+3;c.stroke();
        c.strokeStyle='#fff9dc';c.lineWidth=3.8*(1-r)+1.6;c.stroke();
        circle(c,head.x,head.y,7,'#fffbe3',f.color,2.6);
      } else if(f.type==='dashLine') {
        line(c,x,y,f.to.x,f.to.y,f.color,10*(1-r)+2);
        line(c,x,y,f.to.x,f.to.y,'#fff3cf',3*(1-r));
        const n=1-(1-r)**2;
        circle(c,x+(f.to.x-x)*n,y+(f.to.y-y)*n,8,'#ffed94',f.color,2.5);
      } else if(f.type==='freezeBolt') {
        line(c,x,y,f.to.x,f.to.y,'#40a9ff',7*(1-r)+2);
        circle(c,f.to.x,f.to.y,40*r,null,'#99dcff',4*(1-r)+1);
      } else if(f.type==='pillar') {
        const w=(f.execute?76:52)*(1-r*.6);
        rect(c,x-w*.5,0,w,y+24,0,'#ffd25988');
        rect(c,x-w*.22,0,w*.44,y+24,0,'#fff9e0e6');
        circle(c,x,y,95*(1-(1-r)**2),null,f.execute?'#ff4d2e':'#ffcf5c',6*(1-r)+2);
        if(f.execute) text(c,x,y-24,'斩',52,'#ffdf6b','#75160e');
      } else if(f.type==='crescent') {
        c.translate(x,y);c.rotate((f.angle||0)-1.3+r*3.8);
        c.beginPath();c.arc(0,0,f.r,-1.15,1.15);
        c.strokeStyle=f.color+'cc';c.lineWidth=22*(1-r)+4;c.stroke();
        c.strokeStyle='#fff4b8ee';c.lineWidth=6*(1-r)+2;c.stroke();
      } else if(f.type==='quake') {
        circle(c,x,y,f.r*(1-(1-r)**2),'#d4832422','#c9731e',7*(1-r)+2);
        for(let i=0;i<8;i++) {
          const a=i*tau/8+.2;
          line(c,x,y,x+Math.cos(a)*f.r*r,y+Math.sin(a)*f.r*r,'#6e3b10cc',4*(1-r));
        }
      } else if(f.type==='rain') {
        for(let i=0;i<10;i++) {
          const ang=i*2.399,dist=(i%4+1)*f.r*.22;
          const ax=x+Math.cos(ang)*dist,ay=y+Math.sin(ang)*dist;
          const fall=clamp(r*1.6-(i*.05),0,1);
          const sy=ay-160*(1-fall);
          line(c,ax+16,sy-48,ax,sy,'#26855c',4);
          line(c,ax+6,sy-18,ax,sy,'#fff0a8',2);
        }
        circle(c,x,y,f.r,null,'#2f9e6e99',3*(1-r)+1);
      } else this.shot(c,f,r);
    }
    draw(dt) {
      const c=this.fg,s=this.game.s;
      c.save();
      c.clearRect(0,0,W,H);
      this.t+=dt;
      if(this.shake>0&&!this.reduced&&this.tempo<3) {
        this.shake=Math.max(0,this.shake-dt);
        const mag=this.shake*22;
        c.translate((Math.random()-.5)*mag,(Math.random()-.5)*mag);
      }else this.shake=0;
      this.drawRopes(c);
      this.drawZones(c);
      for(let n=s.mobs.length-1;n>=0;n--)if(s.mobs[n].k!=='将')this.enemy(c,s.mobs[n]);
      for(const m of s.mobs)if(m.k==='将')this.enemy(c,m);
      this.needsClear=!!(this.fx.length||this.particles.length||this.damaged.size);
      // 技能名和觉醒印最后绘制，雷光、剑气和击破数字不会把名字挡住。
      for(let pass=0;pass<2;pass++)for(const f of this.fx){
        const label=f.type==='skillTag'||f.type==='seal';
        if(label!==(pass===1))continue;
        const r=Math.min(1,f.t/f.d);
        c.save();c.globalAlpha=Math.min(1,2-2*r);
        this.drawFx(c,f,this.reduced?.48:r);
        c.restore();f.t+=dt;
      }
      this.fx=this.fx.filter(f=>f.t<f.d);
      for(const p of this.particles) {
        const u=p.t;
        c.globalAlpha=Math.min(1,(p.ttl-u)*9);circle(c,p.x+p.vx*u,p.y+p.vy*u+190*u*u,p.r,p.color);p.t+=dt;
      }
      c.globalAlpha=1;
      this.drawGuard(c);
      this.drawWarnings(c);
      c.restore();
      this.particles=this.particles.filter(p=>p.t<p.ttl);
      for(const [id,start] of this.damaged)if(this.t-start>.09)this.damaged.delete(id);
    }
  }
  Object.assign(C,{Scene});
})(window.Changban);
