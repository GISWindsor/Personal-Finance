import test from 'node:test';
import assert from 'node:assert/strict';
import {simulate} from '../src/payoff.ts';
const debt=(balance,apr=0,minimum=0)=>({id:'a',name:'Example',balance,apr,minimum,active:true});
test('zero interest payoff and year rollover',()=>{const r=simulate([debt(250)],100,'avalanche',[],'2026-12');assert.equal(r.complete,true);assert.equal(r.totalPaid,250);assert.equal(r.totalInterest,0);assert.deepEqual(r.months.map(m=>m.period),['2026-12','2027-01','2027-02']);});
test('interest and principal reconcile',()=>{const r=simulate([debt(1000,12,50)],100,'avalanche',[],'2027-01');assert.equal(r.complete,true);assert.equal(Math.round((r.initial+r.totalInterest-r.totalPaid)*100),0);});
test('minimum shortfall stops projection',()=>{const r=simulate([debt(1000,12,100)],50,'avalanche',[],'2027-01');assert.equal(r.complete,false);assert.equal(r.months.length,0);assert.match(r.warning,/minimum/i);});
test('future borrowing reconciles',()=>{const r=simulate([debt(0)],100,'avalanche',[],'2027-01',[],[{id:'e',name:'Example',period:'2027-03',kind:'borrow',amount:250,debtId:'a'}]);assert.equal(r.complete,true);assert.equal(r.totalBorrowed,250);assert.equal(r.totalPaid,250);});
