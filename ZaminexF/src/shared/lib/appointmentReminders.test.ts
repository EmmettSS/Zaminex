import {expect,it,vi} from 'vitest';
import {createAppointmentReminders} from './appointmentReminders';
const now=Date.parse('2026-11-15T08:00:00Z');
const row=(extra={})=>({id:'viewing:1',title:'بازدید آزمایشی',subject_type:'VIEWING',subject_id:1,mine:true,dueAt:'2026-11-15T08:20:00Z',...extra});
it('only reminds about personal appointments within thirty minutes once per start time',()=>{
 const show=vi.fn();const seen=new Set<string>();const receive=createAppointmentReminders(show,seen);
 receive([row(),row({id:'viewing:2',subject_id:2,mine:false}),row({id:'viewing:3',subject_id:3,dueAt:'2026-11-15T09:00:00Z'}),row({id:'viewing:4',subject_id:4,dueAt:'2026-11-15T07:00:00Z'})],now);
 expect(show).toHaveBeenCalledOnce();receive([row()],now);expect(show).toHaveBeenCalledOnce();
 receive([row({dueAt:'2026-11-15T08:25:00Z'})],now);expect(show).toHaveBeenCalledTimes(2);
 expect(show.mock.calls[0][0].action.label).toBe('مشاهده');
});
it('does not turn tasks or invalid timestamps into appointment alerts, and bounds bursts',()=>{
 const show=vi.fn();const receive=createAppointmentReminders(show,new Set());
 receive([row({subject_type:'TASK'}),row({dueAt:'invalid'})],now);expect(show).not.toHaveBeenCalled();
 receive(Array.from({length:8},(_,i)=>row({subject_id:i+1})),now);expect(show).toHaveBeenCalledTimes(3);expect(show.mock.calls[2][0].message).toContain('۶');
});
