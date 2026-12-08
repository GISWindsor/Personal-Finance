import type {Debt} from './google';
export type Strategy='avalanche'|'snowball'|'custom';
export function simulate(debts:Debt[],budget:number,strategy:Strategy,order:string[],start:string){
 const cap=Math.round(budget*100);
 if(!Number.isSafeInteger(cap)||cap<0||!/^\d{4}-(0[1-9]|1[0-2])$/.test(start))throw new Error('Invalid payment budget or start month');
 const ds=debts.filter(d=>d.active&&d.balance>0).map(d=>({...d,cents:Math.round(d.balance*100),min:Math.round(d.minimum*100),interest:0,paid:0,finish:''}));
 const initial=ds.reduce((s,d)=>s+d.cents,0),months:{period:string;payment:number;interest:number;balance:number;details:{name:string;payment:number;interest:number;balance:number}[]}[]=[];
 let warning='',totalInterest=0,totalPaid=0;
 const [year,month]=start.split('-').map(Number);
 for(let i=0;i<600&&ds.some(d=>d.cents>0);i++){
 const period=(year+Math.floor((month-1+i)/12))+'-'+String((month-1+i)%12+1).padStart(2,'0');
 const interest=ds.map(d=>Math.round(d.cents*d.apr/1200)),due=ds.map((d,j)=>d.cents+interest[j]),minimum=ds.map((d,j)=>Math.min(d.min,due[j]));
 if(minimum.reduce((a,b)=>a+b,0)>cap){warning='Payment budget is below required minimums in '+period+'. Projection stopped.';break}
 const payments=[...minimum];let extra=cap-payments.reduce((a,b)=>a+b,0);
 const rank=(id:string)=>{const n=order.indexOf(id);return n<0?order.length:n};
 const priority=ds.map((d,j)=>({d,j})).sort((a,b)=>strategy==='avalanche'?b.d.apr-a.d.apr||a.d.cents-b.d.cents:strategy==='snowball'?a.d.cents-b.d.cents||b.d.apr-a.d.apr:rank(a.d.id)-rank(b.d.id));
 for(const {j} of priority){const add=Math.min(extra,due[j]-payments[j]);payments[j]+=add;extra-=add;}
 const before=ds.reduce((s,d)=>s+d.cents,0);
 ds.forEach((d,j)=>{d.cents=due[j]-payments[j];d.interest+=interest[j];d.paid+=payments[j];if(!d.cents&&!d.finish)d.finish=period});
 const p=payments.reduce((a,b)=>a+b,0),it=interest.reduce((a,b)=>a+b,0),balance=ds.reduce((s,d)=>s+d.cents,0);
 totalInterest+=it;totalPaid+=p;months.push({period,payment:p/100,interest:it/100,balance:balance/100,details:ds.map((d,j)=>({name:d.name,payment:payments[j]/100,interest:interest[j]/100,balance:d.cents/100}))});
 if(balance>=before&&balance>0){warning='Total debt is not decreasing in '+period+'. Increase the payment budget.';break}
 }
 const complete=ds.every(d=>!d.cents);
 if(!complete&&!warning)warning='Debt remains after the 600-month projection limit.';
 return {initial:initial/100,months,totalInterest:totalInterest/100,totalPaid:totalPaid/100,complete,warning,debts:ds.map(d=>({id:d.id,name:d.name,interest:d.interest/100,paid:d.paid/100,finish:d.finish,balance:d.cents/100}))};
}
