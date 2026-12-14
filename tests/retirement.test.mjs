import test from 'node:test';
import assert from 'node:assert/strict';
import {projectRetirement} from '../src/retirement.ts';

const plan={id:'baseline',name:'Baseline',start:'2026-12',end:'2027-03',savings:125,items:[
 {id:'work',name:'Part-time income',kind:'income',frequency:'monthly',start:'2026-01',end:'2026-12',amount:100},
 {id:'costs',name:'Living costs',kind:'expense',frequency:'monthly',start:'2026-12',end:'',amount:70},
 {id:'repair',name:'Repair',kind:'expense',frequency:'once',start:'2027-02',end:'',amount:75},
 {id:'benefit',name:'Benefit',kind:'income',frequency:'monthly',start:'2027-03',end:'',amount:90}
]};

test('dated retirement income, monthly spending and one-time costs project across years',()=>{
 const result=projectRetirement(plan);
 assert.equal(result.firstShortfall,'2027-02');
 assert.equal(result.endingSavings,20);
 assert.equal(result.lowestSavings,0);
 assert.equal(result.unfunded,60);
 assert.deepEqual(result.years,[
  {year:'2026',income:100,expenses:70,withdrawals:0,unfunded:0,balance:155},
  {year:'2027',income:90,expenses:285,withdrawals:155,unfunded:60,balance:20}
 ]);
});
test('retirement plans validate date order and bound projection length',()=>{
 assert.throws(()=>projectRetirement({...plan,end:'2026-01'}),/planning period/);
 assert.throws(()=>projectRetirement({...plan,end:'2200-01'}),/planning period/);
});
