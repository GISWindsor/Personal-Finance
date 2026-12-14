import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAppFolioStatement,ownerTransferTotals,statementRowIds} from '../src/appfolio.ts';

const columns=[20,100,180,270,360,490,630];
const line=(y,values)=>values.flatMap((text,i)=>text?[{text,x:columns[i],y}]:[]);
const header=line(20,['Date','Type','Party','Property','Description','Status','Amount']);

test('AppFolio import preserves wrapped descriptions across page breaks and owner transfer directions',()=>{
 const pages=[
  [...header,...line(40,['12/08/2026','Disbursement','Owner','Rental','December transfer','Completed','-371.49']),
   ...line(60,['12/02/2026','Cash Out','Vendor','Rental','Repair','','-1,187.10'])],
  [...header,...line(28,['','','','','continued on next page','','']),
   ...line(44,['12/01/2026','Contribution','Owner','Rental','Reserve funding','--','200.00']),
   ...line(62,['12/01/2026','Disbursement','Owner','Rental','Pending transfer','Pending','-80.00'])]
 ];
 const rows=parseAppFolioStatement(pages);
 assert.equal(rows.length,4);
 assert.equal(rows[1].description,'Repair continued on next page');
 assert.deepEqual(ownerTransferTotals(rows,'2026-12'),{income:371.49,expense:200});
 assert.equal(statementRowIds(rows)[0],statementRowIds([rows[0]])[0]);
 assert.notEqual(...statementRowIds([rows[0],rows[0]]));
});

test('CSV and TSV rental imports preserve quoted fields and validate directions',async()=>{
 const {parseRentalDelimited}=await import('../src/appfolio.ts');
 const [csv]=parseRentalDelimited('Date,Type,Property,Amount,Description\r\n12/01/2026,Owner Disbursement,"Rental, Unit A","($1,234.56)","Owner said ""processed"""',',');
 assert.equal(csv.cents,-123456);
 assert.equal(csv.property,'Rental, Unit A');
 assert.equal(csv.description,'Owner said "processed"');
 const [tsv]=parseRentalDelimited('Date\tType\tProperty\tAmount\n2026-12-01\tContribution\tRental\t25.10','\t');
 assert.equal(tsv.cents,2510);
 assert.throws(()=>parseRentalDelimited('Date,Type,Property,Amount\n2026-12-01,Cash Out,Rental,50',','),/signed amount/);
});
