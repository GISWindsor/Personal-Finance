import type {RetirementPlan} from './retirement';
import type {StatementRow} from './appfolio';
type TokenResponse={access_token?:string;error?:string;expires_in?:number};
type TokenClient={requestAccessToken:(options:{prompt:string})=>void};
type GoogleIdentity={accounts:{oauth2:{initTokenClient:(options:{client_id:string;scope:string;callback:(response:TokenResponse)=>void;error_callback:()=>void})=>TokenClient;revoke:(token:string,callback:()=>void)=>void}}};
const identity=()=> (window as unknown as {google?:GoogleIdentity}).google;
export const demoOriginAllowed=()=>location.origin==='https://giswindsor.github.io' && location.pathname.startsWith('/Personal-Finance/preview/branches/feature--application-foundation/');
let token:string|undefined,expires=0;
const scope='https://www.googleapis.com/auth/drive.file';
export async function connect():Promise<void>{
 if(!demoOriginAllowed())throw new Error('Authentication is restricted to the approved demonstration preview.');
 if(!identity())await new Promise<void>((resolve,reject)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=()=>resolve();s.onerror=()=>reject(new Error('Google sign-in could not load.'));document.head.append(s)});
 await new Promise<void>((resolve,reject)=>{const g=identity();if(!g){reject(new Error('Google identity unavailable'));return}g.accounts.oauth2.initTokenClient({client_id:'596566097709-o1c4q90ge27a6hrp0fen4e782nbf8qd4.apps.googleusercontent.com',scope,callback:r=>{if(!r.access_token||r.error){reject(new Error('Authorization not granted'));return}clearReads();token=r.access_token;expires=Date.now()+Math.max(0,(r.expires_in??0)-60)*1000;resolve()},error_callback:()=>reject(new Error('Authorization window closed or unavailable'))}).requestAccessToken({prompt:''})});
}
export function disconnect(){const old=token;clearReads();token=undefined;expires=0;if(old)identity()?.accounts.oauth2.revoke(old,()=>{})}
// Session-only cache; writes invalidate the affected spreadsheet before verification.
type ReadEntry={until:number;promise:Promise<any>};
const readCache=new Map<string,ReadEntry>();
let generation=0;
function clearReads(){generation++;readCache.clear()}
function invalidateReads(path:string){const id=path.match(/^\/([^/:?]+)/)?.[1];generation++;for(const key of readCache.keys())if(!id||key.startsWith('/'+id+'/')||key.startsWith('/'+id+'?')||key==='/'+id)readCache.delete(key)}
const sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
async function networkRequest(path:string,method:string,body:unknown,auth:string){
 for(let attempt=0;;attempt++){
 if(token!==auth||Date.now()>=expires)throw new Error('Connect Google again.');
 const res=await fetch('https://sheets.googleapis.com/v4/spreadsheets'+path,{method,headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
 if(res.ok)return res.json();
 if(res.status===429&&attempt<6){const retry=Number(res.headers.get('Retry-After'));await sleep(Math.max(Number.isFinite(retry)?retry*1000:0,Math.min(32000,1000*2**attempt)+Math.random()*500));continue}
 const detail=await res.json().catch(()=>null);throw new Error('Sheets request failed ('+res.status+'): '+(detail?.error?.message??res.statusText));
 }
}
async function request(path:string,method='GET',body?:unknown){
 if(!demoOriginAllowed()||!token||Date.now()>=expires)throw new Error('Connect Google again.');
 const auth=token;
 if(method!=='GET'){invalidateReads(path);try{return await networkRequest(path,method,body,auth)}finally{invalidateReads(path)}}
 const cached=readCache.get(path);if(cached&&cached.until>Date.now())return cached.promise;
 const entry:ReadEntry={until:Infinity,promise:networkRequest(path,method,body,auth)};
 readCache.set(path,entry);
 try{const result=await entry.promise;entry.until=Date.now()+120000;return result}catch(e){if(readCache.get(path)===entry)readCache.delete(path);throw e}
}
export function refreshDatabaseCache(){clearReads()}
export async function createDemoSheet():Promise<string>{const result=await request('','POST',{properties:{title:'Personal Finance - New - '+importTimestamp()},sheets:[{properties:{title:'Setup'}}]});return result.spreadsheetId}
export type DemoRow={name:string;planned:number;actual:number};
export async function writeDemo(id:string,rows:DemoRow[]){await request('/'+encodeURIComponent(id)+'/values/DemoBudget!A1:C5?valueInputOption=RAW','PUT',{values:[['Category','Planned','Actual'],...rows.map(r=>[r.name,r.planned,r.actual])]})}
export async function readDemo(id:string):Promise<DemoRow[]>{const result=await request('/'+encodeURIComponent(id)+'/values/DemoBudget!A2:C5?valueRenderOption=UNFORMATTED_VALUE');return (result.values??[]).map((r:unknown[])=>{if(typeof r[0]!=='string'||typeof r[1]!=='number'||typeof r[2]!=='number'||!Number.isFinite(r[1])||!Number.isFinite(r[2]))throw new Error('Invalid demo budget row');return {name:r[0],planned:r[1],actual:r[2]}})}

export async function initializeBudget(id:string){
 const p='/'+encodeURIComponent(id);
 const info=await request(p+'?fields=sheets.properties.title');
 const names=(info.sheets??[]).map((s:{properties:{title:string}})=>s.properties.title);
 const tables=['Metadata','Categories','MonthlyBudget'];
 if(tables.some(t=>names.includes(t))){await validateBudget(id);return}
 await request(p+':batchUpdate','POST',{requests:tables.map(title=>({addSheet:{properties:{title}}}))});
 await request(p+'/values:batchUpdate','POST',{valueInputOption:'RAW',data:[
 {range:'Metadata!A1:B2',values:[['key','value'],['schema_version',1]]},
 {range:'Categories!A1:D5',values:[['id','name','kind','active'],...['Housing','Groceries','Utilities','Debt payments'].map((name,i)=>['cat'+i,name,'expense',true])]},
 {range:'MonthlyBudget!A1:F1',values:[['id','period','category_id','planned_cents','actual_cents','updated_at']]}
 ]});
}
async function validateBudget(id:string){
 const p='/'+encodeURIComponent(id);
 const batch=await request(p+'/values:batchGet?ranges=Metadata!A1:B2&ranges=MonthlyBudget!A1:F1&valueRenderOption=UNFORMATTED_VALUE');const v=batch.valueRanges?.[0];
 if(v?.values?.[1]?.[0]!=='schema_version'||v.values?.[1]?.[1]!==1)throw new Error('Unsupported or incomplete database schema');
 const h=batch.valueRanges?.[1];
 if(JSON.stringify(h?.values?.[0])!==JSON.stringify(['id','period','category_id','planned_cents','actual_cents','updated_at']))throw new Error('Invalid budget header');
}
export type Category={id:string;name:string;kind:'income'|'expense';active:boolean;start:string;end:string;defaultCents:number};
export type BudgetRow=Category & {planned:number;actual:number;hidden?:boolean;recorded?:boolean;includedIn?:string};
export async function listCategories(id:string):Promise<Category[]>{
 const result=await request('/'+encodeURIComponent(id)+'/values/Categories!A1:G?valueRenderOption=UNFORMATTED_VALUE');
 if(JSON.stringify(result.values?.[0]?.slice(0,4))!==JSON.stringify(['id','name','kind','active']))throw new Error('Invalid categories header');
 const seen=new Set<string>();
 return (result.values??[]).slice(1).map((r:unknown[])=>{if(typeof r[0]!=='string'||!r[0]||seen.has(r[0])||typeof r[1]!=='string'||(r[2]!=='income'&&r[2]!=='expense')||typeof r[3]!=='boolean')throw new Error('Invalid category record');seen.add(r[0]);return {id:r[0],name:r[1],kind:r[2],active:r[3],start:String(r[4]??''),end:String(r[5]??''),defaultCents:Number(r[6]??0)}})
}
export async function addCategory(id:string,name:string,kind:Category['kind']){
 name=name.trim();if(!name||name.length>100)throw new Error('Enter a category name of 1–100 characters');
 const categories=await listCategories(id);if(categories.some(c=>c.kind===kind&&c.name.toLowerCase()===name.toLowerCase()))throw new Error('Category already exists');
 const key=crypto.randomUUID();
 await request('/'+encodeURIComponent(id)+'/values/Categories!A1:D:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[key,name,kind,true]]});
 if(!(await listCategories(id)).some(c=>c.id===key&&c.name===name&&c.kind===kind))throw new Error('Category verification failed');
}
export function categoryApplies(c:Category,period:string,schedules:IncomeSchedule[]):boolean{
 if(!c.active)return false;
 const own=c.kind==='income'?schedules.filter(s=>s.categoryId===c.id):[];
 if(own.length)return own.some(s=>incomePaymentDates(s,period).length>0);
 return (!c.start||period>=c.start)&&(!c.end||period<=c.end);
}
export function actualRecorded(value:unknown):boolean{return Number.isSafeInteger(value)&&Number(value)>=0}
export function validActual(value:unknown):boolean{return value===''||value===null||value===undefined||actualRecorded(value)}
export function budgetActualCell(row:Pick<BudgetRow,'actual'|'recorded'>):number|string{const cents=Math.round(row.actual*100);if(!Number.isSafeInteger(cents)||cents<0)throw new Error('Invalid amount');return row.recorded?cents:''}

// A saved month owns its links. New months inherit the most recent saved choice.
function monthlyExpenseLinks(records:Map<string,unknown[]>,period:string){
 const latest=new Map<string,{period:string;parent:string}>();
 for(const row of records.values()){
  const month=String(row[1]),child=String(row[2]);
  const prior=latest.get(child);
  if(month<=period&&(!prior||month>=prior.period))latest.set(child,{period:month,parent:String(row[6]??'')});
 }
 return latest;
}

export function validateIncludedExpenses(rows:BudgetRow[],allocations:BudgetAllocation[]=[]){
 const byId=new Map(rows.map(row=>[row.id,row]));
 const groups=new Map<string,{planned:number;actual:number}>();
 const cents=(value:number)=>Math.round(value*100);
 for(const child of rows){
  if(!child.includedIn)continue;
  const parent=byId.get(child.includedIn);
  if(child.kind!=='expense'||!parent||parent.kind!=='expense'||parent.id===child.id||parent.includedIn)
   throw new Error('Choose a top-level expense for '+child.name+'.');
  const group=groups.get(parent.id)??{planned:0,actual:0};
  group.planned+=cents(child.planned);
  if(child.recorded)group.actual+=cents(child.actual);
  groups.set(parent.id,group);
 }
 for(const allocation of allocations){
  const group=groups.get(allocation.parentId);
  if(!group||!allocation.active)continue;
  group.planned+=cents(allocation.planned);
  if(allocation.actual!==null)group.actual+=cents(allocation.actual);
 }
 for(const [id,group] of groups){
  const parent=byId.get(id)!;
  if(group.planned>cents(parent.planned))
   throw new Error('The combined planned amounts included in '+parent.name+' exceed its planned amount.');
  if(group.actual>(parent.recorded?cents(parent.actual):0))
   throw new Error('Enter an actual amount for '+parent.name+' that covers its combined recorded sub-items.');
 }
}

export async function loadMonth(id:string,period:string):Promise<BudgetRow[]>{
 await validateBudget(id);
 const categories=await listCategories(id);
 const result=await request('/'+encodeURIComponent(id)+'/values/MonthlyBudget!A2:G?valueRenderOption=UNFORMATTED_VALUE');
 const hidden=await loadVisibility(id);const schedules=await loadIncomeSchedules(id);
 const records=new Map<string,unknown[]>();
 const allRecords=new Map<string,unknown[]>();
 for(const r of result.values??[]){allRecords.set(r[1]+'|'+r[2],r);if(r[1]===period)records.set(r[2],r);}
 const links=monthlyExpenseLinks(allRecords,period);
 const available=categories.filter(c=>categoryApplies(c,period,schedules)||records.has(c.id));
 for(const key of records.keys())if(!categories.some(c=>c.id===key))throw new Error('Budget references missing category');
 return available.map(c=>{const r=records.get(c.id);if(r&&(!Number.isSafeInteger(r[3])||!validActual(r[4])))throw new Error('Invalid stored amount');const parent=links.get(c.id)?.parent;return {...c,includedIn:parent&&available.some(x=>x.id===parent)?parent:undefined,recorded:!!r&&actualRecorded(r[4]),hidden:!!hidden.get(period+'|'+c.id),planned:c.kind==='income'?incomePlan(c,period,schedules):r?Number(r[3])/100:c.defaultCents/100,actual:r&&actualRecorded(r[4])?Number(r[4])/100:0}})
}
export async function saveMonth(id:string,period:string,rows:BudgetRow[]){
 await validateBudget(id);
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||!rows.length)throw new Error('Invalid budget period or rows');
 const categories=await listCategories(id);
 if(new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>!categories.some(c=>c.id===r.id)))throw new Error('Invalid category selection');
 const values=rows.map(r=>{const p=Math.round(r.planned*100),a=Math.round(r.actual*100);if(!Number.isSafeInteger(p)||!Number.isSafeInteger(a)||p<0||a<0)throw new Error('Invalid amount');return [period+'-'+r.id,period,r.id,p,budgetActualCell(r),new Date().toISOString(),r.includedIn??'']});
 if(rows.some(r=>r.kind==='expense')){
  const [saved,allocations,schedules]=await Promise.all([loadMonth(id,period),loadBudgetAllocations(id),loadAllocationSchedules(id)]);
  const edited=new Map(rows.map(row=>[row.id,row]));
  validateIncludedExpenses(saved.map(row=>edited.get(row.id)??row),allocationsForMonth(allocations,schedules,period));
 }
 const result=await request('/'+encodeURIComponent(id)+'/values/MonthlyBudget!A1:G:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values});if(result.updates?.updatedRows!==rows.length)throw new Error('Unexpected saved row count');
 const verified=await loadMonth(id,period);if(values.some(v=>!verified.some(r=>r.id===v[2]&&Math.round(r.planned*100)===v[3]&&budgetActualCell(r)===v[4]&&(r.includedIn??'')===v[6])))throw new Error('Save verification failed');
}
export async function verifyDatabase(id:string){if(!token||!demoOriginAllowed()||Date.now()>=expires)throw new Error('Connect Google again.');const auth=token;invalidateReads('/'+encodeURIComponent(id));if(!await freshDatabaseStructure(id,auth))throw new Error('This spreadsheet is inaccessible or does not have the required Personal Finance database structure.');await listCategories(id);if(token!==auth)throw new Error('Google connection changed');}

export async function updateCategory(id:string,key:string,name:string,active:boolean){
 name=name.trim();if(!name||name.length>100)throw new Error('Enter a category name of 1–100 characters');
 const categories=await listCategories(id);const index=categories.findIndex(c=>c.id===key);if(index<0)throw new Error('Category not found');
 const c=categories[index];if(categories.some(x=>x.id!==key&&x.kind===c.kind&&x.name.toLowerCase()===name.toLowerCase()))throw new Error('Category already exists');
 const row=index+2;
 await request('/'+encodeURIComponent(id)+'/values/Categories!A'+row+':D'+row+'?valueInputOption=RAW','PUT',{values:[[key,name,c.kind,active]]});
 const verified=(await listCategories(id)).find(x=>x.id===key);if(!verified||verified.name!==name||verified.active!==active)throw new Error('Category update verification failed');
}

export async function updateSchedule(id:string,key:string,start:string,end:string,amount:number){
 const valid=(v:string)=>!v||/^\d{4}-(0[1-9]|1[0-2])$/.test(v);
 const cents=Math.round(amount*100);
 if(!valid(start)||!valid(end)||(start&&end&&start>end)||!Number.isSafeInteger(cents)||cents<0)throw new Error('Invalid schedule');
 const categories=await listCategories(id);const index=categories.findIndex(c=>c.id===key);if(index<0)throw new Error('Category not found');
 const p='/'+encodeURIComponent(id);
 await request(p+'/values/Categories!E1:G1?valueInputOption=RAW','PUT',{values:[['start_month','end_month','default_cents']]});
 await request(p+'/values/Categories!E'+(index+2)+':G'+(index+2)+'?valueInputOption=RAW','PUT',{values:[[start,end,cents]]});
 const c=(await listCategories(id)).find(c=>c.id===key);if(!c||c.start!==start||c.end!==end||c.defaultCents!==cents)throw new Error('Schedule verification failed');
}

export type AnnualMonth={period:string;plannedIncome:number;plannedExpenses:number;actualIncome:number|null;actualExpenses:number|null;saved:number;expected:number};
export async function loadYear(id:string,year:number):Promise<AnnualMonth[]>{
 if(!Number.isInteger(year)||year<1900||year>9999)throw new Error('Invalid year');
 await validateBudget(id);const categories=await listCategories(id);const schedules=await loadIncomeSchedules(id);
 const result=await request('/'+encodeURIComponent(id)+'/values/MonthlyBudget!A2:G?valueRenderOption=UNFORMATTED_VALUE');
 const allRecords=new Map<string,unknown[]>((result.values??[]).map((r:unknown[])=>[r[1]+'|'+r[2],r]));
 const records=new Map<string,unknown[]>();
 for(const r of result.values??[])if(typeof r[1]==='string'&&r[1].startsWith(year+'-'))records.set(r[1]+'|'+r[2],r);
 for(const r of records.values())if(!categories.some(c=>c.id===r[2])||!Number.isSafeInteger(r[3])||!validActual(r[4]))throw new Error('Invalid annual budget record');
 return Array.from({length:12},(_,i)=>{const period=year+'-'+String(i+1).padStart(2,'0');let pi=0,pe=0,ai=0,ae=0,saved=0,expected=0,si=0,se=0;
 const links=monthlyExpenseLinks(allRecords,period);
 for(const c of categories){const r=records.get(period+'|'+c.id);if(!r&&!categoryApplies(c,period,schedules))continue;const parent=links.get(c.id)?.parent;if(parent&&categories.some(p=>p.id===parent&&(records.has(period+'|'+p.id)||categoryApplies(p,period,schedules))))continue;expected++;const p=c.kind==='income'?Math.round(incomePlan(c,period,schedules)*100):r?Number(r[3]):c.defaultCents;if(c.kind==='income')pi+=p;else pe+=p;if(r&&actualRecorded(r[4])){saved++;if(c.kind==='income'){ai+=Number(r[4]);si++}else{ae+=Number(r[4]);se++}}}
 return {period,plannedIncome:pi/100,plannedExpenses:pe/100,actualIncome:recordedAmount(ai/100,si),actualExpenses:recordedAmount(ae/100,se),saved,expected};});
}

export async function loadMinimums(id:string):Promise<Record<string,number>>{
 const p='/'+encodeURIComponent(id);const info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title==='MinimumBudget'))return {};
 const result=await request(p+'/values/MinimumBudget!A1:B?valueRenderOption=UNFORMATTED_VALUE');
 if(JSON.stringify(result.values?.[0])!==JSON.stringify(['category_id','minimum_cents']))throw new Error('Invalid minimum budget header');
 const out:Record<string,number>=Object.create(null);for(const r of (result.values??[]).slice(1)){if(typeof r[0]!=='string'||!Number.isSafeInteger(r[1])||r[1]<0)throw new Error('Invalid minimum amount');out[r[0]]=r[1]/100;}return out;
}
export async function saveMinimums(id:string,amounts:Record<string,number>){
 const p='/'+encodeURIComponent(id);const categories=await listCategories(id);const values=Object.entries(amounts).map(([key,v])=>{const cents=Math.round(v*100);if(!categories.some(c=>c.id===key&&c.kind==='expense')||!Number.isSafeInteger(cents)||cents<0)throw new Error('Invalid minimum expense');return [key,cents]});
 const info=await request(p+'?fields=sheets.properties.title');if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title==='MinimumBudget'))await request(p+':batchUpdate','POST',{requests:[{addSheet:{properties:{title:'MinimumBudget'}}}]});
 await request(p+'/values/MinimumBudget!A1:B1?valueInputOption=RAW','PUT',{values:[['category_id','minimum_cents']]});
 if(values.length)await request(p+'/values/MinimumBudget!A1:B:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values});
 const verified=await loadMinimums(id);if(values.some(([k,v])=>Math.round(verified[String(k)]*100)!==v))throw new Error('Minimum budget verification failed');
}

