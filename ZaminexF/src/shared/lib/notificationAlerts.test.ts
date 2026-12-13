import {expect,it,vi} from 'vitest';
import {createNotificationAlerts} from './notificationAlerts';
const note=(id:number,extra={})=>({id,title:`اعلان ${id}`,message:'آزمایشی',isRead:false,metadata:{},...extra});
it('baselines the inbox, shows only new unread events once and never repeats older ids',()=>{
 const show=vi.fn();const receive=createNotificationAlerts('7',show,vi.fn());
 receive([note(9)]);expect(show).not.toHaveBeenCalled();
 receive([note(10),note(9)]);expect(show).toHaveBeenCalledOnce();
 receive([note(10),note(8)]);expect(show).toHaveBeenCalledOnce();
 receive([note(11,{isRead:true})]);expect(show).toHaveBeenCalledOnce();
});
it('suppresses actor events without suppressing events addressed to this user',()=>{
 const show=vi.fn();const receive=createNotificationAlerts('7',show,vi.fn());receive([]);
 receive([note(1,{metadata:{actor_id:7}}),note(2,{metadata:{actor_id:8,subject_type:'TASK',subject_id:17}})]);
 expect(show).toHaveBeenCalledOnce();expect(show.mock.calls[0][0].message).toContain('اعلان 2');expect(show.mock.calls[0][0].action.label).toBe('مشاهده وظیفه');
});
it('bounds bursts and provides a summary action without marking anything read',()=>{
 const show=vi.fn(),all=vi.fn();const receive=createNotificationAlerts('7',show,all);receive([]);
 receive(Array.from({length:20},(_,i)=>note(i+1)));
 expect(show).toHaveBeenCalledTimes(3);const summary=show.mock.calls[2][0];expect(summary.message).toContain('۱۸');summary.action.onClick();expect(all).toHaveBeenCalledOnce();
});
it('shows an event whose transaction committed after a higher id',()=>{
 const show=vi.fn();const receive=createNotificationAlerts('7',show,vi.fn());receive([note(9)]);
 receive([note(11),note(9)]);receive([note(11),note(10),note(9)]);
 expect(show).toHaveBeenCalledTimes(2);expect(show.mock.calls[1][0].message).toContain('اعلان 10');
});
