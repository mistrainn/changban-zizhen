'use strict';
const assert=require('node:assert/strict');
const C=require('../src/rules.js');
module.exports=test=>{
  test('固定战场保持同一开局和随机流，连续养成只能消费已结算的军功',()=>{
    const {fixedProfile}=require('./matrix.cjs'),{invest}=require('./growth.cjs');
    const profiles=C.fields.map(k=>fixedProfile('single',k));
    const starts=profiles.map(p=>C.fresh(3407961899,p));
    for(const [i,s] of starts.entries()){
      assert.equal(s.field,C.fields[i]);assert.equal(s.run.fieldLevel,1);
      for(const key of ['path','open','ground','slots','drawRng','enemyRng'])assert.deepEqual(s[key],starts[0][key]);
      const p=profiles[i];invest(p,'picks');assert.equal(p.slots,1);
      p.earned+=220;p.merit+=220;invest(p,'picks');assert.equal(p.slots,2);
      assert.equal(p.rulers.han,2);assert.equal(p.merit,0);assert.ok(C.validProfile(p));
      assert.deepEqual(p.plan.picks,['李','白']);assert.deepEqual(s.run.picks,['李']);
    }
  });
  test('中位数逐局叠加呼吸，发现重复、缺少配对、时限截尾时拒绝输出',()=>{
    const {summary,compact}=require('./summary.cjs');
    const sample=(seed,frames,n)=>compact({seed,frames,merit:10,plan:'camp',profile:'mid',field:'官渡',
      pathLength:39,turns:15,waves:Array.from({length:n},(_,i)=>({wave:i+1})),rest:n*4+2*Math.floor(n/3)});
    const rows=[sample(1,6000,3),sample(2,6300,2),sample(3,6660,1)];
    const r=summary(rows)[0];
    assert.equal(r.seconds,105);assert.equal(r.elapsed,114);assert.equal(r.waves,2);
    assert.equal(summary(rows.slice(0,2))[0].seconds,102.5);
    assert.throws(()=>summary([...rows,rows[0]]),/重复/);
    assert.throws(()=>summary([...rows,{...rows[0],field:'八卦阵'}]),/缺少/);
    assert.throws(()=>summary([{...rows[0],capped:true}]),/上限/);
  });
};