async function loadVisibility(id:string):Promise<Map<string,boolean>>{
 const p='/'+encodeURIComponent(id);const info=await request(p+'?fields=sheets.properties.title');const out=new Map<string,boolean>();
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title==='MonthVisibility'))return out;
 const result=await request(p+'/values/MonthVisibility!A1:C?valueRenderOption=UNFORMATTED_VALUE');
 if(JSON.stringify(result.values?.[0])!==JSON.stringify(['period','category_id','hidden']))throw new Error('Invalid visibility header');
 for(const r of (result.values??[]).slice(1)){if(typeof r[0]!=='string'||typeof r[1]!=='string'||typeof r[2]!=='boolean')throw new Error('Invalid visibility record');out.set(r[0]+'|'+r[1],r[2]);}return out;
}
export async function setMonthVisibility(id:string,period:string,key:string,hidden:boolean){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||!(await listCategories(id)).some(c=>c.id===key))throw new Error('Invalid month or category');
 const p='/'+encodeURIComponent(id);const info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title==='MonthVisibility')){await request(p+':batchUpdate','POST',{requests:[{addSheet:{properties:{title:'MonthVisibility'}}}]});await request(p+'/values/MonthVisibility!A1:C1?valueInputOption=RAW','PUT',{values:[['period','category_id','hidden']]});}
 await request(p+'/values/MonthVisibility!A1:C:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[period,key,hidden]]});
 if((await loadVisibility(id)).get(period+'|'+key)!==hidden)throw new Error('Visibility verification failed');
}

