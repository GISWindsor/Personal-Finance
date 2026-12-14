export type RetirementItem={
 id:string;
 name:string;
 kind:'income'|'expense';
 frequency:'monthly'|'once';
 start:string;
 end:string;
 amount:number;
};
export type RetirementPlan={
 id:string;
 name:string;
 start:string;
 end:string;
 savings:number;
 items:RetirementItem[];
};

const monthPattern=/^(?:19\d{2}|[2-9]\d{3})-(?:0[1-9]|1[0-2])$/;
function monthIndex(period:string){
 const [year,month]=period.split('-').map(Number);
 return year*12+month-1;
}
function monthAt(index:number){
 return Math.floor(index/12)+'-'+String(index%12+1).padStart(2,'0');
}
function validAmount(value:number){
 return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1e9;
}
export function validateRetirementPlan(plan:RetirementPlan){
 if(!plan.id||!plan.name.trim()||plan.name.trim().length>100)throw new Error('Enter a plan name of 1–100 characters.');
 if(!monthPattern.test(plan.start)||!monthPattern.test(plan.end)||plan.end<plan.start||monthIndex(plan.end)-monthIndex(plan.start)>=1200)
  throw new Error('Choose a planning period of 1–1,200 months.');
 if(!validAmount(plan.savings))throw new Error('Enter a valid starting savings balance.');
 if(plan.items.length>100||new Set(plan.items.map(item=>item.id)).size!==plan.items.length)
  throw new Error('A plan can contain up to 100 distinct timeline entries.');
 for(const item of plan.items){
  if(!item.id||!item.name.trim()||item.name.trim().length>100||!validAmount(item.amount)||
    !['income','expense'].includes(item.kind)||!['monthly','once'].includes(item.frequency)||
    !monthPattern.test(item.start)||(item.frequency==='monthly'&&item.end&&(!monthPattern.test(item.end)||item.end<item.start)))
   throw new Error('Check the name, amount, and dates for each timeline entry.');
 }
}

export function projectRetirement(plan:RetirementPlan){
 validateRetirementPlan(plan);
 const cents=(amount:number)=>Math.round(amount*100);
 const starting=cents(plan.savings);
 let balance=starting,lowest=starting,unfunded=0,firstShortfall='';
 const years=new Map<string,{year:string;income:number;expenses:number;withdrawals:number;unfunded:number;balance:number}>();
 for(let index=monthIndex(plan.start);index<=monthIndex(plan.end);index++){
  const month=monthAt(index);
  let income=0,expenses=0;
  for(const item of plan.items){
   if(item.frequency==='once'?item.start!==month:month<item.start||(item.end&&month>item.end))continue;
   if(item.kind==='income')income+=cents(item.amount);
   else expenses+=cents(item.amount);
  }
  const need=Math.max(0,expenses-income);
  const withdrawals=Math.min(balance,need);
  const shortfall=need-withdrawals;
  if(shortfall&&!firstShortfall)firstShortfall=month;
  balance=balance-withdrawals+Math.max(0,income-expenses);
  lowest=Math.min(lowest,balance);
  unfunded+=shortfall;
  const year=month.slice(0,4);
  const row=years.get(year)??{year,income:0,expenses:0,withdrawals:0,unfunded:0,balance:0};
  row.income+=income;row.expenses+=expenses;row.withdrawals+=withdrawals;row.unfunded+=shortfall;row.balance=balance;
  years.set(year,row);
 }
 return {firstShortfall,endingSavings:balance/100,lowestSavings:lowest/100,unfunded:unfunded/100,years:[...years.values()].map(row=>({
  ...row,income:row.income/100,expenses:row.expenses/100,withdrawals:row.withdrawals/100,unfunded:row.unfunded/100,balance:row.balance/100
 }))};
}
