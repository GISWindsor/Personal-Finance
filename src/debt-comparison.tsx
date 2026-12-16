import {useState} from 'react';
import type {Debt,Promotion,ScheduleEvent} from './google';
import {simulate,type Strategy} from './payoff';

const strategies=[['avalanche','Avalanche'],['snowball','Snowball'],['custom','Custom']] as const;
const money=(value:number)=>value.toLocaleString('en-US',{style:'currency',currency:'USD'});
const monthLabel=(month:string)=>new Date(month+'-01T12:00:00').toLocaleDateString(undefined,{month:'short',year:'numeric'});

export function DebtComparison({debts,promotions,events,startMonth}:{debts:Debt[];promotions:Promotion[];events:ScheduleEvent[];startMonth:string}){
 const [cap,setCap]=useState('');
 const [alternative,setAlternative]=useState('');
 const [start,setStart]=useState(startMonth);
 const [order,setOrder]=useState<string[]>([]);
 const active=debts.filter(debt=>debt.active&&(debt.balance>0||events.some(event=>event.kind==='borrow'&&event.debtId===debt.id&&event.period>=start)));
 const minimum=active.filter(debt=>debt.balance>0).reduce((sum,debt)=>sum+Math.round(debt.minimum*100),0)/100;
 const priority=[...order.filter(id=>active.some(debt=>debt.id===id)),...active.map(debt=>debt.id).filter(id=>!order.includes(id))];
 const caps=[{label:'Base',value:cap===''?minimum:Number(cap)}];
 if(alternative!=='')caps.push({label:'Alternative',value:Number(alternative)});
 function move(index:number,offset:number){
  const next=[...priority];
  [next[index],next[index+offset]]=[next[index+offset],next[index]];
  setOrder(next);
 }
 function calculate(strategy:Strategy,amount:number){
  try{return {projection:simulate(debts,amount,strategy,priority,start,promotions,events),error:''}}
  catch(error){return {projection:null,error:error instanceof Error?error.message:'Projection failed.'}}
 }

 return <article className="scenario-view">
  <h3>Compare payoff strategies</h3>
  <div className="ledger-controls">
   <label>First payment month <input type="month" value={start} onChange={e=>setStart(e.target.value)}/></label>
   <label>Monthly payment cap <input type="number" min="0" step=".01" value={cap} placeholder={String(minimum)} onChange={e=>setCap(e.target.value)}/></label>
   <label>Alternative cap <input type="number" min="0" step=".01" value={alternative} placeholder="Optional" onChange={e=>setAlternative(e.target.value)}/></label>
  </div>
  <p><small>Current minimums total {money(minimum)}. Saved payment schedule changes and extra payments apply to both caps. Comparison inputs are temporary.</small></p>
  {active.length>0?<>
  <div className="scenario-table-scroll"><table className="scenario-table forecast-table">
   <thead><tr><th scope="col">Strategy</th><th scope="col">Starting cap</th><th scope="col">Payoff month</th><th scope="col">Months</th><th scope="col">Total interest</th><th scope="col">Projection status</th></tr></thead>
   <tbody>{caps.flatMap(({label,value})=>strategies.map(([strategy,name])=>{
    const {projection,error}=calculate(strategy,value);
    const last=projection?.months.at(-1);
    const complete=projection?.complete&&last;
    const warning=error||projection?.warning;
    return <tr key={label+strategy}>
     <th scope="row">{name}{caps.length>1&&<small> · {label}</small>}</th>
     <td>{money(value)}</td><td>{complete?monthLabel(last.period):'—'}</td>
     <td>{complete?projection.months.length:'—'}</td><td>{complete?money(projection.totalInterest):'—'}</td>
     <td className={warning||!complete?'metric-negative':undefined} style={{whiteSpace:'normal'}}>{warning||(!complete?'Payoff not reached':'Paid off in projection')}</td>
    </tr>;
   }))}</tbody>
  </table></div>
  <details style={{marginTop:12}}>
   <summary>Custom payoff order</summary>
   <ol style={{maxWidth:420,paddingInlineStart:28}}>
    {priority.map((id,index)=>{
     const name=active.find(debt=>debt.id===id)?.name;
     return <li key={id}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,padding:'4px 0'}}>
       <span style={{overflowWrap:'anywhere'}}>{name}</span>
       <div style={{display:'flex',flexShrink:0,gap:4}}>
        <button style={{minWidth:32,minHeight:32,padding:0}} disabled={index===0} aria-label={'Move '+name+' up'} onClick={()=>move(index,-1)}>↑</button>
        <button style={{minWidth:32,minHeight:32,padding:0}} disabled={index===priority.length-1} aria-label={'Move '+name+' down'} onClick={()=>move(index,1)}>↓</button>
       </div>
      </div>
     </li>;
    })}
   </ol>
  </details></>:<p>There are no active balances or scheduled borrowing to compare.</p>}
 </article>;
}
