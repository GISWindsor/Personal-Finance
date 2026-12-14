export type RetirementScenario={
 stopAge:number;
 pensionAge:number;
 pension:number;
 otherIncome:number;
 expenses:number;
};

export function projectRetirement(scenario:RetirementScenario){
 const {stopAge,pensionAge,pension,otherIncome,expenses}=scenario;
 const cents=(value:number)=>Math.round(value*100);
 const bridgeMonths=Math.max(0,(pensionAge-stopAge)*12);
 const monthlyBefore=cents(otherIncome)-cents(expenses);
 const monthlyAfter=monthlyBefore+cents(pension);
 return {
  bridgeMonths,
  monthlyBefore:bridgeMonths?monthlyBefore/100:null,
  bridgeNeeded:Math.max(0,-monthlyBefore)*bridgeMonths/100,
  monthlyAfter:monthlyAfter/100
 };
}
