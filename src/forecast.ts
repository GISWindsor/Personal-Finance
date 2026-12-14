import type {AnnualMonth,Debt,ScheduleEvent} from './google';

export function forecastMonths(start:string){
 const [year,month]=start.split('-').map(Number);
 return Array.from({length:12},(_,offset)=>{
  const index=month-1+offset;
  return (year+Math.floor(index/12))+'-'+String(index%12+1).padStart(2,'0');
 });
}

export function cashFlowForecast(
 periods:string[],
 plans:Pick<AnnualMonth,'period'|'plannedIncome'|'plannedExpenses'>[],
 options:{debts?:Debt[];events?:ScheduleEvent[];oneTime?:Record<string,number>}={}
){
 const cents=(value:number)=>Math.round(value*100);
 const minimums=(options.debts??[]).filter(debt=>debt.active&&debt.balance>0)
  .reduce((total,debt)=>total+cents(debt.minimum),0);
 const plansByMonth=new Map(plans.map(plan=>[plan.period,plan]));
 let cumulative=0;
 return periods.map(period=>{
  const plan=plansByMonth.get(period);
  if(!plan)throw new Error('Missing budget plan for '+period+'.');
  const income=cents(plan.plannedIncome),expenses=cents(plan.plannedExpenses);
  const extra=(options.events??[]).filter(event=>event.period===period&&event.kind==='extra')
   .reduce((total,event)=>total+cents(event.amount),0);
  const debt=minimums+extra,oneTime=cents(options.oneTime?.[period]??0);
  const net=income-expenses-debt-oneTime;
  cumulative+=net;
  return {period,income:income/100,expenses:expenses/100,debt:debt/100,oneTime:oneTime/100,net:net/100,cumulative:cumulative/100};
 });
}