export type Debt={id:string;name:string;balance:number;apr:number;minimum:number;active:boolean};
const debtHeader=['id','name','balance_cents','apr_percent','minimum_cents','active'];
export async function loadDebts(id:string):Promise<Debt[]>{
 const p='/'+encodeURIComponent(id);const info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title==='Debts'))return [];
 const result=await request(p+'/values/Debts!A1:F?valueRenderOption=UNFORMATTED_VALUE');
 if(JSON.stringify(result.values?.[0])!==JSON.stringify(debtHeader))throw new Error('Invalid debt header');
 const records=new Map<string,Debt>();for(const r of (result.values??[]).slice(1)){
 if(typeof r[0]!=='string'||typeof r[1]!=='string'||!Number.isSafeInteger(r[2])||r[2]<0||typeof r[3]!=='number'||!Number.isFinite(r[3])||r[3]<0||!Number.isSafeInteger(r[4])||r[4]<0||typeof r[5]!=='boolean')throw new Error('Invalid debt record');
 records.set(r[0],{id:r[0],name:r[1],balance:r[2]/100,apr:r[3],minimum:r[4]/100,active:r[5]});}return [...records.values()];
}
export async function saveDebt(id:string,d:Debt){
 const balance=Math.round(d.balance*100),minimum=Math.round(d.minimum*100),name=d.name.trim();
 if(!name||name.length>100||!Number.isSafeInteger(balance)||balance<0||!Number.isSafeInteger(minimum)||minimum<0||!Number.isFinite(d.apr)||d.apr<0||d.apr>1000)throw new Error('Invalid debt details');
 if((await loadPromotions(id)).filter(x=>x.debtId===d.id).reduce((s,x)=>s+Math.round(x.balance*100),0)>balance)throw new Error('Balance cannot be below promotional balances');
 const existing=await loadDebts(id);if(existing.some(x=>x.id!==d.id&&x.name.toLowerCase()===name.toLowerCase()))throw new Error('Debt name already exists');
 const p='/'+encodeURIComponent(id);const info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title==='Debts')){await request(p+':batchUpdate','POST',{requests:[{addSheet:{properties:{title:'Debts'}}}]});await request(p+'/values/Debts!A1:F1?valueInputOption=RAW','PUT',{values:[debtHeader]});}
 await request(p+'/values/Debts!A1:F:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[d.id,name,balance,d.apr,minimum,d.active]]});
 const v=(await loadDebts(id)).find(x=>x.id===d.id);if(!v||v.name!==name||v.balance!==balance/100||v.minimum!==minimum/100||v.apr!==d.apr||v.active!==d.active)throw new Error('Debt verification failed');
 await recordLifecycle(id,'debt',d.id,existing.find(x=>x.id===d.id)?.active,d.active);
 if(d.active)await saveDebtValue(id,{id:crypto.randomUUID(),debtId:d.id,date:localDebtDate(),amount:balance/100});
}
function localDebtDate(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
export async function initializeDebtHistory(id:string){
 const debts=(await loadDebts(id)).filter(d=>d.active),history=await loadDebtValues(id),date=localDebtDate();
 for(const d of debts)if(!history.some(v=>v.debtId===d.id))await saveDebtValue(id,{id:crypto.randomUUID(),debtId:d.id,date,amount:d.balance});
}

async function deletionRows(id:string,title:string,match:(r:unknown[])=>boolean,columns=7){
 const p='/'+encodeURIComponent(id),info=await request(p+'?fields=sheets.properties(sheetId,title)');
 const sheet=(info.sheets??[]).find((s:{properties:{title:string}})=>s.properties.title===title);
 if(!sheet)return [];
 const result=await request(p+'/values/'+title+'!A2:'+String.fromCharCode(64+columns)+'?valueRenderOption=UNFORMATTED_VALUE');
 const rows:unknown[][]=result.values??[];
 return rows.map((r,i)=>({r,i})).filter(x=>match(x.r)).reverse().map(x=>({deleteDimension:{range:{sheetId:sheet.properties.sheetId,dimension:'ROWS',startIndex:x.i+1,endIndex:x.i+2}}}));
}
async function removeRows(id:string,rows:unknown[]){if(rows.length)await request('/'+encodeURIComponent(id)+':batchUpdate','POST',{requests:rows});}
export async function deleteDebt(id:string,key:string){
 if((await loadDebtValues(id)).some(v=>v.debtId===key)||(await loadLifecycle(id)).some(v=>v.kind==='debt'&&v.accountId===key))throw new Error('This debt has historical records. Archive it instead to preserve net worth history.');
 if((await loadPromotions(id)).some(x=>x.debtId===key))throw new Error('Delete associated promotions before deleting this debt');
 const match=(r:unknown[])=>r[0]===key;
 await removeRows(id,await deletionRows(id,'Debts',match));
 if((await deletionRows(id,'Debts',match)).length)throw new Error('Debt deletion verification failed');
}
export async function categoryDependencies(id:string,key:string){
 const checks:[string,number][]=[['MonthlyBudget',2],['MinimumBudget',0],['MonthVisibility',1]];
 return Promise.all(checks.map(async ([title,col])=>({title,count:(await deletionRows(id,title,r=>r[col]===key||(title==='MonthlyBudget'&&r[6]===key))).length})));
}
export async function deleteCategory(id:string,key:string,cascade=false){
 const checks:[string,number][]=[['MonthlyBudget',2],['MinimumBudget',0],['MonthVisibility',1]];
 if((await deletionRows(id,'MonthlyBudget',r=>r[6]===key)).length)
  throw new Error('This category has linked expenses. Archive it to preserve their history.');
 const dependencies=(await Promise.all(checks.map(([title,col])=>deletionRows(id,title,r=>r[col]===key)))).flat();
 if(dependencies.length&&!cascade)throw new Error('Category has saved dependencies. Confirm deletion of all associated records.');
 const category=await deletionRows(id,'Categories',r=>r[0]===key);
 await removeRows(id,[...dependencies,...category]);
 if((await listCategories(id)).some(c=>c.id===key)||(await categoryDependencies(id,key)).some(d=>d.count))throw new Error('Category deletion verification failed');
}
export async function deleteMonthRecord(id:string,period:string,key:string){
 const rows=await loadMonth(id,period);
 if(rows.some(row=>(row.id===key&&row.includedIn)||row.includedIn===key))
  throw new Error('Edit the month to change amounts or remove the expense link before clearing this record.');
 const match=(r:unknown[])=>r[1]===period&&r[2]===key;
 await removeRows(id,await deletionRows(id,'MonthlyBudget',match));
 if((await deletionRows(id,'MonthlyBudget',match)).length)throw new Error('Month record deletion verification failed');
}

export type Promotion={id:string;debtId:string;name:string;balance:number;expiry:string;kind:'zero'|'deferred';apr:number;accrued:number};
const promoHeader=['id','debt_id','name','balance_cents','expiry_month','kind','apr','accrued_cents'];
export async function loadPromotions(id:string):Promise<Promotion[]>{
 const p='/'+encodeURIComponent(id),info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title==='Promotions'))return [];
 const v=await request(p+'/values/Promotions!A1:H?valueRenderOption=UNFORMATTED_VALUE');
 if(JSON.stringify(v.values?.[0])!==JSON.stringify(promoHeader))throw new Error('Invalid promotions header');
 const out=new Map<string,Promotion>();for(const r of (v.values??[]).slice(1)){if(typeof r[0]!=='string'||typeof r[1]!=='string'||typeof r[2]!=='string'||!Number.isSafeInteger(r[3])||r[3]<0||!/^\d{4}-(0[1-9]|1[0-2])$/.test(r[4])||!['zero','deferred'].includes(r[5])||typeof r[6]!=='number'||!Number.isFinite(r[6])||r[6]<0||!Number.isSafeInteger(r[7])||r[7]<0)throw new Error('Invalid promotion record');out.set(r[0],{id:r[0],debtId:r[1],name:r[2],balance:r[3]/100,expiry:r[4],kind:r[5],apr:r[6],accrued:r[7]/100})}return [...out.values()];
}
export async function savePromotion(id:string,d:Promotion){
 const debts=await loadDebts(id),all=await loadPromotions(id),parent=debts.find(x=>x.id===d.debtId),balance=Math.round(d.balance*100),accrued=Math.round(d.accrued*100);
 if(!parent||!d.name.trim()||!Number.isSafeInteger(balance)||balance<=0||!Number.isSafeInteger(accrued)||accrued<0||!Number.isFinite(d.apr)||d.apr<0||d.apr>1000||!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.expiry)||!['zero','deferred'].includes(d.kind))throw new Error('Invalid promotional financing details');
 if(balance+all.filter(x=>x.debtId===d.debtId&&x.id!==d.id).reduce((s,x)=>s+Math.round(x.balance*100),0)>Math.round(parent.balance*100))throw new Error('Promotional balances exceed the account balance');
 const p='/'+encodeURIComponent(id),info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title==='Promotions')){await request(p+':batchUpdate','POST',{requests:[{addSheet:{properties:{title:'Promotions'}}}]});await request(p+'/values/Promotions!A1:H1?valueInputOption=RAW','PUT',{values:[promoHeader]});}
 await request(p+'/values/Promotions!A1:H:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[d.id,d.debtId,d.name.trim(),balance,d.expiry,d.kind,d.apr,d.kind==='deferred'?accrued:0]]});
 const v=(await loadPromotions(id)).find(x=>x.id===d.id);if(!v||v.balance!==balance/100||v.expiry!==d.expiry||v.debtId!==d.debtId||v.name!==d.name.trim()||v.kind!==d.kind||v.apr!==d.apr||v.accrued!==(d.kind==='deferred'?accrued/100:0))throw new Error('Promotion verification failed');
}
export async function deletePromotion(id:string,key:string){const match=(r:unknown[])=>r[0]===key;await removeRows(id,await deletionRows(id,'Promotions',match));if((await deletionRows(id,'Promotions',match)).length)throw new Error('Promotion deletion verification failed');}

export type ScheduleEvent={id:string;period:string;kind:'budget'|'extra'|'borrow';amount:number;debtId:string;name:string};
const scheduleHeader=['id','period','kind','amount_cents','debt_id','name'];
export async function loadSchedule(id:string):Promise<ScheduleEvent[]>{
 const p='/'+encodeURIComponent(id),info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title==='PaymentSchedule'))return [];
 const v=await request(p+'/values/PaymentSchedule!A1:F?valueRenderOption=UNFORMATTED_VALUE');
 if(JSON.stringify(v.values?.[0])!==JSON.stringify(scheduleHeader))throw new Error('Invalid payment schedule header');
 const out=new Map<string,ScheduleEvent>();
 for(const r of (v.values??[]).slice(1)){if(typeof r[0]!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(r[1])||!['budget','extra','borrow'].includes(r[2])||!Number.isSafeInteger(r[3])||r[3]<0||typeof r[5]!=='string')throw new Error('Invalid schedule record');out.set(r[0],{id:r[0],period:r[1],kind:r[2],amount:r[3]/100,debtId:String(r[4]??''),name:r[5]})}
 return [...out.values()].sort((a,b)=>a.period.localeCompare(b.period));
}
export async function saveScheduleEvent(id:string,e:ScheduleEvent){
 const cents=Math.round(e.amount*100),all=await loadSchedule(id);
 if(!e.name.trim()||!/^\d{4}-(0[1-9]|1[0-2])$/.test(e.period)||!['budget','extra','borrow'].includes(e.kind)||!Number.isSafeInteger(cents)||cents<0||(e.kind!=='budget'&&cents===0))throw new Error('Invalid schedule event');
 if(e.kind==='borrow'&&!(await loadDebts(id)).some(d=>d.id===e.debtId&&d.active))throw new Error('Select an active borrowing account');
 if(e.kind==='budget'&&all.some(x=>x.id!==e.id&&x.kind==='budget'&&x.period===e.period))throw new Error('Only one budget change per month is allowed');
 const p='/'+encodeURIComponent(id),info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title==='PaymentSchedule')){await request(p+':batchUpdate','POST',{requests:[{addSheet:{properties:{title:'PaymentSchedule'}}}]});await request(p+'/values/PaymentSchedule!A1:F1?valueInputOption=RAW','PUT',{values:[scheduleHeader]});}
 await request(p+'/values/PaymentSchedule!A1:F:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[e.id,e.period,e.kind,cents,e.kind==='borrow'?e.debtId:'',e.name.trim()]]});
 const v=(await loadSchedule(id)).find(x=>x.id===e.id);if(!v||v.period!==e.period||v.kind!==e.kind||v.amount!==cents/100||v.name!==e.name.trim()||v.debtId!==(e.kind==='borrow'?e.debtId:''))throw new Error('Schedule verification failed');
}
export async function deleteScheduleEvent(id:string,key:string){const match=(r:unknown[])=>r[0]===key;await removeRows(id,await deletionRows(id,'PaymentSchedule',match));if((await loadSchedule(id)).some(e=>e.id===key))throw new Error('Schedule deletion verification failed');}

