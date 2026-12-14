import {useEffect,useState} from 'react';
import {cashFlowForecast,forecastMonths} from './forecast';
import {loadDebts,loadSchedule,loadYear,type AnnualMonth,type Debt,type ScheduleEvent} from './google';
import {MonthToolbar} from './month-toolbar';

const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const money=(amount:number)=>currency.format(amount);
const formatMonth=(period:string)=>new Date(period+'-01T12:00:00').toLocaleDateString(undefined,{month:'short',year:'numeric'});
const tone=(value:number)=>value<0?'metric-negative':value>0?'metric-positive':'';
type ForecastData={key:string;plans:AnnualMonth[];debts:Debt[];events:ScheduleEvent[]};

export function ForecastView({database,period,periods}:{database:string;period:string;periods:string[]}){
 const [start,setStart]=useState(period);
 const [includeDebt,setIncludeDebt]=useState(false);
 const [oneTime,setOneTime]=useState<Record<string,number>>({});
 const [data,setData]=useState<ForecastData|null>(null);
 const [error,setError]=useState('');
 const [adjust,setAdjust]=useState(false);
 const year=Number(start.slice(0,4));
 const key=database+':'+year;
 useEffect(()=>{
  if(!database)return;
  let live=true;
  setError('');
  Promise.all([loadYear(database,year),loadYear(database,year+1),loadDebts(database),loadSchedule(database)])
   .then(([first,second,debts,events])=>{if(live)setData({key,plans:[...first,...second],debts,events})})
   .catch(e=>{if(live){setData(null);setError(e instanceof Error?e.message:String(e))}});
  return()=>{live=false};
 },[database,year,key]);
 if(!database)return <article><p>Connect a database in Settings.</p></article>;
 const rows=data?.key===key?cashFlowForecast(forecastMonths(start),data.plans,{
  debts:includeDebt?data.debts:undefined,events:includeDebt?data.events:undefined,oneTime
 }):[];
 const final=rows.at(-1)?.cumulative??0;
 const deficits=rows.filter(row=>row.net<0);
 const lowest=rows.reduce<typeof rows[number]|undefined>((current,row)=>!current||row.net<current.net?row:current,undefined);
 return <section className="finance-view scenario-view forecast-view">
  <MonthToolbar month={start} periods={periods} disabled={false} onChange={month=>{if(month>='1900-01'&&month<='9998-12')setStart(month)}}/>
  {error&&<p role="alert">{error}</p>}
  {!error&&!rows.length&&<p role="status">Loading forecast…</p>}
  {rows.length>0&&<>
   <div className="cards scenario-summary">
    <article><small>12-month cash flow</small><strong className={tone(final)}>{money(final)}</strong></article>
    <article><small>Months with a shortfall</small><strong className={deficits.length?'metric-negative':undefined}>{deficits.length}</strong></article>
    {lowest&&<article><small>Lowest month · {formatMonth(lowest.period)}</small><strong className={tone(lowest.net)}>{money(lowest.net)}</strong></article>}
   </div>
   <article>
    <div className="panel-heading"><h2>Monthly cash flow</h2><button aria-pressed={adjust} onClick={()=>setAdjust(value=>!value)}>{adjust?'Done adjusting':'Adjust forecast'}</button></div>
    <p>Uses planned income and expenses from your Budget, including category defaults for unsaved months. Running cash flow starts at zero.</p>
    {adjust&&<div className="ledger-controls">
     <label><span><input type="checkbox" checked={includeDebt} onChange={e=>setIncludeDebt(e.target.checked)}/> Include debt payments outside Budget</span></label>
     <small>Uses current minimums and scheduled extra payments as estimates. Enable only if these payments are outside your planned expenses.</small>
    </div>}
    {includeDebt&&!adjust&&<p><small>Includes current debt minimums and scheduled extras. Minimums stay flat for this estimate.</small></p>}
    <div className="scenario-table-scroll"><table className="scenario-table forecast-table">
     <thead><tr><th>Month</th><th>Planned income</th><th>Planned expenses</th>{includeDebt&&<th>Additional debt</th>}<th>One-time expenses</th><th>Surplus / shortfall</th><th>Running cash flow</th></tr></thead>
     <tbody>{rows.map(row=><tr key={row.period}>
      <th scope="row">{formatMonth(row.period)}</th><td className="income-value">{money(row.income)}</td><td>{money(row.expenses)}</td>{includeDebt&&<td>{money(row.debt)}</td>}
      <td>{adjust?<input type="number" min="0" max="1000000000" step=".01" aria-label={formatMonth(row.period)+' one-time expenses'} value={oneTime[row.period]??''}
       onChange={e=>{const value=e.target.valueAsNumber;setOneTime(previous=>({...previous,[row.period]:Number.isFinite(value)?Math.max(0,Math.min(1e9,value)):0}))}}/>:money(row.oneTime)}</td>
      <td className={tone(row.net)}>{money(row.net)}</td><td className={tone(row.cumulative)}>{money(row.cumulative)}</td>
     </tr>)}</tbody>
    </table></div>
    {adjust&&<p><small>Adjustments are temporary and stay in Forecast until you leave it.</small></p>}
   </article>
  </>}
 </section>;
}
