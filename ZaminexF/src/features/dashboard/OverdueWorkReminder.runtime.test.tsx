// @vitest-environment jsdom
import React from 'react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {OverdueWorkReminder} from './OverdueWorkReminder';
import {PermissionProvider} from '../../shared/lib/permissions';
import {apiFetch} from '../../shared/lib/apiClient';
import {openWorkPath} from '../../shared/lib/notificationTarget';
import type {Role} from '../../shared/lib/types';
vi.mock('../../shared/lib/apiClient',()=>({apiFetch:vi.fn()}));
vi.mock('../../shared/lib/notificationTarget',async original=>({...await original<any>(),openWorkPath:vi.fn()}));
const item=(id=1)=>({id:`TASK:${id}`,title:`کار آزمایشی ${id}`,reason:'مهلت گذشته',group:'overdue',dueAt:'2026-11-23T10:00:00Z',subject_type:'TASK',subject_id:id});
const response=(items:unknown[]=[item()],count=items.length)=>({ok:true,status:200,json:async()=>({items,counts:{overdue:count,today:0,future:0},total:count})}) as Response;
function ui(role:Role='consultant',permissions:string[]|null=['task.view','task.manage'],userId='1'){
 return <PermissionProvider permissions={permissions} role={role}><OverdueWorkReminder userId={userId} role={role}/></PermissionProvider>;
}
const tick=async(ms=0)=>{await act(async()=>{await vi.advanceTimersByTimeAsync(ms);});};
beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-24T09:00:00Z'));localStorage.clear();vi.mocked(apiFetch).mockResolvedValue(response());});
afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();vi.clearAllMocks();});
it.each(['consultant','range_manager','finance'] as Role[])('repeats for %s exactly five minutes after closing without a daily mute',async role=>{
 render(ui(role));await tick();expect(screen.getByRole('dialog')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'امروز نمایش نده'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'بستن پنجره'}));
 await tick(299999);expect(screen.queryByRole('dialog')).toBeNull();expect(apiFetch).toHaveBeenCalledTimes(1);
 await tick(1);expect(screen.getByRole('dialog')).toBeTruthy();expect(apiFetch).toHaveBeenCalledTimes(2);
});
it.each(['general_manager','internal_manager'] as Role[])('lets %s mute until the Tehran day changes',async role=>{
 vi.setSystemTime(new Date('2026-11-24T20:29:00Z'));render(ui(role));await tick();
 fireEvent.click(screen.getByRole('button',{name:'امروز نمایش نده'}));await tick(59999);
 expect(screen.queryByRole('dialog')).toBeNull();expect(apiFetch).toHaveBeenCalledTimes(1);
 await tick(1);expect(screen.getByRole('dialog')).toBeTruthy();expect(apiFetch).toHaveBeenCalledTimes(2);
});
it('keeps dismissal across page renders and component remounts, isolated by user',async()=>{
 const view=render(ui());await tick();fireEvent.keyDown(document,{key:'Escape'});
 await tick(120000);view.rerender(ui());view.unmount();render(ui());await tick(179999);
 expect(screen.queryByRole('dialog')).toBeNull();await tick(1);expect(screen.getByRole('dialog')).toBeTruthy();
 cleanup();render(ui('consultant',['task.view','task.manage'],'2'));await tick();expect(screen.getByRole('dialog')).toBeTruthy();
});
it('refreshes before reopening and stays closed after completion',async()=>{
 vi.mocked(apiFetch).mockResolvedValueOnce(response()).mockResolvedValue(response([]));render(ui());await tick();
 fireEvent.click(screen.getByRole('button',{name:'بستن پنجره'}));await tick(300000);expect(screen.queryByRole('dialog')).toBeNull();
 expect(apiFetch).toHaveBeenLastCalledWith(expect.stringContaining('timeline=1&group=overdue'),expect.objectContaining({signal:expect.any(AbortSignal)}));
});
it.each([null,[],['analytics.view']] as (string[]|null)[])('does not fetch or show without a relevant known permission snapshot: %j',async permissions=>{
 render(ui('general_manager',permissions));await tick(600000);expect(apiFetch).not.toHaveBeenCalled();expect(screen.queryByRole('dialog')).toBeNull();
});
it('does not include the system administrator in the requested roles',async()=>{render(ui('admin'));await tick();expect(apiFetch).not.toHaveBeenCalled();});
it('aborts a revoked snapshot and ignores its late response',async()=>{
 let resolve!:(res:Response)=>void;vi.mocked(apiFetch).mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
 const view=render(ui());await tick();const signal=vi.mocked(apiFetch).mock.calls[0][1]!.signal!;
 view.rerender(ui('consultant',[]));expect(signal.aborted).toBe(true);await act(async()=>{resolve(response());});
 expect(screen.queryByRole('dialog')).toBeNull();await tick(600000);expect(apiFetch).toHaveBeenCalledTimes(1);
});
it('drops visible rows when only their resource permission is revoked',async()=>{
 const view=render(ui());await tick();view.rerender(ui('consultant',['followup.view','followup.manage']));await tick();
 expect(screen.queryByText('کار آزمایشی 1')).toBeNull();
});
it('never reopens stale work after failure and retries later',async()=>{
 render(ui());await tick();fireEvent.click(screen.getByRole('button',{name:'بستن پنجره'}));
 vi.mocked(apiFetch).mockRejectedValueOnce(new Error('offline'));await tick(300000);expect(screen.queryByRole('dialog')).toBeNull();
 await tick(60000);expect(screen.getByRole('dialog')).toBeTruthy();
});
it('shows an explicit error in an open dialog and supports retry',async()=>{
 render(ui());await tick();vi.mocked(apiFetch).mockRejectedValueOnce(new Error('offline'));
 window.dispatchEvent(new Event('work-items-changed'));await tick();expect(screen.getByRole('alert').textContent).toContain('دریافت');
 expect(screen.queryByRole('link',{name:/کار آزمایشی/})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره'}));await tick();expect(screen.getByRole('link',{name:/کار آزمایشی/})).toBeTruthy();
});
it('skips hidden tabs, then refreshes on returning without resetting the deadline',async()=>{
 render(ui());await tick();fireEvent.click(screen.getByRole('button',{name:'بستن پنجره'}));
 const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(true);await tick(300000);expect(apiFetch).toHaveBeenCalledTimes(1);
 hidden.mockReturnValue(false);document.dispatchEvent(new Event('visibilitychange'));await tick();expect(screen.getByRole('dialog')).toBeTruthy();
});
it('opens a work item and starts a fresh five-minute interval',async()=>{
 render(ui());await tick();fireEvent.click(screen.getByRole('link',{name:/کار آزمایشی/}));expect(openWorkPath).toHaveBeenCalledWith(expect.stringContaining('task=1'));
 expect(screen.queryByRole('dialog')).toBeNull();await tick(299999);expect(screen.queryByRole('dialog')).toBeNull();await tick(1);expect(screen.getByRole('dialog')).toBeTruthy();
});
it('loads remaining overdue rows using server pagination',async()=>{
 vi.mocked(apiFetch).mockResolvedValueOnce(response([item()],2)).mockResolvedValueOnce(response([item(2)],2));
 render(ui());await tick();fireEvent.click(screen.getByRole('button',{name:'نمایش بیشتر'}));await tick();
 expect(screen.getByText('کار آزمایشی 2')).toBeTruthy();expect(apiFetch).toHaveBeenLastCalledWith(expect.stringContaining('offset=1'),expect.anything());
});
it('uses an in-memory dismissal if storage is unavailable',async()=>{
 vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('disabled');});
 render(ui());await tick();fireEvent.click(screen.getByRole('button',{name:'بستن پنجره'}));await tick(299999);
 expect(screen.queryByRole('dialog')).toBeNull();await tick(1);expect(screen.getByRole('dialog')).toBeTruthy();
});
it('does not open malformed or undated overdue entries',async()=>{
 vi.mocked(apiFetch).mockResolvedValue(response([{...item(),dueAt:null}]));render(ui());await tick();expect(screen.queryByRole('dialog')).toBeNull();
});
it.each(['consultant','general_manager'] as Role[])('preserves the latest dismissal for %s if an old stored record exists and writes fail',async role=>{
 localStorage.setItem('zaminex:overdue-work-reminder:1',JSON.stringify({nextAt:Date.now()-60000,day:''}));
 vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('quota');});
 render(ui(role));await tick();
 fireEvent.click(screen.getByRole('button',{name:role==='general_manager' ? 'امروز نمایش نده' : 'بستن پنجره'}));
 await tick(299999);expect(screen.queryByRole('dialog')).toBeNull();expect(apiFetch).toHaveBeenCalledTimes(1);
});
it('keeps daily mute after remount and does not share it with another account or a mandatory role',async()=>{
 const view=render(ui('general_manager'));await tick();fireEvent.click(screen.getByRole('button',{name:'امروز نمایش نده'}));
 view.unmount();const muted=render(ui('general_manager'));await tick(300000);expect(screen.queryByRole('dialog')).toBeNull();
 muted.rerender(ui('general_manager',['task.view','task.manage'],'2'));await tick();expect(screen.getByRole('dialog')).toBeTruthy();
 cleanup();render(ui('finance'));await tick();expect(screen.getByRole('dialog')).toBeTruthy();
});
it('ignores the previous account response after switching accounts',async()=>{
 let resolve!:(res:Response)=>void;vi.mocked(apiFetch).mockImplementationOnce(()=>new Promise(r=>{resolve=r;})).mockResolvedValue(response([item(2)]));
 const view=render(ui());await tick();view.rerender(ui('consultant',['task.view','task.manage'],'2'));await tick();
 await act(async()=>{resolve(response());});expect(screen.queryByText('کار آزمایشی 1')).toBeNull();expect(screen.getByText('کار آزمایشی 2')).toBeTruthy();
});
it('closes an open reminder when the refreshed work is completed and cleans up its timer',async()=>{
 const view=render(ui());await tick();vi.mocked(apiFetch).mockResolvedValue(response([]));
 window.dispatchEvent(new Event('work-items-changed'));await tick();expect(screen.queryByRole('dialog')).toBeNull();
 view.unmount();const calls=vi.mocked(apiFetch).mock.calls.length;await tick(600000);expect(apiFetch).toHaveBeenCalledTimes(calls);
});