export function importTimestamp(d=new Date()):string{const pad=(n:number)=>String(n).padStart(2,'0');return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+pad(d.getHours())+'.'+pad(d.getMinutes())+'.'+pad(d.getSeconds())+'.'+String(d.getMilliseconds()).padStart(3,'0')}
export async function importPrivateDatabase(raw:unknown):Promise<string>{
 if(!raw||typeof raw!=='object')throw new Error('Invalid import package');
 const pkg=raw as {format:string;tables:Record<string,unknown[][]>};
 if(pkg.format!=='personal-finance-import-v1'||!pkg.tables)throw new Error('Unsupported import format');
 const allowed=['Metadata','Categories','MonthlyBudget','MinimumBudget','Debts','PaymentSchedule','SourceHistory','SourcePlans','SourceSubscriptions','SourceBudget','SourceDebtSnapshots','Setup','Promotions','MonthVisibility','IncomeSchedules','Assets','AssetValues','DebtValues','AccountLifecycle','Subscriptions','BudgetAllocations','AllocationSchedules','SubscriptionBudgetLinks','RentalProperties','TransactionRegister','RentalStatementRows','RentalBudgetSettings','RetirementPlans'];
 const entries=Object.entries(pkg.tables);
 if(!['Metadata','Categories','MonthlyBudget'].every(t=>Array.isArray(pkg.tables[t])))throw new Error('Required tables missing');
 for(const [title,rows] of entries){if(!allowed.includes(title)||!Array.isArray(rows)||!rows.length||rows.length>50000||rows.some(r=>!Array.isArray(r)||r.length>100||r.some(v=>v!==null&&typeof v!=='string'&&typeof v!=='boolean'&&!(typeof v==='number'&&Number.isFinite(v)))))throw new Error('Invalid table '+title);}
 const created=await request('','POST',{properties:{title:'Personal Finance - Imported - '+importTimestamp()},sheets:entries.map(([title,rows])=>({properties:{title,gridProperties:{rowCount:Math.max(1000,rows.length+100),columnCount:Math.max(26,...rows.map(r=>r.length))}}}))});
 const id=created.spreadsheetId,p='/'+encodeURIComponent(id);
 try{for(const [title,rows] of entries){for(let i=0;i<rows.length;i+=500){await request(p+'/values/'+title+'!A'+(i+1)+'?valueInputOption=RAW','PUT',{values:rows.slice(i,i+500).map(r=>r.map(v=>v??''))});}const check=await request(p+'/values/'+title+'!A1:A'+rows.length+'?valueRenderOption=UNFORMATTED_VALUE');if(JSON.stringify((check.values??[]).map((r:unknown[])=>r[0]??''))!==JSON.stringify(rows.map(r=>r[0]??'')))throw new Error('Row count verification failed for '+title);}
 await validateBudget(id);await listCategories(id);await loadDebts(id);return id;
 }catch(e){throw new Error('Import incomplete; original database unchanged. New spreadsheet ID: '+id+'. '+(e instanceof Error?e.message:String(e)))}
}

export async function loadBudgetPeriods(id:string):Promise<string[]>{
 await validateBudget(id);
 const result=await request('/'+encodeURIComponent(id)+'/values/MonthlyBudget!B2:B?valueRenderOption=UNFORMATTED_VALUE');
 return Array.from(new Set<string>((result.values??[]).map((r:unknown[])=>r[0]).filter((v:unknown):v is string=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v)))).sort().reverse();
}

export async function repairHistory(id:string,raw:unknown){
 await validateBudget(id);
 const pkg=raw as {format:string;rows:unknown[][]};
 if(pkg?.format!=='personal-finance-history-patch-v1'||!Array.isArray(pkg.rows)||pkg.rows.length>10000)throw new Error('Invalid history repair package');
 const cats=await listCategories(id),p='/'+encodeURIComponent(id);
 const existing=await request(p+'/values/MonthlyBudget!A2:F?valueRenderOption=UNFORMATTED_VALUE');
 const keys=new Set((existing.values??[]).map((r:unknown[])=>r[1]+'|'+r[2]));
 const rows:unknown[][]=[];let skipped=0;
 for(const r of pkg.rows){if(!Array.isArray(r)||r.length!==6||typeof r[0]!=='string'||typeof r[1]!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(r[1])||!cats.some(c=>c.id===r[2])||!Number.isSafeInteger(r[3])||!Number.isSafeInteger(r[4]))throw new Error('Invalid historical record or incompatible database');
 const key=r[1]+'|'+r[2];if(keys.has(key)){skipped++;continue}keys.add(key);rows.push(r);}
 if(rows.length){const result=await request(p+'/values/MonthlyBudget!A1:F:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:rows});if(result.updates?.updatedRows!==rows.length)throw new Error('Unexpected repair row count');}
 const check=await request(p+'/values/MonthlyBudget!A2:F?valueRenderOption=UNFORMATTED_VALUE');const saved=new Map((check.values??[]).map((r:unknown[])=>[r[1]+'|'+r[2],r[4]]));if(rows.some(r=>saved.get(r[1]+'|'+r[2])!==r[4]))throw new Error('History repair verification failed');
 return {added:rows.length,skipped};
}

export type HistoryYear={firstPeriod:string;lastPeriod:string;year:number;months:number;income:number|null;expenses:number|null;incomeMonths:number;expenseMonths:number};
export async function loadFinancialHistory(id:string,from='',to='',monthly=false):Promise<HistoryYear[]>{
 await validateBudget(id);const categories=new Map((await listCategories(id)).map(c=>[c.id,c.kind]));
 const result=await request('/'+encodeURIComponent(id)+'/values/MonthlyBudget!A2:G?valueRenderOption=UNFORMATTED_VALUE');
 const latest=new Map<string,unknown[]>();
 for(const r of result.values??[]){if(typeof r[1]!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(r[1])||!categories.has(r[2])||!validActual(r[4]))throw new Error('Invalid historical budget record');latest.set(r[1]+'|'+r[2],r);}
 const years=new Map<number,{months:Set<string>;incomeMonths:Set<string>;expenseMonths:Set<string>;income:number;expenses:number}>();
 for(const r of latest.values()){if(!actualRecorded(r[4])||(r[6]&&categories.has(String(r[6]))&&latest.has(r[1]+'|'+r[6])))continue;const period=String(r[1]),year=Number(period.slice(0,4));if((from&&period<from)||(to&&period>to))continue;const key=monthly?Number(period.replace('-','')):year;let y=years.get(key);if(!y){y={months:new Set(),incomeMonths:new Set(),expenseMonths:new Set(),income:0,expenses:0};years.set(key,y)}y.months.add(period);if(categories.get(String(r[2]))==='income'){y.income+=Number(r[4]);y.incomeMonths.add(period)}else{y.expenses+=Number(r[4]);y.expenseMonths.add(period)}}
 return Array.from(years,([year,y])=>({year,firstPeriod:[...y.months].sort()[0],lastPeriod:[...y.months].sort().at(-1)!,months:y.months.size,income:y.incomeMonths.size?y.income/100:null,expenses:y.expenseMonths.size?y.expenses/100:null,incomeMonths:y.incomeMonths.size,expenseMonths:y.expenseMonths.size})).sort((a,b)=>a.year-b.year);
}

export type IncomeSchedule={id:string;categoryId:string;amount:number;frequency:'weekly'|'biweekly'|'monthly'|'month-end';start:string;end:string;adjustment?:'none'|'preceding'};
const DAY=86400000;
function observedHoliday(y:number,m:number,d:number){const t=Date.UTC(y,m,d),w=new Date(t).getUTCDay();return t+(w===6?-DAY:w===0?DAY:0)}
function nthWeekday(y:number,m:number,w:number,n:number){return Date.UTC(y,m,1+((w-new Date(Date.UTC(y,m,1)).getUTCDay()+7)%7)+(n-1)*7)}
function federalHoliday(t:number){const y=new Date(t).getUTCFullYear();for(const yr of [y-1,y,y+1]){const dates=[observedHoliday(yr,0,1),nthWeekday(yr,0,1,3),nthWeekday(yr,1,1,3),Date.UTC(yr,5,0)-((new Date(Date.UTC(yr,5,0)).getUTCDay()+6)%7)*DAY,observedHoliday(yr,6,4),nthWeekday(yr,8,1,1),nthWeekday(yr,9,1,2),observedHoliday(yr,10,11),nthWeekday(yr,10,4,4),observedHoliday(yr,11,25)];if(yr>=2021)dates.push(observedHoliday(yr,5,19));if(dates.includes(t))return true}return false}
function precedingBusinessDay(t:number){while([0,6].includes(new Date(t).getUTCDay())||federalHoliday(t))t-=DAY;return t}
export function incomePaymentDates(s:IncomeSchedule,period:string):string[]{
 const [y,m]=period.split('-').map(Number),first=Date.UTC(y,m-1,1),next=Date.UTC(y,m,1),start=Date.parse(s.start+'T00:00:00Z'),end=s.end?Date.parse(s.end+'T00:00:00Z'):Infinity;
 if(!Number.isFinite(start)||!Number.isFinite(first))return [];
 const dates:number[]=[];
 if(s.frequency==='biweekly'||s.frequency==='weekly'){const step=(s.frequency==='weekly'?7:14)*DAY;for(let d=start+Math.max(0,Math.ceil((first-start)/step))*step;d<next&&d<=end;d+=step)dates.push(d)}
 else{const day=s.frequency==='month-end'?31:new Date(start).getUTCDate();for(const offset of [0,1]){const nominal=Date.UTC(y,m-1+offset,Math.min(day,new Date(Date.UTC(y,m+offset,0)).getUTCDate()));if(nominal<start||nominal>end)continue;const d=s.adjustment==='preceding'?precedingBusinessDay(nominal):nominal;if(d>=first&&d<next)dates.push(d)}}
 return dates.map(d=>new Date(d).toISOString().slice(0,10));
}
export function projectedIncome(s:IncomeSchedule,period:string):number{return Math.round(s.amount*100)*incomePaymentDates(s,period).length/100}
const incomeHeader=['id','category_id','amount_cents','frequency','start_date','end_date','holiday_adjustment'];
export async function loadIncomeSchedules(id:string):Promise<IncomeSchedule[]>{
 const p='/'+encodeURIComponent(id),info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title==='IncomeSchedules'))return [];
 const result=await request(p+'/values/IncomeSchedules!A1:G?valueRenderOption=UNFORMATTED_VALUE');
 if(JSON.stringify(result.values?.[0]?.slice(0,6))!==JSON.stringify(incomeHeader.slice(0,6)))throw new Error('Invalid income schedule header');
 const latest=new Map<string,IncomeSchedule>();for(const r of (result.values??[]).slice(1)){if(typeof r[0]!=='string'||typeof r[1]!=='string'||!Number.isSafeInteger(r[2])||r[2]<0||!['weekly','biweekly','monthly','month-end'].includes(r[3])||typeof r[4]!=='string')throw new Error('Invalid income schedule');latest.set(r[0],{id:r[0],categoryId:r[1],amount:r[2]/100,frequency:r[3],start:r[4],end:r[5]??'',adjustment:r[6]==='preceding'?'preceding':'none'})}return [...latest.values()];
}
export async function saveIncomeSchedule(id:string,s:IncomeSchedule){
 const valid=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 const cents=Math.round(s.amount*100);if(!valid(s.start)||(s.end&&(!valid(s.end)||s.end<s.start))||!Number.isSafeInteger(cents)||cents<0||!['monthly','biweekly','weekly','month-end'].includes(s.frequency))throw new Error('Invalid income schedule');
 if(!(await listCategories(id)).some(c=>c.id===s.categoryId&&c.kind==='income'))throw new Error('Select an income category');
 const old=await loadIncomeSchedules(id);if(old.some(x=>x.id!==s.id&&x.categoryId===s.categoryId&&(!x.end||x.end>=s.start)&&(!s.end||s.end>=x.start)))throw new Error('Overlapping schedules for this income category');
 const p='/'+encodeURIComponent(id),info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((x:{properties:{title:string}})=>x.properties.title==='IncomeSchedules')){await request(p+':batchUpdate','POST',{requests:[{addSheet:{properties:{title:'IncomeSchedules'}}}]});await request(p+'/values/IncomeSchedules!A1:G1?valueInputOption=RAW','PUT',{values:[incomeHeader]})}
 await request(p+'/values/IncomeSchedules!A1:G:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[s.id,s.categoryId,cents,s.frequency,s.start,s.end,s.adjustment??'none']]});
 const check=(await loadIncomeSchedules(id)).find(x=>x.id===s.id);if(!check||check.amount!==cents/100||check.start!==s.start||check.end!==s.end||check.frequency!==s.frequency||check.categoryId!==s.categoryId||check.adjustment!==(s.adjustment??'none'))throw new Error('Income schedule verification failed');
}
export async function deleteIncomeSchedule(id:string,key:string){await removeRows(id,await deletionRows(id,'IncomeSchedules',r=>r[0]===key));if((await loadIncomeSchedules(id)).some(s=>s.id===key))throw new Error('Income schedule deletion failed')}

