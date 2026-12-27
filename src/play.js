/* 本地单机入口。操作只改变棋盘，武将联动由规则层重新判定。 */
(function(C){
  'use strict';
  const {Game,Scene,Effects,FIELD,SIZE,COLS,ROWS,PACK,STASH,SHADOW,STEP,TOOL,LIFE,VERSION,soldiers,basics,bosses,foes,partners,
    mergeable,clone}=C;
  const $=id=>document.getElementById(id);
  const icon=(id,extra='')=>`<svg class="symbol ${extra}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const set=(id,text)=>{const n=$(id);if(n&&n.textContent!==String(text))n.textContent=text;};
  const strTime=n=>[Math.floor(n/60),Math.floor(n%60)].map(x=>String(x).padStart(2,'0')).join(':');
  const button=(doWhat,label,style='')=>`<button data-do="${doWhat}" class="btn ${style}">${label}</button>`;
  const blink=(node,cls)=>{if(!node)return;node.classList.remove(cls);void node.offsetWidth;node.classList.add(cls);};
  const key='changban.grid.'+VERSION, optionsKey='changban.options.'+VERSION;
  let canSave=true;
  function read(k){try{return JSON.parse(localStorage.getItem(k)||'null');}catch{canSave=false;return null;}}
  function store(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch{canSave=false;}}
  const release=document.querySelector('meta[name="application-version"]').content;
  const saved=C.loadSave(read(key)??read('changban.grid.4'));
  const options=read(optionsKey)||read('changban.options.4')||read('changban.options.3')||{};
  const pref={best:Number.isFinite(options.best)?Math.max(0,options.best):0,speed:[1,2,3,5].includes(options.speed)?options.speed:1,
    volume:Number.isFinite(options.volume)?Math.min(1,Math.max(0,options.volume)):.68,
    quietFX:options.quietFX??matchMedia('(prefers-reduced-motion:reduce)').matches,steady:options.steady!==false,
    sound:options.sound!==false,numbers:options.numbers!==false};
  let lastBest=pref.best;
  function save(){
    pref.best=Math.max(pref.best,Math.floor(game.s.time));
    store(key,game.s);store(optionsKey,pref);saveAfter=0;
  }
  const slots=[],sfx=new Effects(),emblems=new C.Emblems(slots);
  const rosterWord=(n)=>game.buffs.length?game.buffs.length+' 羁绊':n>1?'连营 '+n:
    '空位 '+game.s.open.filter((v,i)=>v&&!game.s.slots[i]).length;
  const aiming=()=>!!(pref.steady&&drag?.moved&&drag.touch&&game.s.slots[drag.i]);
  const shorten=(n)=>n>=10000?(n/10000).toFixed(n<100000?1:0)+'万':Math.ceil(n);
  let game,scene,paused=false,overlay='',previous='',toImport=null;
  let started=false,lastFrame=0,delta=0,saveAfter=0,hpPrev=-1,foodPrev=-1,cmdPrev='';
  let selected=-1,selectedId=null,drag=null,previewIndex=-1,hoverIndex=-1,noticeTimer;
  let undo=[],changed=false,lastFocus=null,pressedInDialog=false;
  const seen=new Set();
  let links=[],holdTimer;
  let urgent='',lastDanger=-Infinity,grace=0;
  // 一波险情只减速一次。离开危险八秒后，下波敌军重新给出反应时间。
  const easing=()=>grace>0&&pref.speed>1;
  const slowMotion=()=>!!game.telegraph||aiming()||easing()||game.s.court.line!==null;
  const randomSeed=()=>((Date.now()>>>0)^Math.floor(Math.random()*4294967296))>>>0||11;
  const routeKey=s=>s.path.join('.');
  function newRun(){
    const old=game?.s;
    for(let n=0;n<100;n++){
      const g=new Game(randomSeed(),notify);
      if(!seen.has(routeKey(g.s))&&(!old||old.open.some((v,i)=>v!==g.s.open[i])))return g;
    }
    return new Game(randomSeed(),notify);
  }
  function notice(message,ms=1600) {
    clearTimeout(noticeTimer);
    const box=$('notice');box.hidden=false;box.textContent=message;
    noticeTimer=setTimeout(()=>box.hidden=true,ms);
  }

  function face(u,ts=[]) {
    const k=u.k,tool=k===TOOL,d=soldiers[k];
    const cls=tool?'tool':k===SHADOW?'shadow':d?'basic':ts.length?'word awake'+(ts.length>1?' hub':''):'word';
    const rank=tool?'开格':(d||ts.length?icon('star'):'')+u.lv;
    const art=({'弓':'inkbow','刀':'blade','枪':'lance','骑':'steed','谋':'fan','索':'camp','铲':'shovel','影':'knot'})[k]||'scroll';
    return `<span class="piece ${cls}" ${d?'style="--paint:'+d.color+'"':''}>${icon(art,'watermark')}<span class="letter">${k}</span><span class="rank">${rank}</span></span>`;
  }
  function drawGrid(){
    const s=game.s;
    for(const [i,b] of slots.entries()){
      const field=i<FIELD,u=s.slots[i],ts=game.byCell[i]||[],road=game.road.has(i);
      b.hidden=b.disabled=road;
      b.classList.toggle('locked',field&&!road&&!s.open[i]);
      b.classList.toggle('opened',field&&s.open[i]);
      b.classList.toggle('voided',!u&&!field);
      const ground=C.terrain[s.ground[i]];
      b.dataset.ground=s.ground[i]||'';
      b.classList.toggle('stash',i===STASH);
      b.classList.toggle('join-down',ts.some(t=>t.vertical&&t.left===i));
      b.classList.toggle('blessed',ts.some(t=>t.bonds.length));
      b.classList.toggle('divine',ts.some(t=>t.awake));
      b.classList.toggle('supported',ts.some(t=>t.advice));
      b.classList.toggle('frozen',s.frozen[i]>0);
      b.classList.toggle('conduit',ts.some(t=>t.hubs.includes(i)));
      const name=ts.filter(t=>t.hero).map(t=>t.k).join('、');
      const label=road?'道路':u?u.k===TOOL?'铲子':u.k+u.lv+'星 '+(name||(!soldiers[u.k]?'未激活':'')):s.open[i]?'空位':field?'未开地块':'空位';
      const cardKey=label+(ground?.mark||'')+ts.length;
      if(b.dataset.card===cardKey)continue;
      b.dataset.card=cardKey;
      const at=i===STASH?'留牌位':field?`第${C.row(i)+1}行第${C.col(i)+1}列`:`兵营${i-FIELD+1}`;
      b.setAttribute('aria-label',at+'，'+(ground?.title||'')+label);
      b.innerHTML=road?'':u?face(u,ts):!field?'':s.open[i]?'<span class="pad"></span>':'<span class="earth"></span>'+icon('shovel','dig');
      if(ground)b.insertAdjacentHTML('beforeend',`<span class="landmark">${icon(s.ground[i])}<b>${ground.mark}</b></span>`);
    }
    emblems.board(game);
    $('links').replaceChildren();
    links=game.towers.filter(t=>t.hero).map(t=>{
      const node=document.createElement('span');
      node.className='bond'+(t.vertical?' vertical':'')+(t.camp>1?' chain':'')+(t.disabled?' sealed':'')+(t.awake?' ascended':'');
      node.dataset.king=t.awake?'觉':'将';
      node.classList.toggle('tied',!!t.bonds.length);
      node.style.left=t.x/COLS*100+'%';node.style.top=t.y/ROWS*100+'%';
      node.innerHTML='<i></i>'+(t.bonds.length?'<b class="knot">'+icon('knot')+'</b>':'');$('links').append(node);
      return {node,t};
    });
    const count=links.filter(item=>!item.t.disabled).length;
    const awake=game.awakeCount;
    set('stat',`${game.towers.filter(t=>!t.hero&&!t.disabled).length}兵 ${count}将 · ${rosterWord(game.longest)}`);
    $('roster').classList.toggle('linked',game.longest>=2);
    $('roster').classList.toggle('awakened',awake>0);
    $('roster').setAttribute('aria-label',`当前阵势，${$('stat').textContent}，觉醒 ${awake} 将，点击查看详情`);
    $('tacticIcon').setAttribute('href','#i-'+({'官渡':'fire','八卦阵':'hold','虎牢关':'stone'})[s.field]);
    set('cost',game.cost);
    $('recruit').setAttribute('aria-label',`花 ${game.cost} 桃子换五张，替换余牌`);
    drawMarks();if(scene)scene.draw(0);
  }
  function updateHint(){
    const u=game.s.slots[selected];
    const info=C.statusLine(game.byCell[selected]||[]);
    const hub=game.byCell[selected]?.some(t=>t.hubs.includes(selected));
    const action=hub?(u.lv>=C.HUB_STAR?'枢纽已觉醒':'枢纽还差 '+(C.HUB_STAR-u.lv)+' 星'):
      u?.k===SHADOW?'选择同星牌复制':u?.k===TOOL?'点选未开地格':u?.k+' · '+u?.lv+' 星';
    const hint=hub&&u.lv<C.HUB_STAR?[action,info.split(' · ')[0]].filter(Boolean).join(' · '):info||action;
    set('hint',u?hint:'点选或拖动 · 长按查看');
  }
  function drawMarks() {
    const s=game.s,u=s.slots[selected];
    for(const [i,b] of slots.entries()){
      b.classList.toggle('picked',i===selected);
      b.classList.toggle('held',i===selected&&!!drag?.moved);
      b.classList.toggle('mergeable',!!u&&i!==selected&&mergeable(u,s.slots[i]));
      b.classList.toggle('diggable',u?.k===TOOL&&!s.open[i]&&game.onLand(i));
      b.setAttribute('aria-pressed',String(i===selected));
    }
    emblems.focus(game,drag?.moved?-1:selected);
    updateHint();
    const cancel=selected>=0;
    if($('undo').classList.contains('cancel')!==cancel){
      $('undo').classList.toggle('cancel',cancel);
      $('undo').innerHTML=cancel?icon('cross')+'取消':icon('back')+'撤销';
    }
    $('undo').disabled=!cancel&&!undo.length;
    if(scene)scene.preview(game.byCell[selected>=0?selected:hoverIndex]);
  }
  function clearTarget(){
    slots[previewIndex]?.classList.remove('target','invalid');previewIndex=-1;
    $('reticle').hidden=true;
  }
  function select(i) {
    selected=i;selectedId=game.s.slots[i]?.id;clearTarget();hoverIndex=-1;
    if(i>=0)$('notice').hidden=true;
    drawMarks();
  }
  function preview(i){
    if(i===previewIndex)return;
    clearTarget();previewIndex=i;
    let valid=false,verb='松开取消';
    const u=game.s.slots[selected],to=game.s.slots[i];
    if(i>=0&&i!==selected&&u){
      const result=game.probe(selected,i);
      valid=!result.error;
      slots[i].classList.add('target');
      slots[i].classList.toggle('invalid',!valid);
      if(i<FIELD){
        const r=$('reticle');
        r.hidden=false;r.classList.toggle('bad',!valid);
        r.style.transform=`translate(${C.col(i)*100}%,${C.row(i)*100}%)`;
      }
      verb=valid?({swap:'换出「'+to?.k+'」',move:i===STASH?'保留此牌':'放置',
        merge:'升至 '+(u.lv+1)+' 星',dig:'开'+(C.terrain[game.s.ground[i]]?.title||'地'),copy:'复制「'+to?.k+'」'})[result.type]:
        game.road.has(i)?'道路禁放':game.s.ground[i]==='rock'?'山石禁放':i<FIELD&&!game.s.open[i]?'需要铲子':'不可放置';
      // 未发现的姓名不会在试探时泄露。
      const next=result.after?.byCell[i]?.filter(t=>!t.hero||game.towers.some(x=>x.k===t.k));
      scene.preview(next,result.after);
    }else scene.preview(game.byCell[selected]);
    if(drag?.moved){
      $('ghost').classList.toggle('bad',!valid);
      const place=i<0||i===selected?'移到目标格':i<FIELD?`${C.row(i)+1} 行 ${C.col(i)+1} 列`:i===STASH?'留牌位':'兵营 '+(i-FIELD+1);
      set('dropVerb',verb);set('dropPlace',place);
    }
  }
  function preferences(){
    sfx.configure(pref.sound,pref.volume);
    if(scene)scene.reduced=pref.quietFX;
    document.body.classList.toggle('quiet',pref.quietFX);
    $('sound').innerHTML=icon(pref.sound?'speaker':'muted');
    $('sound').setAttribute('aria-pressed',String(pref.sound));
    document.querySelectorAll('[data-rate]').forEach(btn=>{
      const same=Number(btn.dataset.rate)===pref.speed;
      btn.classList.toggle('on',same);btn.setAttribute('aria-pressed',String(same));
    });
    store(optionsKey,pref);
  }
  function updateHUD(){
    const s=game.s;
    if(s.life!==hpPrev){hpPrev=s.life;emblems.health(game);}
    if(emblems.refresh(selected))updateHint();
    if(s.food!==foodPrev){
      set('food',s.food);
      if(foodPrev>=0&&s.food>foodPrev)blink($('food').parentElement,'earn');
      foodPrev=s.food;
    }
    set('record',strTime(Math.max(pref.best,s.time)));set('time',strTime(s.time));set('kills',s.kills);

    const boss=game.telegraph||game.boss,info=bosses[boss?boss.boss:s.bossId],warning=boss?.prep>0;
    set('leader',(boss?'':'来将 · ')+info.name);
    set('trait',info.tag);
    const frac=boss?Math.max(0,boss.hp/boss.max):0;
    set('eta',boss?warning?boss.prep.toFixed(1)+' 秒':Math.ceil(frac*100)+'% · '+Math.ceil(boss.bossCd)+'秒':Math.ceil(game.risk)+' 秒后');
    $('alarm').classList.toggle('live',!!boss);
    $('alarm').classList.toggle('warning',warning);
    const aimed=warning&&boss.cells.length>0;
    const safe=aimed&&!C.atRisk(s.slots,info.skill,boss.cells).length;
    $('alarm').classList.toggle('avoided',!!safe);
    set('order',aimed?(safe?'已避开':'移出红圈'):'');
    $('alarm').style.setProperty('--hp',warning?1-boss.prep/info.wind:frac);
    const cmd=s.phase==='setup'?'开战':paused?'继续':'暂停';
    if(cmd!==cmdPrev){
      cmdPrev=cmd;set('stateTitle',paused?'暂停':'坚守');
      $('primary').className='btn '+(cmd==='暂停'?'dark':'red');
      $('primary').innerHTML=icon(cmd==='暂停'?'pause':'play')+'<span>'+cmd+'</span>';
    }
    $('undo').disabled=selected<0&&!undo.length;
    const tactic=C.battlefields[s.field],danger=C.tacticHint(game,urgent==='敌军逼城');
    if(s.tactic>0)lastDanger=-Infinity;
    if(!danger)grace=0;
    if(danger&&!paused){
      if(s.time-lastDanger>8){
        grace=pref.speed>1?1.8:0;
        sfx.play('urgent');
      }
      lastDanger=s.time;
    }
    if(urgent!==danger){
      urgent=danger;
      $('tactic').classList.toggle('urgent',!!danger);
      $('capital').classList.toggle('peril',danger==='敌军逼城');
    }
    set('fieldName',danger?(danger==='打断敌将'?'打断':'救急'):s.field);
    set('tacticState',danger?'点'+tactic.name:tactic.name+(s.tactic?' '+Math.ceil(s.tactic)+'s':''));
    const action=danger?danger+'，立即点按'+tactic.name:s.field+' · '+tactic.name+'，长按查看战法';
    if($('tactic').getAttribute('aria-label')!==action)$('tactic').setAttribute('aria-label',action);
    $('tactic').style.setProperty('--charge',Math.min(1,1-s.tactic/tactic.cd));
    $('tactic').classList.toggle('available',s.phase==='fight'&&s.tactic<=0&&s.mobs.length>0);
    const focus=slowMotion()&&pref.speed>1&&!paused;
    $('speed').classList.toggle('caution',focus);
    const caption=focus?(game.s.court.line!==null?'出击 1×':aiming()?'拖动 1×':'避险 1×'):'倍速';
    const label=$('speed').firstElementChild;
    if(label.textContent!==caption)label.textContent=caption;
    $('recruit').style.setProperty('--funds',Math.min(1,s.food/game.cost));
    $('recruit').classList.toggle('dim',s.food<game.cost);
    for(const {node,t} of links){
      node.style.setProperty('--fill',Math.max(0,1-t.clock.skill/t.skillCd)*100+'%');
      node.classList.toggle('ready',t.clock.skill<=0);
    }
  }
  function notify(ev,p){
    if(scene)scene.event(ev,p,pref.numbers);
    if(ev==='fieldChanged'){
      const target=previewIndex;
      if(drag&&game.s.slots[drag.i]?.id!==drag.source)cancelPointer();
      if(game.s.slots[selected]?.id!==selectedId)select(-1);
      drawGrid();
      if(drag?.moved){clearTarget();preview(target);}
      return;
    }
    if(!['hit','heal','snare','echo'].includes(ev))sfx.play(ev,p);
    if(ev==='attack'&&!scene.reduced){
      const dir=Math.atan2(p.targets[0].y-p.t.y,p.targets[0].x-p.t.x);
      for(const i of new Set([p.t.left,p.t.right])){
        const n=slots[i];if(n.classList.contains('shoot'))continue;
        n.style.setProperty('--dx',Math.cos(dir)*.044+'em');n.style.setProperty('--dy',Math.sin(dir)*.044+'em');
        n.classList.add('shoot');
      }
    }
    if(ev==='kill'&&p.m.k==='将')notice(`击退${bosses[p.m.boss].name}，桃子 +${p.gain}${p.recover?'，体力 +1':''}`);
    if(ev==='leak'){
      saveAfter=1;blink($('vignette'),'hurt');blink($('capital'),'struck');
      emblems.payAid(p.aid,scene.reduced);
      notice(`${game.ruler.name}体力 −${p.harm} · 桃子 +${p.aid}`,1800);
    }
    if(ev==='guard'){
      saveAfter=1;emblems.health(game);
      notice('虎符已用 · 虎贲出城',2500);
    }
    if(ev==='guardEnd'){
      emblems.health(game);
      notice(`虎贲驱退 ${p.count} 敌 · 虎符已用`,2050);
    }
    if(ev==='boss')notice(`${bosses[p.mob.boss].name} 入阵`,1100);
    if(ev==='bossSkill'&&p.cells.length){
      if(!p.hitCells.length)notice('撤离成功 · 未损失阵牌',1100);
      else notice(`${p.name} · ${p.hitCells.length} 格受影响`,1250);
    }
    if(ev==='lost'){cancelPointer();select(-1);save();endReport();}
  }
  function move(a,b){
    if(a===b||!game.s.slots[a])return;
    const snapshot=game.s.phase==='setup'||paused?clone(game.s):null;
    const r=game.put(a,b);
    if(r.error){notice(r.error,1050);return;}
    if(snapshot){undo.push(snapshot);if(undo.length>24)undo.shift();}
    changed=true;select(-1);drawGrid();updateHUD();save();
    $('notice').hidden=true;
    if(r.type==='dig'){
      if(r.treasure)notice(`藏宝 · 桃子 +${r.treasure}，战法冷却 −8 秒`);
      else if(game.s.ground[b])notice(C.terrain[game.s.ground[b]].title+' 已开启',900);
      return;
    }
    if(r.type==='copy'){
      notice('影已化为「'+game.s.slots[a].k+'」',1000);
      blink(slots[a],'flash');
    }
    if(r.type==='merge')notice(`${game.s.slots[b].k} · ${game.s.slots[b].lv} 星`,820);
    if(r.formed.length){
      for(const t of r.formed){blink(slots[t.left],'flash');blink(slots[t.right],'flash');}
      if(r.formed.some(t=>!t.coverage.length))notice('已成将，射程未覆盖道路');
    }else if(r.lost.length)notice(r.lost.map(t=>t.k).join('、')+' 离阵',900);
    else blink(slots[b],r.type==='merge'?'flash':'bounce');
  }
  function revert(){
    if(selected>=0){select(-1);return;}
    if(!undo.length)return;
    game=new Game(1,notify,undo.pop());scene.reset(game);foodPrev=-1;
    select(-1);drawGrid();updateHUD();save();notice('已撤销布阵',600);
  }
  function buy(){
    const msg=game.recruit();
    if(msg){notice(msg);return;}
    undo=[];changed=true;select(-1);drawGrid();updateHUD();save();
    $('notice').hidden=true;
    for(let i=FIELD;i<FIELD+PACK;i++)blink(slots[i],'bounce');
  }
  function drawCard(){
    if(game.s.food<game.cost){notice('桃子不足，击破敌军可获得补给');return;}
    const hand=game.s.slots.slice(FIELD,FIELD+PACK).filter(Boolean);
    if(hand.length&&(game.s.draws===0||hand.some(u=>u.lv>1))){
      modal('replace','替换兵营',`<p class="copy">还剩 ${hand.length} 张，换牌后将全部舍弃，不返还桃子。花 <b>${game.cost}</b> 桃子换五张？</p>
        <div class="dialog-actions">${button('back','先布阵')}${button('buy','换五张','green')}</div>`);
      return;
    }
    buy();
  }
  function primary(){
    if(game.s.phase==='setup'){
      if(!game.start()){notice('请先布下一名能打到道路的兵将');return;}
      paused=false;undo=[];select(-1);$('notice').hidden=true;
    }else if(game.s.phase==='fight'){
      paused=!paused;if(!paused)undo=[];
      notice(paused?'已暂停，可调整阵位':'战斗继续',700);
    }
    lastFrame=performance.now();delta=0;updateHUD();save();
  }
  function changeSpeed(n){pref.speed=n;preferences();sfx.play('ui');}
  function sound(){
    pref.sound=!pref.sound;preferences();
    if(pref.sound){sfx.unlock();sfx.play('ui');}
    notice(pref.sound?'音效已开':'音效已关',620);
  }
  function clickSlot(i){
    const u=game.s.slots[i];
    if(selected===i){select(-1);return;}
    if(selected>=0){move(selected,i);return;}
    if(u){sfx.play('ui');select(i);}
    else if(i===STASH)notice('可留一张牌，换牌不会替换它');
    else if(i>=FIELD)notice('点击「换五张」补充兵营');
    else if(game.s.ground[i])details(i);
    else if(game.s.open[i])notice('先点牌，再点空位');
    else notice('抽到「铲」后可开格');
  }
  // 用同一份布局判断手势路径和落点。触屏在相邻两格边界保留少许容差。
  function bounds(){
    return {board:$('board').getBoundingClientRect(),
      hand:slots.slice(FIELD).map(n=>n.getBoundingClientRect())};
  }
  function hit(x,y,touch=false,rects=drag?.rects){
    const r=rects?.board||$('board').getBoundingClientRect();
    const dx=r.width/COLS,dy=r.height/ROWS;
    const cx=(x-r.left)/dx,cy=(y-r.top)/dy;
    if(touch&&previewIndex>=0&&previewIndex<FIELD&&!slots[previewIndex].classList.contains('invalid')){
      const c=C.point(previewIndex);
      if(Math.abs(cx-c.x)<=.61&&Math.abs(cy-c.y)<=.61)return previewIndex;
    }
    if(cx>=0&&cx<COLS&&cy>=0&&cy<ROWS)return C.cell(Math.floor(cx),Math.floor(cy));
    const pad=touch?Math.min(5,dx*.1):0;
    for(let i=FIELD;i<SIZE;i++){
      const b=rects?.hand[i-FIELD]||slots[i].getBoundingClientRect();
      if(x>=b.left-pad&&x<b.right+pad&&y>=b.top-pad&&y<b.bottom+pad)return i;
    }
    return -1;
  }
  function down(e){
    if(e.target.closest('#capital'))return;
    if(overlay||!started||drag||!e.isPrimary||e.button!==0)return;
    const rects=bounds(),i=hit(e.clientX,e.clientY,false,rects);
    if(i<0)return;
    e.preventDefault();
    drag={id:e.pointerId,i,x:e.clientX,y:e.clientY,moved:false,source:game.s.slots[i]?.id,
      node:e.currentTarget,touch:e.pointerType!=='mouse',rects};
    drag.node.setPointerCapture(e.pointerId);
    slots[i].classList.add('pressing');
    holdTimer=setTimeout(()=>{
      if(!drag||drag.moved)return;
      cancelPointer();select(-1);details(i);
    },435);
  }
  function pointing(e){
    if(!started||overlay)return;
    const x=e.clientX,y=e.clientY;
    if(!drag){
      if(e.pointerType!=='mouse'||selected!==-1)return;
      const i=hit(x,y);if(i===hoverIndex)return;
      hoverIndex=i;scene.preview(game.byCell[i]);return;
    }
    if(drag.id!==e.pointerId)return;
    const u=game.s.slots[drag.i];
    if(!drag.moved){
      if(Math.hypot(x-drag.x,y-drag.y)<(drag.touch?8:5))return;
      clearTimeout(holdTimer);slots[drag.i].classList.remove('pressing');
      drag.moved=true;
      if(!u)return;
      select(drag.i);
      const ghost=$('ghost');
      ghost.innerHTML=`<span class="lifted">${face(u)}</span><span class="drop-info"><b id="dropVerb">松开取消</b><small id="dropPlace">移到目标格</small></span>`;
      ghost.classList.toggle('touch',drag.touch);
      ghost.classList.add('bad');ghost.hidden=false;
      if(drag.touch)updateHUD();
    }
    if(!u)return;
    const offset=drag.touch?Math.max(79,Math.min(110,scene.p*1.56)):0;
    const px=drag.touch?Math.max(77,Math.min(innerWidth-77,x)):x;
    const py=drag.touch&&y<offset+44?y+offset:y-offset;
    $('ghost').style.transform=`translate3d(${px}px,${py}px,0) translate(-50%,-50%)`;
    preview(hit(x,y,drag.touch));
  }
  function cancelPointer(){
    clearTimeout(holdTimer);
    if(!drag)return;
    const d=drag;drag=null;
    slots[d.i].classList.remove('pressing');
    if(d.node.hasPointerCapture(d.id))d.node.releasePointerCapture(d.id);
    $('ghost').hidden=true;hoverIndex=-1;
    if(d.moved){select(-1);updateHUD();}
    else clearTarget();
  }
  function up(e){
    if(!drag||drag.id!==e.pointerId)return;
    const d=drag,i=hit(e.clientX,e.clientY,d.touch&&d.moved);
    cancelPointer();
    if(d.moved){
      if(i<0||i===d.i||!d.source||game.s.slots[d.i]?.id!==d.source)return;
      move(d.i,i);
    }else if(i===d.i||d.touch&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<8){
      if(game.road.has(d.i))select(-1);
      else clickSlot(d.i);
    }
  }
  function bindSlots(){
    for(let i=0;i<SIZE;i++){
      const n=document.createElement('button');
      n.type='button';n.className='slot';n.dataset.index=i;
      if(i<FIELD){n.style.gridRow=C.row(i)+1;n.style.gridColumn=C.col(i)+1;}
      n.addEventListener('click',e=>{if(!e.detail&&!e.pointerType&&started&&!overlay)clickSlot(i);});
      n.addEventListener('animationend',e=>{
        const cls={combine:'flash',bounce:'bounce',shoot:'shoot'}[e.animationName];if(cls)n.classList.remove(cls);
      });
      $(i<FIELD?'land':'bench').append(n);slots.push(n);
    }
    for(const id of ['board','bench']){
      const n=$(id);
      n.addEventListener('pointerdown',down);
      n.addEventListener('pointerup',up);
      n.addEventListener('pointercancel',cancelPointer);
      n.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)cancelPointer();});
      n.addEventListener('contextmenu',e=>e.preventDefault());
    }
  }
  function modal(type,title,content,wide=false){
    cancelPointer();$('notice').hidden=true;
    if(!overlay)lastFocus=document.activeElement;
    overlay=type;pressedInDialog=false;$('modal').hidden=false;
    const close=type==='end'?'':`<button class="close" data-do="back" aria-label="关闭">${icon('cross')}</button>`;
    $('sheet').className=wide?'wide':'';
    $('sheet').innerHTML=`${close}<h2 id="dlgTitle">${title}</h2>${content}`;
    $('sheet').scrollTop=0;
    ($('sheet').querySelector('[data-focus]')||$('sheet').querySelector('button'))?.focus({preventScroll:true});
  }
  function closeModal(){
    overlay='';$('modal').hidden=true;$('sheet').innerHTML='';
    lastFrame=performance.now();delta=0;
    if(lastFocus?.isConnected&&lastFocus.matches('button'))lastFocus.focus({preventScroll:true});lastFocus=null;
  }
  function back(){
    if(overlay==='end')return;
    const go=previous;previous='';
    if(go==='menu')menu();else if(go==='end')endReport();else closeModal();
  }
  const toggle=(k,label)=>`<label>${label}<input type="checkbox" data-pref="${k}" ${pref[k]?'checked':''}><i></i></label>`;
  function stats(){
    const s=game.s;
    return `<div class="stats ${s.phase==='ended'?'ended':''}"><div><b>${strTime(s.time)}</b>坚守时间</div><div><b>${s.kills}</b>击破</div><div><b>${s.defeated}</b>击退敌将</div><div><b>${s.dug}</b>开地</div></div>`;
  }
  function menu(){
    previous='';save();
    modal('menu','设置与存档',`${stats()}<div class="settings">
        ${toggle('sound','战斗音效')}
        <label class="volume">音量<input type="range" min="0" max="100" step="1" data-pref="volume" value="${Math.round(pref.volume*100)}"><output id="volume">${Math.round(pref.volume*100)}%</output></label>
        ${toggle('numbers','显示伤害数字')}${toggle('quietFX','精简特效')}${toggle('steady','触屏拖动时降至 1 倍速')}
      </div>
      <p class="small">${canSave?'本局进度已保存在当前浏览器，可导出后在其他设备继续。':'自动保存不可用，请导出存档。'}</p>
      <div class="dialog-actions">${button('reset','随机新局')}<button data-focus class="btn green" data-do="back">返回战场</button></div>
      <div class="footlinks"><button data-do="guide">兵书</button><button data-do="export">导出存档</button><button data-do="import">导入存档</button></div>
      <p class="small" id="release">字镇山河 · 无尽 v${release}</p>
      <input type="file" accept=".json,application/json" id="file" hidden><p id="feedback" class="feedback" hidden></p>`);
  }
  function endReport(){
    previous='';
    const s=game.s;
    modal('end','山河战报',`<p class="subtitle">${Math.floor(s.time)>lastBest?'本局刷新了坚守纪录！':game.ruler.name+'体力耗尽，城门失守。'}</p>
      ${stats()}
      <p class="recap">${s.peakCamp?'最长连营 <b>'+s.peakCamp+' 将</b>':'本局未连营'}　${s.peakAwake?'同时觉醒 <b>'+s.peakAwake+' 将</b>':'尚未觉醒'}</p>
      <p class="small">最久坚守 ${strTime(pref.best)}　换牌 ${s.draws} 次　升星 ${s.merges} 次</p>
      <p class="small">守城获桃 ${s.court.aid} 枚　虎贲驱退 ${s.court.routed} 人</p>
      <div class="dialog-actions">${button('guide','查看兵书')}<button data-focus class="btn red" data-do="fresh">${icon('shuffle')}随机再战</button></div>`);
  }
  function requestReset(){
    if(!changed&&game.s.phase==='setup'){reset();return;}
    previous=overlay;
    modal('confirm','随机新局',`<p class="copy">将重新生成路线、初始空位和开局字牌。当前这一局会结束，保留你的最高纪录与设置。</p>
      <div class="dialog-actions">${button('back','留在本局')}${button('fresh','换图重开','red')}</div>`);
  }
  function reset(incoming=null){
    cancelPointer();closeModal();lastBest=pref.best;
    emblems.clear();lastDanger=-Infinity;grace=0;urgent='';
    $('tactic').classList.remove('urgent');$('capital').classList.remove('peril');
    game=incoming?new Game(1,notify,incoming):newRun();seen.add(routeKey(game.s));
    paused=game.s.phase==='fight';changed=!!incoming;undo=[];cmdPrev='';hpPrev=foodPrev=-1;
    scene.reset(game);select(-1);drawGrid();updateHUD();save();
    notice(incoming?(paused?'已读取战局，点继续后开战':'已恢复布阵'):'新路线和初始阵位已生成',1000);
  }
  function exportFile(){
    const out=JSON.stringify({game:'字镇山河',state:game.s});
    const url=URL.createObjectURL(new Blob([out],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='字镇山河-'+Math.floor(game.s.time)+'秒.json';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  async function importFile(file){
    if(!file)return;
    try{
      if(file.size>250000)throw Error();
      const data=JSON.parse(await file.text());if(overlay!=='menu')return;
      const incoming=C.loadSave(data.state);
      if(!['字镇山河','长坂字阵'].includes(data.game)||!incoming||incoming.phase==='ended')throw Error();
      toImport=incoming;previous='menu';
      modal('load','读取存档',`<p class="copy">存档中的坚守时间为 ${strTime(toImport.time)}，击破 ${toImport.kills} 人。确定用这个存档替换当前战局吗？</p>
        <div class="dialog-actions">${button('back','取消')}${button('load','确认读取','green')}</div>`);
    }catch{
      if($('feedback')){$('feedback').textContent='无法读取，请使用本游戏导出的有效存档。';$('feedback').hidden=false;}
    }
  }

  function spec(t) {
    const d=t.def;
    const notes=[];
    if(t.disabled)notes.push('本阵位被封冻，暂停出战和连营。');
    if(t.camp>1)notes.push(`连营 ${t.camp} 将 · 伤害 ×${t.mult.toFixed(2)}`);
    if(t.advice)notes.push(`${t.advice} 星谋士支援 · 攻击 +${20+6*(t.advice-1)}%，攻速 +${15+4*(t.advice-1)}%`);
    for(const g of t.ground)if(!t.def.support||g==='high')notes.push(C.terrain[g].title+'加成');
    for(const bond of t.bonds)notes.push(`${bond.name} · ${bond.a}与${bond.b}，${bond.desc}`);
    if(!t.awake&&t.hubs.length)notes.push(t.hubs.map(i=>{
      const u=game.s.slots[i];return `共享字「${u.k}」${u.lv} 星，升到 ${C.HUB_STAR} 星可觉醒`;
    }).join('　'));
    if(t.awake)notes.push(`觉醒 · ${t.awake[0]}　${t.awake[1]}`);
    if(t.def.style==='rope')notes.push(`已架索 ${game.ropes.filter(r=>r.start===t.left||r.end===t.left).length} 条`);
    const skill=t.hero?`<small>${d.skillName} · 每 ${+t.skillCd.toFixed(2)} 秒　${t.clock.skill?'还需 '+t.clock.skill.toFixed(1)+' 秒':'已就绪'}</small>
      <div class="meter"><i style="width:${100*Math.max(0,1-t.clock.skill/t.skillCd)}%"></i></div>`:'';
    return `<div class="spec"><h3>${d.title||t.k}　${t.hero?(t.vertical?'纵列':'横排'):d.tag}</h3>
      <small>${t.def.support?'作用距离 '+(+t.range.toFixed(2))+' 格':`攻击 ${Math.round(t.damage)}　间隔 ${(t.cd/C.attackRate(t)).toFixed(2)} 秒　射程 ${+t.range.toFixed(2)}　覆盖 ${t.coverage.length} 格`}</small>
      ${C.boostList(t)}<p>${d.desc}</p>${skill}${notes.map(n=>'<p class="bonus">'+n+'</p>').join('')}</div>`;
  }
  function troop(k){
    const d=soldiers[k];
    return `<div class="spec"><h3 style="color:${d.color}">${d.title} · ${d.tag}</h3><small>${d.support?'作用距离 '+d.range+' 格':`基础攻击 ${d.atk}　间隔 ${d.cd} 秒　射程 ${d.range}`}</small><p>${d.desc}</p></div>`;
  }
  function enemy(k){
    const d=foes[k];
    return `<div class="spec"><h3>${d.name}</h3><small>基础生命 ${d.hp}　移速 ${d.speed}　护甲 ${d.armor}　掉落 ${d.drop} 桃子</small><p>${d.desc}</p></div>`;
  }
  function bossInfo(){
    const m=game.telegraph||game.boss,d=bosses[m?m.boss:game.s.bossId];
    const stats=m?`生命 ${shorten(m.hp)} / ${shorten(m.max)}　护盾 ${shorten(m.shield)}`:`${Math.ceil(game.risk)} 秒后到达 · 漏过损失 3 点体力`;
    const details=`<p class="subtitle">${stats}</p><div class="spec"><h3>${d.tag}</h3>
      <small>冷却 ${d.cd} 秒　预警 ${d.wind} 秒　护甲 ${d.armor}</small><p>${d.desc}</p></div>`;
    detailModal(d.name,details);
  }
  function detailModal(title,body){
    previous='';
    modal('detail',title,body+`<div class="dialog-actions">${button('back','返回战场','green')}</div>`);
  }
  function details(i){
    const s=game.s,u=s.slots[i],ts=game.byCell[i]||[];
    let title='',html='';
    if(i===s.path.at(-1)){courtInfo();return;}
    if(game.road.has(i)){
      const m=s.mobs.find(m=>C.dist2(C.point(i),m)<.68);
      if(m?.k==='将'){bossInfo();return;}
      title=m?foes[m.k].name:'行军路线';
      html=m?`<p class="subtitle">生命 ${Math.ceil(m.hp)} / ${m.max}　护盾 ${Math.ceil(m.shield)}　当前护甲 ${m.armorBreak?0:m.armor}</p>`+enemy(m.k):
        `<p class="copy">从「敌」进攻${game.ruler.name}的王城。此处是第 ${s.path.indexOf(i)+1} / ${s.path.length} 格，道路不能开挖或布阵。</p>`;
    }else if(!u&&s.ground[i]){
      const ground=C.terrain[s.ground[i]];
      title=ground.title;
      html=`<p class="copy">${ground.desc}</p><p class="small">${s.ground[i]==='rock'?'不可用':s.open[i]?'已开通，可放牌':'需用铲子开启'}</p>`;
    }else if(!u&&i===STASH){
      title='留牌位';html='<p class="copy">把暂时不想舍弃的一张牌拖到这里。换五张时，这个位置会保留。</p>';
    }else if(!u){
      title=i>=FIELD?'兵营':s.open[i]?'空阵位':'未开阵位';
      html=`<p class="copy">${i>=FIELD?'换牌时会替换整排余牌。':s.open[i]?'点选一张牌，再点这里放置。':'将铲子放在这里，永久开通本局阵位。'}</p>`;
    }else if(u.k===SHADOW){
      title='影 · '+u.lv+' 星';html='<p class="copy">先选影，再选同星的兵牌或将字。「影」在原地变为目标的副本，目标不变。两张同星影可合并。</p>';
    }else if(u.k===TOOL){
      title='铲子';html='<p class="copy">点选一块未开放的土地即可开挖。一把铲子只能开一格，换牌前记得使用。</p>';
    }else{
      title=`${u.k} · ${u.lv} 星`;
      if(ts.length)html=ts.map(spec).join('');
      else if(soldiers[u.k])html=troop(u.k);
      else html='<p class="copy">未激活的字牌不会攻击。与另一字左右或上下紧邻，按从左到右、从上到下的顺序拼出姓名。一个字可以同时连出多个名字。</p>';
      if(s.frozen[i]>0)html=`<p class="subtitle">此阵位还会封冻 ${s.frozen[i].toFixed(1)} 秒</p>`+html;
    }
    if(u&&s.ground[i])html+=`<p class="copy">${C.terrain[s.ground[i]].title} · ${C.terrain[s.ground[i]].desc}</p>`;
    if(i===STASH&&u)html+='<p class="small">已留牌，换五张时保留。</p>';
    detailModal(title,html);
  }
  function courtInfo(){
    const {s,ruler}=game,c=s.court;
    const state=c.line!==null?'虎贲出城':c.used?'已使用':'待命';
    detailModal(ruler.title+' · '+ruler.name,`
      <div class="court-state"><b>体力 ${s.life} / ${LIFE}</b><b>${icon('guard')}虎符 · ${state}</b></div>
      <p class="copy"><b>守城</b>普通敌军进城损失 1 点体力，敌将损失 3 点。击退敌将可恢复 1 点体力。</p>
      <p class="copy"><b>驰援</b>每损失 1 点体力，获得当前换牌价的三分之一，向上取整。现在每点可得 ${C.reliefPerLife(game.cost)} 枚桃子。</p>
      <p class="copy"><b>虎符</b>每局仅一次，自动挡住致命一击。虎贲从城门向敌营突进，沿途驱退敌军和敌将。被拦下的攻击不会发放桃子，驱退不计击破，也不回血。</p>
      <p class="subtitle">本局驰援 ${c.aid} 桃子　驱退 ${c.routed} 人</p>`);
  }
  function showRoster(){
    const s=game.s,groups=game.groups.slice().sort((a,b)=>b.length-a.length);
    const awake=game.awakeCount;
    const solos=groups.filter(team=>team.length===1).flat();
    const rows=groups.filter(team=>team.length>1).map(team=>({team,linked:true}));
    if(solos.length)rows.push({team:solos,linked:false});
    const list=rows.map(({team,linked})=>{
      const units=team.map(t=>`<span class="${t.awake?'awakened':''}">${t.k}${t.awake?' · 觉':''}</span>`).join('');
      const hubs=[...new Set(team.flatMap(t=>t.hubs))];
      const why=hubs.map(i=>{
        const u=s.slots[i];
        return `${u.k} ${u.lv} 星 · ${u.lv<C.HUB_STAR?'还差 '+(C.HUB_STAR-u.lv)+' 星':'已觉醒'}`;
      });
      const title=linked?`${team.length} 将连营 · 伤害 ×${team[0].mult.toFixed(2)}`:'独立出战';
      return `<div class="unit-row"><h3>${title}</h3><div>${units}</div>${why.length?'<small>'+why.join('　')+'</small>':''}</div>`;
    }).join('');
    const bonds=game.buffs.map(({bond:b})=>`<p class="pair"><b>${icon('knot')} ${b.name}</b> ${b.a}、${b.b} · ${b.desc}</p>`).join('');
    const info=groups.length?list:'<p class="copy">字牌要横向从左到右，或竖向从上到下拼出姓名才能出战。单字没有攻击力。</p>';
    detailModal('当前阵势',`<div class="roster">
      <p class="subtitle">${s.open.filter((v,i)=>v&&!s.slots[i]).length} 空位　${game.buffs.length} 羁绊　${awake} 将觉醒</p>
      ${info}${bonds}
      <p class="small">${icon('knot')} 红结表示羁绊，点牌查看相连武将。${icon('power')} 双箭头表示强化，长按查看数值。</p>
      <p class="copy"><b>共享字觉醒</b>两位不同武将共用一张 ${C.HUB_STAR} 星或更高的字牌，即可一起觉醒。断开后重新判定。双 7 星的武将也能独立觉醒。</p>
    </div>`);
  }
  function inspectTactic(){
    const s=game.s,t=C.battlefields[s.field];
    detailModal(s.field,`<p class="copy">${t.passive}</p><div class="spec"><h3>${t.name} · 冷却 ${t.cd} 秒</h3>
      <p>${t.effect}</p><small>${s.tactic?'还有 '+Math.ceil(s.tactic)+' 秒':'已经就绪'}，有敌人时点按战法释放。</small></div>`);
  }
  function activate(){
    if(!game.useTactic()){inspectTactic();return;}
    undo=[];select(-1);drawGrid();updateHUD();save();
  }
  function guide(){
    if(overlay!=='guide')previous=overlay;
    modal('guide','布阵兵书',`
      <p class="copy"><b>守卫王城</b>敌军从「敌」进攻${game.ruler.name}。城门下的五格表示体力。普通敌军进城扣 1 点，敌将扣 3 点，击退敌将可回复 1 点。</p>
      <p class="copy"><b>驰援与虎符</b>每掉 1 点体力，获得换牌价三分之一的桃子，向上取整。城楼上的金盾代表虎符，首次致命时自动出兵，沿路驱退敌军，每局仅一次。点城门查看详情。</p>
      <p class="copy"><b>摆牌</b>点选一张牌再点目标，也能拖放。异牌换位，同字同星叠到目标升星，最高 7 星。暂停可以布阵或撤销。长按字牌、敌人或地块查看详情。</p>
      <p class="copy"><b>成将</b>兵牌单独出战。将字须在战场横向从左到右或纵向从上到下紧邻成名，才能出战。同一字可以参与多个姓名。「将」字环显示技能充能。</p>
      <p class="copy"><b>整批征兵</b>每次用桃子换五张，剩下的牌会被替换。每批涨价，每 5 秒和击破敌军都有补给。前十批后涨价变缓。铲子随机出现，只能开一格。</p>
      <p class="copy"><b>留牌与影</b>最右的「留」格不会刷新。「影」能在原位复制同星的兵牌或将字。</p>
      <p class="copy"><b>连营与羁绊</b>共享字相连的武将每多一位，整支连营伤害再乘 1.28。断开后按剩余连通情况重算。有渊源的武将同场会触发羁绊，出现红色绳结。点牌看连线，右上角双箭头表示有强化，长按看实际加成。</p>
      <p class="copy"><b>觉醒</b>两字都达到 7 星，或一个 ${C.HUB_STAR} 星及以上的共享字同时连出不同武将时，技能冷却缩短 20% 并解锁专属能力。</p>
      <p class="copy"><b>中后期</b>开战 90 秒后，已出战武将的相关字更易抽到。150 秒后有机会直接抽到 2 星字牌。12 至 22 分钟，敌军会逐渐抵抗控制和按生命上限计算的伤害，常规攻防仍有效。</p>
      <p class="copy"><b>战场</b>每局随机战法，点按释放，长按查看。危急时战法会亮起红金色提示，高倍速下首次提示暂缓到 1 倍。高台加射程，聚灵加速，山石无法开挖，藏宝格可取补给。红圈出现时会自动暂缓至 1 倍速，及时把牌移出。</p>
      <h3>兵牌</h3>${basics.map(troop).join('')}
      <h3>敌军</h3>${Object.keys(foes).map(enemy).join('')}
      <div class="dialog-actions">${button('back','返回','green')}</div>`,true);
  }
  function bind(){
    let tacticTimer;
    $('tactic').addEventListener('pointerdown',()=>{
      if(!overlay&&!drag)tacticTimer=setTimeout(()=>{if(!overlay&&!drag)inspectTactic();},440);
    });
    for(const e of ['pointerup','pointercancel','pointerleave'])$('tactic').addEventListener(e,()=>clearTimeout(tacticTimer));
    $('tactic').addEventListener('contextmenu',e=>e.preventDefault());
    const buttons={capital:courtInfo,tactic:activate,roster:showRoster,book:guide,menu,sound,swapmap:requestReset,recruit:drawCard,primary,undo:revert,alarm:bossInfo};
    for(const [id,fn] of Object.entries(buttons))$(id).addEventListener('click',()=>{if(started&&!overlay&&!drag)fn();});
    $('speed').addEventListener('click',e=>{
      const b=e.target.closest('[data-rate]');if(b&&!overlay&&!drag)changeSpeed(Number(b.dataset.rate));
    });
    // 移动端长按会先打开详情，抬手产生的点击有时落在新弹窗的按钮上。
    $('modal').addEventListener('pointerdown',e=>{pressedInDialog=e.isPrimary;});
    $('modal').addEventListener('pointercancel',()=>{pressedInDialog=false;});
    $('modal').addEventListener('click',e=>{
      if(e.detail&&!pressedInDialog){e.preventDefault();return;}
      if(e.target===$('modal')){back();return;}
      const b=e.target.closest('button');if(!b)return;sfx.play('ui');
      switch(b.dataset.do){
        case 'guide':guide();break;
        case 'back':back();break;
        case 'reset':requestReset();break;
        case 'fresh':reset();break;
        case 'export':exportFile();break;
        case 'import':$('file').click();break;
        case 'load':reset(toImport);toImport=null;break;
        case 'buy':closeModal();buy();break;
      }
    });
    $('sheet').addEventListener('input',e=>{
      if(e.target.dataset.pref!=='volume')return;
      pref.volume=Number(e.target.value)/100;
      set('volume',e.target.value+'%');sfx.configure(pref.sound,pref.volume);
    });
    $('sheet').addEventListener('change',e=>{
      const k=e.target.dataset.pref;
      if(k==='volume'){
        store(optionsKey,pref);sfx.play('move');
      }else if(['numbers','sound','quietFX','steady'].includes(k)){
        pref[k]=e.target.checked;preferences();if(k==='sound'&&pref.sound){sfx.unlock();sfx.play('ui');}
      }else if(e.target.id==='file'){importFile(e.target.files[0]);e.target.value='';}
    });
    document.addEventListener('pointerdown',e=>{
      sfx.unlock();
      if(!overlay&&!drag&&e.target===document.body)select(-1);
    },{capture:true});
    document.addEventListener('pointermove',pointing);
    const onHide=()=>{
      if(!started)return;
      cancelPointer();
      if(game.s.phase==='fight'){paused=true;updateHUD();}
      save();
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden)onHide();});
    window.addEventListener('pagehide',onHide);window.addEventListener('blur',cancelPointer);
    new ResizeObserver(()=>{cancelPointer();scene.resize();}).observe($('board'));
  }
  function loop(now) {
    requestAnimationFrame(loop);
    const real=Math.max(0,Math.min(.18,(now-lastFrame)/1000));
    lastFrame=now;
    if(overlay||document.hidden||!started)return;
    const fighting=game.s.phase==='fight'&&!paused;
    if(fighting){
      const slow=slowMotion();
      grace=Math.max(0,grace-real);
      scene.tempo=slow?1:pref.speed;
      delta+=real*(slow?1:pref.speed);
      while(delta>=STEP&&game.active){
        game.tick();delta-=STEP;
        // 不能在加速的一帧里把玩家的反制窗口吃掉。
        if(!slow&&(game.telegraph||game.s.court.line!==null)){delta=0;break;}
      }
      saveAfter+=real;
      if(saveAfter>=1)save();
      updateHUD();
    }
    if(!fighting)scene.tempo=1;
    if(fighting||scene.fx.length||scene.particles.length||scene.damaged.size||scene.needsClear)scene.draw(real);
  }
  async function init(){
    bindSlots();
    const restore=!!saved&&saved.phase!=='ended';
    if(saved?.phase==='ended')seen.add(routeKey(saved));
    game=restore?new Game(1,notify,saved):newRun();
    seen.add(routeKey(game.s));
    changed=restore;
    paused=game.s.phase==='fight';
    preferences();drawGrid();updateHUD();
    await document.fonts.ready;
    scene=new Scene(game);scene.reduced=pref.quietFX;bind();started=true;save();
    if(paused)notice('已恢复上局，点击继续后敌军才会移动',2700);
    if(!canSave)notice('自动保存不可用，可在设置里导出存档',2900);
    document.body.classList.add('ready');
    lastFrame=performance.now();requestAnimationFrame(loop);
  }
  init();
})(window.Changban);
