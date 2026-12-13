import {expect,it} from 'vitest';
import {isTaskOverdue} from './utils';
const now = Date.parse('2030-01-01T03:30:00Z'); // 07:00 Tehran
it('marks today at 06:00 as overdue even when a stale API flag says false',()=>{
 const original=Date.now;Date.now=()=>now;
 try {expect(isTaskOverdue({status:'IN_PROGRESS',due:'2030-01-01',dueAt:'2030-01-01T02:30:00Z',isOverdue:false} as any)).toBe(true);}finally{Date.now=original;}
});
import {taskTiming} from './taskDeadline';
it('warns within 24 hours and does not flag closed tasks',()=>{
 expect(taskTiming({status:'PENDING',dueAt:'2030-01-01T04:30:00Z'},now).soon).toBe(true);
 expect(taskTiming({status:'CANCELLED',dueAt:'2029-01-01T00:00:00Z',isOverdue:true},now).overdue).toBe(false);
 expect(taskTiming({status:'PENDING',dueAt:'2030-01-03T04:30:00Z'},now).soon).toBe(false);
});
it('uses Tehran midnight for legacy date-only deadlines',()=>{
 expect(taskTiming({status:'PENDING',due:'2030-01-01'},Date.parse('2030-01-01T21:00:00Z')).overdue).toBe(true);
});
