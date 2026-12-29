// 在没有 window、document、require 的上下文中执行实际小游戏包，再逐项测试游戏状态。
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {makeCanvas,ctxs}=require('./canvas.cjs');
const build=require('../scripts/build-mini.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zizhen-'));
const config={rewarded:'adunit-reward',interstitial:'adunit-break'};
function mock(store=new Map()){
  const events={},canvases=[],drawn=[],calls=[],native={};
  const video={
    onClose(fn){this.close=fn;},offClose(fn){assert.equal(this.close,fn);this.close=null;},
    onError(fn){this.error=fn;},offError(fn){assert.equal(this.error,fn);this.error=null;},
    async show(){calls.push('video');},async load(){}
  };
  const wx={
    getWindowInfo:()=>({windowWidth:390,windowHeight:790,pixelRatio:3,safeArea:{left:0,right:390,top:44,bottom:762}}),
    getMenuButtonBoundingClientRect:()=>({bottom:80}),
    createCanvas(){
      const cv=makeCanvas(),c=cv.getContext('2d');
      c.roundRect=c.ellipse=undefined;
      if(!canvases.length)c.fillText=(v,x,y)=>drawn.push({v,x,y});
      cv.addEventListener=(type,fn)=>{native[type]=fn;};
      canvases.push(cv);return cv;
    },
    getStorageSync:k=>store.get(k)||'',setStorageSync:(k,v)=>store.set(k,v),
    loadFont(file){assert.equal(file,'assets/brush.ttf');return 'Ink';},
    showShareMenu(){calls.push('share');},
    createInnerAudioContext(){calls.push('audio');return {stop(){},play(){assert.ok(fs.existsSync(path.join(dir,this.src)));}};},
    createRewardedVideoAd({adUnitId}){assert.equal(adUnitId,config.rewarded);return video;},
    createInterstitialAd(){return {onError(){},show(){calls.push('break');}};}
  };
  for(const id of ['TouchStart','TouchMove','TouchEnd','TouchCancel','Hide','Show','WindowResize'])
    wx['on'+id]=fn=>events[id]=fn;
  function touch(kind,x,y,id=1,changed=true){
    const point={identifier:id,clientX:x,clientY:y+84,pageX:x,pageY:y+84,x,y:y+84};
    const list=value=>({0:value,length:value?1:0});
    events['Touch'+kind]({
      changedTouches:changed?list(point):list(null),
      touches:kind==='End'?list(null):list(point)
    });
  }
  const sandbox=vm.createContext({wx,requestAnimationFrame:fn=>events.frame=fn});
  return {store,events,drawn,calls,canvases,native,video,sandbox,touch};
}
function bundle(){
  const code=build(dir,{});
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'project.config.json'))).appid,'wxc68ee261835f4ed7');
  assert.doesNotMatch(code,/adunit-/);
  assert.doesNotMatch(code,/document|window\.|<svg|createElement|innerHTML|require\(|AudioContext\|\|/);
  assert.throws(()=>build(dir,{WX_RELEASE:'1'}),/正式构建需要/);
  const release=build(dir,{WX_RELEASE:'1',WX_APPID:'wx1234567890abcdef',WX_REWARDED_ID:'adunit-release',WX_INTERSTITIAL_ID:'adunit-break'});
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'project.config.json'))).appid,'wx1234567890abcdef');
  assert.match(release,/adunit-release/);
  const {sandbox,drawn,events,touch,store,canvases,calls}=mock();
  vm.runInContext(code,sandbox);
  assert.ok(calls.includes('share'));assert.equal(canvases[0].width,1170);
  assert.equal(canvases[0].height,2370);
  const save=()=>JSON.parse(store.get('shanhe.save.1'));
  const button=drawn.find(t=>t.v==='开始首战');
  assert.ok(button);touch('Start',button.x,button.y);touch('End',button.x,button.y);
  events.frame(16);
  // 模拟器某些版本的 TouchEnd 同时不给 changedTouches 和 touches。
  // 适配层应使用最后坐标补发 up，点击仍需生效。
  const env2=mock();vm.runInContext(code,env2.sandbox);
  const button2=env2.drawn.find(t=>t.v==='开始首战');
  assert.ok(button2);env2.touch('Start',button2.x,button2.y);
  env2.events.TouchEnd({changedTouches:{length:0},touches:{length:0}});
  env2.events.frame(16);
  assert.equal(JSON.parse(env2.store.get('shanhe.save.1')).lesson,'board');
  const env3=mock();vm.runInContext(code,env3.sandbox);
  const button3=env3.drawn.find(t=>t.v==='开始首战');
  assert.ok(button3);const point={pointerId:1,button:0,clientX:button3.x,clientY:button3.y+84};
  env3.native.pointerdown(point);env3.native.pointerup(point);env3.events.frame(16);
  assert.equal(JSON.parse(env3.store.get('shanhe.save.1')).lesson,'board');
  const drag=()=>{touch('Start',220,541);touch('Move',213,352,1,false);};
  drag();touch('Cancel',213,352);assert.equal(save().state.slots[65],null);
  drag();touch('End',213,352,2);assert.equal(save().state.slots[65],null);
  touch('End',213,352);events.frame(32);
  assert.equal(save().state.slots[65].k,'枪');
  assert.ok(drawn.some(t=>t.v.includes('叠牌升星')));
  assert.ok(!drawn.some(t=>t.v.includes('视频')));
  events.Hide();events.Show();events.WindowResize();events.frame(50);
  assert.equal(save().lesson,'board');
  const audio=fs.readdirSync(dir+'/assets/audio');
  assert.equal(audio.length,26);
  assert.ok(audio.reduce((n,f)=>n+fs.statSync(dir+'/assets/audio/'+f).size,0)<150*1024);
  assert.equal(fs.readFileSync(dir+'/assets/brush.ttf').readUInt32BE(0),65536);
  console.log('通过 · 微信包无 DOM 启动、安全区、拖拽取消、多指与生命周期');
}
function boot(store){
  const env=mock(store);
  for(const [,file] of fs.readFileSync('canvas.html','utf8').matchAll(/<script src="(src\/[^"]+)"/g)){
    if(file.endsWith('web.js')||file.endsWith('sound.js'))continue;
    vm.runInContext(fs.readFileSync(file,'utf8'),env.sandbox,{filename:file});
  }
  const C=env.sandbox.Changban;
  const a=new C.CanvasGame(config);
  return {...env,C,a};
}
function click(a,id){
  a.paint();
  const b=a.ui.hits.find(t=>t.id===id);assert.ok(b,id+' missing in '+a.page?.id);
  for(const k of ['down','up'])a.input(k,b.x+b.w/2,b.y+b.h/2);
}
function game(){
  const {a,C,events,store,calls}=boot();
  click(a,'learn');
  for(let n=0;n<8;n++){
    const t=a.task;assert.equal(t.index,n);
    if(t.button)click(a,t.button);
    else for(const i of [t.from,t.to]){
      const [x,y,w]=a.board.rect(i);
      for(const kind of ['down','up'])a.input(kind,x+w/2,y+w/2);
    }
  }
  assert.equal(a.game.longest,2);assert.equal(a.game.s.phase,'fight');
  click(a,'speed');
  for(let i=0;i<1200&&!a.paused;i++)a.tick(.05);
  assert.equal(a.task.button,'tactic');click(a,'tactic');click(a,'primary');
  assert.equal(a.lesson,'first');
  a.tick(.05);events.Hide();events.Show();
  const time=a.game.s.time;a.tick(.1);assert.equal(a.game.s.time,time);
  const loaded=boot(store).a;assert.equal(loaded.game.s.time,time);assert.ok(loaded.paused);
  for(const id of ['home','book','heroes','bonds','awake','bosses','rulers','fields','picks','trials','guide','stats','menu','enemy','tactic','ruler','detail']){
    a.open(id,15);a.paint();
    assert.ok(!a.ui.hits.some(t=>t.id==='primary'));
    if(id==='rulers'){
      const page=a.page;assert.ok(page.max>0);
      a.input('down',210,500);a.input('move',210,200);a.input('up',210,160);
      assert.ok(page.y>0);assert.equal(a.page,page);a.frame(500);a.frame(550);
    }
    a.back();
  }
  a.practiceStart(true);a.paint();
  for(let i=0;i<6;i++)click(a,'next');
  assert.equal(a.game.s.time,time);assert.ok(!a.practice);
  assert.ok(calls.filter(c=>c==='audio').length<=6);
  assert.ok(C.validProfile(a.profile)&&C.validate(a.game.s));
  console.log('通过 · 首战成将、战法暂停、续档、军府演练隔离、长页滚动与音频池');
}
async function watch(env,key,outcome=true,trial){
  const {a,video}=env;
  const pending=a.reward(key,trial);
  await Promise.resolve();assert.ok(a.busy);
  const close=video.close;
  if(outcome==='error')video.error();
  else close({isEnded:outcome});
  close({isEnded:true});await pending;assert.equal(a.busy,false);
  assert.ok(!video.close&&!video.error);
}
async function rewards(){
  const env=boot(),{a,C,calls,store}=env;
  click(a,'skip');
  await watch(env,'trial',true,'shu');
  assert.equal(a.profile.rulers.shu,0);assert.equal(a.game.s.run.ruler,'shu');
  assert.deepEqual(JSON.parse(store.get(C.archiveKey)).profile.plan.ruler,'han');
  const s=a.game.s;
  await watch(env,'draw',false);await watch(env,'draw','error');
  assert.equal(s.draws,0);
  const food=s.food;
  await watch(env,'draw');await a.reward('draw');assert.equal(s.draws,1);assert.equal(s.food,food);
  assert.ok(!boot(store).a.canSupply);
  assert.ok(a.game.start());s.court.used=true;s.time=90;s.life=0;s.phase='ended';
  a.end();assert.equal(a.page.id,'revive');assert.equal(a.profile.history.length,0);
  assert.equal(boot(store).a.page.id,'revive');
  await watch(env,'revive');assert.ok(a.paused&&a.game.active&&s.life===2&&s.court.used===false&&s.court.revive===true);
  s.life=1;s.spawnIn=999;const extra=a.game.spawn(false,'卒');extra.d=s.path.length-1.001;a.game.tick();
  assert.equal(s.court.used,true);assert.equal(s.court.revive,false);assert.ok(C.validate(s));
  s.tactic=12;assert.ok(a.canTacticSupply);await watch(env,'tactic');assert.equal(s.tactic,0);assert.equal(a.game.s.run.tacticSupplied,true);assert.ok(!a.canTacticSupply);
  s.life=0;s.phase='ended';a.end();a.paint();assert.equal(a.page.id,'report');
  const total=a.profile.merit;assert.equal(total,9);
  await watch(env,'double');await a.reward('double');assert.equal(a.profile.merit,total*2);
  assert.equal(boot(store).a.profile.merit,total*2);
  assert.ok(C.validProfile(a.profile));assert.equal(a.profile.history.length,1);
  a.fresh();assert.equal(a.game.s.run.ruler,'han');
  await watch(env,'tool');assert.equal(a.game.s.slots[C.STASH].k,C.TOOL);
  assert.ok(C.validate(a.game.s));
  a.game.start();a.game.s.time=72;a.settle(true);assert.ok(C.validate(a.game.s));
  a.ads.lastBreak=0;await a.ads.intermission();await a.ads.intermission();
  assert.equal(calls.filter(c=>c==='break').length,1);
  C.equip(a.profile,'pure',true);a.fresh();
  const count=calls.length;
  for(const k of ['draw','tool','trial','revive','tactic','double'])await a.reward(k,'wei');
  assert.equal(calls.length,count);assert.ok(!a.commercial);
  assert.equal(a.game.s.run.pure,true);
  console.log('通过 · 完播、关闭、失败、重复回调、续命后结算、试用、补给、插屏间隔与纯净无广告');
}
(async()=>{
  try{
    bundle();game();await rewards();
    assert.ok(ctxs.every(c=>!c.depth()));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack.slice(-1400));process.exitCode=1;});