export function incomePlan(c:Category,period:string,schedules:IncomeSchedule[]):number{
 const own=schedules.filter(s=>s.categoryId===c.id);
 if(own.length)return own.reduce((sum,s)=>sum+projectedIncome(s,period),0);
 return c.active&&(!c.start||c.start<=period)&&(!c.end||c.end>=period)?c.defaultCents/100:0;
}
export async function saveIncomeActual(id:string,period:string,key:string,amount:number){
 const row=(await loadMonth(id,period)).find(r=>r.id===key&&r.kind==='income');if(!row)throw new Error('Income source unavailable for this month');
 await saveMonth(id,period,[{...row,actual:amount,recorded:true}]);
}

export type Asset={id:string;name:string;kind:string;liquid:boolean;active:boolean};
export type AssetValue={id:string;assetId:string;date:string;amount:number};
const assetHeader=['id','name','kind','liquid','active'],valueHeader=['id','asset_id','date','amount_cents'];
async function optionalTable(id:string,title:string,header:string[],columns=header.length){
 const p='/'+encodeURIComponent(id),info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title===title))return [];
 const result=await request(p+'/values/'+title+'!A1:'+String.fromCharCode(64+columns)+'?valueRenderOption=UNFORMATTED_VALUE');
 if(JSON.stringify(result.values?.[0]?.slice(0,header.length))!==JSON.stringify(header))throw new Error('Invalid '+title+' header');
 return (result.values??[]).slice(1) as unknown[][];
}
async function ensureAssetTable(id:string,title:string,header:string[]){
 const p='/'+encodeURIComponent(id),info=await request(p+'?fields=sheets.properties.title');
 if(!(info.sheets??[]).some((s:{properties:{title:string}})=>s.properties.title===title)){await request(p+':batchUpdate','POST',{requests:[{addSheet:{properties:{title}}}]});await request(p+'/values/'+title+'!A1?valueInputOption=RAW','PUT',{values:[header]})}
}
export async function loadAssets(id:string):Promise<Asset[]>{
 const rows=await optionalTable(id,'Assets',assetHeader),out=new Map<string,Asset>();
 for(const r of rows){if(typeof r[0]!=='string'||typeof r[1]!=='string'||typeof r[2]!=='string'||typeof r[3]!=='boolean'||typeof r[4]!=='boolean')throw new Error('Invalid asset record');out.set(r[0],{id:r[0],name:r[1],kind:r[2],liquid:r[3],active:r[4]})}return [...out.values()];
}
export async function loadAssetValues(id:string):Promise<AssetValue[]>{
 const rows=await optionalTable(id,'AssetValues',valueHeader),out=new Map<string,AssetValue>();
 for(const r of rows){if(typeof r[0]!=='string'||typeof r[1]!=='string'||typeof r[2]!=='string'||!Number.isSafeInteger(r[3])||Number(r[3])<0)throw new Error('Invalid asset valuation');out.set(r[1]+'|'+r[2],{id:r[0],assetId:r[1],date:r[2],amount:Number(r[3])/100})}return [...out.values()];
}
export async function saveAsset(id:string,a:Asset){
 if(!a.name.trim()||!a.kind.trim())throw new Error('Enter an asset name and type');
 const existing=await loadAssets(id);if(existing.some(x=>x.id!==a.id&&x.name.toLowerCase()===a.name.trim().toLowerCase()))throw new Error('Asset name already exists');
 await ensureAssetTable(id,'Assets',assetHeader);await request('/'+encodeURIComponent(id)+'/values/Assets!A1:E:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[a.id,a.name.trim(),a.kind.trim(),a.liquid,a.active]]});
 const check=(await loadAssets(id)).find(x=>x.id===a.id);if(!check||check.name!==a.name.trim()||check.kind!==a.kind.trim()||check.active!==a.active||check.liquid!==a.liquid)throw new Error('Asset verification failed');
 await recordLifecycle(id,'asset',a.id,existing.find(x=>x.id===a.id)?.active,a.active);
}
export async function saveAssetValue(id:string,v:AssetValue){
 const cents=Math.round(v.amount*100);if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||!Number.isFinite(Date.parse(v.date))||new Date(v.date).toISOString().slice(0,10)!==v.date||!Number.isSafeInteger(cents)||cents<0)throw new Error('Invalid valuation date or amount');
 if(!(await loadAssets(id)).some(a=>a.id===v.assetId))throw new Error('Asset not found');
 await ensureAssetTable(id,'AssetValues',valueHeader);await request('/'+encodeURIComponent(id)+'/values/AssetValues!A1:D:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[v.id,v.assetId,v.date,cents]]});
 if(!(await loadAssetValues(id)).some(x=>x.assetId===v.assetId&&x.date===v.date&&x.amount===cents/100))throw new Error('Valuation verification failed');
}
export function assetSummary(assets:Asset[],values:AssetValue[],date:string){
 const rows=assets.filter(a=>a.active).map(a=>({...a,value:values.filter(v=>v.assetId===a.id&&v.date<=date).sort((a,b)=>b.date.localeCompare(a.date))[0]}));
 return {rows,total:rows.reduce((s,a)=>s+(a.value?.amount??0),0),liquid:rows.reduce((s,a)=>s+(a.liquid?a.value?.amount??0:0),0),missing:rows.filter(a=>!a.value).length};
}

export async function exportPrivateDatabase(id:string){
 await validateBudget(id);
 const p='/'+encodeURIComponent(id),info=await request(p+'?fields=sheets.properties.title');
 const titles:string[]=(info.sheets??[]).map((s:{properties:{title:string}})=>s.properties.title);
 const allowed=new Set(['Metadata','Categories','MonthlyBudget','MinimumBudget','Debts','PaymentSchedule','SourceHistory','SourcePlans','SourceSubscriptions','SourceBudget','SourceDebtSnapshots','Setup','Promotions','MonthVisibility','IncomeSchedules','Assets','AssetValues','DebtValues','AccountLifecycle','Subscriptions','BudgetAllocations','AllocationSchedules','SubscriptionBudgetLinks','RentalProperties','TransactionRegister','RentalStatementRows','RentalBudgetSettings','RetirementPlans']);
 if(titles.some(t=>!allowed.has(t)))throw new Error('Backup cannot safely include unknown tables: '+titles.filter(t=>!allowed.has(t)).join(', '));
 const data=await request(p+'/values:batchGet?'+titles.map(t=>'ranges='+encodeURIComponent("'"+t+"'")).join('&')+'&valueRenderOption=UNFORMATTED_VALUE');
 const tables:Record<string,unknown[][]>={};
 titles.forEach((t,i)=>{const rows=data.valueRanges?.[i]?.values;if(rows?.length)tables[t]=rows});
 return {format:'personal-finance-import-v1',exportedAt:new Date().toISOString(),tables};
}

export type DebtValue={id:string;debtId:string;date:string;amount:number};
const debtValueHeader=['id','debt_id','date','amount_cents'];
export async function loadDebtValues(id:string):Promise<DebtValue[]>{
 const rows=await optionalTable(id,'DebtValues',debtValueHeader),out=new Map<string,DebtValue>();
 for(const r of rows){if(typeof r[0]!=='string'||typeof r[1]!=='string'||typeof r[2]!=='string'||!Number.isSafeInteger(r[3])||Number(r[3])<0)throw new Error('Invalid debt valuation');out.set(r[1]+'|'+r[2],{id:r[0],debtId:r[1],date:r[2],amount:Number(r[3])/100})}return [...out.values()];
}
export async function saveDebtValue(id:string,v:DebtValue){
 const cents=Math.round(v.amount*100);if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||!Number.isFinite(Date.parse(v.date))||new Date(v.date).toISOString().slice(0,10)!==v.date||!Number.isSafeInteger(cents)||cents<0)throw new Error('Invalid balance date or amount');
 if(!(await loadDebts(id)).some(d=>d.id===v.debtId))throw new Error('Debt not found');
 await ensureAssetTable(id,'DebtValues',debtValueHeader);
 await request('/'+encodeURIComponent(id)+'/values/DebtValues!A1:D:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[v.id,v.debtId,v.date,cents]]});
 if(!(await loadDebtValues(id)).some(x=>x.debtId===v.debtId&&x.date===v.date&&x.amount===cents/100))throw new Error('Debt balance verification failed');
}

export type LifecycleEvent={kind:'asset'|'debt';accountId:string;date:string;active:boolean};
const lifecycleHeader=['kind','account_id','date','active'];
export async function loadLifecycle(id:string):Promise<LifecycleEvent[]>{
 const rows=await optionalTable(id,'AccountLifecycle',lifecycleHeader);
 return rows.map(r=>{if((r[0]!=='asset'&&r[0]!=='debt')||typeof r[1]!=='string'||typeof r[2]!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r[2])||typeof r[3]!=='boolean')throw new Error('Invalid account lifecycle record');return {kind:r[0],accountId:r[1],date:r[2],active:r[3]}});
}
async function recordLifecycle(id:string,kind:LifecycleEvent['kind'],accountId:string,previous:boolean|undefined,active:boolean){
 if(previous===active)return;
 await ensureAssetTable(id,'AccountLifecycle',lifecycleHeader);
 const date=localDebtDate();
 await request('/'+encodeURIComponent(id)+'/values/AccountLifecycle!A1:D:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[kind,accountId,date,active]]});
}

export function validDatabaseStructure(ranges:any[]):boolean{
 const metadata=ranges[0]?.values, budget=ranges[1]?.values?.[0], categories=ranges[2]?.values?.[0];
 return metadata?.[1]?.[0]==='schema_version'&&metadata?.[1]?.[1]===1&&JSON.stringify(budget)===JSON.stringify(['id','period','category_id','planned_cents','actual_cents','updated_at'])&&JSON.stringify(categories)===JSON.stringify(['id','name','kind','active']);
}
async function freshDatabaseStructure(id:string,auth:string){
 try{
 const result=await networkRequest('/'+encodeURIComponent(id)+'/values:batchGet?ranges=Metadata!A1:B2&ranges=MonthlyBudget!A1:F1&ranges=Categories!A1:D1&valueRenderOption=UNFORMATTED_VALUE','GET',undefined,auth);
 return validDatabaseStructure(result.valueRanges??[]);
 }catch(e){if(e instanceof Error&&/Sheets request failed \((400|403|404)\)/.test(e.message))return false;throw e}
}
export async function discoverDatabases():Promise<{id:string;name:string}[]>{
 if(!demoOriginAllowed()||!token||Date.now()>=expires)throw new Error('Connect Google again.');
 const auth=token,candidates:{id:string;name:string}[]=[],files:{id:string;name:string}[]=[];let page='';
 do{
 const params=new URLSearchParams({q:"trashed = false and mimeType = 'application/vnd.google-apps.spreadsheet'",fields:'nextPageToken,files(id,name)',pageSize:'100'});
 if(page)params.set('pageToken',page);
 const res=await fetch('https://www.googleapis.com/drive/v3/files?'+params,{headers:{Authorization:'Bearer '+auth},cache:'no-store'});
 if(!res.ok)throw new Error('Database discovery failed ('+res.status+')');
 const data=await res.json();if(token!==auth)throw new Error('Google connection changed');
 for(const file of data.files??[])if(typeof file.id==='string'&&typeof file.name==='string')candidates.push({id:file.id,name:file.name});
 page=data.nextPageToken??'';
 }while(page);
 for(let i=0;i<candidates.length;i+=4){
 const batch=candidates.slice(i,i+4);
 const checks=await Promise.all(batch.map(file=>freshDatabaseStructure(file.id,auth)));
 if(token!==auth)throw new Error('Google connection changed');
 files.push(...batch.filter((_,j)=>checks[j]));
 }
 return files.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}

export async function saveHistoricalLifecycle(id:string,event:LifecycleEvent){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(event.date)||!Number.isFinite(Date.parse(event.date))||new Date(event.date).toISOString().slice(0,10)!==event.date||event.date>=localDebtDate())throw new Error('Choose a valid historical date before today');
 const accounts=event.kind==='asset'?await loadAssets(id):await loadDebts(id);
 if(!accounts.some(a=>a.id===event.accountId))throw new Error('Account not found');
 await ensureAssetTable(id,'AccountLifecycle',lifecycleHeader);
 await request('/'+encodeURIComponent(id)+'/values/AccountLifecycle!A1:D:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[event.kind,event.accountId,event.date,event.active]]});
 const check=(await loadLifecycle(id)).filter(e=>e.kind===event.kind&&e.accountId===event.accountId&&e.date===event.date).at(-1);
 if(!check||check.active!==event.active)throw new Error('Historical status verification failed');
}

export function hasRecordedActual(rows:Pick<BudgetRow,'kind'|'recorded'|'includedIn'>[],kind:'income'|'expense'|'cashflow'):boolean{
 const income=rows.some(r=>r.kind==='income'&&r.recorded===true),expense=rows.some(r=>r.kind==='expense'&&!r.includedIn&&r.recorded===true);
 return kind==='income'?income:kind==='expense'?expense:income&&expense;
}

export function recordedAmount(total:number,count:number):number|null{return count>0?total:null}
export function recordedNet(income:number|null,expenses:number|null):number|null{return income===null||expenses===null?null:Math.round((income-expenses)*100)/100}
export function recordedSum(values:(number|null)[]):number|null{return recordedAmount(values.reduce<number>((sum,v)=>sum+Math.round((v??0)*100),0)/100,values.filter(v=>v!==null).length)}

export type Subscription={id:string;name:string;amount:number;frequency:'monthly'|'quarterly'|'annual';renewal:string;active:boolean};
const subscriptionHeader=['id','name','amount_cents','frequency','renewal','active'];
export function annualSubscriptionCost(s:Subscription){return Math.round(s.amount*100)*({monthly:12,quarterly:4,annual:1}[s.frequency])/100}
export function validSubscription(s:Subscription){return !!s.id&&!!s.name.trim()&&Number.isSafeInteger(Math.round(s.amount*100))&&s.amount>=0&&['monthly','quarterly','annual'].includes(s.frequency)&&/^\d{4}-\d{2}-\d{2}$/.test(s.renewal)&&Number.isFinite(Date.parse(s.renewal))&&new Date(s.renewal).toISOString().slice(0,10)===s.renewal&&typeof s.active==='boolean'}
type SubscriptionRevision=Subscription & {savedAt:string|null};

async function loadSubscriptionRevisions(id:string):Promise<SubscriptionRevision[]>{
 const rows=await optionalTable(id,'Subscriptions',subscriptionHeader,7);
 return rows.map(r=>{
  const revision={id:r[0],name:r[1],amount:Number(r[2])/100,frequency:r[3],renewal:r[4],active:r[5],savedAt:typeof r[6]==='string'&&Number.isFinite(Date.parse(r[6]))?r[6]:null} as SubscriptionRevision;
  if(typeof r[0]!=='string'||typeof r[1]!=='string'||!Number.isSafeInteger(r[2])||!validSubscription(revision))throw new Error('Invalid subscription record');
  return revision;
 });
}

export async function loadSubscriptions(id:string):Promise<Subscription[]>{
 const revisions=await loadSubscriptionRevisions(id);
 return [...new Map(revisions.map(({savedAt,...subscription})=>[subscription.id,subscription])).values()];
}

export type SubscriptionChange={savedAt:string|null;description:string};

export function subscriptionHistory(revisions:SubscriptionRevision[],id:string):SubscriptionChange[]{
 const changes:SubscriptionChange[]=[];
 let previous:SubscriptionRevision|undefined;
 for(const revision of revisions){
  if(revision.id!==id)continue;
  if(previous){
   if(previous.amount!==revision.amount||previous.frequency!==revision.frequency){
    const charge=(s:Subscription)=>'$'+s.amount.toFixed(2)+' '+s.frequency;
    changes.push({savedAt:revision.savedAt,description:'Charge changed from '+charge(previous)+' to '+charge(revision)});
   }
   if(previous.active!==revision.active){
    changes.push({savedAt:revision.savedAt,description:revision.active?'Reactivated':'Marked inactive'});
   }
  }
  previous=revision;
 }
 return changes.reverse();
}

export async function loadSubscriptionHistory(database:string,id:string){
 return subscriptionHistory(await loadSubscriptionRevisions(database),id);
}
export async function saveSubscription(id:string,s:Subscription){
 if(!validSubscription(s))throw new Error('Enter a valid subscription name, amount, frequency and renewal date.');
 await ensureAssetTable(id,'Subscriptions',subscriptionHeader);
 await request('/'+encodeURIComponent(id)+'/values/Subscriptions!A1:G:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[s.id,s.name.trim(),Math.round(s.amount*100),s.frequency,s.renewal,s.active,new Date().toISOString()]]});
 const check=(await loadSubscriptions(id)).find(x=>x.id===s.id);
 if(!check||check.name!==s.name.trim()||check.amount!==Math.round(s.amount*100)/100||check.frequency!==s.frequency||check.renewal!==s.renewal||check.active!==s.active)throw new Error('Subscription verification failed');
}

export function subscriptionDate(anchor:string,months:number){
 const [y,m,d]=anchor.split('-').map(Number),index=y*12+m-1+months,year=Math.floor(index/12),month=index%12;
 const day=Math.min(d,new Date(Date.UTC(year,month+1,0)).getUTCDate());
 return String(year).padStart(4,'0')+'-'+String(month+1).padStart(2,'0')+'-'+String(day).padStart(2,'0');
}
export function nextSubscriptionRenewal(s:Subscription,today:string){
 if(!s.active||s.renewal>=today)return s.renewal;
 const step={monthly:1,quarterly:3,annual:12}[s.frequency];
 const [y,m]=today.split('-').map(Number),[ay,am]=s.renewal.split('-').map(Number);
 let cycles=Math.max(0,Math.floor(((y-ay)*12+m-am)/step));
 while(subscriptionDate(s.renewal,cycles*step)<today)cycles++;
 return subscriptionDate(s.renewal,cycles*step);
}
export function upcomingSubscriptionCharges(rows:Subscription[],today:string,days=30){
 const end=new Date(today+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+days);
 const until=end.toISOString().slice(0,10),out:{id:string;name:string;date:string;amount:number}[]=[];
 for(const s of rows.filter(x=>x.active)){
 const step={monthly:1,quarterly:3,annual:12}[s.frequency],first=nextSubscriptionRenewal(s,today);
 const [y,m]=first.split('-').map(Number),[ay,am]=s.renewal.split('-').map(Number);
 for(let offset=(y-ay)*12+m-am;;offset+=step){const date=subscriptionDate(s.renewal,offset);if(date>=until)break;out.push({id:s.id,name:s.name,date,amount:s.amount})}
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name));
}

export type BudgetAllocation={id:string;parentId:string;period:string;name:string;planned:number;actual:number|null;active:boolean};
const allocationHeader=['id','parent_id','period','name','planned_cents','actual_cents','active'];
export function allocationSummary(rows:BudgetAllocation[],parentPlanned:number,parentActual:number|null){
 const active=rows.filter(r=>r.active),planned=active.reduce((n,r)=>n+Math.round(r.planned*100),0)/100,recorded=active.filter(r=>r.actual!==null),actual=recorded.reduce((n,r)=>n+Math.round(r.actual!*100),0)/100;
 return {planned,actual:recorded.length?actual:null,remaining:Math.round((parentPlanned-planned)*100)/100,actualRemaining:parentActual===null||!recorded.length?null:Math.round((parentActual-actual)*100)/100,recorded:recorded.length,count:active.length};
}
export async function loadBudgetAllocations(id:string):Promise<BudgetAllocation[]>{
 const rows=await optionalTable(id,'BudgetAllocations',allocationHeader),out=new Map<string,BudgetAllocation>();
 for(const r of rows){if(typeof r[0]!=='string'||typeof r[1]!=='string'||typeof r[2]!=='string'||typeof r[3]!=='string'||!Number.isSafeInteger(r[4])||Number(r[4])<0||(!(r[5]===''||r[5]==null)&&(!Number.isSafeInteger(r[5])||Number(r[5])<0))||typeof r[6]!=='boolean')throw new Error('Invalid budget allocation');out.set(r[0],{id:r[0],parentId:r[1],period:r[2],name:r[3],planned:Number(r[4])/100,actual:r[5]===''||r[5]==null?null:Number(r[5])/100,active:r[6]})}
 return [...out.values()];
}
export async function saveBudgetAllocation(id:string,a:BudgetAllocation){
 const cents=Math.round(a.planned*100),actual=a.actual===null?'':Math.round(a.actual*100);
 if(!a.id||!a.name.trim()||!/^\d{4}-(0[1-9]|1[0-2])$/.test(a.period)||!Number.isSafeInteger(cents)||cents<0||(actual!==''&&(!Number.isSafeInteger(actual)||actual<0)))throw new Error('Enter valid allocation amounts and name.');
 if(!(await listCategories(id)).some(c=>c.id===a.parentId&&c.kind==='expense'))throw new Error('Expense parent not found');
 const allocations=await loadBudgetAllocations(id);
 const existing=allocations.find(r=>r.id===a.id);
 const rows=await loadMonth(id,a.period);
 if(rows.some(row=>row.includedIn===a.parentId)){
  const schedules=await loadAllocationSchedules(id);
  validateIncludedExpenses(rows,allocationsForMonth([...allocations.filter(row=>row.id!==a.id),a],schedules,a.period));
 }
 if(existing&&(existing.parentId!==a.parentId||existing.period!==a.period))throw new Error('Allocation parent and month cannot change');
 await ensureAssetTable(id,'BudgetAllocations',allocationHeader);
 await request('/'+encodeURIComponent(id)+'/values/BudgetAllocations!A1:G:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[a.id,a.parentId,a.period,a.name.trim(),cents,actual,a.active]]});
 const check=(await loadBudgetAllocations(id)).find(r=>r.id===a.id);
 if(!check||check.name!==a.name.trim()||check.planned!==cents/100||check.actual!==(actual===''?null:actual/100)||check.active!==a.active)throw new Error('Allocation verification failed');
}

export type SubscriptionBudgetLink={subscriptionId:string;mode:'tracking'|'standalone'|'included';categoryId:string};
const subscriptionLinkHeader=['subscription_id','mode','category_id'];
export async function loadSubscriptionBudgetLinks(id:string):Promise<SubscriptionBudgetLink[]>{
 const rows=await optionalTable(id,'SubscriptionBudgetLinks',subscriptionLinkHeader),out=new Map<string,SubscriptionBudgetLink>();
 for(const r of rows){if(typeof r[0]!=='string'||!['tracking','standalone','included'].includes(String(r[1]))||(r[1]!=='tracking'&&typeof r[2]!=='string'))throw new Error('Invalid subscription budget link');out.set(r[0],{subscriptionId:r[0],mode:r[1] as SubscriptionBudgetLink['mode'],categoryId:String(r[2]??'')})}return [...out.values()];
}
export async function saveSubscriptionBudgetLink(id:string,link:SubscriptionBudgetLink){
 if(!(await loadSubscriptions(id)).some(s=>s.id===link.subscriptionId))throw new Error('Subscription not found');
 if(!['tracking','standalone','included'].includes(link.mode))throw new Error('Invalid budget treatment');
 if(link.mode!=='tracking'&&!(await listCategories(id)).some(c=>c.id===link.categoryId&&c.kind==='expense'&&c.active))throw new Error('Select an active expense category');
 const category=link.mode==='tracking'?'':link.categoryId;
 await ensureAssetTable(id,'SubscriptionBudgetLinks',subscriptionLinkHeader);
 await request('/'+encodeURIComponent(id)+'/values/SubscriptionBudgetLinks!A1:C:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[link.subscriptionId,link.mode,category]]});
 const check=(await loadSubscriptionBudgetLinks(id)).find(x=>x.subscriptionId===link.subscriptionId);if(!check||check.mode!==link.mode||check.categoryId!==category)throw new Error('Budget link verification failed');
}
export function subscriptionMonthCharges(rows:Subscription[],links:SubscriptionBudgetLink[],period:string){
 const [y,m]=period.split('-').map(Number),days=new Date(Date.UTC(y,m,0)).getUTCDate();
 return upcomingSubscriptionCharges(rows,period+'-01',days).flatMap(charge=>{const link=links.find(l=>l.subscriptionId===charge.id);return link&&link.mode!=='tracking'?[{...charge,categoryId:link.categoryId,mode:link.mode}]:[]});
}

export type AllocationSchedule={id:string;parentId:string;start:string;end:string;name:string;planned:number};
const allocationScheduleHeader=['id','parent_id','start_month','end_before_month','name','planned_cents'];
const allocationMonth=/^\d{4}-(0[1-9]|1[0-2])$/;

export function scheduledAllocationId(schedule:AllocationSchedule,period:string){
 return 'schedule:'+schedule.id+':'+period;
}

export function allocationsForMonth(rows:BudgetAllocation[],schedules:AllocationSchedule[],period:string):BudgetAllocation[]{
 const month=rows.filter(row=>row.period===period);
 const savedIds=new Set(month.map(row=>row.id));
 for(const schedule of schedules){
  const id=scheduledAllocationId(schedule,period);
  if(period<schedule.start||(schedule.end&&period>=schedule.end)||savedIds.has(id))continue;
  month.push({id,parentId:schedule.parentId,period,name:schedule.name,planned:schedule.planned,actual:null,active:true});
 }
 return month;
}

export async function loadAllocationSchedules(id:string):Promise<AllocationSchedule[]>{
 const rows=await optionalTable(id,'AllocationSchedules',allocationScheduleHeader);
 const schedules=new Map<string,AllocationSchedule>();
 for(const [key,parentId,start,end,name,cents] of rows){
  if(typeof key!=='string'||typeof parentId!=='string'||typeof start!=='string'||!allocationMonth.test(start)||typeof end!=='string'||(end&&(!allocationMonth.test(end)||end<start))||typeof name!=='string'||!Number.isSafeInteger(cents)||Number(cents)<0)throw new Error('Invalid allocation schedule');
  schedules.set(key,{id:key,parentId,start,end,name,planned:Number(cents)/100});
 }
 return [...schedules.values()];
}

export async function saveAllocationSchedule(id:string,schedule:AllocationSchedule){
 const {id:key,parentId,start,end}=schedule;
 const name=schedule.name.trim(),cents=Math.round(schedule.planned*100);
 if(!key||!name||!allocationMonth.test(start)||(end&&(!allocationMonth.test(end)||end<start))||!Number.isSafeInteger(cents)||cents<0)throw new Error('Enter a valid monthly allocation.');
 if(!(await listCategories(id)).some(category=>category.id===parentId&&category.kind==='expense'))throw new Error('Expense parent not found');
 if(!end){
  const rows=await loadMonth(id,start);
  if(rows.some(row=>row.includedIn===parentId)){
   const [allocations,schedules]=await Promise.all([loadBudgetAllocations(id),loadAllocationSchedules(id)]);
   validateIncludedExpenses(rows,allocationsForMonth(allocations,[...schedules.filter(row=>row.id!==key),schedule],start));
  }
 }
 await ensureAssetTable(id,'AllocationSchedules',allocationScheduleHeader);
 await request('/'+encodeURIComponent(id)+'/values/AllocationSchedules!A1:F:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[key,parentId,start,end,name,cents]]});
 const saved=(await loadAllocationSchedules(id)).find(row=>row.id===key);
 if(!saved||saved.parentId!==parentId||saved.start!==start||saved.end!==end||saved.name!==name||saved.planned!==cents/100)throw new Error('Allocation schedule verification failed');
}

export type RentalProperty={id:string;name:string;active:boolean};
const rentalPropertyHeader=['id','name','active'];
export async function loadRentalProperties(database:string):Promise<RentalProperty[]>{
 const rows=await optionalTable(database,'RentalProperties',rentalPropertyHeader);
 const latest=new Map<string,RentalProperty>();
 for(const [id,name,active] of rows){
  if(typeof id!=='string'||typeof name!=='string'||typeof active!=='boolean')throw new Error('Invalid rental property');
  latest.set(id,{id,name,active});
 }
 return [...latest.values()];
}
export async function saveRentalProperty(database:string,property:RentalProperty){
 const name=property.name.trim();
 if(!name||name.length>100)throw new Error('Enter a property name of 1–100 characters.');
 const properties=await loadRentalProperties(database);
 if(properties.some(row=>row.id!==property.id&&row.name.toLowerCase()===name.toLowerCase()))
  throw new Error('A property already has that name.');
 await ensureAssetTable(database,'RentalProperties',rentalPropertyHeader);
 await request('/'+encodeURIComponent(database)+'/values/RentalProperties!A1:C:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[property.id,name,property.active]]});
}

export type LedgerEntry={id:string;date:string;name:string;account:string;kind:'income'|'expense'|'transfer';amount:number;categoryId:string;propertyId:string;cleared:boolean;active:boolean};
const ledgerHeader=['id','date','description','account','kind','amount_cents','category_id','property_id','cleared','active'];
function validLedgerEntry(row:LedgerEntry){
 return !!row.id&&/^\d{4}-\d{2}-\d{2}$/.test(row.date)&&Number.isFinite(Date.parse(row.date))&&new Date(row.date).toISOString().slice(0,10)===row.date&&
  !!row.name.trim()&&!!row.account.trim()&&['income','expense','transfer'].includes(row.kind)&&
  Number.isSafeInteger(Math.round(row.amount*100))&&row.amount>0&&typeof row.cleared==='boolean'&&typeof row.active==='boolean';
}
export async function loadLedger(database:string):Promise<LedgerEntry[]>{
 const rows=await optionalTable(database,'TransactionRegister',ledgerHeader);
 const latest=new Map<string,LedgerEntry>();
 for(const [id,date,name,account,kind,cents,category,property,cleared,active] of rows){
  const entry={id,date,name,account,kind,amount:Number(cents)/100,categoryId:category??'',propertyId:property??'',cleared,active} as LedgerEntry;
  if(typeof id!=='string'||typeof date!=='string'||typeof name!=='string'||typeof account!=='string'||typeof entry.categoryId!=='string'||typeof entry.propertyId!=='string'||!Number.isSafeInteger(cents)||!validLedgerEntry(entry))throw new Error('Invalid transaction record');
  latest.set(entry.id,entry);
 }
 return [...latest.values()].filter(row=>row.active);
}
export async function saveLedgerEntry(database:string,entry:LedgerEntry){
 if(!validLedgerEntry(entry))throw new Error('Enter a valid transaction date, description, account, and positive amount.');
 if(entry.kind==='transfer'&&(entry.categoryId||entry.propertyId))throw new Error('Transfers cannot have a budget category or rental property.');
 if(entry.categoryId&&!(await listCategories(database)).some(row=>row.id===entry.categoryId&&row.kind===entry.kind))throw new Error('Select a matching budget category.');
 if(entry.propertyId&&!(await loadRentalProperties(database)).some(row=>row.id===entry.propertyId))throw new Error('Rental property unavailable.');
 await ensureAssetTable(database,'TransactionRegister',ledgerHeader);
 await request('/'+encodeURIComponent(database)+'/values/TransactionRegister!A1:J:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[entry.id,entry.date,entry.name.trim(),entry.account.trim(),entry.kind,Math.round(entry.amount*100),entry.categoryId,entry.propertyId,entry.cleared,entry.active]]});
}

export function rentalCashFlow(entries:LedgerEntry[],propertyId:string){
 let income=0,expenses=0;
 for(const entry of entries){
  if(!entry.active||entry.propertyId!==propertyId)continue;
  if(entry.kind==='income')income+=Math.round(entry.amount*100);
  if(entry.kind==='expense')expenses+=Math.round(entry.amount*100);
 }
 return {income:income/100,expenses:expenses/100,net:(income-expenses)/100};
}

export function reconcileLedger(entries:LedgerEntry[],budget:BudgetRow[]){
 const byCategory=new Map<string,{total:number;pending:number}>();
 let uncategorized=0;
 for(const entry of entries){
  if(!entry.active||entry.kind==='transfer')continue;
  const category=budget.find(row=>row.id===entry.categoryId&&row.kind===entry.kind);
  if(!category){uncategorized++;continue;}
  // Charges assigned to an included category contribute to its parent's comparison.
  for(const id of new Set([category.includedIn||category.id,category.id])){
   const group=byCategory.get(id)??{total:0,pending:0};
   if(entry.cleared)group.total+=Math.round(entry.amount*100);
   else group.pending++;
   byCategory.set(id,group);
  }
 }
 const rows=budget.filter(row=>row.recorded||byCategory.has(row.id)).map(row=>{
  const {total,pending}=byCategory.get(row.id)??{total:0,pending:0};
  return {...row,clearedTotal:total/100,pending,difference:row.recorded?(Math.round(row.actual*100)-total)/100:null};
 });
 return {rows,uncategorized};
}

export function parseLegacySubscriptions(rows:unknown[][]){
 const normalize=(value:unknown)=>String(value??'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');
 const header=(rows[0]??[]).map(normalize);
 const col=(...names:string[])=>header.findIndex(value=>names.includes(value));
 const name=col('name','subscription','subscriptionname','service','merchant');
 const amount=col('amountcents','pricecents','amount','price','cost','charge','monthlycost');
 const frequency=col('frequency','cadence','billingfrequency','interval');
 const renewal=col('renewal','renewaldate','nextdate','nextrenewal','nextbillingdate');
 const status=col('active','status');
 const supported=name>=0&&amount>=0&&renewal>=0&&(frequency>=0||header[amount]==='monthlycost');
 const candidates:Subscription[]=[];
 let skipped=0;
 for(const [index,row] of rows.slice(1).entries()){
  if(!row.some(value=>value!==''&&value!=null))continue;
  const charge=String(row[amount]??'').trim().replace(/[$,]/g,'');
  const cadence=normalize(row[frequency]);
  const state=normalize(row[status]);
  const subscription={
   id:'legacy-subscription-'+(index+2),
   name:String(row[name]??'').trim(),
   amount:Number(charge)/(header[amount]?.endsWith('cents')?100:1),
   frequency:({monthly:'monthly',quarterly:'quarterly',annual:'annual',annually:'annual',yearly:'annual'} as Record<string,Subscription['frequency']>)[cadence]??(header[amount]==='monthlycost'?'monthly':''),
   renewal:String(row[renewal]??'').trim(),
   active:!['false','inactive','cancelled','canceled'].includes(state)
  } as Subscription;
  if(!supported||!charge||!['','active','true','false','inactive','cancelled','canceled'].includes(state)||!validSubscription(subscription)){skipped++;continue;}
  candidates.push(subscription);
 }
 return {candidates,skipped,supported};
}

export async function loadLegacySubscriptionCandidates(database:string){
 const path='/'+encodeURIComponent(database);
 const info=await request(path+'?fields=sheets.properties.title');
 const exists=(info.sheets??[]).some((sheet:{properties:{title:string}})=>sheet.properties.title==='SourceSubscriptions');
 if(!exists)return {...parseLegacySubscriptions([]),exists};
 // FORMATTED_VALUE preserves displayed details in legacy sheets, including ISO dates.
 const result=await request(path+'/values/SourceSubscriptions?valueRenderOption=FORMATTED_VALUE');
 return {...parseLegacySubscriptions(result.values??[]),exists};
}

export type SavedStatementRow=StatementRow & {id:string};
const rentalStatementHeader=['id','date','kind','party','property','description','status','amount_cents'];
export async function loadRentalStatementRows(database:string):Promise<SavedStatementRow[]>{
 const rows=await optionalTable(database,'RentalStatementRows',rentalStatementHeader);
 const latest=new Map<string,SavedStatementRow>();
 for(const [id,date,kind,party,property,description,status,cents] of rows){
  if(typeof id!=='string'||typeof date!=='string'||typeof kind!=='string'||typeof property!=='string'||!Number.isSafeInteger(cents))throw new Error('Invalid rental statement row.');
  latest.set(id,{id,date,kind:kind as StatementRow['kind'],party:String(party??''),property,description:String(description??''),status:String(status??''),cents:Number(cents)});
 }
 return [...latest.values()];
}
export async function saveRentalStatementRows(database:string,rows:SavedStatementRow[]){
 const existing=new Map((await loadRentalStatementRows(database)).map(row=>[row.id,row]));
 const updates=rows.filter(row=>existing.get(row.id)?.status!==row.status||!existing.has(row.id));
 if(!updates.length)return;
 await ensureAssetTable(database,'RentalStatementRows',rentalStatementHeader);
 await request('/'+encodeURIComponent(database)+'/values/RentalStatementRows!A1:H:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:updates.map(row=>[row.id,row.date,row.kind,row.party,row.property,row.description,row.status,row.cents])});
}

export async function deleteRentalStatementRow(database:string,id:string){
 await removeRows(database,await deletionRows(database,'RentalStatementRows',row=>row[0]===id));
}

export async function deleteRentalPropertyHistory(database:string,name:string,scope:'legacy'|'all'){
 const property=(await loadRentalProperties(database)).find(row=>row.name===name);
 const [catalog,ledger,statements]=await Promise.all([
  property?deletionRows(database,'RentalProperties',row=>row[0]===property.id):[],
  property?deletionRows(database,'TransactionRegister',row=>row[7]===property.id,8):[],
  scope==='all'?deletionRows(database,'RentalStatementRows',row=>row[4]===name):[]
 ]);
 await removeRows(database,[...catalog,...ledger,...statements]);
}

export async function deleteLegacyRentalEntry(database:string,id:string){
 await removeRows(database,await deletionRows(database,'TransactionRegister',row=>row[0]===id&&typeof row[7]==='string'&&!!row[7],8));
}

const rentalBudgetSettingsHeader=['contribution_category_id','disbursement_category_id'];
export type RentalBudgetCategories={expenseId:string;incomeId:string};
export async function loadRentalBudgetCategories(database:string):Promise<RentalBudgetCategories>{
 const rows=await optionalTable(database,'RentalBudgetSettings',rentalBudgetSettingsHeader.slice(0,1),2);
 return {expenseId:String(rows[0]?.[0]??''),incomeId:String(rows[0]?.[1]??'')};
}
export async function saveRentalBudgetCategories(database:string,{expenseId,incomeId}:RentalBudgetCategories){
 const categories=await listCategories(database);
 if((expenseId&&!categories.some(row=>row.id===expenseId&&row.kind==='expense'&&row.active))||
    (incomeId&&!categories.some(row=>row.id===incomeId&&row.kind==='income'&&row.active)))
  throw new Error('Select active budget categories for owner transfers.');
 await ensureAssetTable(database,'RentalBudgetSettings',rentalBudgetSettingsHeader);
 await request('/'+encodeURIComponent(database)+'/values/RentalBudgetSettings!A1:B2?valueInputOption=RAW','PUT',{values:[rentalBudgetSettingsHeader,[expenseId,incomeId]]});
 const saved=await loadRentalBudgetCategories(database);
 if(saved.expenseId!==expenseId||saved.incomeId!==incomeId)throw new Error('Could not verify the owner transfer categories.');
}

const retirementPlanHeader=['id','plan_json','active'];
export async function loadRetirementPlans(database:string):Promise<RetirementPlan[]>{
 const rows=await optionalTable(database,'RetirementPlans',retirementPlanHeader);
 const plans=new Map<string,RetirementPlan>();
 for(const [id,payload,active] of rows){
  if(typeof id!=='string'||typeof payload!=='string'||typeof active!=='boolean')throw new Error('Invalid retirement plan record.');
  if(!active){plans.delete(id);continue}
  const plan=JSON.parse(payload) as RetirementPlan;
  if(plan.id!==id||!Array.isArray(plan.items))throw new Error('Invalid retirement plan record.');
  plans.set(id,plan);
 }
 return [...plans.values()];
}
export async function saveRetirementPlan(database:string,plan:RetirementPlan,active=true){
 const payload=JSON.stringify(plan);
 if(!plan.id||payload.length>49000)throw new Error('This retirement plan is too large to save.');
 await ensureAssetTable(database,'RetirementPlans',retirementPlanHeader);
 await request('/'+encodeURIComponent(database)+'/values/RetirementPlans!A1:C:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[plan.id,payload,active]]});
 const saved=(await loadRetirementPlans(database)).find(row=>row.id===plan.id);
 if(active?JSON.stringify(saved)!==payload:!!saved)throw new Error('Could not verify the retirement plan change.');
}

export async function importBankEntries(database:string,entries:LedgerEntry[]){
 if(!entries.length||entries.some(row=>!validLedgerEntry(row)||row.propertyId||!row.active))throw new Error('Check the selected transactions and account name.');
 const categories=await listCategories(database);
 for(const row of entries){
  if(row.categoryId&&!categories.some(category=>category.active&&category.id===row.categoryId&&category.kind===row.kind))
   throw new Error('A selected category is unavailable. Refresh and review the import.');
 }
 const ids=new Set((await loadLedger(database)).map(row=>row.id));
 const values=entries.filter(row=>!ids.has(row.id)).map(row=>[
  row.id,row.date,row.name,row.account,row.kind,Math.round(row.amount*100),row.categoryId,'',row.cleared,true
 ]);
 if(values.length){
  await ensureAssetTable(database,'TransactionRegister',ledgerHeader);
  await request('/'+encodeURIComponent(database)+'/values/TransactionRegister!A1:J:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values});
 }
 const verified=await loadLedger(database);
 const saved=new Set(verified.map(row=>row.id));
 if(entries.some(row=>!saved.has(row.id)))throw new Error('Import verification failed. Retry the same selection.');
 return verified;
}
