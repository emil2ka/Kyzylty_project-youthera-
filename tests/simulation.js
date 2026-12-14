const assert=require('node:assert/strict');
const {validAmount,calcLeft,simulation,MAX_AMOUNT}=require('../js/calc.js');
const data=require('../data/data.js');
const careers=require('../data/careers.js');
const run=(edits={},year=0)=>simulation(data,careers[0],year,edits);
for(const text of ['','   ','-1','1.0','1,500','100 00','-1 ₸','99.5','100000001','1e5','Infinity',null]) assert.equal(validAmount(text),null);
for(const [text,n] of [['0',0],['250 000 ₸',250000],['120 000',120000],['100000000',MAX_AMOUNT]])assert.equal(validAmount(text),n);
const s=run();
assert.deepEqual([s.leftA,s.leftB,s.diff,s.salaryTarget,s.rentTarget],[122000,70000,52000,372000,188000]);
const shared={mode:'shared'};
const both=run({kokshetau:shared,astana:shared});
assert.deepEqual([both.leftA,both.leftB,both.diff],[182000,190000,8000]);
assert.equal(run({astana:shared}).diff,68000);
assert.equal(run({astana:{mode:'family'}}).leftB,310000);
assert.equal(run({astana:{...shared,rent:99001}}).a.rent,49501);
const custom={astana:{salaries:{teacher:{0:372000,2:0}}}};
assert.equal(run(custom).more,'equal');
assert.equal(run(custom,2).leftB,-250000);
assert.equal(run(custom,1).a.salary,340000);
assert.equal(simulation(data,careers[1],0,custom).a.salary,300000);
assert.equal(run({kokshetau:{rent:0,transport:0}}).leftA,250000);
const deficits=run({kokshetau:{rent:MAX_AMOUNT},astana:{rent:MAX_AMOUNT}});
assert.ok(deficits.leftA<0&&deficits.leftB<0);
assert.equal(deficits.more,'b');
assert.equal(careers.length,8);
assert.equal(new Set(careers.map(c=>c.id)).size,8);
for(const c of careers){
  assert.ok(c.options[c.answer]);
  assert.equal(c.events.length,6);
  for(const year of [0,1,2,3,4,5]){
    const r=simulation(data,c,year);
    assert.equal(calcLeft(r.salaryTarget,r.a.rent,r.a.transport),r.leftA);
    if(r.rentTarget>=0)assert.equal(calcLeft(r.a.salary,r.rentTarget,r.a.transport),r.leftA);
    assert.equal(Math.abs(r.leftA-r.leftB),r.diff);
  }
}
console.log('OK · Проверены 48 сочетаний профессии и года, бюджет, пороги и ручной ввод');
