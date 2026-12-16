import type {LedgerEntry} from './google';

export type BankColumns={date:number;name:number;amount:number;debit:number;credit:number;status:number;direction:number;type:number};
export function bankTable(source:string){
 const text=source.replace(/^\uFEFF/,'');
 const delimiter=text.split(/\r?\n/).some(line=>line.includes('\t'))?'\t':',';
 const rows:string[][]=[];
 let row:string[]=[],value='',quoted=false;
 for(let index=0;index<=text.length;index++){
  const ch=text[index]??'\n';
  if(ch==='"'){
   if(quoted&&text[index+1]==='"'){value+='"';index++}
   else if(quoted||!value.trim())quoted=!quoted;
   else value+=ch;
  }else if(!quoted&&(ch===delimiter||ch==='\n'||ch==='\r')){
   row.push(value.trim());value='';
   if(ch!==delimiter){if(row.some(Boolean))rows.push(row);row=[]}
  }else value+=ch;
 }
 if(quoted)throw new Error('Unclosed quotation mark in the file.');
 const headerIndex=rows.findIndex(line=>line.length>=3&&line.some(field=>/date/i.test(field)));
 const headers=rows[headerIndex<0?0:headerIndex];
 if(!headers||headers.length<3)throw new Error('Choose a CSV or TSV export with column headings.');
 const fields=headers.map(field=>field.toLowerCase().replace(/[^a-z]/g,''));
 function find(...names:string[]){
  for(const name of names){const index=fields.indexOf(name);if(index>=0)return index}
  return -1;
 }
 const columns={
  date:find('postingdate','posteddate','postdate','date','transactiondate','transdate','effectivedate'),
  name:find('description','transactiondescription','payee','merchant','name','memo','details'),
  amount:find('amount','transactionamount','signedamount','amountusd'),
  debit:find('debit','debitamount','withdrawal','withdrawals','moneyout'),
  credit:find('credit','creditamount','deposit','deposits','moneyin'),
  status:find('status','transactionstatus'),direction:find('creditdebitindicator','debitcreditindicator','debitcredit','creditdebit','transactiontype','type'),
  type:find('transactiontype','type','typegroup')
 };
 const records=rows.slice(Math.max(headerIndex,0)+1);
 if(!records.length||records.length>5000)throw new Error('Choose an export containing 1–5,000 transactions.');
 return {headers,columns,records};
}

function bankDate(value:string){
 const match=value.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2}|\d{4})$/);
 const date=match?(match[3].length===2?'20':'')+match[3]+'-'+match[1].padStart(2,'0')+'-'+match[2].padStart(2,'0'):value;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)
  throw new Error('Use MM/DD/YYYY or YYYY-MM-DD.');
 return date;
}

function bankCents(raw:string){
 if(!raw)return 0;
 const value=raw.replace(/^\((.*)\)$/,'-$1').replace(/^([+-]?)\$\s*/,'$1');
 if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value))throw new Error('Check the amount.');
 const cents=Math.round(Number(value.replaceAll(',',''))*100);
 if(!Number.isSafeInteger(cents))throw new Error('Amount is too large.');
 return cents;
}

export function bankEntry(row:string[],columns:BankColumns,split:boolean,reverse:boolean){
 const cell=(key:keyof BankColumns)=>row[columns[key]]??'';
 const date=bankDate(cell('date')),name=cell('name');
 if(!name)throw new Error('Missing description.');
 let cents=0;
 if(split){
  const debit=bankCents(cell('debit')),credit=bankCents(cell('credit'));
  if(debit&&credit)throw new Error('Both debit and credit have amounts.');
  cents=Math.abs(credit)-Math.abs(debit);
 }else{
  cents=bankCents(cell('amount'))*(reverse?-1:1);
  const direction=cell('direction').toLowerCase();
  if(['debit','dr','withdrawal','d'].includes(direction))cents=-Math.abs(cents);
  if(['credit','cr','deposit','c'].includes(direction))cents=Math.abs(cents);
 }
 if(!cents)throw new Error('Missing or zero amount.');
 const isTransfer=cell('type').toLowerCase()==='transfer';
 const kind:LedgerEntry['kind']=isTransfer?'transfer':cents<0?'expense':'income';
 return {date,name,kind,amount:Math.abs(cents)/100,cleared:!/(pending|processing|hold|uncleared)/i.test(cell('status'))};
}

export function bankMatch(row:Pick<LedgerEntry,'date'|'amount'|'account'|'name'>){
 const normalize=(value:string)=>value.trim().toLowerCase().replace(/\s+/g,' ');
 return JSON.stringify([normalize(row.account),row.date,normalize(row.name),Math.round(row.amount*100)]);
}
