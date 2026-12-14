export type StatementKind='Cash In'|'Cash Out'|'Disbursement'|'Contribution';
export type StatementRow={date:string;kind:StatementKind;party:string;property:string;description:string;status:string;cents:number};
export type StatementText={text:string;x:number;y:number};

const headings=['Date','Type','Party','Property','Description','Status','Amount'];
const rowStart=/^(\d{2})\/(\d{2})\/(\d{4})$/;
const kinds:StatementKind[]=['Cash In','Cash Out','Disbursement','Contribution'];

export function parseAppFolioStatement(pages:StatementText[][]){
 const rows:StatementRow[]=[];
 let current:StatementRow|undefined;
 for(const page of pages){
  const lines:StatementText[][]=[];
  for(const item of [...page].sort((a,b)=>a.y-b.y||a.x-b.x)){
   const last=lines.at(-1);
   if(last&&Math.abs(last[0].y-item.y)<2)last.push(item);
   else lines.push([item]);
  }
  let columns:number[]=[];
  for(const items of lines){
   const line=[...items].sort((a,b)=>a.x-b.x);
   const header=headings.map(name=>line.find(item=>item.text.trim().split(/\s+/)[0]===name)?.x);
   if(header.every(x=>x!==undefined)){columns=header as number[];columns[6]-=18;continue}
   if(!columns.length)continue;
   const cell=Array<string>(7).fill('');
   for(const item of line){
    const col=columns.reduce((last,x,index)=>item.x>=x-3?index:last,-1);
    if(col<0)continue;
    cell[col]+=' '+item.text.trim();
   }
   const [date,type,party,property,description,status,amount]=cell.map(text=>text.trim());
   const match=rowStart.exec(date);
   if(match){
    const parsedType=kinds.find(value=>type===value);
    const money=amount.match(/^-?\d[\d,]*\.\d{2}/)?.[0];
    if(!parsedType||!money)throw new Error('Could not read the type or amount for an AppFolio row dated '+date+'.');
    current={date:match[3]+'-'+match[1]+'-'+match[2],kind:parsedType,party,property,description,status:status.replace(/^[^A-Za-z\d-]+/,''),cents:Math.round(Number(money.replaceAll(',',''))*100)};
    rows.push(current);
   }else if(current&&!date&&!type&&!amount){
    for(const key of ['party','property','description','status'] as const){
     const fragment={party,property,description,status}[key];
     if(fragment)current[key]=[current[key],fragment].filter(Boolean).join(' ');
    }
   }
  }
 }
 if(!rows.length)throw new Error('No supported AppFolio transaction table was found.');
 return rows;
}

export function statementRowIds(rows:StatementRow[]){
 const occurrences=new Map<string,number>();
 return rows.map(row=>{
  const key=JSON.stringify([row.date,row.kind,row.property,row.party,row.description,row.cents]);
  const occurrence=(occurrences.get(key)??0)+1;
  occurrences.set(key,occurrence);
  return JSON.stringify([key,occurrence]);
 });
}

export function ownerTransferTotals(rows:StatementRow[],month:string){
 let income=0,expense=0;
 for(const row of rows){
  if(!row.date.startsWith(month+'-'))continue;
  const status=row.status.trim();
  if(status&&status!=='--'&&!/^completed\b/i.test(status))continue;
  if(row.kind==='Disbursement')income-=row.cents;
  if(row.kind==='Contribution')expense+=row.cents;
 }
 return {income:income/100,expense:expense/100};
}

export function parseRentalDelimited(text:string,delimiter:','|'\t'):StatementRow[]{
 const cells:string[][]=[];
 let row:string[]=[],field='',quoted=false;
 const input=text.replace(/^\uFEFF/,'');
 for(let i=0;i<input.length;i++){
  const char=input[i];
  if(char==='"'){
   if(quoted&&input[i+1]==='"'){field+='"';i++}
   else if(quoted||!field){quoted=!quoted}
   else throw new Error('Invalid quoted field in the statement.');
  }else if(!quoted&&char===delimiter){row.push(field.trim());field=''}
  else if(!quoted&&(char==='\r'||char==='\n')){
   if(char==='\r'&&input[i+1]==='\n')i++;
   row.push(field.trim());if(row.some(Boolean))cells.push(row);row=[];field='';
  }else field+=char;
 }
 if(quoted)throw new Error('An imported field has an unclosed quote.');
 row.push(field.trim());if(row.some(Boolean))cells.push(row);
 const header=(cells.shift()??[]).map(value=>value.toLowerCase());
 for(const name of ['date','type','property','amount'])
  if(!header.includes(name))throw new Error('The file needs Date, Type, Property, and Amount columns.');
 if(!cells.length)throw new Error('The file has no statement entries.');
 return cells.map((values,index)=>{
  const cell=(name:string)=>values[header.indexOf(name)]??'';
  const rawDate=cell('date'),match=rowStart.exec(rawDate);
  const date=match?match[3]+'-'+match[1]+'-'+match[2]:rawDate;
  const kind=kinds.find(value=>value.toLowerCase()===cell('type').toLowerCase().replace(/^owner /,''));
  const property=cell('property'),amount=cell('amount').replace(/[$,]/g,'').replace(/^\((.*)\)$/,'-$1');
  const cents=Math.round(Number(amount)*100);
  if(!kind||!property||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||
   !/^[+-]?\d+(\.\d{1,2})?$/.test(amount)||!Number.isSafeInteger(cents)||
   (kind==='Cash Out'||kind==='Disbursement'?cents>=0:cents<=0))
   throw new Error('Check the date, type, property, and signed amount in data row '+(index+1)+'.');
  return {date,kind,property,cents,party:cell('party'),description:cell('description'),status:cell('status')};
 });
}
