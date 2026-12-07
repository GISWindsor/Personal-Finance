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
 await new Promise<void>((resolve,reject)=>{const g=identity();if(!g){reject(new Error('Google identity unavailable'));return}g.accounts.oauth2.initTokenClient({client_id:'596566097709-o1c4q90ge27a6hrp0fen4e782nbf8qd4.apps.googleusercontent.com',scope,callback:r=>{if(!r.access_token||r.error){reject(new Error('Authorization not granted'));return}token=r.access_token;expires=Date.now()+Math.max(0,(r.expires_in??0)-60)*1000;resolve()},error_callback:()=>reject(new Error('Authorization window closed or unavailable'))}).requestAccessToken({prompt:'consent'})});
}
export function disconnect(){const old=token;token=undefined;expires=0;if(old)identity()?.accounts.oauth2.revoke(old,()=>{})}
async function request(path:string,method='GET',body?:unknown){if(!demoOriginAllowed()||!token||Date.now()>=expires)throw new Error('Connect Google again.');const res=await fetch('https://sheets.googleapis.com/v4/spreadsheets'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});if(!res.ok){const detail=await res.json().catch(()=>null);throw new Error('Sheets request failed ('+res.status+'): '+(detail?.error?.message??res.statusText))}return res.json()}
export async function createDemoSheet():Promise<string>{const result=await request('','POST',{properties:{title:'Personal Finance - Synthetic Test'},sheets:[{properties:{title:'Setup'}}]});return result.spreadsheetId}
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
 const v=await request(p+'/values/Metadata!A1:B2?valueRenderOption=UNFORMATTED_VALUE');
 if(v.values?.[1]?.[0]!=='schema_version'||v.values?.[1]?.[1]!==1)throw new Error('Unsupported or incomplete database schema');
 const h=await request(p+'/values/MonthlyBudget!A1:F1');
 if(JSON.stringify(h.values?.[0])!==JSON.stringify(['id','period','category_id','planned_cents','actual_cents','updated_at']))throw new Error('Invalid budget header');
}
export async function loadMonth(id:string,period:string):Promise<DemoRow[]>{
 await validateBudget(id);
 const p='/'+encodeURIComponent(id);
 const result=await request(p+'/values/MonthlyBudget!A2:F?valueRenderOption=UNFORMATTED_VALUE');
 const names=['Housing','Groceries','Utilities','Debt payments'];
 return names.map((name,i)=>{const matches=(result.values??[]).filter((r:unknown[])=>r[1]===period&&r[2]==='cat'+i);const r=matches.at(-1);if(r&&(!Number.isSafeInteger(r[3])||!Number.isSafeInteger(r[4])))throw new Error('Invalid stored amount');return {name,planned:r?r[3]/100:0,actual:r?r[4]/100:0}})
}
export async function saveMonth(id:string,period:string,rows:DemoRow[]){
 await validateBudget(id);
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||rows.length!==4)throw new Error('Invalid budget period or rows');
 const values=rows.map((r,i)=>{const p=Math.round(r.planned*100),a=Math.round(r.actual*100);if(!Number.isSafeInteger(p)||!Number.isSafeInteger(a)||p<0||a<0)throw new Error('Invalid amount');return [period+'-cat'+i,period,'cat'+i,p,a,new Date().toISOString()]});
 const result=await request('/'+encodeURIComponent(id)+'/values/MonthlyBudget!A1:F:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values});if(result.updates?.updatedRows!==4)throw new Error('Expected four saved rows');const verified=await loadMonth(id,period);if(verified.some((r,i)=>Math.round(r.planned*100)!==values[i][3]||Math.round(r.actual*100)!==values[i][4]))throw new Error('Save verification failed: spreadsheet values differ');
}

export async function verifyDatabase(id:string){await validateBudget(id);}
