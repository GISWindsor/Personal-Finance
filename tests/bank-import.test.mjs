import test from 'node:test';
import assert from 'node:assert/strict';
import {bankTable,bankEntry,bankMatch} from '../src/bank-import.ts';

test('bank CSV supports quoted descriptions, pending transactions and opposite card signs',()=>{
 const {columns,records}=bankTable('Posting Date,Description,Amount,Status\r\n1/2/2026,"Store, Inc.","$1,234.50",Pending');
 const row=bankEntry(records[0],columns,false,true);
 assert.deepEqual(row,{date:'2026-01-02',name:'Store, Inc.',amount:1234.5,kind:'expense',cleared:false});
 assert.equal(bankMatch({...row,account:'Checking'}),bankMatch({...row,account:' checking '}));
});
test('tab separated bank files support debit and credit columns and reject invalid dates',()=>{
 const {columns,records}=bankTable('Date\tDescription\tDebit\tCredit\n2026-03-01\tBill\t55.75\t\n2026-03-02\tPay\t\t800\n2026-02-30\tOther\t5\t');
 assert.equal(bankEntry(records[0],columns,true,false).kind,'expense');
 assert.equal(bankEntry(records[1],columns,true,false).kind,'income');
 assert.throws(()=>bankEntry(records[2],columns,true,false));
});

test('unsigned exports use the credit debit indicator independently from transaction type',()=>{
 const file=bankTable('Posting Date,Transaction Date,Amount,Credit Debit Indicator,type,Description\n12/01/2026,11/30/2026,12.34,Debit,ACH Debit,Bill\n12/02/2026,12/01/2026,8.50,Credit,ACH Credit,Pay\n12/03/2026,12/03/2026,45.99,Debit,Transfer,To savings');
 const rows=file.records.map(row=>bankEntry(row,file.columns,false,false));
 assert.deepEqual(rows.map(row=>row.kind),['expense','income','transfer']);
 assert.equal(rows[0].date,'2026-12-01');
 assert.equal(rows[0].amount,12.34);
});
