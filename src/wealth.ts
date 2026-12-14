import type {Asset,AssetValue,Debt,LifecycleEvent} from './google';
export type DebtValue={id:string;debtId:string;date:string;amount:number};
export function allocation(assets:Asset[],values:AssetValue[],date:string){
 const groups=new Map<string,number>();let missing=0;
 for(const a of assets.filter(a=>a.active)){const v=values.filter(v=>v.assetId===a.id&&v.date<=date).sort((a,b)=>b.date.localeCompare(a.date))[0];if(!v){missing++;continue}groups.set(a.kind,(groups.get(a.kind)??0)+Math.round(v.amount*100))}
 return {missing,groups:[...groups].map(([name,cents])=>({name,amount:cents/100})).sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name))};
}
export function wealthHistory(assets:Asset[],values:AssetValue[],debts:Debt[],balances:DebtValue[],today:string,events:LifecycleEvent[]=[]){
 const dates=[...new Set([...values.map(v=>v.date),...balances.map(v=>v.date),...events.map(v=>v.date),today])].filter(d=>d<=today).sort();
 function included(kind:'asset'|'debt',id:string,active:boolean,date:string){
 if(date===today)return active;
 const changes=events.filter(e=>e.kind===kind&&e.accountId===id).sort((a,b)=>a.date.localeCompare(b.date));
 const past=changes.filter(e=>e.date<=date).at(-1);
 if(past)return past.active;
 if(changes.length){if(!changes[0].active)return true;return kind==='asset'?values.some(v=>v.assetId===id&&v.date<=date):balances.some(v=>v.debtId===id&&v.date<=date);}
 return active;
 }
 return dates.map(date=>{
 const av=assets.filter(a=>included('asset',a.id,a.active,date)).map(a=>values.filter(v=>v.assetId===a.id&&v.date<=date).sort((a,b)=>b.date.localeCompare(a.date))[0]);
 const dv=debts.filter(d=>included('debt',d.id,d.active,date)).map(d=>balances.filter(v=>v.debtId===d.id&&v.date<=date).sort((a,b)=>b.date.localeCompare(a.date))[0]);
 const a=(av.length>0||assets.length>0)&&av.every(Boolean)?av.reduce((s,v)=>s+Math.round(v.amount*100),0)/100:null;
 const d=date===today?debts.filter(d=>d.active).reduce((s,d)=>s+Math.round(d.balance*100),0)/100:dv.every(Boolean)?dv.reduce((s,v)=>s+Math.round(v.amount*100),0)/100:null;
 return {date,assets:a,liabilities:d,net:a!==null&&d!==null?Math.round((a-d)*100)/100:null};
 });
}
