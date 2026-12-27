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
    c.fillStyle='#dfd4b8';c.fillRect(0,0,W,H);
    for(let i=0;i<FIELD;i++) {
      const {x,y}=at(i);
      const tint=(Math.cos(81*i+g.s.seed)*.5+.5)*.08;
      c.fillStyle='rgba(255,251,217,'+(.04+tint)+')';c.fillRect(x-47,y-47,94,94);
      if(g.road.has(i))continue;
      rect(c,x-47.4,y-47.4,94.8,94.8,1.5,null,'#82684440',1.28);
      for(let j=-4;j<=4;j++){
        const n=j*19;
        line(c,x+Math.max(-42,n-42),y+Math.min(42,42+n),x+Math.min(42,n+42),y+Math.max(-42,n-42),'#89774d0f',1.15);
      }
    }
    road(c,path,90,'#ab804b9c');
    road(c,path,86,'#ffebbc');
    road(c,path,78,'#f1d499');
    road(c,path,72,'#f4dca9');
    road(c,path,62,'#f4dfb2');
    c.setLineDash([3,11]);road(c,path,2.6,'#b9855269');c.setLineDash([]);
    for(let j=1;j<path.length-1;j++) {
      const p=at(path[j]),n=at(path[j+1]);
      const theta=Math.atan2(n.y-p.y,n.x-p.x);
      const turn=path[j+1]-path[j]!==path[j]-path[j-1];
      if(turn||j%2===1){
        const x=p.x+Math.cos(theta)*(turn?16:3),y=p.y+Math.sin(theta)*(turn?16:3);
        circle(c,x,y,17,'#f4dfb2');
        chevron(c,x,y,theta,17,turn?'#98502ae8':'#a46632b8');
      }
    }
    stamp(c,at(path[0]),'敌','#a43421');stamp(c,at(path.at(-1)),'斗','#155347');
  }
  class Scene {
    constructor(game) {
      this.map=el('map').getContext('2d');this.aim=el('aim').getContext('2d');this.fg=el('battle').getContext('2d');
      this.reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
      this.shake=0;
      this.reset(game);
    }
    reset(game) {
      this.game=game;this.fx=[];this.particles=[];this.damaged=new Map();this.t=0;this.range=null;this.shake=0;
      this.resize();
    }
    resize() {
      const box=el('board').getBoundingClientRect();
      this.p=box.width/COLS;
      const scale=Math.min(2.65,this.p/P*Math.max(1.5,devicePixelRatio||1));
      for(const ctx of [this.map,this.aim,this.fg])setCanvas(ctx,scale);
      boardArt(this.map,this.game);this.preview(this.range);this.draw(0);
    }
    preview(input) {
      this.range=input;
      const c=this.aim;c.clearRect(0,0,W,H);
      const list=Array.isArray(input)?input:input?[input]:[];
      for(const t of list){
        const {x,y}=xy(t),r=t.range*P;
        c.save();
        const ok=t.coverage.length>0;
        c.setLineDash([8,6]);
        circle(c,x,y,r,ok?'#40836621':'#b3352323',ok?'#156855cc':'#b33622',3.1);
        c.setLineDash([]);
        c.beginPath();c.arc(x,y,r,0,tau);c.clip();
        road(c,this.game.s.path,54,'#399e7355');
        road(c,this.game.s.path,5,'#13745ee6');
        c.restore();
      }
    }
    bursts(p,n,color) {
      if (this.reduced)return;
      for(let i=0;i<n;i++) {
        const a=Math.random()*tau,v=66+Math.random()*140;
        this.particles.push({x:p.x,y:p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-42,r:1.4+Math.random()*3,ttl:.18+Math.random()*.24,t:0,color:i%3?color:'#ffecae'});
      }
      if(this.particles.length>150)this.particles.splice(0,this.particles.length-150);
    }
    add(type,p,d,props) {
      this.fx.push({type,...p,d,t:0,...props});
      if(this.fx.length>110)this.fx.shift();
    }
    event(ev,p,numbers) {
      if(ev==='formation'){
        const {group=[],newBonds,awakened}=p;
        for(const t of group){
          if(t.camp>=2)this.add('ring',xy(t),.55,{color:'#18745b',span:59});
        }
        for(const {bond,from,to} of newBonds){
          this.add('dashLine',xy(from),.86,{to:xy(to),color:'#c66319'});
          const pt=xy({x:(from.x+to.x)/2,y:(from.y+to.y)/2});
          this.add('skillTag',pt,1.28,{text:bond.name});
        }
        for(const t of awakened){
          this.add('pillar',xy(t),.61,{});
          this.add('ring',xy(t),.88,{color:'#8b4599',span:120});
          this.bursts(xy(t),18,'#9564ac');
        }
        if(group.length>1&&!newBonds.length)this.add('skillTag',xy(group[0]),1,{text:'连营 ×'+group.length});
      }else if(ev==='copy'){
        if(p.a<FIELD||p.b<FIELD)this.add('ring',at(p.a<FIELD?p.a:p.b),.52,{color:'#755198',span:69});
      }else if(ev==='echo'){
        this.add('dashTrail',xy(p.t),.32,{pts:[xy(p.t),...p.targets.map(xy)],color:'#874fa6'});
      }else if(ev==='tactic'){
        this.add('skillTag',{x:W/2,y:H*.34},1,{text:p.field+' · '+p.name});
        const color=p.field==='官渡'?'#b93422':p.field==='八卦阵'?'#187075':'#a45814';
        this.add('dashTrail',at(this.game.s.path[0]),.65,{pts:this.game.s.path.map(at),color});
        for(const m of p.targets.slice(0,12))this.add('ring',xy(m),.43,{color,span:55});
      }else if(ev==='snare'){
        this.add('ring',xy(p.m),.31,{color:'#215493',span:35});
      }else if(ev==='attack') {
        const {t,targets,special}=p;
        const src=xy(t),a=t.def.style,cut=['whirl','sweep','roar','smash'].includes(a);
        const type=cut?'slash':['arrow','execute','hunt'].includes(a)?'arrow':'stab';
        for(const m of targets.slice(0,cut?1:special?4:2)) {
          const q=xy(m);this.add(type,src,type==='slash'?.22:.16,{q,special,color:t.def.color});
        }
      } else if(ev==='skill') {
        const {t,targets,skillName,skillStyle}=p;
        const src=xy(t);
        this.add('skillTag',src,.95,{text:skillName,color:t.def.color});
        if(!this.reduced && ['roar','quake','pillar','crescent'].includes(skillStyle)) this.shake=Math.max(this.shake,.22);
        if(['dash','raid','rush'].includes(skillStyle)) {
          const pts=(p.points||[]).map(xy);
          if(pts.length) this.add('dashTrail',src,.48,{pts:[src,...pts],color:'#36c6e8'});
          pts.forEach(pt=>this.bursts(pt,7,'#59d2f2'));
        } else if(skillStyle==='roar') {
          for(let k=0;k<3;k++) this.add('ring',src,.45+k*.12,{color:'#d13b26',span:(t.range+.35)*P});
          this.bursts(src,18,'#ea6233');
        } else if(skillStyle==='thunder') {
          for(const m of targets)this.add('dashTrail',src,.42,{pts:[{x:m.x*P+25,y:0},{x:m.x*P-20,y:m.y*P*.57},{x:m.x*P+21,y:m.y*P*.56},xy(m)],color:'#915dda'});
        } else if(skillStyle==='hammer'){
          const spot=xy(p.center);
          this.add('quake',spot,.58,{r:1.6*P});this.add('pillar',spot,.36,{});
        } else if(skillStyle==='poem'){
          for(let n=0;n<5;n++)this.add('crescent',src,.34+n*.064,{r:(.64+n*.09)*t.range*P,angle:n*tau/5,color:'#289ca7'});
        } else if(['order','spring','breach','fire','reap'].includes(skillStyle)){
          const color=t.def.color;
          this.add('ring',src,.6,{color,span:(skillStyle==='order'?2.6:t.range)*P});
          for(const m of targets.slice(0,7)){
            this.bursts(xy(m),7,color);
            if(skillStyle==='fire')this.add('ring',xy(m),.42,{color:'#db491e',span:45});
            if(skillStyle==='reap')this.add('slash',src,.29,{q:xy(m),special:true,color});
            if(skillStyle==='breach')this.add('tag',xy(m),.5,{text:'破'});
          }
          if(skillStyle==='spring')this.add('rain',src,.7,{r:t.range*P});
          if(skillStyle==='order')for(const ally of this.game.towers)if(ally.clock.rapid)this.add('dashLine',src,.44,{to:xy(ally),color:'#ba872a'});
        } else if(skillStyle==='pillar') {
          const tgt=xy(p.target||targets[0]||t);
          this.add('pillar',tgt,.52,{execute:!!p.execute});
          this.bursts(tgt,p.execute?28:18,'#ffd059');
        } else if(skillStyle==='crescent') {
          this.add('crescent',src,.46,{r:(t.range+.38)*P,color:'#1e9c6e'});
          this.bursts(src,16,'#62e6a5');
        } else if(skillStyle==='quake') {
          this.add('quake',src,.55,{r:(t.range+.3)*P});
          this.bursts(src,22,'#d98b26');
        } else if(skillStyle==='ambush') {
          const z=p.zone||{x:t.x,y:t.y,r:1.75};
          this.add('ring',xy(z),.55,{color:'#1a8a78',span:z.r*P});
        } else if(skillStyle==='volley') {
          for(const m of targets.slice(0,6)) {
            this.add('arrow',src,.28,{q:xy(m),special:true,color:'#e3a629'});
          }
        } else if(skillStyle==='rain') {
          const ctr=xy(p.center||t);
          this.add('rain',ctr,.55,{r:(p.r||1.8)*P});
          this.bursts(ctr,16,'#40b384');
        }
      } else if(ev==='heal'){
        this.add('ring',xy(p.m),.6,{color:'#669e38',span:P*2});
      } else if(ev==='warning'){
        this.add('ring',xy(p.boss),.55,{color:'#b62826',span:P});
      } else if(ev==='bossSkill') {
        const b=p.boss,pt=xy(b);
        this.add('skillTag',pt,1.1,{text:p.name,bad:true});
        if(['blaze','riot','howl'].includes(p.skill)){
          for(const i of p.cells){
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
      } else if(ev==='hit') {
        const {m,damage,special}=p,pt=xy(m);this.damaged.set(m.id,this.t);
        this.bursts(pt,special?5:2,'#9e4a27');
        if(!numbers||damage<=0)return;
        const old=this.fx.find(e=>e.type==='damage'&&e.t<.25&&Math.abs(e.x-pt.x)<66&&Math.abs(e.y-pt.y)<50);
        if(old&&old.id===m.id) {old.amount+=damage;old.special=old.special||special;}
        else if(!old&&this.fx.length<38)this.add('damage',pt,.5,{id:m.id,amount:damage,special});
      } else if(ev==='kill') {
        const pt=xy(p.m);
        this.bursts(pt,p.m.k==='将'?24:6,'#bc7920');
        if(this.fx.length<34)this.add('money',pt,.75,{amount:p.gain});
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
        const alpha=Math.min(1,z.ttl*.8);
        c.save();c.translate(x,y);c.globalAlpha=alpha*.85;
        circle(c,0,0,r,'#1b7a6b24','#1d8d78cc',2.8);
        c.rotate(this.t*.9);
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
        for(const i of boss.cells){
          const {x,y}=at(i);
          circle(c,x,y,43,'#c2222544','#ad271c',5);
          c.beginPath();c.arc(x,y,37,-tau*.25,tau*(part-.25));
          c.strokeStyle='#fff8d3';c.lineWidth=6;c.stroke();
          text(c,x,y,Math.ceil(boss.prep*10)/10,30,'#fffbe8','#8c1210','Georgia');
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
        circle(c,0,0,r+12+Math.sin(this.t*28)*4,'#e03e2230','#ff4d2e',4);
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
      if(m.burn>0||m.fireLeft>0)circle(c,0,0,r+5,null,'#f8752c',4);
      if(m.stun>0)text(c,0,-r-20,'晕',22,'#fff385','#682c17');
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
      if(f.type==='tag') text(c,clamp(x,67,W-67),clamp(y-40-42*r,24,H-18),f.text,29,f.bad?'#ffb086':'#ffedac','#5e2d10');
      else if(f.type==='skillTag') text(c,clamp(x,90,W-90),clamp(y-54-36*r,28,H-20),f.text,33,f.bad?'#ff9170':'#fff19e',f.bad?'#4f130a':'#592909');
      else if(f.type==='money') text(c,clamp(x+19,36,W-36),Math.max(17,y-12-49*r),'+'+f.amount,21,'#ffe57b','#694014','Georgia');
      else if(f.type==='damage') text(c,clamp(x-5,28,W-28),Math.max(18,y-33-51*r),Math.round(f.amount),f.special?29:22,f.special?'#ffd87c':'#fff8e6','#5d321b','Georgia');
      else if(f.type==='ring') circle(c,x,y,6+f.span*(1-(1-r)**2),null,f.color+'bb',5*(1-r)+1);
      else if(f.type==='dashTrail') {
        const pts=f.pts;
        c.beginPath();pts.forEach((pt,i)=>i===0?c.moveTo(pt.x,pt.y):c.lineTo(pt.x,pt.y));
        c.strokeStyle=f.color;c.lineWidth=14*(1-r)+2;c.stroke();
        c.strokeStyle='#ffffffdd';c.lineWidth=4*(1-r)+1;c.stroke();
      } else if(f.type==='dashLine') {
        line(c,x,y,f.to.x,f.to.y,f.color,10*(1-r)+2);
        line(c,x,y,f.to.x,f.to.y,'#fff3cf',3*(1-r));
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
      if(this.shake>0) {
        this.shake=Math.max(0,this.shake-dt);
        const mag=this.shake*22;
        c.translate((Math.random()-.5)*mag,(Math.random()-.5)*mag);
      }
      this.drawRopes(c);
      this.drawZones(c);
      for (let n=s.mobs.length-1;n>=0;n--)this.enemy(c,s.mobs[n]);
      for(const f of this.fx) {
        const r=Math.min(1,f.t/f.d);
        c.save();c.globalAlpha=Math.min(1,2-2*r);
        this.drawFx(c,f,r);
        c.restore();f.t+=dt;
      }
      this.fx=this.fx.filter(f=>f.t<f.d);
      for(const p of this.particles) {
        const u=p.t;
        c.globalAlpha=Math.min(1,(p.ttl-u)*9);circle(c,p.x+p.vx*u,p.y+p.vy*u+190*u*u,p.r,p.color);p.t+=dt;
      }
      c.globalAlpha=1;
      this.drawWarnings(c);
      c.restore();
      this.particles=this.particles.filter(p=>p.t<p.ttl);
      for(const [id,start] of this.damaged)if(this.t-start>.09)this.damaged.delete(id);
    }
  }
  class Effects {
    constructor(){this.on=true;this.ctx=null;this.last={};}
    unlock() {
      if (!this.on) return;
      try {
        if (!this.ctx) {
          const Audio=window.AudioContext||window.webkitAudioContext;
          if (!Audio) return;
          const c=this.ctx=new Audio(), size=Math.round(c.sampleRate*.34);
          this.noise=c.createBuffer(1,size,c.sampleRate);
          const ch=this.noise.getChannelData(0);
          for(let i=0;i<size;i++) ch[i]=Math.random()*2-1;
        }
        if (this.ctx.state==='suspended') this.ctx.resume().catch(()=>{});
      } catch {this.ctx=null;}
    }
    tone(hz,to,volume,seconds,type='sine',delay=0) {
      const c=this.ctx, t=c.currentTime+delay;
      const o=c.createOscillator(), v=c.createGain();o.type=type;
      o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(to,t+seconds);
      v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(volume,t+.006);
      v.gain.exponentialRampToValueAtTime(.0001,t+seconds);
      o.connect(v);v.connect(c.destination);o.start(t);o.stop(t+seconds+.01);
    }
    noiseHit(hz,to,level,span) {
      const c=this.ctx, t=c.currentTime;
      const n=c.createBufferSource(), f=c.createBiquadFilter(), v=c.createGain();
      n.buffer=this.noise;f.type='bandpass';f.frequency.setValueAtTime(hz,t);f.frequency.exponentialRampToValueAtTime(to,t+span);
      v.gain.setValueAtTime(level,t); v.gain.exponentialRampToValueAtTime(.0001,t+span);
      n.connect(f);f.connect(v);v.connect(c.destination);n.start(t);n.stop(t+span+.01);
    }
    play(action) {
      if (!this.on||!this.ctx||this.ctx.state!=='running') return;
      const t=this.ctx.currentTime;
      if (t-(this.last[action]??-1)<(action==='attack'?.135:.055)) return;
      this.last[action]=t;
      switch (action) {
        case 'attack': this.noiseHit(3500,760,.064,.118);break;
        case 'skill': this.tone(620,260,.095,.28,'sawtooth');this.noiseHit(2400,600,.14,.22);break;
        case 'bossSkill': this.tone(190,68,.16,.38,'sawtooth');this.noiseHit(900,180,.20,.28);break;
        case 'kill':this.tone(470,130,.026,.092,'triangle');break;
        case 'draw':case 'swap':case 'move':
          this.tone(334,142,.072,.11,'triangle');this.noiseHit(1670,570,.103,.076);break;
        case 'merge':case 'dig':this.tone(550,1200,.077,.24);this.tone(1930,2240,.02,.27);break;
        case 'boss':case 'start':this.tone(161,43,.2,.49);this.noiseHit(756,141,.3,.27);break;
        case 'leak':case 'lost':this.tone(180,49,.153,.46,'triangle');this.noiseHit(2500,220,.28,.33);break;
        default:this.tone(410,229,.064,.074,'triangle');
      }
    }
  }

  Object.assign(C,{Scene,Effects});
})(window.Changban);
