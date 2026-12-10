import test from 'node:test';
import assert from 'node:assert/strict';
import {allocation,wealthHistory} from '../src/wealth.ts';
const assets=[{id:'a',name:'Cash',kind:'Savings',active:true,liquid:true}];
const debts=[{id:'d',name:'Loan',active:true,balance:100,apr:0,minimum:0}];
const values=[{id:'v',assetId:'a',date:'2026-01-01',amount:500},{id:'v2',assetId:'a',date:'2026-03-01',amount:600}];
test('allocation uses latest valuation as of date',()=>{assert.deepEqual(allocation(assets,values,'2026-02-01'),{missing:0,groups:[{name:'Savings',amount:500}]});});
test('missing debt history is not zero',()=>{assert.equal(wealthHistory(assets,values,debts,[],'2026-02-01')[0].net,null);});
test('dated zero liability is valid',()=>{const h=wealthHistory(assets,values,debts,[{id:'b',debtId:'d',date:'2026-02-01',amount:0}],'2026-02-01');assert.equal(h[1].net,400);});

test('today uses current debt without backdating it',()=>{const h=wealthHistory(assets,values,debts,[],'2026-02-01');assert.equal(h[0].net,null);assert.equal(h.at(-1).net,400);assert.equal(h.at(-1).liabilities,100);});

test('archiving debt preserves earlier liability and removes it on archive date',()=>{
 const h=wealthHistory(assets,values,[{...debts[0],active:false,balance:0}],[{id:'b',debtId:'d',date:'2026-01-01',amount:100}],'2026-04-01',[{kind:'debt',accountId:'d',date:'2026-02-01',active:false}]);
 assert.equal(h[0].net,400);assert.equal(h[1].net,500);assert.equal(h.at(-1).net,600);
});
test('new account does not affect earlier snapshots',()=>{
 const h=wealthHistory(assets,values,debts,[],'2026-04-01',[{kind:'debt',accountId:'d',date:'2026-03-01',active:true}]);
 assert.equal(h[0].net,500);assert.equal(h[1].net,null);assert.equal(h.at(-1).net,500);
});
test('restoring debt preserves inactive interval',()=>{
 const h=wealthHistory(assets,values,debts,[{id:'b',debtId:'d',date:'2026-01-01',amount:100}],'2026-04-01',[{kind:'debt',accountId:'d',date:'2026-02-01',active:false},{kind:'debt',accountId:'d',date:'2026-03-01',active:true}]);
 assert.equal(h[0].liabilities,100);assert.equal(h[1].liabilities,0);assert.equal(h[2].liabilities,100);
});

test('backdated valuation establishes historical presence before registration',()=>{
 const h=wealthHistory(assets,values,debts,[{id:'b',debtId:'d',date:'2026-01-01',amount:100}],'2026-04-01',[{kind:'asset',accountId:'a',date:'2026-03-01',active:true}]);
 assert.equal(h[0].assets,500);assert.equal(h[0].net,400);
});
test('archived final asset produces known zero rather than missing total',()=>{
 const h=wealthHistory([{...assets[0],active:false}],values,[],[],'2026-04-01',[{kind:'asset',accountId:'a',date:'2026-02-01',active:false}]);
 assert.equal(h[0].assets,500);assert.equal(h[1].assets,0);assert.equal(h.at(-1).net,0);
});
