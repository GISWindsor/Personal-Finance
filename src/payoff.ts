import type {Debt,Promotion,ScheduleEvent} from './google';
export type Strategy='avalanche'|'snowball'|'custom'|'deadline';
export function simulate(debts:Debt[],budget:number,strategy:Strategy,order:string[],start:string,promotions:Promotion[]=[],events:ScheduleEvent[]=[]){
 if(events.length||promotions.some(p=>debts.some(d=>d.active&&d.id===p.debtId)))return simulatePromotional(debts,budget,strategy,order,start,promotions,events);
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
 return {totalBorrowed:0,promotionResults:[] as {id:string;name:string;account:string;expiry:string;finish:string;missed:boolean;waived:number;charged:number;pending:number;balance:number}[],initial:initial/100,months,totalInterest:totalInterest/100,totalPaid:totalPaid/100,complete,warning,debts:ds.map(d=>({id:d.id,name:d.name,interest:d.interest/100,paid:d.paid/100,finish:d.finish,balance:d.cents/100}))};
}

function simulatePromotional(debts:Debt[],budget:number,strategy:Strategy,order:string[],start:string,promotions:Promotion[],events:ScheduleEvent[]){
 let cap=Math.round(budget*100);if(!Number.isSafeInteger(cap)||cap<0||!/^\d{4}-(0[1-9]|1[0-2])$/.test(start))throw new Error('Invalid budget or start month');
 const ds=debts.filter(d=>d.active&&(d.balance>0||events.some(e=>e.kind==='borrow'&&e.debtId===d.id&&e.period>=start))).map(d=>({...d,cents:Math.round(d.balance*100),min:Math.round(d.minimum*100),interest:0,paid:0,finish:''}));
 const parts=ds.flatMap(d=>{const ps=promotions.filter(p=>p.debtId===d.id),regular=d.cents-ps.reduce((a,p)=>a+Math.round(p.balance*100),0);if(regular<0)throw new Error('Promotions exceed account balance');return [{key:d.id,parent:d.id,name:d.name,cents:regular,apr:d.apr,expiry:'',kind:'standard',accrued:0,finish:'',missed:false,waived:0,charged:0},...ps.map(p=>({key:p.id,parent:d.id,name:p.name,cents:Math.round(p.balance*100),apr:p.apr,expiry:p.expiry,kind:p.kind,accrued:Math.round(p.accrued*100),finish:'',missed:false,waived:0,charged:0}))]});
 const initial=ds.reduce((a,d)=>a+d.cents,0),months:{period:string;payment:number;interest:number;balance:number;details:{name:string;payment:number;interest:number;balance:number}[]}[]=[];
 let warning='',totalInterest=0,totalPaid=0,totalBorrowed=0;const future=events.filter(e=>e.period>=start);if(future.some(e=>e.kind==='borrow'&&!ds.some(d=>d.id===e.debtId)))throw new Error('Scheduled borrowing requires an active account');const lastBorrow=future.filter(e=>e.kind==='borrow').map(e=>e.period).sort().pop()??'';let lastPeriod='';const [year,month]=start.split('-').map(Number);
 const rank=(id:string)=>{const i=order.indexOf(id);return i<0?order.length:i};
 for(let i=0;i<600&&(parts.some(p=>p.cents>0)||lastPeriod<lastBorrow);i++){
 const period=(year+Math.floor((month-1+i)/12))+'-'+String((month-1+i)%12+1).padStart(2,'0');
 lastPeriod=period;const change=future.find(e=>e.period===period&&e.kind==='budget');if(change)cap=Math.round(change.amount*100);const monthlyCap=cap+future.filter(e=>e.period===period&&e.kind==='extra').reduce((a,e)=>a+Math.round(e.amount*100),0);let borrowed=0;for(const e of future.filter(e=>e.period===period&&e.kind==='borrow')){const part=parts.find(p=>p.key===e.debtId&&p.kind==='standard')!;const v=Math.round(e.amount*100);part.cents+=v;part.finish='';const parent=ds.find(d=>d.id===e.debtId)!;parent.cents+=v;parent.finish='';borrowed+=v;}totalBorrowed+=borrowed;
 const chargedBefore=parts.map(p=>p.charged),waivedBefore=parts.map(p=>p.waived);
 const old=parts.map(p=>p.cents),shadow=parts.map(p=>p.accrued),missed=parts.map(p=>p.missed);
 const ints=parts.map(p=>{if(!p.cents)return 0;const active=p.expiry&&period<=p.expiry;if(active){if(p.kind==='deferred')p.accrued+=Math.round(p.cents*p.apr/1200);return 0}let charge=0;if(p.expiry&&!p.missed){p.missed=true;if(p.kind==='deferred'){charge=p.accrued;p.charged+=charge;p.accrued=0}}return charge+Math.round((p.cents+charge)*p.apr/1200)});
 parts.forEach((p,j)=>p.cents+=ints[j]);
 const minimums=ds.map(d=>Math.min(d.min,parts.filter(p=>p.parent===d.id).reduce((a,p)=>a+p.cents,0)));
 if(minimums.reduce((a,v)=>a+v,0)>monthlyCap){parts.forEach((p,j)=>{p.cents=old[j];p.accrued=shadow[j];p.missed=missed[j];p.charged=chargedBefore[j];p.waived=waivedBefore[j]});warning='Payment budget below required minimums in '+period;break}
 const paid=parts.map(()=>0);let extra=monthlyCap;
 const effective=(p:typeof parts[number])=>p.expiry&&period<=p.expiry?0:p.apr;
 const sorted=parts.map((p,j)=>({p,j})).sort((a,b)=>{if(strategy==='deadline'){const ae=a.p.expiry&&period<=a.p.expiry?a.p.expiry:'9999-12',be=b.p.expiry&&period<=b.p.expiry?b.p.expiry:'9999-12';return ae.localeCompare(be)||effective(b.p)-effective(a.p)}if(strategy==='custom')return rank(a.p.parent)-rank(b.p.parent)||effective(b.p)-effective(a.p);if(strategy==='snowball')return a.p.cents-b.p.cents||effective(b.p)-effective(a.p);return effective(b.p)-effective(a.p)});
 function allocate(j:number,amount:number){const v=Math.min(amount,parts[j].cents,extra);parts[j].cents-=v;paid[j]+=v;extra-=v;return v}
 ds.forEach((d,k)=>{let left=minimums[k];for(const {p,j} of sorted)if(p.parent===d.id&&left>0)left-=allocate(j,left)});
 if(strategy==='deadline')for(const {p,j} of sorted)if(p.expiry&&period<=p.expiry&&p.cents){const [ey,em]=p.expiry.split('-').map(Number),[cy,cm]=period.split('-').map(Number),remaining=(ey-cy)*12+em-cm+1;allocate(j,Math.max(0,Math.ceil((p.cents+paid[j])/remaining)-paid[j]))}
 for(const {j} of (strategy==='deadline'?[...sorted].sort((a,b)=>effective(b.p)-effective(a.p)):sorted))allocate(j,extra);
 parts.forEach((p,j)=>{if(!p.cents){if(old[j]>0&&!p.finish)p.finish=period;p.waived+=p.accrued;p.accrued=0}else if(p.expiry===period&&!p.missed){p.missed=true;if(p.kind==='deferred'){p.cents+=p.accrued;ints[j]+=p.accrued;p.charged+=p.accrued;p.accrued=0}}});
 const details=ds.map(d=>{const indices=parts.map((p,j)=>p.parent===d.id?j:-1).filter(j=>j>=0),payment=indices.reduce((a,j)=>a+paid[j],0),interest=indices.reduce((a,j)=>a+ints[j],0);d.cents=indices.reduce((a,j)=>a+parts[j].cents,0);d.paid+=payment;d.interest+=interest;if(!d.cents&&!d.finish)d.finish=period;return {name:d.name,payment:payment/100,interest:interest/100,balance:d.cents/100}});
 const payment=paid.reduce((a,v)=>a+v,0),interest=ints.reduce((a,v)=>a+v,0),balance=parts.reduce((a,p)=>a+p.cents,0);totalInterest+=interest;totalPaid+=payment;months.push({period,payment:payment/100,interest:interest/100,balance:balance/100,details});
 if(!payment&&balance&&period>=lastBorrow&&!future.some(e=>e.period>period&&(e.kind==='budget'||e.kind==='extra'))){warning='No payments allocated; projection stopped.';break}
 }
 const complete=parts.every(p=>!p.cents)&&lastPeriod>=lastBorrow;if(!complete&&!warning)warning='Debt remains after projection limit.';
 const alerts=parts.filter(p=>p.expiry&&(p.missed||!p.finish)).map(p=>p.name+': '+(p.missed?'promotional deadline missed':'payoff deadline not confirmed'));
 return {totalBorrowed:totalBorrowed/100,promotionResults:parts.filter(p=>p.expiry).map(p=>({id:p.key,name:p.name,account:ds.find(d=>d.id===p.parent)?.name??'',expiry:p.expiry,finish:p.finish,missed:p.missed,waived:p.waived/100,charged:p.charged/100,pending:p.accrued/100,balance:p.cents/100})),initial:initial/100,months,totalInterest:totalInterest/100,totalPaid:totalPaid/100,complete,warning:[warning,...alerts].filter(Boolean).join(' · '),debts:ds.map(d=>({id:d.id,name:d.name,interest:d.interest/100,paid:d.paid/100,finish:d.finish,balance:d.cents/100}))};
}
