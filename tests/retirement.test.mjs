import test from 'node:test';
import assert from 'node:assert/strict';
import {projectRetirement} from '../src/retirement.ts';

test('retirement compares the pension gap with cash flow after pension starts',()=>{
 const input={stopAge:50,pensionAge:55,pension:3000,otherIncome:1500.25,expenses:2500.50};
 assert.deepEqual(projectRetirement(input),{bridgeMonths:60,monthlyBefore:-1000.25,bridgeNeeded:60015,monthlyAfter:1999.75});
 assert.deepEqual(projectRetirement({...input,stopAge:55}),{bridgeMonths:0,monthlyBefore:null,bridgeNeeded:0,monthlyAfter:1999.75});
 assert.equal(projectRetirement({...input,otherIncome:2600}).bridgeNeeded,0);
});
