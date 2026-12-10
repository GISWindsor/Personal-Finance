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
