// 独立浏览器上下文，不使用玩家的 Chrome 档案。用可控时钟推进真实动画帧和战斗。
'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright-core');
const C=require('../src/rules.js'),A=require('../src/archive.js'),T=require('../src/tutorial.js');
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
const slot=i=>'[data-index="'+i+'"]';
const tap=(page,sel)=>page.locator(sel).tap();
const text=(page,sel)=>page.locator(sel).textContent();
const box=(page,sel)=>page.locator(sel).boundingBox();
const archive=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),A.archiveKey);
const tests=[],errors=[];
const test=(name,run)=>tests.push({name,run});

function setup(wave=1,merit=0,seed=T.seed){
  const profile=C.newProfile();profile.earned=profile.merit=merit;
  const state=C.fresh(seed,profile);
  for(let i=2;i<=wave;i++)C.prepareWave(state,i);
  state.time=(wave-1)*27;
  const game=new C.Game(seed,()=>{},state,profile);
  return {game,state,profile};
}

async function open(browser,fixture=setup(),width=390,height=844,preferences={}){
  const {profile,state,lesson}=fixture;
  assert.ok(C.validate(state)&&C.validProfile(profile),'无效测试档案');
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,locale:'zh-CN'});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.clock.install({time:new Date('2026-01-01T12:00:00Z')});
  await page.clock.pauseAt(new Date('2026-01-01T12:00:05Z'));
  await page.addInitScript(({key,data,options,version})=>{
    if(localStorage.getItem(key)===null){
      localStorage.setItem(key,data);
      localStorage.setItem('changban.options.'+version,JSON.stringify(options));
    }
    const write=Storage.prototype.setItem;
    window.writes=0;
    Storage.prototype.setItem=function(...args){
      window.writes++;
      return write.apply(this,args);
    };
  },{key:A.archiveKey,data:A.encode(profile,state,lesson),version:C.VERSION,options:{sound:false,quietFX:true,...preferences}});
  await page.goto(url);await page.waitForSelector('body.ready');
  return page;
}

test('两拍切换棋盘与兵营不动，常规军情、冷却和兵种可见',async b=>{
  for(const [w,h] of [[320,568],[390,844],[667,375],[844,390]]){
    const fixture=setup(2),p=await open(b,fixture,w,h);
    const layout=()=>Promise.all(['#board','#lineup','#bench','#speed'].map(sel=>box(p,sel)));
    const before=await layout();
    assert.equal(await p.locator('#troops b').count(),2);
    await tap(p,'#alarm');
    assert.equal(await text(p,'#dlgTitle'),'本波军情');
    assert.ok((await text(p,'#sheet')).includes(fixture.game.wave.hint));
    assert.ok(!(await text(p,'#sheet')).includes('陆逊'));
    await tap(p,'#sheet .close');
    await tap(p,'#primary');
    assert.deepEqual(await layout(),before);
    assert.equal(await p.locator('#primary.charging i').count(),1);
    assert.equal(await text(p,'#command'),'落石');
    const fill=()=>p.locator('#primary i').evaluate(el=>getComputedStyle(el).transform);
    const first=await fill();await p.clock.runFor(300);
    assert.notEqual(await fill(),first);
    assert.ok((await box(p,'#speed')).y<h);
    await p.context().close();
  }
});

test('火压断封各自倒数，过期清除；逼城急令和战法施放同步',async b=>{
  const f=setup(9),{game:g,state:s}=f;
  for(const [i,k,skill] of [[15,'李','howl'],[16,'白','riot'],[44,'弓','blaze'],[52,'枪','sima']]){
    s.slots[i]=C.token(k,++s.id,5);s.open[i]=true;s.hexes[i]={skill,left:1.35};
  }
  s.phase='fight';s.tactic=0;
  g.spawn(false,'卒',s.path.length-1.45).speed=.18;
  const p=await open(b,f,320,568);
  assert.equal(await p.locator('[data-hex]').count(),4);
  assert.equal(await p.locator('#bench [data-hex]').count(),0);
  assert.equal(await text(p,'[data-hex=howl] small'),'5→4');
  assert.equal(await p.locator('#capital.peril').count(),1);
  assert.equal(await p.locator('#primary.cast.urgent').count(),1);
  assert.equal(await text(p,'#squadHint'),'敌军逼城');
  for(const [skill,title] of Object.entries({blaze:'火',howl:'压',riot:'断',sima:'封'})){
    const sel='[data-hex='+skill+'] .hex ';
    assert.equal(await text(p,sel+'b'),title);assert.equal(await text(p,sel+'i'),'2');
    const label=await box(p,sel+'b'),timer=await box(p,sel+'i');
    assert.ok(label.x<timer.x&&timer.x+timer.width>label.x+label.width);
  }
  const gradients=()=>p.locator('.hex i').evaluateAll(els=>els.map(el=>getComputedStyle(el).backgroundImage));
  const before=await gradients();assert.equal(new Set(before).size,4);
  await p.clock.runFor(500);
  assert.notDeepEqual(await gradients(),before);assert.equal(await text(p,'[data-hex=blaze] i'),'1');
  await tap(p,'#primary');
  assert.equal(await p.locator('.urgent,#capital.peril').count(),0);
  await p.clock.runFor(1000);
  assert.equal(await p.locator('.hex,[data-hex]').count(),0);
});

