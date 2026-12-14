import test from 'node:test';
import assert from 'node:assert/strict';
import {incomePaymentDates,categoryApplies,hasRecordedActual,recordedAmount,recordedNet,recordedSum} from '../src/google.ts';
const schedule={id:'test',categoryId:'test',amount:100,frequency:'month-end',start:'2026-12-01',end:'',adjustment:'none'};
test('month end handles short months and leap years',()=>{assert.deepEqual(incomePaymentDates(schedule,'2027-02'),['2027-02-28']);assert.deepEqual(incomePaymentDates(schedule,'2028-02'),['2028-02-29']);});
test('month end respects preceding business day',()=>{assert.deepEqual(incomePaymentDates({...schedule,adjustment:'preceding'},'2027-02'),['2027-02-26']);assert.deepEqual(incomePaymentDates({...schedule,adjustment:'preceding'},'2027-12'),['2027-12-30']);});
test('month end respects schedule boundaries',()=>{assert.deepEqual(incomePaymentDates({...schedule,end:'2027-01-30'},'2027-01'),[]);assert.deepEqual(incomePaymentDates(schedule,'2026-11'),[]);});

const category={id:'test',name:'Test',kind:'income',active:true,start:'',end:'',defaultCents:0};
test('March-only income sources do not invalidate June or July coverage',()=>{for(const frequency of ['monthly','biweekly']){const own={...schedule,frequency,start:'2027-03-01',end:'2027-03-15'};assert.equal(categoryApplies(category,'2027-03',[own]),true);for(const month of ['2027-06','2027-07','2027-08'])assert.equal(categoryApplies(category,month,[own]),false)}});
test('inactive sources and zero-dollar scheduled payments are distinguished',()=>{assert.equal(categoryApplies({...category,active:false},'2027-03',[schedule]),false);assert.equal(categoryApplies(category,'2027-03',[{...schedule,amount:0}]),true);assert.equal(categoryApplies(category,'2027-03',[]),true)});

test('missing actuals differ from explicitly recorded zero',()=>{const missing=[{kind:'income',recorded:false,actual:0},{kind:'expense',recorded:false,actual:0}];for(const kind of ['income','expense','cashflow']){assert.equal(hasRecordedActual(missing,kind),false);assert.equal(hasRecordedActual(missing.map(r=>({...r,recorded:true})),kind),true);assert.equal(hasRecordedActual([],kind),false)}assert.equal(hasRecordedActual([{...missing[0],recorded:true},missing[1]],'cashflow'),false)});

test('annual and income reporting preserve missing versus saved zero independently',()=>{assert.equal(recordedAmount(0,0),null);assert.equal(recordedAmount(0,1),0);assert.equal(recordedNet(0,null),null);assert.equal(recordedNet(null,0),null);assert.equal(recordedNet(0,0),0);assert.equal(recordedNet(2000,1500),500);assert.equal(recordedSum([null,null]),null);assert.equal(recordedSum([null,0]),0);assert.equal(recordedSum([500,null,-100]),400)});
test('annual known net excludes months with only one recorded side',()=>{const months=[[2000,1500],[0,null],[null,100],[null,null],[0,0]];assert.equal(recordedSum(months.map(([i,e])=>recordedNet(i,e))),500)});

import {actualRecorded,validActual,budgetActualCell} from '../src/google.ts';
test('planned-only saves preserve missing actuals and explicit zero',()=>{
 assert.equal(budgetActualCell({actual:0,recorded:false}),'');
 assert.equal(budgetActualCell({actual:0,recorded:true}),0);
 assert.equal(budgetActualCell({actual:25,recorded:true}),2500);
 assert.equal(actualRecorded(''),false);
 assert.equal(actualRecorded(0),true);
 assert.equal(validActual(''),true);
 assert.equal(validActual('0'),false);
});

import {validDatabaseStructure} from '../src/google.ts';
test('database discovery requires current schema and all required headers',()=>{
 const valid=[{values:[['key','value'],['schema_version',1]]},{values:[['id','period','category_id','planned_cents','actual_cents','updated_at']]},{values:[['id','name','kind','active']]}];
 assert.equal(validDatabaseStructure(valid),true);
 assert.equal(validDatabaseStructure(valid.slice(0,2)),false);
 assert.equal(validDatabaseStructure([{values:[['key','value'],['schema_version',2]]},...valid.slice(1)]),false);
 assert.equal(validDatabaseStructure([valid[0],{values:[['wrong']]},valid[2]]),false);
 assert.equal(validDatabaseStructure([]),false);
});

import {nextSubscriptionRenewal,upcomingSubscriptionCharges} from '../src/google.ts';
test('subscription renewal preserves billing anchor and clamps short months',()=>{
 const s={id:'a',name:'Example',amount:10,frequency:'monthly',renewal:'2026-01-31',active:true};
 assert.equal(nextSubscriptionRenewal(s,'2026-02-01'),'2026-02-28');
 assert.equal(nextSubscriptionRenewal(s,'2026-03-01'),'2026-03-31');
 assert.equal(nextSubscriptionRenewal(s,'2026-03-31'),'2026-03-31');
 assert.equal(nextSubscriptionRenewal({...s,frequency:'annual',renewal:'2024-02-29'},'2027-01-01'),'2027-02-28');
 assert.equal(upcomingSubscriptionCharges([s,{...s,id:'b',active:false}],'2026-02-01').length,1);
});

import {allocationSummary} from '../src/google.ts';
test('sub-budget allocation totals are informational and distinguish missing actuals from zero',()=>{const a={id:'a',parentId:'p',period:'2026-12',name:'Phone',planned:100,actual:null,active:true};assert.deepEqual(allocationSummary([a],500,null),{planned:100,actual:null,remaining:400,actualRemaining:null,recorded:0,count:1});assert.equal(allocationSummary([{...a,actual:0}],500,425).actual,0);assert.equal(allocationSummary([{...a,planned:600}],500,425).remaining,-100);assert.equal(allocationSummary([{...a,active:false}],500,425).planned,0)});

