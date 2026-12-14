import {MonthToolbar} from './month-toolbar';
import {useEffect,useRef,useState} from 'react';
import {ownerTransferTotals,statementRowIds,parseRentalDelimited,type StatementKind} from './appfolio';
import {listCategories,loadRentalContributionCategory,saveRentalContributionCategory,type Category,loadMonth,loadRentalStatementRows,loadRentalProperties,loadLedger,deleteRentalStatementRow,deleteRentalPropertyHistory,saveRentalProperty,deleteLegacyRentalEntry,type RentalProperty,type LedgerEntry,saveMonth,saveRentalStatementRows,type BudgetRow,type SavedStatementRow} from './google';

const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const displayAmount=(cents:number)=>usd.format(cents/100);
const types:StatementKind[]=['Cash In','Cash Out','Disbursement','Contribution'];
const labels=['Property receipts','Property expenses','Owner disbursements','Owner contributions'];

export function RentalStatements({database,period}:{database:string;period:string}){
 const importInput=useRef<HTMLInputElement>(null);
 const [saved,setSaved]=useState<SavedStatementRow[]>([]);
 const [preview,setPreview]=useState<SavedStatementRow[]|null>(null);
 const [month,setMonth]=useState(period);
 const [range,setRange]=useState('month');
 const [property,setProperty]=useState('');
 const [busy,setBusy]=useState(!!database);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [oldProperties,setOldProperties]=useState<RentalProperty[]>([]);
 const [oldEntries,setOldEntries]=useState<LedgerEntry[]>([]);
 const [managedProperty,setManagedProperty]=useState('');
 const [newProperty,setNewProperty]=useState('');
 const [manual,setManual]=useState<{date:string;kind:StatementKind;property:string;party:string;description:string;amount:string}|null>(null);
 const [budget,setBudget]=useState<BudgetRow[]|null>(null);
 const [incomeId,setIncomeId]=useState('');
 const [expenseId,setExpenseId]=useState('');
 const [expenseCategories,setExpenseCategories]=useState<Category[]>([]);
 const [defaultExpenseId,setDefaultExpenseId]=useState('');
 const [defaultDraft,setDefaultDraft]=useState('');
 useEffect(()=>{
  if(!database)return;
  let live=true;
  Promise.all([loadRentalStatementRows(database),loadRentalProperties(database),loadLedger(database),listCategories(database),loadRentalContributionCategory(database)]).then(([rows,properties,entries,categories,defaultId])=>{if(live){setSaved(rows);setOldProperties(properties);setOldEntries(entries);setExpenseCategories(categories.filter(category=>category.kind==='expense'&&category.active));setDefaultExpenseId(defaultId);setDefaultDraft(defaultId)}})
   .catch(e=>{if(live)setError(String(e))}).finally(()=>{if(live)setBusy(false)});
  return()=>{live=false};
 },[database]);

 if(!database)return <article><p>Connect a database in Settings.</p></article>;
 const historical:SavedStatementRow[]=oldEntries.filter(row=>row.propertyId&&row.kind!=='transfer').map(row=>({
  id:'legacy:'+row.id,date:row.date,kind:row.kind==='income'?'Cash In':'Cash Out',property:oldProperties.find(item=>item.id===row.propertyId)?.name??'Previous property',
  party:'',description:row.name,status:row.cleared?'Completed':'Pending',cents:Math.round(row.amount*100)*(row.kind==='income'?1:-1)
 }));
 const all=[...saved,...historical];
 const recordedMonths=[...new Set(all.map(row=>row.date.slice(0,7)))].sort().reverse();
 const properties=[...new Set([...all.map(row=>row.property),...oldProperties.map(row=>row.name)])].sort();
 const selectedProperty=oldProperties.find(row=>row.name===managedProperty);
 const legacyCount=oldEntries.filter(row=>row.propertyId===selectedProperty?.id).length;
 const statementCount=saved.filter(row=>row.property===managedProperty).length;
 const visible=(preview??all.filter(row=>row.date.startsWith(range==='year'?month.slice(0,4)+'-':month+'-')&&(!property||row.property===property)))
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
  if(file.size>20*1024*1024)throw new Error('Choose a statement file under 20 MB.');
  const name=file.name.toLowerCase();
  const rows=name.endsWith('.pdf')
   ?await (await import('./appfolio-pdf')).readAppFolioPdf(file)
   :parseRentalDelimited(await file.text(),name.endsWith('.tsv')?'\t':',');
  const ids=statementRowIds(rows);
  setPreview(rows.map((row,index)=>({...row,id:ids[index]})));
  setBudget(null);setManual(null);
 }
 async function savePreview(){
  if(!preview)return;
  await saveRentalStatementRows(database,preview);
  setSaved(await loadRentalStatementRows(database));
  if(preview[0]&&month.slice(0,4)!==preview[0].date.slice(0,4))setMonth(preview[0].date.slice(0,7));
  setRange('year');setProperty('');setPreview(null);
  setMessage('Statement saved. Review owner transfers to update Budget.');
 }
 async function saveManual(){
  if(!manual)return;
  const quote=(value:string)=>'"'+value.replaceAll('"','""')+'"';
  const {date,kind,property,party,description,amount}=manual;
  const sign=kind==='Cash Out'||kind==='Disbursement'?'-':'';
  const [row]=parseRentalDelimited('Date,Type,Property,Party,Description,Amount\n'+[date,kind,property,party,description,sign+amount].map(quote).join(','),',');
  await saveRentalStatementRows(database,[{...row,id:'manual:'+crypto.randomUUID()}]);
  setSaved(await loadRentalStatementRows(database));
  setMonth(date.slice(0,7));setRange('month');setProperty('');setManual(null);
  setMessage('Manual entry saved.');
 }
 async function removeEntry(row:SavedStatementRow){
  if(!window.confirm('Permanently delete this rental entry? Any Budget actual previously applied remains saved.'))return;
  if(row.id.startsWith('legacy:')){
   await deleteLegacyRentalEntry(database,row.id.slice(7));setOldEntries(await loadLedger(database));
  }else{
   await deleteRentalStatementRow(database,row.id);setSaved(await loadRentalStatementRows(database));
  }
  setBudget(null);setMessage('Rental entry deleted.');
 }
 async function addProperty(){
  const name=newProperty.trim();
  if(!name)return;
  if(properties.some(value=>value.toLowerCase()===name.toLowerCase()))throw new Error('A property already has that name.');
  await saveRentalProperty(database,{id:crypto.randomUUID(),name,active:true});
  setOldProperties(await loadRentalProperties(database));setManagedProperty(name);setNewProperty('');
  setMessage('Property added.');
 }
 async function togglePropertyArchive(){
  if(!managedProperty)return;
  const active=selectedProperty?.active===false;
  await saveRentalProperty(database,{id:selectedProperty?.id??crypto.randomUUID(),name:managedProperty,active});
  setOldProperties(await loadRentalProperties(database));setMessage(active?'Property restored.':'Property archived. Its history remains available.');
 }
 async function removeProperty(scope:'legacy'|'all'){
  if(!managedProperty)return;
  const confirmation=scope==='legacy'
   ?'Permanently delete the old property record and its legacy transactions for '+managedProperty+'? Imported and manually entered statement rows will stay.'
   :'Permanently delete '+managedProperty+' and all its rental history, including statement entries and old transactions?';
  if(!window.confirm(confirmation+' Previously saved Budget actuals will stay.'))return;
  await deleteRentalPropertyHistory(database,managedProperty,scope);
  const [properties,entries,statements]=await Promise.all([loadRentalProperties(database),loadLedger(database),loadRentalStatementRows(database)]);
  setOldProperties(properties);setOldEntries(entries);setSaved(statements);setManagedProperty('');setProperty('');setBudget(null);
  setMessage(scope==='legacy'?'Old property record and legacy history deleted.':'Property and rental history deleted.');
 }
 async function openBudgetReview(){
  const rows=await loadMonth(database,month);
  setIncomeId('');
  setExpenseId(transfers.expense>0&&rows.some(row=>row.id===defaultExpenseId&&row.kind==='expense'&&row.active&&!row.includedIn)?defaultExpenseId:'');
  setBudget(rows);
 }
 async function saveContributionDefault(){
  await saveRentalContributionCategory(database,defaultDraft);
  setDefaultExpenseId(defaultDraft);setBudget(null);
  setMessage(defaultDraft?'Default contribution category saved.':'Default contribution category cleared.');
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
    <div className="budget-actions"><button disabled={busy||!!manual} onClick={()=>importInput.current?.click()}>Import statement</button><input ref={importInput} hidden aria-label="Import statement" type="file" accept=".pdf,.csv,.tsv" disabled={busy||!!manual} onChange={e=>{
     const file=e.target.files?.[0];e.target.value='';
     if(file)void run(()=>previewFile(file));
    }}/><button disabled={busy||!!preview||!!manual} onClick={()=>setManual({date:month+'-01',kind:'Cash In',property:property||properties[0]||'',party:'',description:'',amount:''})}>Add entry</button></div>
   </div>
   <details className="rental-import-help"><summary>Supported file formats</summary><small>AppFolio PDF, CSV or TSV. Table files require Date, Type, Property and Amount.</small></details>
   {manual&&<form onSubmit={e=>{e.preventDefault();void run(saveManual)}}>
    <fieldset className="subscription-editor" disabled={busy}><legend>Manual rental entry</legend>
     <label>Date <input required type="date" value={manual.date} onChange={e=>setManual({...manual,date:e.target.value})}/></label>
     <label>Type <select value={manual.kind} onChange={e=>setManual({...manual,kind:e.target.value as StatementKind})}>{types.map(type=><option key={type}>{type}</option>)}</select></label>
     <label>Property <input required list="rental-property-names" value={manual.property} onChange={e=>setManual({...manual,property:e.target.value})}/><datalist id="rental-property-names">{properties.map(name=><option key={name} value={name}/>)}</datalist></label>
     <label>Amount <input required type="number" min=".01" step=".01" value={manual.amount} onChange={e=>setManual({...manual,amount:e.target.value})}/></label>
     <label>Party <input value={manual.party} onChange={e=>setManual({...manual,party:e.target.value})}/></label>
     <label>Description <input value={manual.description} onChange={e=>setManual({...manual,description:e.target.value})}/></label>
     <div><button>Save entry</button> <button type="button" onClick={()=>setManual(null)}>Cancel</button></div>
    </fieldset>
   </form>}
   {error&&<p role="alert" className="metric-negative">{error}</p>}
   {message&&<p role="status">{message}</p>}
   {busy&&<p role="status">Working…</p>}
   {preview?<div className="panel-heading"><h3>Review statement</h3><div className="budget-actions">
     <button disabled={busy||!(additions||updates)} onClick={()=>void run(savePreview)}>Save statement</button>
     <button disabled={busy} onClick={()=>setPreview(null)}>Cancel</button>
    </div></div>:<div className="ledger-controls">
     <label>Period <select value={range} onChange={e=>setRange(e.target.value)}><option value="month">Selected month</option><option value="year">Selected year</option></select></label>
     <label>Property <select value={property} onChange={e=>setProperty(e.target.value)}><option value="">All properties</option>{properties.map(name=><option key={name} value={name}>{name}{oldProperties.some(row=>row.name===name&&!row.active)?' (archived)':''}</option>)}</select></label>
    </div>}
   {preview&&<p>{additions} new · {updates} status updates · {preview.length-additions-updates} already saved</p>}
   <div className="subscription-metrics">{types.map((type,index)=><div key={type}><span>{labels[index]}</span><strong>{displayAmount(visible.filter(row=>row.kind===type).reduce((total,row)=>total+row.cents,0))}</strong></div>)}</div>
  {!preview&&<section className="rental-budget-strip">
   <div className="panel-heading"><div><h3>Owner transfers to Budget</h3><small>All properties · Disbursements {usd.format(transfers.income)} · Contributions {usd.format(transfers.expense)}</small></div><button disabled={busy||(!transfers.income&&!transfers.expense)} onClick={()=>void run(openBudgetReview)}>Review {month} actuals</button></div>
   <details><summary>Contribution category settings</summary><div className="ledger-controls">
    <label>Default contribution category <select value={defaultDraft} disabled={busy} onChange={e=>setDefaultDraft(e.target.value)}>
     <option value="">Choose each month</option>
     {defaultDraft&&!expenseCategories.some(category=>category.id===defaultDraft)&&<option value={defaultDraft}>Unavailable category</option>}
     {expenseCategories.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(category=><option key={category.id} value={category.id}>{category.name}</option>)}
    </select></label>
    <div className="budget-actions"><button disabled={busy||defaultDraft===defaultExpenseId} onClick={()=>void run(saveContributionDefault)}>Save default</button></div>
   </div></details>
   {budget&&transfers.expense>0&&<p>Applying a contribution sets the selected category’s whole monthly actual to the statement amount. If that category also contains other expenses, enter the combined actual in Budget.</p>}
   {budget&&<div className="ledger-controls">
    {transfers.income>0&&<label>Rental income category <select value={incomeId} disabled={busy} onChange={e=>setIncomeId(e.target.value)}><option value="">Skip income</option>{budget.filter(row=>row.kind==='income'&&row.active).map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select><small>Current {income?.recorded?usd.format(income.actual):'—'} → Statement {usd.format(transfers.income)}</small></label>}
    {transfers.expense>0&&<label>Rental contribution category <select value={expenseId} disabled={busy} onChange={e=>setExpenseId(e.target.value)}><option value="">Skip expense</option>{budget.filter(row=>row.kind==='expense'&&row.active&&!row.includedIn).map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select><small>Current {expense?.recorded?usd.format(expense.actual):'—'} → Statement {usd.format(transfers.expense)}</small></label>}
    <div className="budget-actions"><button disabled={busy||(!income&&!expense)} onClick={()=>void run(applyBudget)}>Apply selected actuals</button><button disabled={busy} onClick={()=>setBudget(null)}>Cancel</button></div>
   </div>}
  </section>}
   {visible.length>0?<div className="ledger-scroll"><table className="rental-statement-table"><thead><tr><th>Date</th><th>Type</th><th>Party</th><th>Property</th><th>Description</th><th>Status</th><th>Amount</th>{preview?<th>Import</th>:<><th>Source</th><th>Actions</th></>}</tr></thead>
    <tbody>{visible.map(row=><tr key={row.id}><td>{row.date}</td><td>{row.kind}</td><td>{row.party}</td><td>{row.property}</td><td>{row.description}</td><td>{row.status&&row.status!=='--'?row.status:'—'}</td><td>{displayAmount(row.cents)}</td>{preview?<td>{!known.has(row.id)?'New':known.get(row.id)?.status!==row.status?'Status update':'Already saved'}</td>:<><td>{/^(manual|legacy):/.test(row.id)?'Manual':'Imported'}</td><td><button disabled={busy||!!manual} aria-label={'Delete rental entry dated '+row.date} onClick={()=>void run(()=>removeEntry(row))}>Delete</button></td></>}</tr>)}</tbody>
   </table></div>:!busy&&<p>No saved statement entries for this period.</p>}
  </article>
  {!preview&&<article><details><summary>Manage properties</summary>
   <form className="ledger-controls" onSubmit={e=>{e.preventDefault();void run(addProperty)}}>
    <label>New property name <input required maxLength={100} disabled={busy} value={newProperty} onChange={e=>setNewProperty(e.target.value)}/></label>
    <div className="budget-actions"><button disabled={busy||!newProperty.trim()}>Add property</button></div>
   </form>
   {properties.length>0&&<div className="ledger-controls">
    <label>Property <select disabled={busy} value={managedProperty} onChange={e=>setManagedProperty(e.target.value)}>
     <option value="">Select property</option>{properties.map(name=><option key={name} value={name}>{name}{oldProperties.some(row=>row.name===name&&!row.active)?' (archived)':''}</option>)}
    </select></label>
    {managedProperty&&<div className="budget-actions">
     <button disabled={busy} onClick={()=>void run(togglePropertyArchive)}>{selectedProperty?.active===false?'Restore':'Archive'}</button>
     {selectedProperty&&<button disabled={busy} onClick={()=>void run(()=>removeProperty('legacy'))}>Delete old history only</button>}
     <button disabled={busy} onClick={()=>void run(()=>removeProperty('all'))}>Delete property and history</button>
    </div>}
   </div>}
   {managedProperty&&<p>{statementCount} statement entries · {legacyCount} old transactions</p>}
  </details></article>}
 </section>;
}
