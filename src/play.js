/* 本地单机入口。操作只改变棋盘，武将联动由规则层重新判定。 */
(function(C){
  'use strict';
  const {Game,Scene,Effects,FIELD,SIZE,COLS,STEP,TOOL,LIFE,soldiers,heroes,basics,names,bosses,partners,kind,
    compatibleSlots,mergeable,adjacent,clone,validate}=C;
  const $=id=>document.getElementById(id);
  const icon=(id,extra='')=>`<svg class="symbol ${extra}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const set=(id,text)=>{const n=$(id);if(n.textContent!==String(text))n.textContent=text;};
  const strTime=n=>[Math.floor(n/60),Math.floor(n%60)].map(x=>String(x).padStart(2,'0')).join(':');
  const button=(doWhat,label,style='')=>`<button data-do="${doWhat}" class="btn ${style}">${label}</button>`;
  const linked=(k,mine='',cls='')=>`<span class="linked ${cls}">${[...k].map(v=>`<b class="${v===mine?'mine':''}">${v}</b>`).join('')}</span>`;
  const blink=(node,cls)=>{node.classList.remove(cls);void node.offsetWidth;node.classList.add(cls);};
  const key='changban.grid.2', optionsKey='changban.options.2';
  let canSave=true;
  function read(k){try{return JSON.parse(localStorage.getItem(k)||'null');}catch{canSave=false;return null;}}
  function store(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch{canSave=false;}}
  const saved=read(key),options=read(optionsKey)||{};
  const pref={best:Number.isFinite(options.best)?Math.max(0,options.best):0,speed:[1,2,3,5].includes(options.speed)?options.speed:1,
    sound:options.sound!==false,numbers:options.numbers!==false};
  let lastBest=pref.best;
  function save(){
    pref.best=Math.max(pref.best,Math.floor(game.s.time));
    store(key,game.s);store(optionsKey,pref);saveAfter=0;
  }
  const slots=[],sfx=new Effects();
  let game,scene,paused=false,overlay='',previous='',toImport=null;
  let started=false,lastFrame=0,delta=0,saveAfter=0,infoCache='',hpPrev=-1,foodPrev=-1,cmdPrev='';
  let selected=-1,drag=null,previewIndex=-1,hoverIndex=-1,hotInfo=null,noticeTimer;
  let undo=[],changed=false,lastFocus=null;
  const seen=new Set();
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
  function staff(){
    return {deployed:game.towers.filter(t=>!t.hero).length,generals:game.towers.filter(t=>t.hero).length,
      free:game.s.open.filter((v,i)=>v&&!game.s.slots[i]).length};
  }
  function face(u,t,i) {
    if(!u)return '';
    const k=u.k,tool=k===TOOL,d=soldiers[k];
    const cls=tool?'tool':d?'basic':t?.hero?'word awake '+(i===t.left?'left':'right'):'word';
    const rank=tool?'开格':(d||t?.hero?icon('star'):'')+u.lv;
    return `<span class="piece ${cls}" ${d?'style="--paint:'+d.color+'"':''}><span class="letter">${k}</span><span class="rank">${rank}</span>${t?.hero&&i===t.left?'<span class="bond">将</span>':''}</span>`;
  }
  function drawGrid(){
    const s=game.s;
    slots.forEach((b,i)=>{
      const field=i<FIELD,u=s.slots[i],t=game.byCell[i],road=game.road.has(i);
      b.hidden=road;b.disabled=road;b.classList.toggle('locked',field&&!road&&!s.open[i]);
      b.classList.toggle('opened',field&&s.open[i]);
      b.classList.toggle('voided',!u&&!field);
      b.classList.toggle('join-left',!!t?.hero&&i===t.left);
      b.classList.toggle('join-right',!!t?.hero&&i===t.right);
      const unitKey=road?'road':u?kLabel(u,t,i):s.open[i]?'free':field?'closed':'reserve';
      if (b.dataset.card===unitKey)return;
      b.dataset.card=unitKey;
      if(road){b.innerHTML='';return;}
      if (u) b.innerHTML=face(u,t,i);
      else if(field) b.innerHTML=s.open[i]?'<span class="pad"></span>':'<span class="earth"></span>'+icon('shovel','dig');
      else b.innerHTML='';
      const at=field?`第${C.row(i)+1}行第${C.col(i)+1}列`:`兵营${i-FIELD+1}`;
      b.setAttribute('aria-label',at+'，'+unitKey);
    });
    infoCache='';drawMarks();
    const stats=staff(),open=s.open.filter(Boolean).length;
    set('stat',`已开 ${open} 格　·　空位 ${stats.free}　·　${stats.deployed} 兵 ${stats.generals} 将`);
    set('capacity',s.slots.slice(FIELD).filter(Boolean).length+' / 5');
    $('recruit').setAttribute('aria-label','征兵，消耗 '+game.cost+' 个馒头');
    set('cost',game.cost);
    panel();
  }
  function kLabel(u,t,i) {
    if(u.k===TOOL)return '铲子';
    return u.k+u.lv+'星'+(t?.hero?'，'+t.k+(i===t.left?'左字':'右字'):partners[u.k]?'，待配对':'');
  }
  function drawMarks(){
    const s=game.s,u=s.slots[selected];
    for(const [i,b] of slots.entries()){
      const other=s.slots[i];
      const ok=game.available(i);
      let canForm=false;
      if(u&&partners[u.k]&&i<FIELD&&ok&&i!==selected){
        for(const match of compatibleSlots(u.k)){
          const j=i+match.offset;
          if(j>=0&&j<FIELD&&C.row(j)===C.row(i)&&j!==selected&&s.slots[j]?.k===match.other)canForm=true;
        }
      }
      b.classList.toggle('picked',i===selected);
      b.classList.toggle('held',i===selected&&!!drag?.moved);
      b.classList.toggle('mergeable',!!u&&i!==selected&&mergeable(u,other));
      b.classList.toggle('complement',canForm);
      b.classList.toggle('diggable',u?.k===TOOL&&!ok&&game.onLand(i));
      b.classList.toggle('target',i===previewIndex&&!!u&&i!==selected&&!hotInfo?.error);
      b.setAttribute('aria-pressed',String(i===selected));
    }
    setRange();
  }
  function setRange(){
    const t=hotInfo&&!hotInfo.error?hotInfo.unit:game.byCell[selected]||game.byCell[hoverIndex];
    if(scene)scene.preview(t||null);
  }
  function select(i){
    selected=i;previewIndex=-1;hotInfo=null;infoCache='';
    if(i<0)hoverIndex=-1;
    drawMarks();panel();
  }
  function preview(i){
    if(i===previewIndex)return;
    previewIndex=i;hotInfo=selected>=0&&i>=0&&i!==selected?game.probe(selected,i):null;
    drawMarks();panel();
  }
  function panel(){
    const s=game.s,u=s.slots[selected],t=game.byCell[selected];
    const key=[selected,previewIndex,paused,s.phase,undo.length,drag?.moved].join('/');
    if(key===infoCache)return;infoCache=key;
    let title='',tag='',explain='',note='',tools='',tip='拖动或点选布阵　·　同字同星叠放升级';
    const cards=s.slots;
    const help=`<button class="minor" data-mini="guide">配将表 ${icon('book')}</button>`;
    const back=`<button class="minor" data-mini="undo">${icon('back')}撤销</button>`;
    const instructions=`<button class="minor" data-mini="rules">玩法 ${icon('book')}</button>`;
    const info=(tower)=>{
      const a=cards[tower.left],b=cards[tower.right];
      const levels=tower.hero&&a&&b?`${a.lv} 星 + ${b.lv} 星`:'';
      title=tower.hero?tower.k:tower.def.title;tag=tower.hero?`${tower.def.tag} · ${levels}`:tower.def.tag;
      explain=`<div class="numbers"><span>攻击 <b>${Math.round(tower.damage)}</b></span><span>射程 <b>${tower.range}</b></span><span>覆盖 <b>${tower.coverage.length}</b> 格</span></div>
       <p>${tower.coverage.length?tower.def.desc:'<strong>射程没有覆盖道路，请调整阵位。</strong>'}</p>`;
    };
    if(u){
      tools=`<button class="minor sell" data-mini="discard">${u.k===TOOL?'退回':'遣返'} ${icon('bun')}+${game.refund(selected)}</button>`;
      if(u.k===TOOL){
        title='铲子';tag='选择一个未开地块';
        explain='<p>点选或拖到标有小铲的地块，永久开通这一格。道路不能开挖。</p>';
        note='横向留出相邻两格，才能布将。';tip='一把铲子只能开一个阵位';
      } else if(t){
        info(t);
        note=t.hero?'正在选择「'+u.k+'」，移开会拆将。':'同字同星叠放可升级。';
        tip=t.hero?'移动单字，原武将立刻停攻':'绿色路段为实际攻击范围';
      } else if(soldiers[u.k]){
        const d=soldiers[u.k];title=d.title+' '+u.lv+' 星';tag=d.tag;
        explain=`<p>${d.desc}</p><p class="numbers">攻击 ${Math.round(d.atk*2.08**(u.lv-1))}　射程 ${d.range} 格</p>`;
        note='放到空位上阵，同字同星可升级。';
      } else {
        title='「'+u.k+'」'+u.lv+' 星';tag='待配对 · 不攻击';
        const opts=compatibleSlots(u.k),left=opts[0].offset===1,side=left?'右':'左';
        const sorted=opts.sort((a,b)=>Number(cards.some(v=>v?.k===b.other))-Number(cards.some(v=>v?.k===a.other)));
        explain=`<p>同一行，把「${u.k}」放在搭档的<strong>${left?'左':'右'}侧</strong>。</p>
          <div class="mini-pairs">${sorted.map(({name,other})=>linked(name,u.k,cards.some(v=>v?.k===other)?'ready':'')).join('')}</div>`;
        note='可接在'+side+'边的字有 '+sorted.map(m=>m.other).join('、');
        tip='同一枚字牌不能同时属于两位武将';
      }
      if(hotInfo){
        const a=hotInfo;
        if(a.error)note=a.error;
        else if(a.type==='dig')note='松开后开通这个阵位。';
        else if(a.formed.length) {
          const f=a.formed[0];title='可成「'+f.k+'」';tag=f.def.tag;
          explain=`<p>${f.def.desc}</p><p class="good">射程 ${f.range} · 能覆盖 ${f.coverage.length} 格道路</p>`;
          note=a.lost.length?'同时拆开 '+a.lost.map(t=>t.k).join('、'):'两个字各占一格。';
        }else if(a.type==='merge')note=`合成 ${a.slots[previewIndex].lv} 星「${u.k}」${a.lost.length?'，会拆将':''}`;
        else if(a.lost.length)note='将拆开 '+a.lost.map(t=>t.k).join('、');
        else if(a.unit)note=`${a.type==='swap'?'交换位置':'在此布阵'}，覆盖 ${a.unit.coverage.length} 格道路。`;
        else if(a.type==='swap')note='交换两张牌的位置。';
      }
    }else{
      title=paused?'暂停整备':s.phase==='fight'?'阵中军情':'排兵布阵';
      const held=cards.some(u=>u?.k===TOOL);
      const idle=cards.findIndex((u,i)=>i<FIELD&&u&&partners[u.k]&&!game.byCell[i]&&compatibleSlots(u.k).some(q=>cards.some(v=>v?.k===q.other)));
      const {deployed,generals,free}=staff();
      const actionable=idle>=0&&compatibleSlots(cards[idle].k).filter(p=>cards.some(v=>v?.k===p.other));
      tag=`${deployed} 兵 ${generals} 将 · ${free} 个空位`;
      if(held){
        explain='<p><strong>获得铲子。</strong>点选「铲」再点未开地块，或直接拖去开地。</p><p class="desktop-extra">在转角能照顾多段路线，横向相邻的两格可以成将。</p>';
        note='交战中也能用铲子。';
      }else if(!game.ready){
        explain='<p><strong>还没有能攻击的兵将。</strong>把刀、枪、弓、骑放到空格，或将两个字按姓名顺序横排。</p>';
        note='点选空地可查看状态。';
      }else if(actionable&&actionable.length){
        const base=cards[idle].k,dir=actionable[0].offset>0?'右':'左';
        const words=actionable.map(p=>p.other);
        explain=`<p>在「${base}」<strong>${dir}边紧邻</strong>放「${words.join('」或「')}」，即可出将。</p><div class="mini-pairs">${actionable.map(c=>linked(c.name,base)+'<small>'+heroes[c.name].tag+'</small>').join('')}</div>`;
        note='将占两格，挪开一字就会拆将。';
      }else if(s.phase==='setup'){
        explain='<p><strong>同字同星，叠放升星。</strong>将字必须同一行、姓左名右。征兵有机会得到铲子。</p>';
        note='点选兵将查看射程。';
      }else{
        explain=`<p>已挖 ${s.dug} 格 · 升星 ${s.merges} 次 · 击退敌将 ${s.defeated} 名</p><p>${free?'点选兵将查看射程。移动任一字会重新计算配将。':'阵位已满，可叠放升级、换位或用铲子开地。'}</p>`;
        note=paused?'时间已停，可继续布阵。':'每 4 秒补给 1 个馒头。';
      }
      tools=undo.length?back:actionable?help:instructions;
    }
    set('intelName',title);set('tag',tag);$('summary').innerHTML=explain;
    $('unpick').hidden=!u;
    $('tools').innerHTML=`<span class="note">${note}</span>${tools}`;
    set('tip',tip);
  }
  function preferences(){
    sfx.on=pref.sound;$('sound').innerHTML=icon(pref.sound?'speaker':'muted');
    $('sound').setAttribute('aria-pressed',String(pref.sound));
    document.querySelectorAll('[data-rate]').forEach(btn=>{
      const same=Number(btn.dataset.rate)===pref.speed;
      btn.classList.toggle('on',same);btn.setAttribute('aria-pressed',String(same));
    });
    store(optionsKey,pref);
  }
  function updateHUD(){
    const s=game.s;
    if(s.life!==hpPrev){
      hpPrev=s.life;$('hearts').innerHTML=Array.from({length:LIFE},(_,n)=>icon('heart',n<s.life?'':'empty')).join('');
      $('hearts').setAttribute('aria-label',`阿斗体力 ${s.life} / ${LIFE}`);
    }
    if(s.food!==foodPrev){
      set('food',s.food);
      if(foodPrev>=0&&s.food>foodPrev)blink($('food').parentElement,'earn');
      foodPrev=s.food;
    }
    set('record',strTime(Math.max(pref.best,s.time)));set('time',strTime(s.time));set('kills',s.kills);
    const boss=game.boss,info=bosses[boss?boss.boss:s.bossId];
    set('leader',(boss?'敌将 · ':'来将 · ')+info.name);set('trait',info.tag);
    const frac=boss?Math.max(0,boss.hp/boss.max):0;
    set('eta',boss?Math.ceil(frac*100)+'%':Math.ceil(game.risk)+' 秒后');
    $('alarm').classList.toggle('live',!!boss);$('alarm').title=info.desc;
    $('alarm').style.setProperty('--hp',frac);
    const cmd=s.phase==='setup'?'开战':paused?'继续':'暂停';
    if(cmd!==cmdPrev){
      cmdPrev=cmd;set('stateTitle',paused?'已暂停':'坚守时间');
      $('primary').className='btn '+(cmd==='暂停'?'dark':'red');
      $('primary').innerHTML=icon(cmd==='暂停'?'pause':'play')+'<span>'+cmd+'</span>';
    }
    $('recruit').classList.toggle('dim',s.food<game.cost||game.benchSpace===-1);
  }
  function notify(ev,p){
    if(scene)scene.event(ev,p,pref.numbers);
    if(ev!=='hit')sfx.play(ev);
    if(ev==='attack'){
      const dir=Math.atan2(p.targets[0].y-p.t.y,p.targets[0].x-p.t.x);
      for(const i of new Set([p.t.left,p.t.right])){
        const node=slots[i];if(node.classList.contains('shoot'))continue;
        node.style.setProperty('--dx',Math.cos(dir)*.043+'em');node.style.setProperty('--dy',Math.sin(dir)*.043+'em');
        node.classList.add('shoot');
      }
    }
    if(ev==='kill'&&p.m.k==='将')notice(`击退${bosses[p.m.boss].name}，馒头 +${p.gain}${p.recover?'，体力 +1':''}`);
    if(ev==='leak')blink($('vignette'),'hurt');
    if(ev==='boss'){
      const b=bosses[p.mob.boss];notice(`${b.name}入阵 · ${b.desc}`,2200);
    }
    if(ev==='lost') {cancelPointer();selected=-1;save();endReport();}
  }
  function remember(){
    if(game.s.phase==='setup'||paused){
      undo.push(clone(game.s));if(undo.length>24)undo.shift();
    }
  }
  function revert(){
    if(!undo.length||overlay||drag)return;
    game=new Game(1,notify,undo.pop());scene.reset(game);foodPrev=-1;
    select(-1);drawGrid();updateHUD();save();notice('已撤销上一步',740);
  }
  function move(a,b){
    const from=game.s.slots[a];if(!from||a===b)return;
    const result=game.probe(a,b);
    if(result.error){notice(result.error);return;}
    remember();
    const executed=game.put(a,b);
    changed=true;select(-1);drawGrid();updateHUD();save();
    if(executed.type==='dig') {
      notice('已开一格，可在这里布阵',1100);return;
    }
    if(executed.type==='merge') {
      notice(`「${from.k}」升至 ${game.s.slots[b].lv} 星${executed.lost.length?' · '+executed.lost.map(t=>t.k).join('、')+'离阵':''}`,1100);
      blink(slots[b],'flash');
    } else if(executed.formed.length) {
      executed.formed.forEach(t=>{blink(slots[t.left],'flash');blink(slots[t.right],'flash');});
      const t=executed.formed[0];
      if(!t.coverage.length)notice(t.k+'已激活，但射程未覆盖道路');
      else $('notice').hidden=true;
    } else {
      blink(slots[b],'bounce');
      if(executed.lost.length)notice('拆开了'+executed.lost.map(t=>t.k).join('、')+'，将字停止攻击');
      else if (partners[from.k]&&b<FIELD) {
        const s=game.s;
        const wrong=[b-1,b+1].find(j=>j>=0&&j<FIELD&&C.row(j)===C.row(b)&&s.slots[j]&&heroes[j<b?from.k+s.slots[j].k:s.slots[j].k+from.k]);
        const vertical=[b-COLS,b+COLS].some(j=>j>=0&&j<FIELD&&s.slots[j]&&partners[from.k].some(n=>n.includes(s.slots[j].k)&&s.slots[j].k!==from.k));
        if(wrong!==undefined)notice('顺序反了，姓在左、名在右才出战');
        else if(vertical)notice('竖排不能出将，请在同一行左右相邻放置');
        else notice('单个将字不能攻击，需横向配对',1200);
      }else if(executed.unit&&!executed.unit.coverage.length)notice('该位置的射程没有覆盖道路');
    }
  }
  function drawCard(){
    const message=game.recruit();
    if(message){notice(message);return;}
    undo=[];changed=true;
    const newest=game.s.slots.findIndex(u=>u?.id===game.s.id);
    select(-1);drawGrid();updateHUD();save();blink(slots[newest],'bounce');
    if(game.s.slots[newest].k===TOOL)notice('抽到铲子，选择一格未开地即可开挖',1700);
    else $('notice').hidden=true;
  }
  function discardNow(){
    if(selected<0)return;
    const pay=game.refund(selected);remember();
    const reason=game.discard(selected);
    if(reason){if(paused||game.s.phase==='setup')undo.pop();notice(reason);return;}
    changed=true;select(-1);drawGrid();updateHUD();save();notice('遣返成功，馒头 +'+pay,1000);
  }
  function discard(){
    const u=game.s.slots[selected];if(!u)return;
    if(u.lv<2&&!game.byCell[selected]?.hero&&u.k!==TOOL){discardNow();return;}
    const t=game.byCell[selected];
    modal('discard','确认遣返',`<p class="copy">${t?.hero?'这会拆开「'+t.k+'」。':''}确定退回「${u.k}」并获得 ${game.refund(selected)} 个馒头吗？</p>
      <div class="dialog-actions">${button('back','保留')}${button('sell','确认遣返','red')}</div>`);
  }
  function primary(){
    if(game.s.phase==='setup'){
      if(!game.start()){notice('请先放置至少一名能覆盖道路的士兵或武将');return;}
      paused=false;undo=[];select(-1);$('notice').hidden=true;
    }else if(game.s.phase==='fight'){
      paused=!paused;if(!paused)undo=[];
      notice(paused?'已暂停，可以继续布阵':'战斗继续',1000);
    }
    lastFrame=performance.now();delta=0;panel();updateHUD();save();
  }
  function changeSpeed(n){pref.speed=n;preferences();sfx.play('ui');}
  function sound(){
    pref.sound=!pref.sound;preferences();
    if(pref.sound){sfx.unlock();sfx.play('ui');}
    notice(pref.sound?'音效已开':'音效已关',650);
  }
  function clickSlot(i){
    const u=game.s.slots[i];
    if(selected===i){select(-1);return;}
    if(selected>=0){move(selected,i);return;}
    if(u){sfx.play('ui');select(i);}
    else if(i>=FIELD)notice('征兵后，新牌会放进兵营',1020);
    else if(game.s.open[i])notice('先点选一张牌，再点这里上阵',1300);
    else notice('尚未开地，征兵时有机会抽到铲子',1400);
  }
  function hit(x,y) {
    const btn=document.elementFromPoint(x,y)?.closest('.slot');
    if(btn)return Number(btn.dataset.index);
    const r=$('board').getBoundingClientRect();
    if(x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom)return C.cell(Math.floor((x-r.left)/r.width*COLS),Math.floor((y-r.top)/r.height*C.ROWS));
    return -1;
  }
  function down(e){
    if(overlay||!started||drag||!e.isPrimary||e.button!==0)return;
    const i=Number(e.currentTarget.dataset.index);
    e.preventDefault();
    drag={id:e.pointerId,i,x:e.clientX,y:e.clientY,moved:false};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointing(e){
    const x=e.clientX,y=e.clientY;
    if(!drag){
      if(e.pointerType==='touch'||overlay)return;
      const i=hit(x,y);
      if(i===hoverIndex)return;
      hoverIndex=i;
      if(selected>=0)preview(i);else setRange();
      return;
    }
    if(drag.id!==e.pointerId)return;
    const u=game.s.slots[drag.i];
    if(!u)return;
    if(!drag.moved) {
      if(Math.hypot(x-drag.x,y-drag.y)<(e.pointerType==='touch'?8:5))return;
      drag.moved=true;select(drag.i);
      $('ghost').innerHTML=face(u,null,drag.i);$('ghost').hidden=false;
    }
    $('ghost').style.left=x+'px';$('ghost').style.top=(y-(e.pointerType==='touch'?scene.p*.78:0))+'px';
    preview(hit(x,y));
  }
  function cancelPointer() {
    if(!drag)return;
    const d=drag;drag=null;
    if(slots[d.i].hasPointerCapture(d.id))slots[d.i].releasePointerCapture(d.id);
    $('ghost').hidden=true;hoverIndex=-1;previewIndex=-1;hotInfo=null;drawMarks();panel();
  }
  function up(e){
    if(!drag||drag.id!==e.pointerId)return;
    const d=drag,i=hit(e.clientX,e.clientY);
    cancelPointer();
    if(d.moved){
      if(i!==d.i&&i!==-1)move(d.i,i);
      else select(-1);
    }else if(i===d.i)clickSlot(i);
  }
  function bindSlots(){
    for(let i=0;i<SIZE;i++){
      const n=document.createElement('button');
      n.type='button';n.className='slot';n.dataset.index=i;
      if(i<FIELD){
        n.style.gridRow=C.row(i)+1;n.style.gridColumn=C.col(i)+1;
      }
      n.addEventListener('pointerdown',down);n.addEventListener('pointerup',up);
      n.addEventListener('pointercancel',cancelPointer);
      n.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)cancelPointer();});
      n.addEventListener('contextmenu',e=>e.preventDefault());
      n.addEventListener('click',e=>{if(!e.detail&&started&&!overlay)clickSlot(i);});
      n.addEventListener('animationend',e=>{
        const cls={combine:'flash',bounce:'bounce',shoot:'shoot'}[e.animationName];if(cls)n.classList.remove(cls);
      });
      $(i<FIELD?'land':'bench').append(n);slots.push(n);
    }
  }
  function modal(type,title,content,wide=false){
    cancelPointer();$('notice').hidden=true;
    if(!overlay)lastFocus=document.activeElement;
    overlay=type;$('modal').hidden=false;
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
    modal('menu','设置与存档',`${stats()}<div class="settings">${toggle('sound','战斗音效')}${toggle('numbers','显示伤害数字')}</div>
      <p class="small">${canSave?'本局进度已保存在当前浏览器，可导出后在其他设备继续。':'自动保存不可用，请导出存档。'}</p>
      <div class="dialog-actions">${button('reset','随机新局')}<button data-focus class="btn green" data-do="back">返回战场</button></div>
      <div class="footlinks"><button data-do="guide">兵书</button><button data-do="export">导出存档</button><button data-do="import">导入存档</button></div>
      <input type="file" accept=".json,application/json" id="file" hidden><p id="feedback" class="feedback" hidden></p>`);
  }
  function endReport(){
    previous='';
    const s=game.s;
    modal('end','长坂战报',`<p class="subtitle">${Math.floor(s.time)>lastBest?'本局刷新了坚守纪录！':'防线失守，阿斗体力耗尽。'}</p>
      ${stats()}<p class="copy">最久坚守 <b>${strTime(pref.best)}</b>本局征兵 ${s.draws} 次，叠牌升星 ${s.merges} 次。</p>
      <p class="small">下一局会重新生成进军路线和初始开放地块。</p>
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
    game=incoming?new Game(1,notify,incoming):newRun();seen.add(routeKey(game.s));
    paused=game.s.phase==='fight';changed=!!incoming;undo=[];cmdPrev='';hpPrev=foodPrev=-1;
    scene.reset(game);select(-1);drawGrid();updateHUD();save();
    notice(incoming?(paused?'已读取战局，点继续后开战':'已恢复布阵'):'新路线和初始阵位已生成',1000);
  }
  function exportFile(){
    const out=JSON.stringify({game:'长坂字阵',state:game.s});
    const url=URL.createObjectURL(new Blob([out],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='长坂字阵-'+Math.floor(game.s.time)+'秒.json';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  async function importFile(file){
    if(!file)return;
    try{
      if(file.size>250000)throw Error();
      const data=JSON.parse(await file.text());if(overlay!=='menu')return;
      if(data.game!=='长坂字阵'||!validate(data.state)||data.state.phase==='ended')throw Error();
      toImport=data.state;previous='menu';
      modal('load','读取存档',`<p class="copy">存档中的坚守时间为 ${strTime(toImport.time)}，击破 ${toImport.kills} 人。确定用这个存档替换当前战局吗？</p>
        <div class="dialog-actions">${button('back','取消')}${button('load','确认读取','green')}</div>`);
    }catch{
      if($('feedback')){$('feedback').textContent='无法读取，请使用本游戏导出的有效存档。';$('feedback').hidden=false;}
    }
  }
  function guideBody(tab){
    if(tab==='rules')return `
      <p class="copy"><b>随机长坂</b>每局重新生成行军路线与初始阵位。敌军从「敌」走到「斗」，普通敌军扣 1 点体力，敌将扣 3 点。连续来敌，没有关卡间歇。击退敌将可回 1 点体力。</p>
      <div class="formation-help">${linked('张飞')}<strong>出战</strong>　${linked('飞张','','off')}不出战　${linked('张飞')}${linked('岳飞')}占四格</div>
      <p class="copy"><b>姓左名右</b>金色字牌要在战场同一行、左右紧邻、顺序正确才出将。只认横排，两个字各占一格。拆开立即停攻。单字、逆序、竖排、隔格和留在兵营的牌都不攻击。</p>
      <p class="copy"><b>先选位置</b>拖到空位或先点一张牌再点目标，异牌交换，同字同星叠放升星。武将的两个字可以分别升星，实际伤害取两字星级带来的攻击倍率平均值。点武将可看以两格中点为圆心的射程，绿色路段会受攻击。</p>
      <p class="copy"><b>开地与取舍</b>征兵随机获得士兵、将字或铲子。只有「铲」能开新格。选中它，再点未开地块。兵营只有 5 格，可以把单字暂放到战场或遣返换回部分馒头。</p>
      <p class="copy"><b>补给与操作</b>每 4 秒和每次击破都能获得馒头。可随时暂停布阵，暂停或开战前能撤销移牌、开地及遣返。再次征兵或继续战斗会清空撤销记录。</p>
      <p class="small">空格 开战或暂停　R 征兵　1 / 2 / 3 / 5 倍速　F 切换倍速<br>H 兵书　M 音效　Z 撤销　Esc 取消选择或暂停</p>`;
    if(tab==='names') {
      const have=k=>game.s.slots.some(u=>u?.k===k);
      return '<p class="small">深色为已持有的字。同一枚字牌一次只能供一位武将使用。</p>'+names.slice().sort((a,b)=>{
        const score=n=>Number(have(n[0]))+Number(have(n[1]))+Number(game.towers.some(t=>t.k===n))*3;
        return score(b)-score(a);
      }).map(k=>{
        const ready=game.towers.some(t=>t.k===k),d=heroes[k];
        return `<div class="line ${ready?'owned':''}"><span class="linked">${[...k].map(g=>`<b class="${have(g)?'mine':''}">${g}</b>`).join('')}</span><div><strong>${ready?'已出战 · ':''}${d.tag}<span>攻 ${d.atk} · 射程 ${d.range}</span></strong>${d.desc}</div></div>`;
      }).join('');
    }
    if(tab==='troops'){
      return basics.map(k=>{
        const d=soldiers[k];return `<div class="line"><span class="sign" style="color:${d.color}">${k}</span><div><strong>${d.title} · ${d.tag}<span>攻 ${d.atk} · 射程 ${d.range}</span></strong>${d.desc}</div></div>`;
      }).join('')+`<div class="line"><span class="sign">铲</span><div><strong>开地</strong>一次消耗一把。连续 8 抽没出铲子时，只要还有地可挖，下一抽必出。</div></div><p class="small">攻击和射程均为一星基础值。士兵占一格，优先攻击最靠近阿斗的敌人。</p>`;
    }
    const desc={卒:'普通步卒，沿道路前进。',疾:'疾兵行进速度更快，擅长突围。',盾:'盾兵减免 25% 伤害，可用枪兵破甲。'};
    return Object.entries(desc).map(([k,v])=>`<div class="line"><span class="sign">${k}</span><div>${v}</div></div>`).join('')+
      bosses.map(b=>`<div class="line"><span class="sign" style="color:#9b3e26">将</span><div><strong>${b.name} · ${b.tag}</strong>${b.desc}</div></div>`).join('');
  }
  function guide(tab='rules'){
    if(overlay!=='guide')previous=overlay;
    const tabs={rules:'玩法',names:'配将表',troops:'兵牌',enemy:'敌军'};
    modal('guide','布阵兵书',`<div class="tabs">${Object.entries(tabs).map(([k,title])=>`<button class="tab ${k===tab?'on':''}" data-tab="${k}">${title}</button>`).join('')}</div>
      <div id="guideBody">${guideBody(tab)}</div>
      <div class="dialog-actions">${button('back','返回','green')}</div>`,true);
  }
  function bind(){
    const links={book:()=>guide(),menu,sound,swapmap:requestReset,recruit:drawCard,primary,unpick:()=>select(-1)};
    for(const [id,fn] of Object.entries(links))$(id).addEventListener('click',()=>{if(started&&!overlay&&!drag)fn();});
    $('speed').addEventListener('click',e=>{
      const b=e.target.closest('[data-rate]');if(b&&!overlay)changeSpeed(Number(b.dataset.rate));
    });
    $('intel').addEventListener('click',e=>{
      const k=e.target.closest('button')?.dataset.mini;
      if(!k||overlay||drag)return;
      if(k==='rules')guide();
      if(k==='guide')guide('names');
      if(k==='discard')discard();
      if(k==='undo')revert();
    });
    $('modal').addEventListener('click',e=>{
      if(e.target===$('modal')){back();return;}
      const b=e.target.closest('button');if(!b)return;sfx.play('ui');
      if(b.dataset.tab){guide(b.dataset.tab);return;}
      switch(b.dataset.do){
        case 'guide':guide();break;
        case 'back':back();break;
        case 'reset':requestReset();break;
        case 'fresh':reset();break;
        case 'export':exportFile();break;
        case 'import':$('file').click();break;
        case 'load':reset(toImport);toImport=null;break;
        case 'sell':closeModal();discardNow();break;
      }
    });
    $('sheet').addEventListener('change',e=>{
      const k=e.target.dataset.pref;
      if(k==='numbers'||k==='sound'){
        pref[k]=e.target.checked;preferences();if(k==='sound'&&pref.sound){sfx.unlock();sfx.play('ui');}
      }else if(e.target.id==='file'){importFile(e.target.files[0]);e.target.value='';}
    });
    document.addEventListener('pointerdown',e=>{
      sfx.unlock();
      if(!overlay&&!drag&&e.target===$('board'))select(-1);
    },{capture:true});
    document.addEventListener('pointermove',pointing);
    document.addEventListener('keydown',e=>{
      if(!started||e.ctrlKey||e.altKey||e.metaKey)return;
      const k=e.key.toLowerCase();
      if(overlay){
        if(k==='tab'){
          e.preventDefault();
          const list=[...$('sheet').querySelectorAll('button,input:not([hidden])')],i=list.indexOf(document.activeElement);
          list[(i+list.length+(e.shiftKey?-1:1))%list.length]?.focus();return;
        }
        if(k==='escape'||(k==='h'&&overlay==='guide')){e.preventDefault();back();}
        return;
      }
      if(e.repeat){if(k===' ')e.preventDefault();return;}
      if(drag){if(k==='escape')cancelPointer();return;}
      sfx.unlock();
      if(['1','2','3','5'].includes(k)){changeSpeed(Number(k));return;}
      const commands={' ':primary,r:drawCard,z:revert,m:sound,h:()=>guide(),f:()=>changeSpeed(({1:2,2:3,3:5,5:1})[pref.speed]),
        escape:()=>{if(selected>=0)select(-1);else if(game.s.phase==='fight')primary();else menu();}};
      if(commands[k]){e.preventDefault();commands[k]();}
    });
    const onHide=()=>{
      if(!started)return;
      cancelPointer();
      if(game.s.phase==='fight'){paused=true;updateHUD();panel();}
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
      delta+=real*pref.speed;
      while(delta>=STEP&&game.active) {game.tick();delta-=STEP;}
      saveAfter+=real;
      if(saveAfter>=1)save();
      updateHUD();
    }
    if(fighting||scene.fx.length||scene.particles.length||scene.damaged.size)scene.draw(real);
  }
  async function init(){
    bindSlots();
    const restore=validate(saved)&&saved.phase!=='ended';
    if(saved?.phase==='ended'&&validate(saved))seen.add(routeKey(saved));
    game=restore?new Game(1,notify,saved):newRun();
    seen.add(routeKey(game.s));
    changed=restore&&!!(game.s.merges||game.s.draws||game.s.phase!=='setup'||game.s.dug);
    paused=game.s.phase==='fight';
    preferences();drawGrid();updateHUD();
    await document.fonts.ready;
    scene=new Scene(game);bind();started=true;save();
    if(paused)notice('已恢复上局，点击继续后敌军才会移动',2700);
    if(!canSave)notice('自动保存不可用，可在设置里导出存档',2900);
    document.body.classList.add('ready');
    lastFrame=performance.now();requestAnimationFrame(loop);
  }
  init();
})(window.Changban);
