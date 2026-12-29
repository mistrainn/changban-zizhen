/* 棋盘、留牌和手势共用同一个几何布局。静态阵牌只在改阵时重绘。 */
(function(C){
  'use strict';
  const {ink,jade,ivory,red,gold}=C.colors;
  const {FIELD,STASH,platform}=C;
  function emblem(c,id,x,y,r,color){
    c.save();c.translate(x,y);c.scale(r/10,r/10);c.lineWidth=1.6;c.lineJoin='round';
    c.fillStyle=c.strokeStyle=color;c.beginPath();
    if(id==='peach'){
      c.moveTo(0,-6);c.bezierCurveTo(12,-8,11,6,0,9);c.bezierCurveTo(-12,6,-10,-8,0,-6);c.fill();
      c.fillStyle='#a9bb72';c.beginPath();c.moveTo(0,-5);c.quadraticCurveTo(-8,-5,-8,-10);c.quadraticCurveTo(-2,-10,0,-5);c.fill();
    }else if(id==='lock'){
      c.arc(0,-1,4,Math.PI,Math.PI*2);c.stroke();c.fillRect(-6,-1,12,8);
    }else if(id==='star'){
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5-Math.PI/2,d=i%2?5:10;c.lineTo(Math.cos(a)*d,Math.sin(a)*d);
      }c.fill();
    }else if(id==='sword'){
      c.rotate(.7);c.moveTo(0,-10);c.lineTo(2,-6);c.lineTo(2,4);c.lineTo(-2,4);c.lineTo(-2,-6);c.fill();
      c.fillRect(-6,3,12,2);c.fillRect(-1,4,2,6);
    }else{
      c.rotate(Math.PI/4);c.strokeRect(-6,-6,12,12);c.fillRect(-3,-3,6,6);
    }
    c.restore();
  }
  function tile(ui,u,x,y,w,joined=false){
    const c=ui.c,d=C.soldiers[u.k],paint=d?.color||(u.k==='影'?'#663d79':u.k==='铲'?'#795228':ink);
    c.save();c.translate(x,y);c.scale(w/96,w/96);
    if(!joined){
      const stone=u.stele,face=stone?['#838a7d','#424f48']:d?['#fff8df','#e8dbb6']:['#ffe9b6','#dca964'];
      ui.box(-42,-38,84,84,'#51351c','#402513',10,2);
      ui.box(-42,-44,84,83,ui.gradient(-44,84,...face),'#674423',10,3);
      ui.box(-37,-39,74,73,null,stone?gold:paint,7,1.8);
      c.fillStyle='#fff9df88';c.fillRect(-29,-36,58,2);
      if(stone)ui.text('碑',-26,-26,19,gold);
    }
    ui.text(u.k,0,-6,66,joined||u.stele?ivory:paint,'center',76,true);
    if(u.k!==C.TOOL){
      ui.box(6,14,37,26,u.lv>=3?red:joined?'#12332b':paint,gold,6,1.3);
      emblem(c,'star',15,27,7,gold);ui.text(u.lv,30,28,22,ivory);
    }
    if(u.writ)ui.box(-39,-36,12,12,red,gold,6);
    c.restore();
  }
  // 沿用连匾按右手边追踪得到的轮廓，内孔方向相反，直接填充复合路径。
  function plaques(ui,plan){
    const c=ui.c;
    for(const {loops,lift} of plan.teams){
      c.save();c.translate(0,-lift);
      for(const [inset,dy,fill,edge,width] of [[3,6+lift,'#142622','#4c3019',4],[3,0,'#235248','#e6bc69',4],[7,0,null,'#ffe2a3',1.5]]){
        c.beginPath();
        for(const loop of C.plaque.curves(loops,inset)){
          for(const [i,[x,y,a,b,u,v]] of loop.entries()){
            c[i?'lineTo':'moveTo'](x,y+dy);
            c.quadraticCurveTo(a,b+dy,u,v+dy);
          }
          c.closePath();
        }
        if(fill){c.fillStyle=fill;c.fill();}
        c.strokeStyle=edge;c.lineWidth=width;c.stroke();
      }
      c.restore();
    }
  }
  class Board {
    constructor(app){
      this.app=app;this.surface=platform.canvas();this.tiles=new C.UI(this.surface.getContext('2d'));
      this.resize();
    }
    resize(){
      const extra=platform.view.H-678;
      this.top=112+extra*.25;this.bench=514+extra*.62;this.controls=580+extra*.78;
      this.layerKey=null;
    }
    rect(i){
      if(i<FIELD)return [10+C.col(i)*37,this.top+C.row(i)*37,37];
      return [14+(i-FIELD)*60+(i===STASH?8:0),this.bench,54];
    }
    slot(x,y){
      if(x>=10&&x<380&&y>=this.top&&y<this.top+333)return C.cell(Math.floor((x-10)/37),Math.floor((y-this.top)/37));
      let best=-1,bestDistance=Infinity;
      for(let i=FIELD;i<=STASH;i++){
        const [a,b,w]=this.rect(i);
        // 兵营槽之间留有足够间距，扩大热区后仍不会串到相邻槽位。
        if(x>=a-7&&x<a+w+7&&y>=b-7&&y<b+w+7){
          const distance=Math.hypot(x-(a+w/2),y-(b+w/2));
          if(distance<bestDistance){best=i;bestDistance=distance;}
        }
      }
      return best;
    }
    paintTiles(g){
      const ui=this.tiles,c=ui.c,s=g.s,plan=C.plaque.layout(g);
      const map=this.app.scene.map.canvas;
      if(this.surface.width!==map.width||this.surface.height!==map.height){
        this.surface.width=map.width;this.surface.height=map.height;
      }
      c.setTransform(map.width/960,0,0,map.height/864,0,0);c.clearRect(0,0,960,864);
      for(let i=0;i<FIELD;i++){
        const x=C.col(i)*96+48,y=C.row(i)*96+48;
        if(g.road.has(i)){
          if(i===s.path[s.path.length-1]){
            ui.box(x-37,y-38,74,76,'#83301f',gold,12,4);
            ui.box(x-32,y-33,64,66,null,ivory,8,1.5);
            ui.text('城',x,y,53,ivory,'center',62,true);
          }
          continue;
        }
        const land=C.terrain[s.ground[i]];
        if(s.open[i])ui.box(x-41,y-41,82,82,'#fff4cd8a','#665536b3',10,2.5);
        else if(!land)emblem(c,'lock',x,y,16,'#48382155');
        if(land&&!s.slots[i]){
          const color=({high:'#366364',focus:'#734884',rock:'#514b42',chest:'#a05a1e'})[s.ground[i]];
          ui.box(x-29,y-29,58,58,color,ivory,15,2);
          ui.text(land.mark,x,y,42,ivory,'center',50,true);
          if(!s.open[i]&&s.ground[i]!=='rock')emblem(c,'lock',x+29,y+26,17,ink);
        }
      }
      plaques(ui,plan);
      for(let i=0;i<FIELD;i++){
        const u=s.slots[i];if(!u)continue;
        const part=plan.cells.get(i),x=C.col(i)*96+48,y=C.row(i)*96+48;
        const lift=part?.group.lift??(s.ground[i]==='high'&&C.row(i)?14:0);
        if(lift&&!part)ui.box(x-42,y-18,84,62,'#335652','#bcac80',8,3);
        tile(ui,u,x,y-lift,93,!!part);
        if(s.ground[i])ui.text(C.terrain[s.ground[i]].mark,x-28,y-lift-26,21,red);
        if(s.frozen[i])ui.box(x-43,y-44,86,86,'#95deff99','#d6faff',8,5);
      }
      for(const t of g.towers)if(t.hero&&!t.disabled){
        const x=t.x*96,y=t.y*96-plan.cells.get(t.left).group.lift;
        ui.box(x-13,y-14,26,28,t.awake?'#663b78':red,gold,5,2);
        ui.text(t.awake?'觉':'将',x,y,21,ivory);
      }
      this.layerKey=g.groups;
    }
    draw(){
      const a=this.app,{game:g,ui,scene}=a,s=g.s,c=ui.c,H=platform.view.H;
      const step=a.task,top=this.top,y=this.controls,b=this.bench;
      ui.box(0,0,390,H,ui.gradient(0,H,'#172f2a','#35483c','#152d29'),null,0);
      ui.box(5,5,380,H-10,null,'#bd985577',8);
      ui.text('字镇山河',17,30,31,ivory,'left',144,true);
      ui.box(151,17,43,25,red,'#eabc79',4);
      ui.text(s.run.pure?'纯净':'无尽',172,30,15,ivory,'center',39,true);
      ui.text(s.field,207,31,18,gold,'left',62,true);
      const button=(id,label,x,t,w,h,style,size)=>ui.button(id,label,x,t,w,h,()=>a.command(id),style,size);
      button('hall','军府',271,12,51,36,'dark',16);
      button('menu','兵书',329,12,49,36,'dark',16);
      const mid=top-35;
      ui.box(12,mid-21,366,42,'#102923','#8d754a',5);
      ui.text(g.ruler.name,20,mid-8,16,ivory,'left',56,true);
      ui.text(!g.terms.guard?'背水':s.court.used?'虎符已用':'虎符在手',20,mid+9,11,gold,'left',56);
      ui.hit('ruler',12,mid-21,124,42,()=>a.command('ruler'));
      for(let i=0;i<g.terms.life;i++)ui.box(77+10*i,mid-9,7,18,i<s.life?'#d96341':'#443c2c','#d9a560',2);
      emblem(c,'peach',149,mid,10,'#ef966c');ui.text(s.food,164,mid,18,ivory,'left',48);
      emblem(c,'sword',218,mid,10,gold);ui.text(s.kills,232,mid,16,ivory,'left',56);
      ui.text(C.clock(s.time),366,mid,20,gold,'right',74);
      ui.hit('stats',207,mid-21,168,42,()=>a.command('stats'));
      ui.box(4,top-6,382,348,'#28170f','#130d08',6);
      ui.box(4,top-7,382,345,ui.gradient(top,340,'#b6773c','#56321b','#804624','#bd8047'),'#c49c5c',6);
      ui.box(8,top-2,374,337,'#3f2819','#f8d389',2);
      if(this.layerKey!==g.groups)this.paintTiles(g);
      for(const layer of [scene.map.canvas,scene.ground.canvas,this.surface,scene.aim.canvas,scene.fg.canvas])
        c.drawImage(layer,10,top,370,333);
      const v=(top+343+b-9)/2;
      const hint=a.probe,alarm=g.telegraph||g.boss;
      const line=step?step.title+'  ·  '+(step.action||'把「'+step.card+'」移到'+step.aim):
        hint?hint.error||hint.formed?.map(t=>t.k).join(' · ')||({move:'布阵',swap:'交换',merge:'合星',dig:'开阵位',copy:'复制'})[hint.type]:
        alarm?g.bossDef(alarm).name+'  ·  '+g.bossDef(alarm).tag+'   '+Math.ceil(alarm.hp)+' 血':
        s.phase==='setup'?'沿路布兵  ·  横竖拼字成将':a.paused?'已暂停  ·  可调整阵位':C.tacticHint(g)||'下一位敌将  ·  '+C.bosses[s.bossId].name+'   '+Math.ceil(g.risk)+' 秒';
      ui.text(line,step?166:195,v-10,16,gold,'center',step?304:355);
      ui.text(step?step.why:'连营 '+g.longest+'   ·   羁绊 '+g.buffs.length+'   ·   觉醒 '+g.awakeCount+'   ·   长按查看详情',195,v+10,12,ivory,'center',355);
      if(step)button('skip','跳过',324,v-23,51,29,'dark',13);
      else ui.hit('intel',12,v-22,366,44,()=>a.command(alarm?'enemy':'stats'));
      ui.box(9,b-5,372,64,'#16231d','#9a794c',6);
      for(let i=FIELD;i<=STASH;i++){
        const [x,r,w]=this.rect(i);
        ui.box(x,r,w,w,'#0d1b17',i===STASH?gold:'#69563d',6);
        ui.text(i===STASH?'留':'·',x+w/2,r+w/2,25,i===STASH?gold:'#7d6d52','center',44,true);
        if(s.slots[i])tile(ui,s.slots[i],x+27,r+27,55);
      }
      const tactic=g.terms.tactic;
      button('recruit','换五张  '+g.cost+'桃',12,y,134,46,s.food<g.cost?'dark':'paper',18);
      button('tactic',tactic.name+(s.tactic?' '+Math.ceil(s.tactic)+'s':''),153,y,108,46,s.tactic?'dark':'jade',18);
      button('primary',s.phase==='setup'?'开战':a.paused?'继续':'暂停',268,y,110,46,'red',23);
      const fy=(y+46+H-38)/2;
      button('undo',a.selected>=0?'取消':'撤销',12,fy,64,33,'dark',14);
      button('speed',a.pref.speed+'×',83,fy,52,33,'dark',16);
      button('sound',a.pref.sound?'音效开':'音效关',142,fy,67,33,'dark',14);
      button('supply',a.canEmergency?'视频补给':'战功榜',216,fy,81,33,'dark',14);
      button('restart','换图',304,fy,74,33,'dark',14);
      const mark=(i,color)=>{
        if(i<0||i==null)return;
        const [x,r,w]=this.rect(i);
        ui.box(x,r,w,w,'#ffeb9a18',color,5,2.5);
      };
      mark(step?.from,gold);mark(step?.to,'#44ffd2');mark(a.selected,'#fff58c');
      mark(a.target,hint?.error?'#ec4225':'#30f5ad');
      if(a.pointer?.drag){
        const [x,r,w]=a.target>=0?this.rect(a.target):[a.pointer.x-27,a.pointer.y-27,54];
        const valid=!!hint&&!hint.error&&a.target!==a.pointer.slot;
        ui.box(x-4,r-4,w+8,w+8,null,valid?'#51f7c8':'#eb654c',8,3);
        ui.text(valid?'放下':'不能放',x+w/2,r+w+14,11,valid?'#9fffe2':'#ffaf94','center',w+24,true);
      }
      if(step?.button){
        const h=ui.hits.find(h=>h.id===step.button);
        if(h)ui.box(h.x-2,h.y-2,h.w+4,h.h+4,null,'#ffe583',6,3);
      }
      const p=a.pointer;
      if(p?.drag&&s.slots[p.slot]){
        c.save();c.globalAlpha=.28;c.fillStyle='#0b1713';c.beginPath();c.ellipse(p.x,p.y-8,34,10,0,0,Math.PI*2);c.fill();c.restore();
        tile(ui,s.slots[p.slot],p.x,p.y-43,59);
      }
    }
  }
  Object.assign(C,{Board,emblem});
})(globalThis.Changban);
