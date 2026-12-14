import {useEffect,useRef,useState} from 'react';
import {loadRetirementPlans,saveRetirementPlan} from './google';
import {projectRetirement,type RetirementItem,type RetirementPlan} from './retirement';

const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});
const money=(value:number)=>currency.format(value);
const formatMonth=(month:string)=>new Date(month+'-01T12:00:00').toLocaleDateString(undefined,{year:'numeric',month:'short'});
function blankPlan(start:string):RetirementPlan{
 const [year,month]=start.split('-').map(Number);
 const last=new Date(Date.UTC(year,month+358,1)).toISOString().slice(0,7);
 return {id:crypto.randomUUID(),name:'Baseline',start,end:last,savings:0,items:[]};
}

export function RetirementView({database,period}:{database:string;period:string}){
 const [plans,setPlans]=useState<RetirementPlan[]>([]);
 const [plan,setPlan]=useState(()=>blankPlan(period));
 const original=useRef(plan);
 const [comparisonId,setComparisonId]=useState('');
 const [editing,setEditing]=useState(true);
 const [busy,setBusy]=useState(!!database);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 useEffect(()=>{
  if(!database)return;
  let live=true;
  loadRetirementPlans(database).then(saved=>{
   if(!live)return;
   setPlans(saved);
   if(saved[0]){original.current=saved[0];setPlan(saved[0]);setEditing(false)}
  }).catch(e=>{if(live)setError(e instanceof Error?e.message:String(e))}).finally(()=>{if(live)setBusy(false)});
  return()=>{live=false};
 },[database]);

 const saved=plans.find(row=>row.id===plan.id);
 const dirty=JSON.stringify(saved??original.current)!==JSON.stringify(plan);
 const comparison=plans.find(row=>row.id===comparisonId&&row.id!==plan.id);
 let projection:ReturnType<typeof projectRetirement>|undefined;
 let alternative:ReturnType<typeof projectRetirement>|undefined;
 let validation='';
 try{
  projection=projectRetirement(plan);
  if(comparison)alternative=projectRetirement(comparison);
 }catch(e){validation=e instanceof Error?e.message:String(e)}

 function selectPlan(next:RetirementPlan,edit:boolean){
  if(dirty&&!window.confirm('Discard unsaved changes to this plan?'))return;
  original.current=next;setPlan(next);setEditing(edit);setError('');setNotice('');
  if(comparisonId===next.id)setComparisonId('');
 }
 function changeItem(id:string,patch:Partial<RetirementItem>){
  setPlan(previous=>({...previous,items:previous.items.map(item=>item.id===id?{...item,...patch}:item)}));
 }
 function addItem(kind:RetirementItem['kind']){
  setPlan(previous=>({...previous,items:[...previous.items,{
   id:crypto.randomUUID(),name:kind==='income'?'New income':'New expense',kind,frequency:'monthly',start:previous.start,end:'',amount:0
  }]}));
 }
 async function persist(active:boolean){
  if(!database)return;
  if(!active&&!window.confirm('Remove this saved retirement plan?'))return;
  setBusy(true);setError('');setNotice('');
  try{
   if(active)projectRetirement(plan);
   await saveRetirementPlan(database,plan,active);
   const refreshed=await loadRetirementPlans(database);
   setPlans(refreshed);
   const next=active?refreshed.find(row=>row.id===plan.id):refreshed[0];
   original.current=next??blankPlan(period);setPlan(original.current);setEditing(!next);
   setNotice(active?'Retirement plan saved.':'Retirement plan removed.');
  }catch(e){setError(e instanceof Error?e.message:String(e))}
  finally{setBusy(false)}
 }

 const summary=(result:NonNullable<typeof projection>)=>[
  {label:'Ending savings',value:money(result.endingSavings),negative:false},
  {label:'Lowest savings',value:money(result.lowestSavings),negative:false},
  {label:'First unfunded month',value:result.firstShortfall?formatMonth(result.firstShortfall):'None projected',negative:!!result.firstShortfall},
  {label:'Unfunded expenses',value:money(result.unfunded),negative:result.unfunded>0}
 ];

 return <section className="finance-view scenario-view retirement-view">
  <article>
   <div className="panel-heading"><h2>Retirement plans</h2><div className="budget-actions">
    <button disabled={busy} onClick={()=>selectPlan({...blankPlan(period),name:'New plan'},true)}>New plan</button>
    <button disabled={busy||!saved||dirty} onClick={()=>{
     setComparisonId(plan.id);
     selectPlan({...plan,id:crypto.randomUUID(),name:plan.name.slice(0,95)+' copy',items:plan.items.map(item=>({...item,id:crypto.randomUUID()}))},true);
    }}>Duplicate plan</button>
   </div></div>
   <div className="ledger-controls">
    <label>Current plan <select disabled={busy} value={saved?.id??''} onChange={e=>{const next=plans.find(row=>row.id===e.target.value);if(next)selectPlan(next,false)}}>
     {!saved&&<option value="">Unsaved plan</option>}{plans.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
    </select></label>
    <label>Compare with <select disabled={busy} value={comparison?.id??''} onChange={e=>setComparisonId(e.target.value)}>
     <option value="">No comparison</option>{plans.filter(row=>row.id!==plan.id).map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
    </select></label>
    <div className="budget-actions">
     {!editing&&<button disabled={busy} onClick={()=>setEditing(true)}>Edit plan</button>}
     {saved&&editing&&<button disabled={busy} onClick={()=>void persist(false)}>Remove plan</button>}
    </div>
   </div>
   {!database&&<p>Connect a database in Settings to save plans. You can try a projection here first.</p>}
   {error&&<p role="alert">{error}</p>}
   {notice&&<p role="status">{notice}</p>}
   {busy&&<p role="status">Working…</p>}
  </article>

  {editing&&<article>
   <div className="panel-heading"><h3>Plan inputs</h3><div className="budget-actions">
    <button disabled={busy||!database||!!validation} onClick={()=>void persist(true)}>Save plan</button>
    {saved&&<button disabled={busy} onClick={()=>selectPlan(saved,false)}>Cancel edits</button>}
   </div></div>
   <div className="retirement-fields">
    <label>Plan name <input disabled={busy} maxLength={100} value={plan.name} onChange={e=>setPlan({...plan,name:e.target.value})}/></label>
    <label>Start month <input disabled={busy} type="month" value={plan.start} onChange={e=>setPlan({...plan,start:e.target.value})}/></label>
    <label>End month <input disabled={busy} type="month" value={plan.end} onChange={e=>setPlan({...plan,end:e.target.value})}/></label>
    <label>Starting savings <input disabled={busy} type="number" min="0" step=".01" value={plan.savings} onChange={e=>setPlan({...plan,savings:Number(e.target.value)})}/></label>
   </div>
   <div className="panel-heading retirement-timeline-heading"><h3>Income and spending timeline</h3><div className="budget-actions">
    <button disabled={busy||plan.items.length>=100} onClick={()=>addItem('income')}>Add income</button>
    <button disabled={busy||plan.items.length>=100} onClick={()=>addItem('expense')}>Add expense</button>
   </div></div>
   <p>Enter take-home income and spending in today’s dollars. A monthly entry repeats through its end month or the end of the plan.</p>
   {plan.items.length>0?<div className="scenario-table-scroll"><table className="scenario-table retirement-timeline">
    <thead><tr><th>Name</th><th>Type</th><th>Frequency</th><th>Amount</th><th>Start</th><th>End</th><th>Actions</th></tr></thead>
    <tbody>{plan.items.map((item,index)=><tr key={item.id}>
     <td><input aria-label={'Entry '+(index+1)+' name'} maxLength={100} disabled={busy} value={item.name} onChange={e=>changeItem(item.id,{name:e.target.value})}/></td>
     <td><select aria-label={item.name+' type'} disabled={busy} value={item.kind} onChange={e=>changeItem(item.id,{kind:e.target.value as RetirementItem['kind']})}><option value="income">Income</option><option value="expense">Expense</option></select></td>
     <td><select aria-label={item.name+' frequency'} disabled={busy} value={item.frequency} onChange={e=>changeItem(item.id,{frequency:e.target.value as RetirementItem['frequency']})}><option value="monthly">Monthly</option><option value="once">One time</option></select></td>
     <td><input aria-label={item.name+' amount'} disabled={busy} type="number" min="0" step=".01" value={item.amount} onChange={e=>changeItem(item.id,{amount:Number(e.target.value)})}/></td>
     <td><input aria-label={item.name+' start month'} disabled={busy} type="month" value={item.start} onChange={e=>changeItem(item.id,{start:e.target.value})}/></td>
     <td>{item.frequency==='once'?'—':<input aria-label={item.name+' end month'} disabled={busy} type="month" value={item.end} onChange={e=>changeItem(item.id,{end:e.target.value})}/>}</td>
     <td><button disabled={busy} aria-label={'Remove '+item.name} onClick={()=>setPlan({...plan,items:plan.items.filter(row=>row.id!==item.id)})}>Remove</button></td>
    </tr>)}</tbody>
   </table></div>:<p>Add an income or expense to see how it changes the projection.</p>}
   {validation&&<p role="alert" className="metric-negative">{validation}</p>}
  </article>}

  {projection&&<article>
   <div className="panel-heading"><h3>{plan.name} projection</h3><span>{formatMonth(plan.start)} – {formatMonth(plan.end)}</span></div>
   <p><small>Cash surpluses build savings and withdrawals cover expenses when income falls short. The model assumes flat prices and zero investment growth. It uses the take-home amounts you enter.</small></p>
   <div className="cards retirement-results">
    {summary(projection).map((metric,index)=><article key={metric.label}><small>{metric.label}</small><strong className={metric.negative?'metric-negative':undefined}>{metric.value}</strong>
     {alternative&&comparison&&<small>{comparison.name} · {summary(alternative)[index].value}</small>}
    </article>)}
   </div>
   <div className="scenario-table-scroll"><table className="scenario-table forecast-table">
    <thead><tr><th scope="col">Year</th><th scope="col">Income</th><th scope="col">Spending</th><th scope="col">Withdrawals</th><th scope="col">Unfunded</th><th scope="col">Ending savings</th>{alternative&&<th scope="col">{comparison?.name} savings</th>}</tr></thead>
    <tbody>{projection.years.map(row=>{
     const compared=alternative?.years.find(other=>other.year===row.year);
     return <tr key={row.year}><th scope="row">{row.year}</th><td className="income-value">{money(row.income)}</td><td>{money(row.expenses)}</td><td>{money(row.withdrawals)}</td>
      <td className={row.unfunded?'metric-negative':undefined}>{money(row.unfunded)}</td><td>{money(row.balance)}</td>{alternative&&<td>{compared?money(compared.balance):'—'}</td>}</tr>;
    })}</tbody>
   </table></div>
  </article>}
 </section>;
}
