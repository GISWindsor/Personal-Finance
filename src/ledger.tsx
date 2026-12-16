import {BankImport} from './bank-import-view';
import {useEffect,useState} from 'react';
import {
 listCategories,loadBudgetPeriods,loadLedger,loadMonth,loadRentalProperties,
 reconcileLedger,rentalCashFlow,saveLedgerEntry,saveRentalProperty,
 type BudgetRow,type Category,type LedgerEntry,type RentalProperty
} from './google';

const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const money=(amount:number)=>currency.format(amount);

export function LedgerView({database,period,rental}:{database:string;period:string;rental:boolean}){
 const [importing,setImporting]=useState(false);
 const [importNotice,setImportNotice]=useState('');
 const [month,setMonth]=useState(period);
 const [properties,setProperties]=useState<RentalProperty[]>([]);
 const [entries,setEntries]=useState<LedgerEntry[]>([]);
 const [categories,setCategories]=useState<Category[]>([]);
 const [budget,setBudget]=useState<BudgetRow[]>([]);
 const [months,setMonths]=useState<string[]>([]);
 const [entry,setEntry]=useState<LedgerEntry|null>(null);
 const [property,setProperty]=useState<RentalProperty|null>(null);
 const [filter,setFilter]=useState('');
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState('');
 useEffect(()=>{
  let live=true;
  if(!database)return;
  setBusy(true);setError('');setBudget([]);
  Promise.all([loadRentalProperties(database),loadLedger(database),listCategories(database),loadMonth(database,month),loadBudgetPeriods(database)])
   .then(([properties,entries,categories,budget,months])=>{
    if(!live)return;
    setProperties(properties);setEntries(entries);setCategories(categories);setBudget(budget);setMonths(months);
   }).catch(e=>{if(live)setError(String(e))}).finally(()=>{if(live)setBusy(false)});
  return()=>{live=false};
 },[database,month]);

 if(!database)return <article><p>Connect a database in Settings.</p></article>;

 const monthly=entries.filter(row=>row.date.startsWith(month+'-'));
 const visible=monthly.filter(row=>(!rental||row.propertyId)&&(!filter||row.propertyId===filter))
  .sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name));
 const reconciliation=reconcileLedger(monthly,budget);
 const periodOptions=[...new Set([period,month,...months,...entries.map(row=>row.date.slice(0,7))])].sort().reverse();
 const editing=!!entry||!!property||importing;

 async function persist(write:()=>Promise<void>,kind:'property'|'entry'){
  setError('');setBusy(true);
  try{
   await write();
   if(kind==='property'){setProperties(await loadRentalProperties(database));setProperty(null);}
   else{setEntries(await loadLedger(database));setEntry(null);}
  }catch(e){setError(e instanceof Error?e.message:String(e));}
  finally{setBusy(false);}
 }

 function addEntry(propertyId=''){
  setEntry({id:crypto.randomUUID(),date:month+'-01',name:'',account:'',kind:'expense',amount:0,categoryId:'',propertyId,active:true,cleared:false});
 }

 return <section className="finance-view ledger-view">
  <article>
   <div className="panel-heading">
    <h2>{rental?'Property cash flow':'Transaction register'}</h2>
    <div className="budget-actions">
     <label>Month <input type="month" list="ledger-months" value={month} disabled={busy||editing} onChange={e=>{if(e.target.value)setMonth(e.target.value)}}/></label>
     <datalist id="ledger-months">{periodOptions.map(p=><option key={p} value={p}/>)}</datalist>
     {rental?<button disabled={busy||editing} onClick={()=>setProperty({id:crypto.randomUUID(),name:'',active:true})}>Add property</button>:
      <><button disabled={busy||editing} onClick={()=>{setImportNotice('');setImporting(true)}}>Import transactions</button>
      <button disabled={busy||editing} onClick={()=>addEntry()}>Add transaction</button></>}
    </div>
   </div>
   {error&&<p role="alert">{error}</p>}
   {busy&&<p role="status">Working…</p>}
   {importNotice&&<p role="status">{importNotice}</p>}
   {property&&<form onSubmit={e=>{e.preventDefault();void persist(()=>saveRentalProperty(database,property),'property')}}>
    <fieldset className="subscription-editor" disabled={busy}>
     <legend>Property details</legend>
     <label>Name <input required maxLength={100} value={property.name} onChange={e=>setProperty({...property,name:e.target.value})}/></label>
     <label><input type="checkbox" checked={property.active} onChange={e=>setProperty({...property,active:e.target.checked})}/> Active</label>
     <div><button>Save property</button> <button type="button" onClick={()=>setProperty(null)}>Cancel</button></div>
    </fieldset>
   </form>}
   {rental&&(!properties.length?<p>Add a property to track its rent and expenses.</p>:<div className="ledger-scroll"><table>
    <thead><tr><th>Property</th><th>Income</th><th>Expenses</th><th>Net cash flow</th><th>Actions</th></tr></thead>
    <tbody>{properties.map(row=>{
     const flow=rentalCashFlow(monthly,row.id);
     return <tr key={row.id}><td>{row.name}{!row.active&&' (archived)'}</td><td>{money(flow.income)}</td><td>{money(flow.expenses)}</td><td>{money(flow.net)}</td>
      <td><button disabled={busy||editing} onClick={()=>setProperty({...row})}>Edit</button> <button disabled={busy||editing||!row.active} onClick={()=>addEntry(row.id)}>Add transaction</button></td></tr>;
    })}</tbody>
   </table></div>)}
  </article>
  {importing&&<BankImport database={database} entries={entries} categories={categories} onCancel={()=>setImporting(false)}
   onSaved={(rows,latest,count)=>{setEntries(rows);setMonth(latest);setImporting(false);setImportNotice(count+' transactions imported across the selected dates.')}}/>}
  <article>
   {rental&&<div className="panel-heading"><h3>Property transactions</h3>
    <label>Property <select value={filter} disabled={busy||editing} onChange={e=>setFilter(e.target.value)}>
     <option value="">All properties</option>{properties.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
    </select></label>
   </div>}
   {entry&&<form onSubmit={e=>{e.preventDefault();void persist(()=>saveLedgerEntry(database,entry),'entry')}}>
    <fieldset className="subscription-editor" disabled={busy}>
     <legend>Transaction details</legend>
     <label>Date <input type="date" required value={entry.date} onChange={e=>setEntry({...entry,date:e.target.value})}/></label>
     <label>Description <input required value={entry.name} onChange={e=>setEntry({...entry,name:e.target.value})}/></label>
     <label>Account <input required list="ledger-accounts" value={entry.account} onChange={e=>setEntry({...entry,account:e.target.value})}/></label>
     <datalist id="ledger-accounts">{[...new Set(entries.map(row=>row.account))].sort().map(account=><option key={account} value={account}/>)}</datalist>
     <label>Type <select value={entry.kind} onChange={e=>{
      const kind=e.target.value as LedgerEntry['kind'];
      setEntry({...entry,kind,categoryId:'',propertyId:kind==='transfer'?'':entry.propertyId});
     }}><option value="expense">Expense</option><option value="income">Income</option>{!rental&&<option value="transfer">Transfer or card payment</option>}</select></label>
     <label>Amount <input type="number" min=".01" step=".01" required value={entry.amount} onChange={e=>setEntry({...entry,amount:Number(e.target.value)})}/></label>
     {entry.kind!=='transfer'&&<>
      <label>Budget category <select value={entry.categoryId} onChange={e=>setEntry({...entry,categoryId:e.target.value})}>
       <option value="">Uncategorized</option>{categories.filter(row=>row.kind===entry.kind&&(row.active||row.id===entry.categoryId)).sort((a,b)=>a.name.localeCompare(b.name)).map(row=><option value={row.id} key={row.id}>{row.name}</option>)}
      </select></label>
      <label>Rental property <select required={rental} value={entry.propertyId} onChange={e=>setEntry({...entry,propertyId:e.target.value})}>
       <option value="">None</option>{properties.filter(row=>row.active||row.id===entry.propertyId).map(row=><option value={row.id} key={row.id}>{row.name}</option>)}
      </select></label>
     </>}
     <label><input type="checkbox" checked={entry.cleared} onChange={e=>setEntry({...entry,cleared:e.target.checked})}/> Cleared</label>
     <div><button>Save transaction</button> <button type="button" onClick={()=>setEntry(null)}>Cancel</button></div>
    </fieldset>
   </form>}
   {visible.length?<div className="ledger-scroll"><table>
    <thead><tr><th>Date</th><th>Description</th><th>Account</th><th>Budget category</th><th>Property</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
    <tbody>{visible.map(row=><tr key={row.id}>
     <td>{row.date}</td><td>{row.name}</td><td>{row.account}</td><td>{row.kind==='transfer'?'Transfer':categories.find(category=>category.id===row.categoryId)?.name??'Uncategorized'}</td>
     <td>{properties.find(property=>property.id===row.propertyId)?.name??'—'}</td>
     <td>{money(row.kind==='expense'?-row.amount:row.amount)}</td><td>{row.cleared?'Cleared':'Pending'}</td>
     <td><button disabled={busy||editing} onClick={()=>setEntry({...row})}>Edit</button> <button disabled={busy||editing} onClick={()=>{if(window.confirm('Remove this transaction from the register?'))void persist(()=>saveLedgerEntry(database,{...row,active:false}),'entry')}}>Remove</button></td>
    </tr>)}</tbody>
   </table></div>:!busy&&<p>No transactions for this month.</p>}
  </article>
  {!rental&&<article><h3>Budget reconciliation</h3>
   <p>Compare cleared transactions with saved budget actuals. Transfers and card payments are excluded. Review any differences before updating actuals in Budget or Income.</p>
   {reconciliation.uncategorized>0&&<p>{reconciliation.uncategorized} transactions need a budget category available this month.</p>}
   {reconciliation.rows.length?<div className="ledger-scroll"><table>
    <thead><tr><th>Category</th><th>Budget actual</th><th>Cleared transactions</th><th>Pending</th><th>Difference</th><th>Status</th></tr></thead>
    <tbody>{reconciliation.rows.map(row=><tr key={row.id}>
     <td>{row.name}{row.includedIn&&<small className="expense-parent">Included in {budget.find(parent=>parent.id===row.includedIn)?.name}</small>}</td>
     <td>{row.recorded?money(row.actual):'—'}</td><td>{money(row.clearedTotal)}</td><td>{row.pending}</td>
     <td>{row.difference===null?'—':money(row.difference)}</td>
     <td>{row.difference===null?'Actual not recorded':row.difference!==0?'Review difference':row.pending?'Pending clearance':'Reconciled'}</td>
    </tr>)}</tbody>
   </table></div>:<p>No saved actuals or categorized transactions to compare.</p>}
  </article>}
 </section>;
}
