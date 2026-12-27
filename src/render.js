/* 字阵显示层。地图只在开局和缩放时绘制，战斗坐标始终以格为单位。 */
(function(C) {
  'use strict';
  const {COLS,ROWS,FIELD,point,row,col,bosses,foes,dist2}=C;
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
    c.font=(font==='Zhen'?'':'bold ')+size+'px '+font+', serif';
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
    // 墨线、土路、路线指示分别绘制，拐角和实际敌军严格走同一条中心线。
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
      this.reset(game);
    }
    reset(game) {
      this.game=game;this.fx=[];this.particles=[];this.damaged=new Map();this.t=0;this.range=null;
      this.resize();
    }
    resize() {
      const box=el('board').getBoundingClientRect();
      this.p=box.width/COLS;
      const scale=Math.min(2.65,this.p/P*Math.max(1.5,devicePixelRatio||1));
      for(const ctx of [this.map,this.aim,this.fg])setCanvas(ctx,scale);
      boardArt(this.map,this.game);this.preview(this.range);this.draw(0);
    }
    preview(t) {
      this.range=t;
      const c=this.aim;c.clearRect(0,0,W,H);
      if(!t)return;
      const {x,y}=xy(t),r=t.range*P;
      c.save();
      const ok=t.coverage.length>0;
      c.setLineDash([8,6]);
      circle(c,x,y,r,ok?'#40836628':'#b3352323',ok?'#156855cc':'#b33622',3.1);
      c.setLineDash([]);
      c.beginPath();c.arc(x,y,r,0,tau);c.clip();
      road(c,this.game.s.path,58,'#399e7361');
      road(c,this.game.s.path,5,'#13745ee6');
      c.restore();
    }
    bursts(p,n,color) {
      if (this.reduced)return;
      for(let i=0;i<n;i++) {
        const a=Math.random()*tau,v=66+Math.random()*118;
        this.particles.push({x:p.x,y:p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-38,r:1.2+Math.random()*2.6,ttl:.16+Math.random()*.19,t:0,color:i%3?color:'#ffecae'});
      }
      if(this.particles.length>110)this.particles.splice(0,this.particles.length-110);
    }
    add(type,p,d,props) {
      this.fx.push({type,...p,d,t:0,...props});
      if(this.fx.length>86)this.fx.shift();
    }
    event(ev,p,numbers) {
      if(ev==='attack') {
        const {t,targets,special}=p;
        const src=xy(t),a=t.def.style,cut=['sweep','roar','smash'].includes(a);
        const type=cut?'slash':['arrow','hunt'].includes(a)?'arrow':'stab';
        for(const m of targets.slice(0,cut?1:special?5:2)) {
          const q=xy(m);this.add(type,src,type==='slash'?.235:.17,{q,special,color:t.def.color});
        }
        if(special) {
          this.add('tag',src,.60,{text:t.def.tag});
          this.add('ring',xy(targets[0]),.32,{color:t.def.color,span:cut?96:45});
        }
      } else if(ev==='hit') {
        const {m,damage,special}=p,pt=xy(m);this.damaged.set(m.id,this.t);
        this.bursts(pt,special?6:3,'#9e4a27');
        if(!numbers)return;
        const old=this.fx.find(e=>e.type==='damage'&&e.t<.25&&Math.abs(e.x-pt.x)<66&&Math.abs(e.y-pt.y)<50);
        if(old&&old.id===m.id) {old.amount+=damage;old.special=old.special||special;}
        else if(!old&&this.fx.length<32)this.add('damage',pt,.5,{id:m.id,amount:damage,special});
      } else if(ev==='kill') {
        const pt=xy(p.m);
        this.bursts(pt,p.m.k==='将'?21:7,'#bc7920');
        if(this.fx.length<28)this.add('money',pt,.75,{amount:p.gain});
      } else if(ev==='dig'||ev==='merge'||ev==='move'||ev==='swap') {
        if(p.b<FIELD) {
          const pt=at(p.b),strong=ev==='merge'||ev==='dig';
          this.bursts(pt,strong?18:5,'#c48d2e');
          if(strong)this.add('ring',pt,.36,{color:'#bb751e',span:66});
        }
        if (p.formed)for (const f of p.formed) {
          this.bursts(xy(f),22,'#bb6117');this.add('tag',xy(f),.80,{text:f.k+'出阵'});
        }
      } else if(ev==='leak')this.add('tag',at(this.game.s.path.at(-1)),.92,{text:'−'+p.harm,bad:true});
    }
    enemy(c,m) {
      const {x,y}=xy(m),boss=m.k==='将',def=foes[m.k],info=bosses[m.boss];
      const k=boss?info.name:m.k;
      const r=boss?33:m.k==='盾'?28:25,wide=boss?(k.length===3?82:74):r*2;
      c.save();c.translate(x,y);
      if(m.aura||m.slow>0||boss)circle(c,0,0,r+4,null,m.aura==='ward'?'#c28523':m.slow>0?'#459bd4':boss?'#aa301bab':'#cd7626',3);
      const fill=this.damaged.has(m.id)?'#cd6839':def.color;
      if(boss) {
        rect(c,-wide*.5,-r+3,wide,r*2,12,'#6f2117','#6f301b',3);
        rect(c,-wide*.5,-r,wide,r*2,12,fill,'#ffce69',3);
      } else {
        circle(c,0,3,r,'#633722');
        circle(c,0,0,r,fill,'#fff0c7',2.6);
        if (m.k==='盾')circle(c,0,0,r-5,null,'#d4bc7a',1.8);
      }
      text(c,0,1,k,boss?(k.length===3?25:31):34,'#fff4cf');
      if(m.stun>0)text(c,0,-r-18,'晕',23,'#fff385','#682c17');
      if(m.hp<m.max||boss) {
        const top=-r-10;
        rect(c,-wide*.5,top,wide,6,2,'#522d1b');
        rect(c,-wide*.5+1,top+1,(wide-2)*Math.max(0,m.hp/m.max),4,1,boss?'#ffc751':'#ee5431');
      }
      c.restore();
    }
    shot(c,f,q) {
      const {x,y,color,special}=f,dx=f.q.x-x,dy=f.q.y-y,len=Math.hypot(dx,dy);
      c.translate(x,y);c.rotate(Math.atan2(dy,dx));
      if (f.type==='slash') {
        const r=special?73:47;
        c.translate(len,0);c.rotate(q*2.2-1.1);
        c.beginPath();c.moveTo(-r*.44,-r);
        c.bezierCurveTo(r*.92,-r*.43,r*.85,r*.51,-r*.36,r);
        c.bezierCurveTo(r*.48,r*.35,r*.58,-r*.2,-r*.44,-r);
        c.fillStyle=special?'#bc511db3':color+'aa';c.fill();
        c.lineWidth=2.8;c.strokeStyle='#fff6c985';c.stroke();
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
    draw(dt) {
      const c=this.fg,s=this.game.s;
      c.clearRect(0,0,W,H);
      this.t+=dt;
      for (let n=s.mobs.length-1;n>=0;n--)this.enemy(c,s.mobs[n]);
      for(const f of this.fx) {
        const r=Math.min(1,f.t/f.d),{x,y}=f;
        c.save();c.globalAlpha=Math.min(1,2-2*r);
        if(f.type==='tag')text(c,clamp(x,67,W-67),clamp(y-40-42*r,24,H-18),f.text,29,f.bad?'#ffb086':'#ffedac','#5e2d10');
        else if(f.type==='money')text(c,clamp(x+19,36,W-36),Math.max(17,y-12-49*r),'+'+f.amount,21,'#ffe57b','#694014','Georgia');
        else if(f.type==='damage')text(c,clamp(x-5,28,W-28),Math.max(18,y-33-51*r),Math.round(f.amount),f.special?28:23,f.special?'#ffd87c':'#fff8e6','#5d321b','Georgia');
        else if(f.type==='ring')circle(c,x,y,4+f.span*(1-(1-r)**2),null,f.color+'ad',4*(1-r)+1);
        else this.shot(c,f,r);
        c.restore();f.t+=dt;
      }
      this.fx=this.fx.filter(f=>f.t<f.d);
      for(const p of this.particles) {
        const u=p.t;
        c.globalAlpha=Math.min(1,(p.ttl-u)*9);circle(c,p.x+p.vx*u,p.y+p.vy*u+190*u*u,p.r,p.color);p.t+=dt;
      }
      c.globalAlpha=1;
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
        case 'kill':this.tone(470,130,.026,.092,'triangle');break;
        case 'draw':case 'swap':case 'move':this.tone(334,142,.072,.11,'triangle');this.noiseHit(1670,570,.103,.076);break;
        case 'merge':case 'dig':this.tone(550,1200,.077,.24);this.tone(1930,2240,.02,.27);break;
        case 'boss':case 'start':this.tone(161,43,.2,.49);this.noiseHit(756,141,.3,.27);break;
        case 'leak':case 'lost':this.tone(180,49,.153,.46,'triangle');this.noiseHit(2500,220,.28,.33);break;
        default:this.tone(410,229,.064,.074,'triangle');
      }
    }
  }

  Object.assign(C,{Scene,Effects});
})(window.Changban);
