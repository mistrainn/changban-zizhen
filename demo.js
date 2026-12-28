(function(){
  'use strict';
  const C=window.Changban;
  const $=id=>document.getElementById(id);
  const palette={朱砂:'#b43322',石青:'#1e5f74',金:'#d49a38',花青:'#236b58',紫:'#6c3b7a',月白:'#f7f0d6',墨:'#1d2824'};
  let scene=null,game=null,clock=0,low=matchMedia("(prefers-reduced-motion:reduce)").matches,raf=null,last=null,acts=[],index=0;

  function cards(){
    const root=$('demoCards');root.replaceChildren();
    for(let lv=1;lv<=7;lv++){
      const box=document.createElement('div');box.className='demo-card';box.dataset.kind=lv===7?'将':lv===6?'影':'兵';
      const piece=document.createElement('span');piece.className='piece '+(lv===7?'word awake':lv===6?'shadow':'basic');piece.dataset.lv=lv;piece.style.setProperty('--paint',lv>4?palette.月白:lv%2?palette.花青:palette.朱砂);
      piece.innerHTML='<span class="letter">'+(lv===7?'将':lv===6?'影':'兵')+'</span><span class="rank">'+lv+'星</span>';
      box.append(piece);const label=document.createElement('small');label.textContent=lv+' 星';box.append(label);root.append(box);
    }
  }
  function canvasEvent(name,p){if(scene)scene.event(name,p,true);}
  function fakeTower(k,style,color,x,y){
    return {k,awake:true,x,y,left:0,right:1,hubs:[],range:2.4,def:{style,skillName:k+' · 演示',color,support:false},clock:{rapid:0,drunk:0}};
  }
  function build(field){
    stop();
    game=new C.Game(572291,()=>{});
    game.s.field=field;game.s.phase='fight';game.s.mobs=[];game.s.bossId=0;
    game.s.slots.fill(null);
    const cells=game.s.open.map((v,i)=>v&&!game.road.has(i)?i:-1).filter(i=>i>=0);
    const a=cells.find(i=>C.forward(i).some(j=>cells.includes(j)));
    const b=C.forward(a).find(j=>cells.includes(j));
    game.s.open[a]=game.s.open[b]=true;
    game.s.slots[a]=C.token('白',++game.s.id,7);game.s.slots[b]=C.token('起',++game.s.id,7);
    game.rebuild();
    const t=game.towers[0];
    const land=$('land');
    land.replaceChildren();
    for(const i of [a,b]){
      const tile=document.createElement('span');
      tile.className='piece word awake';
      tile.dataset.lv='7';
      tile.style.gridArea=(C.row(i)+1)+' / '+(C.col(i)+1);
      tile.innerHTML='<span class="letter">'+game.s.slots[i].k+'</span><span class="rank">7星</span>';
      land.append(tile);
    }
    const foes=['卒','疾','盾','医'].map((k,i)=>game.spawn(false,k,4+i*2.1));
    const boss=game.spawn(true);boss.d=17;Object.assign(boss,C.pathAt(game.s.path,boss.d));
    scene=new C.Scene(game,low);clock=0;index=0;
    const [a1,a2,a3,a4]=foes;
    const fly=fakeTower('赵云','dash',palette.石青,4.5,4.5);
    const roar=fakeTower('张飞','roar',palette.朱砂,4.5,4.5);
    const thunder=fakeTower('张角','thunder',palette.紫,4.5,4.5);
    const poem=fakeTower('李白','poem',palette.石青,4.5,4.5);
    function defeat(m,gain){
      canvasEvent('kill',{m,gain,cut:true,source:'白起'});
      game.s.mobs=game.s.mobs.filter(v=>v!==m);
    }
    acts=[
      [0,()=>canvasEvent('formation',{group:[],newBonds:[],awakened:[t]})],
      [.45,()=>canvasEvent('merge',{a,b,formed:[]})],
      [.75,()=>canvasEvent('attack',{t:fly,targets:[a1,a2,a3],special:true})],
      [1.05,()=>canvasEvent('skill',{t:fly,targets:[a1,a2,a3,a4],skillName:'七进七出',skillStyle:'dash',points:[a1,a2,a3,a4].map(m=>({x:m.x,y:m.y})),ordered:false})],
      [1.65,()=>canvasEvent('skill',{t:poem,targets:[a1,a2],skillName:'青莲剑歌',skillStyle:'poem'})],
      [2.0,()=>canvasEvent('swordWave',{t:poem,first:a1,targets:[a1,a2,a3,a4]})],
      [2.35,()=>canvasEvent('skill',{t:thunder,targets:[a1,a2,a3,a4],skillName:'天公雷法',skillStyle:'thunder'})],
      [2.75,()=>{a3.shield=0;canvasEvent('shieldBreak',{m:a3});}],
      [3.0,()=>canvasEvent('mine',{z:{x:a2.x,y:a2.y,r:1.45}})],
      [3.3,()=>canvasEvent('skill',{t:roar,targets:[a1,a2],center:{x:a2.x,y:a2.y},from:[a1,a2],r:1.5,skillName:'当阳断桥',skillStyle:'roar'})],
      [3.8,()=>{game.windUp(boss,C.bosses[boss.boss]);canvasEvent('warning',{boss});}],
      [4.15,()=>{
        const cells=boss.cells;
        boss.prep=0;boss.cells=[];
        canvasEvent('bossSkill',{boss,skill:'blaze',name:'火烧连营',cells,hitCells:cells});
      }],
      [4.55,()=>canvasEvent('tactic',{targets:[a1,a2,a3,boss],field})],
      [5.25,()=>canvasEvent('critical',{m:a1,damage:1888})],
      [5.7,()=>defeat(a1,2)],
      [6.15,()=>defeat(boss,18)],
      [6.5,()=>canvasEvent('guard',{})],
    ];
    updateState('已载入 · '+field+' · 点击播放');
  }
  function updateState(text){$('demoState').textContent=text;}
  function fire(){
    while(index<acts.length&&acts[index][0]<=clock){
      acts[index++][1]();
      updateState(index+' / '+acts.length+' · '+$('field').value);
    }
  }
  function stop(){
    if(raf!==null)cancelAnimationFrame(raf);
    raf=null;last=null;
  }
  function render(now){
    const dt=last===null?0:Math.min(.05,(now-last)/1000);
    last=now;
    clock+=dt;
    fire();
    scene.draw(dt);
    if(index===acts.length&&!scene.needsClear){
      stop();
      updateState('已完成 · '+index+' / '+acts.length+' · '+$('field').value);
      return;
    }
    raf=requestAnimationFrame(render);
  }
  function play(){
    if(raf!==null)return;
    if(index===acts.length&&!scene.needsClear)build($('field').value);
    updateState('播放中 · '+$('field').value);
    raf=requestAnimationFrame(render);
  }
  function motion(){
    document.body.classList.toggle('quiet',low);
    $('motion').setAttribute('aria-pressed',String(low));
    $('motion').textContent=low?'低动效 · 开':'低动效';
    if(scene)scene.reduced=low;
  }
  $('play').addEventListener('click',play);
  $('pause').addEventListener('click',()=>{stop();updateState('已暂停 · '+$('field').value);});
  $('step').addEventListener('click',()=>{
    stop();
    if(index===acts.length)build($('field').value);
    // 将上一幕推进到下一事件时刻，再停在新特效已显现的一帧。
    const next=acts[index][0];
    scene.draw(Math.max(0,next-clock));
    clock=next;
    fire();
    scene.draw(.08);scene.draw(0);
    clock+=.08;
    updateState('单步 · '+index+' / '+acts.length);
  });
  $('field').addEventListener('change',e=>build(e.target.value));
  $('motion').addEventListener('click',()=>{low=!low;motion();});
  window.addEventListener('resize',()=>scene.resize());
  cards();motion();build($('field').value);
})();
