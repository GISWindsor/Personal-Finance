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
async function request(path:string,method='GET',body?:unknown){if(!demoOriginAllowed()||!token||Date.now()>=expires)throw new Error('Connect Google again.');const res=await fetch('https://sheets.googleapis.com/v4/spreadsheets'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});if(!res.ok)throw new Error('Sheets request failed ('+res.status+')');return res.json()}
export async function createDemoSheet():Promise<string>{const result=await request('','POST',{properties:{title:'Personal Finance - Synthetic Test'},sheets:[{properties:{title:'DemoBudget'}}]});return result.spreadsheetId}
export type DemoRow={name:string;planned:number;actual:number};
export async function writeDemo(id:string,rows:DemoRow[]){await request('/'+encodeURIComponent(id)+'/values/DemoBudget!A1:C5?valueInputOption=RAW','PUT',{values:[['Category','Planned','Actual'],...rows.map(r=>[r.name,r.planned,r.actual])]})}
export async function readDemo(id:string):Promise<DemoRow[]>{const result=await request('/'+encodeURIComponent(id)+'/values/DemoBudget!A2:C5?valueRenderOption=UNFORMATTED_VALUE');return (result.values??[]).map((r:unknown[])=>{if(typeof r[0]!=='string'||typeof r[1]!=='number'||typeof r[2]!=='number'||!Number.isFinite(r[1])||!Number.isFinite(r[2]))throw new Error('Invalid demo budget row');return {name:r[0],planned:r[1],actual:r[2]}})}
