import {MonthToolbar} from './month-toolbar';
import {useEffect,useState} from 'react';
import {ownerTransferTotals,statementRowIds,type StatementKind} from './appfolio';
import {loadMonth,loadRentalStatementRows,saveMonth,saveRentalStatementRows,type BudgetRow,type SavedStatementRow} from './google';
import {LedgerView} from './ledger';

const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const displayAmount=(cents:number)=>usd.format(cents/100);
const types:StatementKind[]=['Cash In','Cash Out','Disbursement','Contribution'];
const labels=['Property receipts','Property expenses','Owner disbursements','Owner contributions'];

export function RentalStatements({database,period}:{database:string;period:string}){
 const [saved,setSaved]=useState<SavedStatementRow[]>([]);
 const [preview,setPreview]=useState<SavedStatementRow[]|null>(null);
 const [month,setMonth]=useState(period);
 const [range,setRange]=useState('month');
 const [property,setProperty]=useState('');
 const [busy,setBusy]=useState(!!database);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [legacy,setLegacy]=useState(false);
 const [budget,setBudget]=useState<BudgetRow[]|null>(null);
 const [incomeId,setIncomeId]=useState('');
 const [expenseId,setExpenseId]=useState('');
 useEffect(()=>{
  if(!database)return;
  let live=true;
  loadRentalStatementRows(database).then(rows=>{if(live)setSaved(rows)})
   .catch(e=>{if(live)setError(String(e))}).finally(()=>{if(live)setBusy(false)});
  return()=>{live=false};
 },[database]);

 if(!database)return <article><p>Connect a database in Settings.</p></article>;
 const recordedMonths=[...new Set(saved.map(row=>row.date.slice(0,7)))].sort().reverse();
 const properties=[...new Set(saved.map(row=>row.property))].sort();
 const visible=(preview??saved.filter(row=>row.date.startsWith(range==='year'?month.slice(0,4)+'-':month+'-')&&(!property||row.property===property)))
  .slice().sort((a,b)=>b.date.localeCompare(a.date));
 const known=new Map(saved.map(row=>[row.id,row]));
 const additions=preview?.filter(row=>!known.has(row.id)).length??0;
 const updates=preview?.filter(row=>known.has(row.id)&&known.get(row.id)?.status!==row.status).length??0;
 const transfers=ownerTransferTotals(saved,month);
 const income=budget?.find(row=>row.id===incomeId);
 const expense=budget?.find(row=>row.id===expenseId);

 async function run(action:()=>Promise<void>){
  setBusy(true);setError('');setMessage('');
  try{await action()}
  catch(e){setError(e instanceof Error?e.message:String(e))}
  finally{setBusy(false)}
 }

 async function previewFile(file:File){
  if(file.size>20*1024*1024)throw new Error('Choose an AppFolio PDF under 20 MB.');
  const {readAppFolioPdf}=await import('./appfolio-pdf');
  const rows=await readAppFolioPdf(file);
  const ids=statementRowIds(rows);
  setPreview(rows.map((row,index)=>({...row,id:ids[index]})));
  setBudget(null);
 }
 async function savePreview(){
  if(!preview)return;
  await saveRentalStatementRows(database,preview);
  setSaved(await loadRentalStatementRows(database));
  if(preview[0]&&month.slice(0,4)!==preview[0].date.slice(0,4))setMonth(preview[0].date.slice(0,7));
  setRange('year');setProperty('');setPreview(null);
  setMessage('Statement saved. Review owner transfers to update Budget.');
 }
 async function openBudgetReview(){
  setIncomeId('');setExpenseId('');setBudget(await loadMonth(database,month));
 }
 async function applyBudget(){
  const latest=await loadMonth(database,month);
  const targets:[[BudgetRow|undefined,number],[BudgetRow|undefined,number]]=[[income,transfers.income],[expense,transfers.expense]];
  const changes:BudgetRow[]=[];
  for(const [selected,amount] of targets){
   if(!selected)continue;
   const row=latest.find(item=>item.id===selected.id&&item.kind===selected.kind&&item.active&&!item.includedIn);
   if(!row||row.recorded!==selected.recorded||row.actual!==selected.actual)throw new Error('A selected budget row changed. Reopen the budget review before applying.');
   if(!row.recorded||row.actual!==amount)changes.push({...row,actual:amount,recorded:true});
  }
  if(changes.some(row=>latest.find(item=>item.id===row.id)?.recorded)&&!window.confirm('Replace the existing actuals for the selected categories with the reviewed statement totals?'))return;
  if(changes.length)await saveMonth(database,month,changes);
  setBudget(null);
  setMessage(changes.length?'Selected budget actuals saved for '+month+'.':'The selected actuals already match the statement.');
 }

 return <section className="finance-view ledger-view rental-statements">
  <MonthToolbar month={month} periods={recordedMonths} disabled={busy||!!preview} onChange={value=>{setMonth(value);setBudget(null)}}/>
  <article>
   <div className="panel-heading"><h2>Property statements</h2>
    <label>AppFolio PDF <input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={e=>{
     const file=e.target.files?.[0];e.target.value='';
     if(file)void run(()=>previewFile(file));
    }}/></label>
   </div>
   {error&&<p role="alert" className="metric-negative">{error}</p>}
   {message&&<p role="status">{message}</p>}
   {busy&&<p role="status">Working…</p>}
   {preview?<div className="panel-heading"><h3>Review statement</h3><div className="budget-actions">
     <button disabled={busy||!(additions||updates)} onClick={()=>void run(savePreview)}>Save statement</button>
     <button disabled={busy} onClick={()=>setPreview(null)}>Cancel</button>
    </div></div>:<div className="ledger-controls">
     <label>Period <select value={range} onChange={e=>setRange(e.target.value)}><option value="month">Selected month</option><option value="year">Selected year</option></select></label>
     <label>Property <select value={property} onChange={e=>setProperty(e.target.value)}><option value="">All properties</option>{properties.map(name=><option key={name}>{name}</option>)}</select></label>
    </div>}
   {preview&&<p>{additions} new · {updates} status updates · {preview.length-additions-updates} already saved</p>}
   <div className="subscription-metrics">{types.map((type,index)=><div key={type}><span>{labels[index]}</span><strong>{displayAmount(visible.filter(row=>row.kind===type).reduce((total,row)=>total+row.cents,0))}</strong></div>)}</div>
   {visible.length>0?<div className="ledger-scroll"><table><thead><tr><th>Date</th><th>Type</th><th>Party</th><th>Property</th><th>Description</th><th>Status</th><th>Amount</th>{preview&&<th>Import</th>}</tr></thead>
    <tbody>{visible.map(row=><tr key={row.id}><td>{row.date}</td><td>{row.kind}</td><td>{row.party}</td><td>{row.property}</td><td>{row.description}</td><td>{row.status||'—'}</td><td>{displayAmount(row.cents)}</td>{preview&&<td>{!known.has(row.id)?'New':known.get(row.id)?.status!==row.status?'Status update':'Already saved'}</td>}</tr>)}</tbody>
   </table></div>:!busy&&<p>No saved statement entries for this period.</p>}
  </article>
  {!preview&&<article>
   <div className="panel-heading"><h3>Owner transfers to Budget</h3><button disabled={busy||(!transfers.income&&!transfers.expense)} onClick={()=>void run(openBudgetReview)}>Review {month} actuals</button></div>
   <p>All properties in {month} · Disbursements {usd.format(transfers.income)} · Contributions {usd.format(transfers.expense)}</p>
   {budget&&<div className="ledger-controls">
    {transfers.income>0&&<label>Rental income category <select value={incomeId} disabled={busy} onChange={e=>setIncomeId(e.target.value)}><option value="">Skip income</option>{budget.filter(row=>row.kind==='income'&&row.active).map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select><small>Current {income?.recorded?usd.format(income.actual):'—'} → Statement {usd.format(transfers.income)}</small></label>}
    {transfers.expense>0&&<label>Rental contribution category <select value={expenseId} disabled={busy} onChange={e=>setExpenseId(e.target.value)}><option value="">Skip expense</option>{budget.filter(row=>row.kind==='expense'&&row.active&&!row.includedIn).map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select><small>Current {expense?.recorded?usd.format(expense.actual):'—'} → Statement {usd.format(transfers.expense)}</small></label>}
    <div className="budget-actions"><button disabled={busy||(!income&&!expense)} onClick={()=>void run(applyBudget)}>Apply selected actuals</button><button disabled={busy} onClick={()=>setBudget(null)}>Cancel</button></div>
   </div>}
  </article>}
  <details onToggle={e=>setLegacy(e.currentTarget.open)}><summary>Manual property records</summary>{legacy&&<LedgerView database={database} period={period} rental/>}</details>
 </section>;
}
