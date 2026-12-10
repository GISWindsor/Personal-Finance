import test from 'node:test';
import assert from 'node:assert/strict';
import {incomePaymentDates} from '../src/google.ts';
const schedule={id:'test',categoryId:'test',amount:100,frequency:'month-end',start:'2026-12-01',end:'',adjustment:'none'};
test('month end handles short months and leap years',()=>{assert.deepEqual(incomePaymentDates(schedule,'2027-02'),['2027-02-28']);assert.deepEqual(incomePaymentDates(schedule,'2028-02'),['2028-02-29']);});
test('month end respects preceding business day',()=>{assert.deepEqual(incomePaymentDates({...schedule,adjustment:'preceding'},'2027-02'),['2027-02-26']);assert.deepEqual(incomePaymentDates({...schedule,adjustment:'preceding'},'2027-12'),['2027-12-30']);});
test('month end respects schedule boundaries',()=>{assert.deepEqual(incomePaymentDates({...schedule,end:'2027-01-30'},'2027-01'),[]);assert.deepEqual(incomePaymentDates(schedule,'2026-11'),[]);});
