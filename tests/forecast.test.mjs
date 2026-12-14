import test from 'node:test';
import assert from 'node:assert/strict';
import {cashFlowForecast,forecastMonths} from '../src/forecast.ts';

test('forecasts cross the year boundary and additional costs affect only the selected months',()=>{
 const periods=forecastMonths('2026-12');
 assert.equal(periods.length,12);
 assert.equal(periods[1],'2027-01');
 assert.equal(periods[11],'2027-11');
 const plans=periods.map(period=>({period,plannedIncome:1000.25,plannedExpenses:800.10}));
 const [baseline]=cashFlowForecast(periods,plans);
 assert.equal(baseline.net,200.15);
 const rows=cashFlowForecast(periods,plans,{debts:[{active:true,balance:1000,minimum:30},{active:false,balance:100,minimum:10}],events:[
  {period:'2027-01',kind:'extra',amount:25},{period:'2027-01',kind:'borrow',amount:10}
 ],oneTime:{'2027-01':300}});
 assert.equal(rows[0].net,170.15);
 assert.equal(rows[1].net,-154.85);
 assert.equal(rows[1].cumulative,15.30);
 assert.equal(rows[2].net,170.15);
});
