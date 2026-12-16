import {useState} from 'react';
import {bankTable,bankEntry,bankMatch,type BankColumns} from './bank-import';
import {importBankEntries,type LedgerEntry,type Category} from './google';

type Props={
 database:string;
 entries:LedgerEntry[];
 categories:Category[];
 onCancel:()=>void;
 onSaved:(rows:LedgerEntry[],month:string,count:number)=>void;
};
type Draft=LedgerEntry & {selected:boolean;duplicate:boolean};
const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});

export function BankImport({database,entries,categories,onCancel,onSaved}:Props){
 const [file,setFile]=useState<ReturnType<typeof bankTable>>();
 const [columns,setColumns]=useState<BankColumns>();
 const [account,setAccount]=useState('');
 const [split,setSplit]=useState(false);
 const [reverse,setReverse]=useState(false);
 const [draft,setDraft]=useState<Draft[]>([]);
 const [issues,setIssues]=useState<string[]>([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [page,setPage]=useState(0);
 const selected=draft.filter(row=>row.selected);
 const accounts=[...new Set(entries.map(row=>row.account))].sort();
 const pageSize=50;
 async function openFile(source:File){
  setBusy(true);setFile(undefined);setError('');setIssues([]);
  try{
   if(source.size>5000000)throw new Error('Choose a CSV or TSV file under 5 MB.');
   const parsed=bankTable(await source.text());
   setFile(parsed);setColumns(parsed.columns);setReverse(false);
   setSplit(parsed.columns.debit>=0&&parsed.columns.credit>=0);
  }catch(e){setError(String(e))}
  finally{setBusy(false)}
 }
 function review(){
  if(!file||!columns)return;
  setError('');
  const required=[columns.date,columns.name,...(split?[columns.debit,columns.credit]:[columns.amount])];
  if(required.includes(-1)||new Set(required).size!==required.length){setError('Choose a different source column for each required field.');return}
  const known=new Set(entries.map(bankMatch));
  const rows:Draft[]=[],warnings:string[]=[];
  file.records.forEach((record,index)=>{
   try{
    if(record.length!==file.headers.length)throw new Error('Column count differs from the header.');
    const entry={...bankEntry(record,columns,split,reverse),account:account.trim(),id:crypto.randomUUID(),active:true,categoryId:'',propertyId:''};
    const key=bankMatch(entry),duplicate=known.has(key);
    known.add(key);
    rows.push({...entry,selected:!duplicate,duplicate});
   }catch(e){warnings.push('Row '+(index+1)+' · '+(e instanceof Error?e.message:String(e)))}
  });
  setPage(0);setIssues(warnings);setDraft(rows);
 }
 function change(id:string,patch:Partial<Draft>){
  setDraft(previous=>previous.map(row=>row.id===id?{...row,...patch}:row));
 }
 async function save(){
  setBusy(true);setError('');
  try{
   const rows=await importBankEntries(database,selected);
   onSaved(rows,selected.map(row=>row.date.slice(0,7)).sort().reverse()[0],selected.length);
  }catch(e){setError(e instanceof Error?e.message:String(e))}
  finally{setBusy(false)}
 }
 function mapping(key:keyof BankColumns,label:string){
  if(!columns||!file)return null;
  return <label>{label}<select value={columns[key]} onChange={e=>setColumns({...columns,[key]:Number(e.target.value)})}>
   <option value={-1}>{key==='status'||key==='direction'||key==='type'?'Ignore':'Select column'}</option>
   {file.headers.map((header,index)=><option key={index} value={index}>{header||'Column '+(index+1)}</option>)}
  </select></label>;
 }
 return <article className="bank-import">
  <div className="panel-heading"><h3>Import bank transactions</h3>
   <button disabled={busy} onClick={onCancel}>Cancel</button>
  </div>
  {error&&<p role="alert">{error}</p>}
  {busy&&<p role="status">Working…</p>}
  {!draft.length?<fieldset disabled={busy}>
   <div className="ledger-controls">
    <label>Bank export (CSV or TSV)<input type="file" accept=".csv,.tsv" onChange={e=>{
     const source=e.target.files?.[0];if(source)void openFile(source);
    }}/></label>
    <label>Account name<input list="bank-account-options" placeholder="Checking or card nickname" value={account} onChange={e=>setAccount(e.target.value)}/></label>
    <datalist id="bank-account-options">{accounts.map(name=><option key={name} value={name}/>)}</datalist>
   </div>
   {file&&<><div className="ledger-controls">
    {mapping('date','Date')}{mapping('name','Description')}
    <label>Amount format<select value={split?'split':reverse?'reverse':'signed'} onChange={e=>{setSplit(e.target.value==='split');setReverse(e.target.value==='reverse')}}>
     <option value="signed">Negative expenses</option><option value="reverse">Positive expenses</option><option value="split">Debit and credit columns</option>
    </select></label>
    {split?<>{mapping('debit','Debit')}{mapping('credit','Credit')}</>:<>{mapping('amount','Amount')}{mapping('direction','Debit/credit indicator')}</>}
    {mapping('type','Transfer indicator')}{mapping('status','Status')}
   </div>
   <p><small>Use one file per account. A debit or credit indicator overrides the amount sign. Entries default to cleared unless marked pending.</small></p>
   <button disabled={!account.trim()} onClick={review}>Preview transactions</button></>}
  </fieldset>:<>
   <div className="panel-heading"><h3>{account} · {selected.length} of {draft.length} selected</h3>
    <div className="budget-actions">
     <button disabled={busy} onClick={()=>setDraft([])}>Back to columns</button>
     <button disabled={busy||!selected.length} onClick={()=>void save()}>Import selected ({selected.length})</button>
    </div>
   </div>
   <p>{draft.filter(row=>row.duplicate).length} possible duplicates. {draft.filter(row=>row.kind==='transfer').length} transfers detected. Review card payments and transfers before saving.</p>
   <div className="budget-actions">
    <button disabled={busy} onClick={()=>setDraft(draft.map(row=>({...row,selected:!row.duplicate})))}>Select new only</button>
    <button disabled={busy} onClick={()=>setDraft(draft.map(row=>({...row,selected:false})))}>Clear selection</button>
    {draft.length>pageSize&&<><button disabled={busy||!page} onClick={()=>setPage(page-1)}>Previous</button>
     <span>Page {page+1} of {Math.ceil(draft.length/pageSize)}</span>
     <button disabled={busy||(page+1)*pageSize>=draft.length} onClick={()=>setPage(page+1)}>Next</button></>}
   </div>
   <div className="ledger-scroll"><table>
    <thead><tr><th>Import</th><th>Date</th><th>Description</th><th>Amount</th><th>Type</th><th>Category</th><th>Cleared</th></tr></thead>
    <tbody>{draft.slice(page*pageSize,(page+1)*pageSize).map(row=><tr key={row.id}>
     <td><input type="checkbox" aria-label={'Import '+row.name} checked={row.selected} disabled={busy} onChange={e=>change(row.id,{selected:e.target.checked})}/></td>
     <td>{row.date}</td><td>{row.name}{row.duplicate&&<small className="expense-parent">Possible duplicate</small>}</td>
     <td>{currency.format(row.kind==='expense'?-row.amount:row.amount)}</td>
     <td><select disabled={busy} aria-label={row.name+' type'} value={row.kind} onChange={e=>change(row.id,{kind:e.target.value as LedgerEntry['kind'],categoryId:''})}>
      <option value="expense">Expense</option><option value="income">Income</option><option value="transfer">Transfer / card payment</option>
     </select></td>
     <td><select disabled={busy||row.kind==='transfer'} aria-label={row.name+' category'} value={row.categoryId} onChange={e=>change(row.id,{categoryId:e.target.value})}>
      <option value="">{row.kind==='transfer'?'—':'Uncategorized'}</option>
      {categories.filter(category=>category.active&&category.kind===row.kind).sort((a,b)=>a.name.localeCompare(b.name)).map(category=><option key={category.id} value={category.id}>{category.name}</option>)}
     </select></td>
     <td><input type="checkbox" disabled={busy} aria-label={row.name+' cleared'} checked={row.cleared} onChange={e=>change(row.id,{cleared:e.target.checked})}/></td>
    </tr>)}</tbody>
   </table></div>
  </>}
  {issues.length>0&&<details open><summary>{issues.length} skipped rows</summary>{issues.slice(0,10).map(issue=><p key={issue}>{issue}</p>)}</details>}
 </article>;
}
