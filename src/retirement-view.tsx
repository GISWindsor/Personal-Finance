import {useState} from 'react';
import {projectRetirement,type RetirementScenario} from './retirement';

const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const money=(value:number)=>currency.format(value);
const tone=(amount:number)=>amount<0?'metric-negative':amount>0?'metric-positive':'';
type ScenarioDraft=Record<keyof RetirementScenario,string>;
const initialDraft=(stopAge:string,pensionAge:string):ScenarioDraft=>({stopAge,pensionAge,pension:'',otherIncome:'',expenses:''});
const fields:{key:keyof RetirementScenario;label:string;age?:boolean;optional?:boolean}[]=[
 {key:'stopAge',label:'Age you stop working',age:true},
 {key:'pensionAge',label:'Age pension starts',age:true},
 {key:'pension',label:'Monthly pension you expect to receive'},
 {key:'otherIncome',label:'Other monthly take-home income',optional:true},
 {key:'expenses',label:'Monthly retirement spending'}
];

function readScenario(draft:ScenarioDraft):RetirementScenario|null{
 const result={} as RetirementScenario;
 for(const field of fields){
  const raw=draft[field.key].trim();
  const value=Number(raw);
  if((!raw&&!field.optional)||!Number.isFinite(value))return null;
  if(field.age?value<1||value>120||!Number.isInteger(value):value<0||value>1e9)return null;
  result[field.key]=value;
 }
 return result;
}

export function RetirementView(){
 const [first,setFirst]=useState(()=>initialDraft('50','55'));
 const [second,setSecond]=useState(()=>initialDraft('55','55'));
 const scenarios=[{name:'Scenario A',draft:first,setDraft:setFirst},{name:'Scenario B',draft:second,setDraft:setSecond}];
 const results=scenarios.map(({draft})=>{
  const scenario=readScenario(draft);
  return scenario?projectRetirement(scenario):null;
 });
 return <section className="finance-view scenario-view retirement-view">
  <article>
   <div className="panel-heading"><h2>Retirement scenarios</h2></div>
   <p>Use whole ages and monthly take-home amounts. Other income and spending apply both before and after the pension begins.</p>
   <div className="cards retirement-inputs">
    {scenarios.map(({name,draft,setDraft})=><div className="retirement-scenario" key={name}>
     <h3>{name}</h3>
     <div className="retirement-fields">
      {fields.map(({key,label,age,optional})=><label key={key}>{label}{optional&&<small>Optional</small>}
       <input type="number" aria-label={name+' '+label} min={age?1:0} max={age?120:1e9} step={age?1:.01}
        placeholder={age?undefined:'0.00'} value={draft[key]} onChange={e=>setDraft(previous=>({...previous,[key]:e.target.value}))}/>
      </label>)}
     </div>
    </div>)}
   </div>
   <small>Estimates stay on this tab. Results use the values you enter and omit inflation, investment returns, taxes, and changes in spending.</small>
  </article>
  <article>
   <h3>Compare cash flow</h3>
   {results.some(result=>!result)&&<p>Enter ages, monthly pension, and monthly spending to calculate each scenario. Enter 0 if there is no pension.</p>}
   <div className="scenario-table-scroll"><table className="scenario-table forecast-table">
    <thead><tr><th scope="col">Measure</th>{scenarios.map(({name})=><th key={name} scope="col">{name}</th>)}</tr></thead>
    <tbody>
     <tr><th scope="row">Months without pension after leaving work</th>{results.map((row,i)=><td key={scenarios[i].name}>{row?.bridgeMonths??'—'}</td>)}</tr>
     <tr><th scope="row">Monthly surplus or shortfall during the gap</th>{results.map((row,i)=><td key={scenarios[i].name} className={tone(row?.monthlyBefore??0)}>{row?.monthlyBefore==null?'—':money(row.monthlyBefore)}</td>)}</tr>
     <tr><th scope="row">Savings needed to cover the gap</th>{results.map((row,i)=><td key={scenarios[i].name} className={row?.bridgeNeeded?'metric-negative':undefined}>{row?money(row.bridgeNeeded):'—'}</td>)}</tr>
     <tr><th scope="row">Monthly surplus or shortfall with pension</th>{results.map((row,i)=><td key={scenarios[i].name} className={tone(row?.monthlyAfter??0)}>{row?money(row.monthlyAfter):'—'}</td>)}</tr>
    </tbody>
   </table></div>
  </article>
 </section>;
}
