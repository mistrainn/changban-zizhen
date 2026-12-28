// tests/render.cjs — 离线冒烟：渲染层不改规则状态、不吐非有限数值、save/restore 守恒。运行：node tests/render.cjs
'use strict';
const assert = require('assert/strict');
const {C,ctxs}=require('./canvas.cjs');

let notified = 0;
const g = new C.Game(572291, () => { notified++; });
assert.ok(g && g.s, 'Game 应暴露 g.s');
const totalCalls = () => ctxs.reduce((n, c) => n + c.calls(), 0);
let frames = 0;
for (const field of ['官渡', '八卦阵', '虎牢关']) {
  g.s.field = field;
  g.s.mobs = [];
  const mobs = ['卒', '盾', '疾', '医'].map(t => { const u = g.spawn(false, t, 5); assert.ok(u && typeof u === 'object', `spawn ${t} 应返回单位`); return u; });
  const m = mobs[0];
  const shield = mobs[1];
  g.s.bossId = 0;
  const boss = g.spawn(true);
  assert.ok(boss && typeof boss === 'object', 'spawn(true) 应返回 boss');
  g.windUp(boss, C.bosses[boss.boss]);
  assert.ok(boss.prep > 0, 'boss 蓄力应设置 boss.prep');
  assert.ok(Array.isArray(boss.cells), 'boss 蓄力应设置 boss.cells');
  const before = totalCalls();
  const scene = new C.Scene(g);
  assert.ok(totalCalls() > before, `new C.Scene 应在 ${field} 画板面`);
  scene.event('hit', { m, damage: 2, special: true }, true);
  scene.event('shieldBreak', { m: shield }, true);
  scene.event('kill', { m, gain: 2, recover: false, cut: true, source: '白起' }, true);
  scene.event('tactic', { targets: g.s.mobs, field: g.s.field, name: '战法' }, true);
  const snap = JSON.stringify(g.s);
  for (const r of [false, true, false]) {
    scene.reduced = r;
    for (let i = 0; i < 12; i++) { scene.draw(1 / 60); frames++; }
    assert.equal(JSON.stringify(g.s), snap, `${field} reduced=${r}：绘制改了规则状态`);
    assert.ok(ctxs.every(c => c.depth() === 0), `${field} reduced=${r}：save/restore 不守恒`);
  }
}
assert.equal(frames, 108);
assert.ok(ctxs.length > 0 && ctxs.every(c => c.depth() === 0));
console.log(`ok render smoke · 3 场 × 36 帧 · ctx×${ctxs.length} · 回调 ${notified} 次`);


// 用真实攻击、施法和死亡事件检查每位武将的渲染参数，覆盖连锁、空目标辅助和高倍速。
for (const name of C.names) for (const lv of [1,7]) {
  const game = new C.Game(2907), s = game.s;
  s.slots.fill(null);
  const lane = s.path.findIndex((cell,d) => d>4 && C.near[cell].some(i =>
    game.onLand(i) && C.forward(i).some(j=>game.onLand(j))));
  const left = C.near[s.path[lane]].find(i => game.onLand(i) && C.forward(i).some(j=>game.onLand(j)));
  const right = C.forward(left).find(j=>game.onLand(j));
  for (const [n,i] of [left,right].entries()) {
    s.open[i]=true;
    s.slots[i]=C.token(name[n],++s.id,lv);
  }
  s.phase='fight';
  game.rebuild();
  const unit=game.towers[0], scene=new C.Scene(game), events=[];
  assert.equal(!!unit.awake,lv===7);
  game.emit=(e,p)=>{events.push(e);scene.event(e,p,true);};
  const enemies=['盾','卒','疾','医'].map((k,i)=>game.spawn(false,k,lane+i*.12));
  for (const m of enemies) m.hp=m.max=1e7;
  game.castSkill(unit,game.targets(unit));
  assert.ok(events.includes('skill'),name);
  game.attack(unit,game.targets(unit));
  if(name==='岳云')assert.equal(events.filter(e=>e==='shieldBreak').length,1);
  if(name==='韩信')scene.event('mine',{z:s.zones[0]},true);
  if(name==='白起'){
    enemies[0].hp=1e4;
    game.damageMob(enemies[0],1,unit,true,1,lv===1);
    assert.ok(scene.fx.some(f=>f.type==='remains'&&f.cut));
    assert.ok(scene.stains.some(f=>f.kind==='blood'));
  }
  const snap=JSON.stringify(s);
  for(let frame=0;frame<55;frame++)scene.draw(.03);
  assert.equal(JSON.stringify(s),snap,name);
  assert.equal(scene.fx.length,0);
  assert.ok(ctxs.every(c=>!c.depth()),name);
}
const stress=new C.Scene(g);
stress.tempo=5;
for(let i=0;i<90;i++)stress.event('mine',{z:{x:4,y:3,r:1.55}},true);
assert.equal(stress.stains.length,25);
assert.ok(stress.particles.length<=58);
for(let i=0;i<100;i++)stress.draw(.04);
assert.equal(stress.stains.length,0);
assert.equal(stress.needsClear,false);
stress.reduced=true;
stress.event('mine',{z:{x:4,y:3,r:1.55}},true);
assert.equal(stress.stains.length+stress.fx.length+stress.particles.length,0);
console.log('通过 · 18 位名将普通与觉醒、战痕回收、五倍速粒子上限与精简特效');

// 会心小于一万时也必须用可测量长度的文字计算印章位置。
const feedback=new C.Scene(g,false);
const target=g.s.mobs[0];
for(const damage of [0,1,1888.4,9999,10000,199999]){
  feedback.event('critical',{m:target,damage},true);
  feedback.draw(.1);
  feedback.draw(1);
}
feedback.event('guard',{},true);
feedback.event('mine',{z:{x:4,y:3,r:1.55}},true);
feedback.event('hit',{m:target,damage:8},true);
assert.ok(feedback.stains.length&&feedback.particles.length&&feedback.impact&&feedback.damaged.size);
feedback.reduced=true;
feedback.event('hit',{m:target,damage:8},true);
assert.equal(feedback.stains.length+feedback.particles.length+feedback.damaged.size+feedback.impact+feedback.shake,0);
assert.ok(feedback.fx.some(f=>f.type==='damage'));
assert.ok(feedback.fx.every(f=>['damage','skillTag'].includes(f.type)));
feedback.reduced=false;
assert.equal(feedback.stains.length+feedback.particles.length,0);

// 短线保留笔锋，长直线分段受控。
const pen=feedback.fg;
let segments=0;
const lineTo=pen.lineTo;
pen.lineTo=(...args)=>{segments++;lineTo(...args);};
C.ink.brush(pen,[{x:0,y:0},{x:9,y:0}],5,'#236b58');
assert.ok(segments>=16);
segments=0;
C.ink.brush(pen,[{x:0,y:0},{x:960,y:0}],5,'#236b58');
assert.ok(segments>0&&segments<500);
delete pen.lineTo;
assert.ok(ctxs.every(c=>!c.depth()));
console.log('通过 · 会心数字、战中切换低动效、长短笔触采样');
