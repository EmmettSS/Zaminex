// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {startAppointmentReminders} from './appointmentReminders';
import {apiFetch} from './apiClient';
import {toast} from './utils';
vi.mock('./apiClient',()=>({apiFetch:vi.fn()}));
vi.mock('./utils',()=>({toast:vi.fn()}));
afterEach(()=>{vi.useRealTimers();vi.clearAllMocks();sessionStorage.clear();});
it('refreshes personal reminders without navigating or focus changes, dedups and stops',async()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-15T08:00:00Z'));
 vi.mocked(apiFetch).mockResolvedValue({ok:true,json:async()=>({items:[{subject_type:'VIEWING',subject_id:1,title:'آزمایشی',mine:true,dueAt:'2026-11-15T08:20:00Z'}]})} as Response);
 const input=document.createElement('input');document.body.append(input);input.value='نوشته ذخیره نشده';input.focus();
 const stop=startAppointmentReminders('7','');await vi.advanceTimersByTimeAsync(0);
 expect(apiFetch).toHaveBeenCalledWith('/crm/api/dashboard/actions/?mine=1&reminders=1',expect.anything(),'');
 expect(toast).toHaveBeenCalledOnce();expect(document.activeElement).toBe(input);expect(input.value).toBe('نوشته ذخیره نشده');
 window.dispatchEvent(new Event('focus'));await vi.advanceTimersByTimeAsync(0);expect(toast).toHaveBeenCalledOnce();
 stop();const calls=vi.mocked(apiFetch).mock.calls.length;await vi.advanceTimersByTimeAsync(60000);expect(apiFetch).toHaveBeenCalledTimes(calls);
 const stopAgain=startAppointmentReminders('7','');await vi.advanceTimersByTimeAsync(0);expect(toast).toHaveBeenCalledOnce();stopAgain();input.remove();
});
it('backs off errors, keeps errors quiet and aborts in-flight reads',async()=>{
 vi.useFakeTimers();vi.mocked(apiFetch).mockRejectedValueOnce(new Error('offline'));
 const stop=startAppointmentReminders('8','');await vi.advanceTimersByTimeAsync(0);
 for(let i=0;i<3;i++)window.dispatchEvent(new Event('focus'));await vi.advanceTimersByTimeAsync(0);
 expect(apiFetch).toHaveBeenCalledOnce();expect(toast).not.toHaveBeenCalled();
 vi.mocked(apiFetch).mockImplementation(()=>new Promise(()=>{}));await vi.advanceTimersByTimeAsync(60000);
 const options=vi.mocked(apiFetch).mock.calls[1][1]!;stop();expect(options.signal?.aborted).toBe(true);
});