import {subscriptionMonthCharges} from '../src/google.ts';
test('subscription budget projections exclude tracking and inactive subscriptions',()=>{const s={id:'s',name:'Example',amount:10,frequency:'monthly',renewal:'2026-01-31',active:true};assert.equal(subscriptionMonthCharges([s],[{subscriptionId:'s',mode:'included',categoryId:'card'}],'2026-02')[0].date,'2026-02-28');assert.equal(subscriptionMonthCharges([s],[{subscriptionId:'s',mode:'tracking',categoryId:''}],'2026-02').length,0);assert.equal(subscriptionMonthCharges([{...s,active:false}],[{subscriptionId:'s',mode:'included',categoryId:'card'}],'2026-02').length,0)});

test('monthly allocation projections respect schedule dates and saved month overrides', async () => {
 const {allocationsForMonth,scheduledAllocationId}=await import('../src/google.ts');
 const schedule={id:'phone',parentId:'card',name:'Phone',planned:65,start:'2026-12',end:'2027-03'};
 const period='2027-01';
 const [projection]=allocationsForMonth([], [schedule], period);
 assert.equal(projection.id,scheduledAllocationId(schedule,period));
 assert.equal(projection.actual,null);
 assert.equal(projection.planned,65);
 assert.deepEqual(allocationsForMonth([], [schedule], '2026-11'),[]);
 assert.deepEqual(allocationsForMonth([], [schedule], '2027-03'),[]);
 const override={...projection,actual:0};
 assert.deepEqual(allocationsForMonth([override], [schedule], period),[override]);
 const removed={...override,active:false};
 assert.deepEqual(allocationsForMonth([removed], [schedule], period),[removed]);
});

test('included expenses share parent limits without counting as recorded expense coverage', async () => {
 const {validateIncludedExpenses}=await import('../src/google.ts');
 const card={id:'card',name:'Cash Rewards',kind:'expense',planned:100,actual:70,recorded:true};
 const electric={id:'electric',name:'Electric',kind:'expense',includedIn:'card',planned:60,actual:50,recorded:true};
 const phone={...electric,id:'phone',name:'Phone',planned:40,actual:20};
 assert.doesNotThrow(()=>validateIncludedExpenses([card,electric,phone]));
 assert.throws(()=>validateIncludedExpenses([card,electric,{...phone,planned:40.01}]),/combined planned/);
 assert.throws(()=>validateIncludedExpenses([card,electric,{...phone,actual:20.01}]),/combined recorded/);
 assert.throws(()=>validateIncludedExpenses([{...card,recorded:false},electric]),/Enter an actual/);
 assert.throws(()=>validateIncludedExpenses([card,electric,{...phone,includedIn:'electric'}]),/top-level/);
 assert.equal(hasRecordedActual([{...card,recorded:false},electric],'expense'),false);
});

test('subscription history uses saved revisions without inventing legacy dates', async () => {
 const {subscriptionHistory}=await import('../src/google.ts');
 const original={id:'phone',name:'Phone',amount:10,frequency:'monthly',renewal:'2026-12-01',active:true,savedAt:null};
 const changed={...original,amount:12};
 const inactive={...changed,active:false,savedAt:'2026-12-14T15:00:00Z'};
 assert.deepEqual(subscriptionHistory([original,{...original,name:'Phone plan'},changed,inactive,{...inactive,id:'other'}],'phone'),[
  {savedAt:inactive.savedAt,description:'Marked inactive'},
  {savedAt:null,description:'Charge changed from $10.00 monthly to $12.00 monthly'}
 ]);
});

test('reconciliation rolls included charges up once and excludes card payments', async () => {
 const {reconcileLedger,rentalCashFlow}=await import('../src/google.ts');
 const card={id:'card',name:'Card',kind:'expense',actual:70,recorded:true};
 const electric={id:'electric',name:'Electric',kind:'expense',includedIn:'card',actual:25,recorded:true};
 const expense={kind:'expense',categoryId:'electric',amount:25,active:true,cleared:true,propertyId:'house'};
 const entries=[
  expense,
  {...expense,categoryId:'card',amount:45},
  {...expense,kind:'transfer',amount:70,propertyId:''},
  {...expense,cleared:false,amount:12},
  {...expense,categoryId:'',amount:10},
  {...expense,active:false,amount:100}
 ];
 const {rows,uncategorized}=reconcileLedger(entries,[card,electric]);
 assert.deepEqual(rows.map(row=>[row.id,row.clearedTotal,row.difference,row.pending]),[
  ['card',70,0,1],['electric',25,0,1]
 ]);
 assert.equal(uncategorized,1);
 assert.deepEqual(rentalCashFlow([expense,{...expense,kind:'income',amount:100}], 'house'),{income:100,expenses:25,net:75});
});

test('legacy subscription review converts recognized rows and flags incomplete ones', async () => {
 const {parseLegacySubscriptions}=await import('../src/google.ts');
 const result=parseLegacySubscriptions([
  ['Name','Amount cents','Cadence','Next date','Status'],
  ['Internet','1200','Yearly','2027-01-20','Canceled'],
  ['Incomplete','1200','Monthly','','Active']
 ]);
 assert.equal(result.supported,true);
 assert.equal(result.skipped,1);
 assert.deepEqual(result.candidates,[{id:'legacy-subscription-2',name:'Internet',amount:12,frequency:'annual',renewal:'2027-01-20',active:false}]);
 assert.equal(parseLegacySubscriptions([['Name','Price']]).supported,false);
});
