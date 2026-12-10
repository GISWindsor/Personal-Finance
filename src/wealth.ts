import type {Asset,AssetValue,Debt} from './google';
export type DebtValue={id:string;debtId:string;date:string;amount:number};
export function allocation(assets:Asset[],values:AssetValue[],date:string){
 const groups=new Map<string,number>();let missing=0;
 for(const a of assets.filter(a=>a.active)){const v=values.filter(v=>v.assetId===a.id&&v.date<=date).sort((a,b)=>b.date.localeCompare(a.date))[0];if(!v){missing++;continue}groups.set(a.kind,(groups.get(a.kind)??0)+Math.round(v.amount*100))}
 return {missing,groups:[...groups].map(([name,cents])=>({name,amount:cents/100})).sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name))};
}
export function wealthHistory(assets:Asset[],values:AssetValue[],debts:Debt[],balances:DebtValue[],today:string){
 const dates=[...new Set([...values.map(v=>v.date),...balances.map(v=>v.date),today])].filter(d=>d<=today).sort();
 return dates.map(date=>{
 const av=assets.filter(a=>a.active).map(a=>values.filter(v=>v.assetId===a.id&&v.date<=date).sort((a,b)=>b.date.localeCompare(a.date))[0]);
 const dv=debts.filter(d=>d.active).map(d=>balances.filter(v=>v.debtId===d.id&&v.date<=date).sort((a,b)=>b.date.localeCompare(a.date))[0]);
 const a=av.length&&av.every(Boolean)?av.reduce((s,v)=>s+Math.round(v.amount*100),0)/100:null;
 const d=date===today?debts.filter(d=>d.active).reduce((s,d)=>s+Math.round(d.balance*100),0)/100:dv.length&&dv.every(Boolean)?dv.reduce((s,v)=>s+Math.round(v.amount*100),0)/100:null;
 return {date,assets:a,liabilities:d,net:a!==null&&d!==null?Math.round((a-d)*100)/100:null};
 });
}