test('第六波后军府预估、红点和主动重开入账，刷新不重发',async b=>{
  const f=setup(7);f.state.run.log.heroes.李白=0;
  const amount=C.estimate(f.profile,f.state).total;
  const p=await open(b,f);
  assert.equal(await text(p,'#record'),'6 波');
  assert.equal(await p.locator('#office.new-find').count(),1);
  await tap(p,'#office');
  assert.ok((await text(p,'.hall-foot')).includes('本局预计 +'+amount));
  await tap(p,'.wallet');assert.match(await text(p,'.inset-dialog'),/现在收兵/);
  await tap(p,'[data-h=dismiss]');await tap(p,'.exit-hall');
  await tap(p,'#menu');await tap(p,'[data-do=reset]');
  assert.ok((await text(p,'#sheet')).includes(amount+' 军功'));
  await tap(p,'[data-do=fresh]');
  const a=await archive(p);
  assert.equal(a.profile.merit,amount);
  assert.equal(a.profile.book.heroes.李白.games,1);
  assert.equal(a.state.wave,1);assert.equal(a.profile.records.waves.normal,6);
  await p.reload();await p.waitForSelector('body.ready');
  assert.deepEqual((await archive(p)).profile,a.profile);
});

test('军府按标签和条目标记，已读跨刷新保存，迎敌不报解锁',async b=>{
  const f=setup(1,180);
  f.profile.seen=[...C.glyphs];
  const p=await open(b,f,320,568);
  assert.equal(await p.locator('#office.has-unlock').count(),1);
  await tap(p,'#office');
  assert.equal(await p.locator('.hall-tabs .has-unlock').count(),3);
  await tap(p,'.hall-tabs [data-id=fields]');
  assert.equal(await p.locator('.purchase.has-unlock').count(),C.fields.length);
  assert.deepEqual((await archive(p)).profile.viewedUnlocks,['fields/55']);
  await p.reload();await p.waitForSelector('body.ready');
  await tap(p,'#office');
  assert.equal(await p.locator('.hall-tabs .has-unlock').count(),2);
  await tap(p,'.hall-tabs [data-id=rulers]');
  assert.equal(await p.locator('.purchase.has-unlock').count(),C.lords.length-1);
  assert.equal(await p.locator('.purchase.has-unlock[data-id=han]').count(),0);
  await tap(p,'.hall-tabs [data-id=book]');
  assert.equal(await p.locator('.pages .trace').count(),C.names.length);
  assert.doesNotMatch(await text(p,'.pages'),/undefined|赵云|李白/);
  await tap(p,'.exit-hall');
  assert.equal(await p.locator('#office.has-unlock').count(),1);
  await tap(p,'#primary');await tap(p,'#office');
  assert.equal(await p.locator('.has-unlock').count(),0);
  await tap(p,'.hall-tabs [data-id=picks]');
  assert.ok(!(await archive(p)).profile.viewedUnlocks.includes('picks/160'));
});

test('兵营仅标场上可合，选中只圈匹配牌，受干扰目标恢复后再提示',async b=>{
  const f=setup(2),s=f.state;
  s.slots[92]=C.token('白',++s.id);
  s.slots[15]=C.token('枪',++s.id,2);
  s.phase='fight';s.hexes[44]={skill:'blaze',left:.5};
  const p=await open(b,f,320,568);
  const indices=sel=>p.locator(sel).evaluateAll(els=>els.map(e=>+e.dataset.index));
  assert.deepEqual(await indices('.field-pair'),[93]);
  assert.deepEqual(await indices('.mergeable'),[]);
  assert.ok(await p.locator('#land .rank').evaluateAll(els=>els.every(el=>parseFloat(getComputedStyle(el).fontSize)>=11)));
  await p.clock.runFor(700);
  assert.deepEqual(await indices('.field-pair'),[91,93]);
  await tap(p,slot(91));
  assert.deepEqual(await indices('.field-pair'),[]);
  assert.deepEqual(await indices('.mergeable'),[44]);
  await tap(p,slot(91));await tap(p,slot(92));
  assert.deepEqual(await indices('.mergeable'),[94]);
  await tap(p,slot(92));await tap(p,slot(93));
  assert.deepEqual(await indices('.mergeable'),[52]);
});

test('首战按 3× 推进，落石就绪不逐帧写入，错过施放也能破波并结束引导',async b=>{
  const f=setup();f.lesson='board';
  for(let step; (step=T.task(f.state))?.index<7;){
    if(step.card)assert.equal(f.game.put(step.from,step.to).error,undefined);
    else assert.equal(f.game.recruit(),'');
  }
  const p=await open(b,f);
  await tap(p,'#primary');await tap(p,'[data-rate="3"]');
  await p.clock.runFor(5500);
  assert.equal(await text(p,'#coachTitle'),'释放战法');
  const writes=await p.evaluate(()=>window.writes);
  await p.clock.runFor(1100);
  assert.ok(await p.evaluate(()=>window.writes)-writes<=2);
  assert.ok((await archive(p)).state.time>17.5);
  await p.clock.runFor(9000);
  const a=await archive(p);
  assert.equal(a.lesson,'first');assert.equal(a.state.wave,2);
  assert.ok(await p.locator('#coach').isHidden());
});

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});
  try{
    for(const {name,run} of tests){
      errors.length=0;
      try{
        await run(browser);assert.deepEqual(errors,[]);
        console.log('通过 · '+name);
      }finally{
        for(const context of browser.contexts())await context.close();
      }
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
