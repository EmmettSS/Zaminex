// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {DashboardActions} from './DashboardActions';
import {apiFetch} from '../../shared/lib/apiClient';
vi.mock('../../shared/lib/apiClient',()=>({apiFetch:vi.fn()}));
const response=()=>({ok:true,json:async()=>({items:[{id:'task-1',title:'کار حفظ‌شده',reason:'امروز',group:'today',dueAt:null,subject_type:'TASK',subject_id:1}],counts:{today:1},total:1})}) as Response;
afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();vi.resetAllMocks();});
it('lets a slow request finish despite many refresh hints, then waits 30 seconds from completion',async()=>{
 vi.useFakeTimers();let finish!:(value:Response)=>void;let signal!:AbortSignal;
 vi.mocked(apiFetch).mockImplementationOnce((_url,options)=>{signal=options?.signal as AbortSignal;return new Promise(resolve=>{finish=resolve;});}).mockResolvedValue(response());
 render(<DashboardActions/>);
 await act(async()=>{await vi.advanceTimersByTimeAsync(35_000);fireEvent.focus(window);window.dispatchEvent(new Event('zaminex:notifications-updated'));});
 expect(signal.aborted).toBe(false);expect(apiFetch).toHaveBeenCalledTimes(1);
 await act(async()=>{finish(response());});
 expect(screen.getByText('کار حفظ‌شده')).toBeTruthy();
 await act(async()=>{await vi.advanceTimersByTimeAsync(29_999);});expect(apiFetch).toHaveBeenCalledTimes(1);
 await act(async()=>{await vi.advanceTimersByTimeAsync(1);});expect(apiFetch).toHaveBeenCalledTimes(2);
});
it('backs off repeated failures and ignores background hints during cooldown',async()=>{
 vi.useFakeTimers();vi.mocked(apiFetch).mockRejectedValue(new Error('offline'));
 await act(async()=>{render(<DashboardActions/>);});expect(apiFetch).toHaveBeenCalledTimes(1);
 await act(async()=>{fireEvent.focus(window);window.dispatchEvent(new Event('zaminex:notifications-updated'));await vi.advanceTimersByTimeAsync(29_999);});expect(apiFetch).toHaveBeenCalledTimes(1);
 await act(async()=>{await vi.advanceTimersByTimeAsync(1);});expect(apiFetch).toHaveBeenCalledTimes(2);
 await act(async()=>{await vi.advanceTimersByTimeAsync(59_999);});expect(apiFetch).toHaveBeenCalledTimes(2);
 await act(async()=>{await vi.advanceTimersByTimeAsync(1);});expect(apiFetch).toHaveBeenCalledTimes(3);
});
it('pauses offline requests and recovers immediately when connectivity returns',async()=>{
 vi.useFakeTimers();const online=vi.spyOn(window.navigator,'onLine','get').mockReturnValue(false);vi.mocked(apiFetch).mockResolvedValue(response());
 await act(async()=>{render(<DashboardActions/>);await vi.advanceTimersByTimeAsync(90_000);fireEvent.focus(window);});expect(apiFetch).not.toHaveBeenCalled();
 online.mockReturnValue(true);await act(async()=>{window.dispatchEvent(new Event('online'));});
 expect(apiFetch).toHaveBeenCalledTimes(1);expect(screen.getByText('کار حفظ‌شده')).toBeTruthy();
});
it('keeps bounded timeout recovery and cancels in-flight work on unmount',async()=>{
 vi.useFakeTimers();let signal!:AbortSignal;
 vi.mocked(apiFetch).mockImplementationOnce((_url,options)=>new Promise((_resolve,reject)=>{signal=options?.signal as AbortSignal;signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')));})).mockResolvedValue(response());
 const view=render(<DashboardActions/>);await act(async()=>{await vi.advanceTimersByTimeAsync(45_000);});
 expect(signal.aborted).toBe(true);expect(screen.getByRole('alert')).toBeTruthy();
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره'}));});expect(screen.getByText('کار حفظ‌شده')).toBeTruthy();
 vi.mocked(apiFetch).mockImplementationOnce((_url,options)=>{signal=options?.signal as AbortSignal;return new Promise(()=>{});});await act(async()=>{fireEvent.focus(window);});
 view.unmount();expect(signal.aborted).toBe(true);await act(async()=>{await vi.advanceTimersByTimeAsync(180_000);});expect(apiFetch).toHaveBeenCalledTimes(3);
});
it('gives each expanded page its own deadline instead of cancelling a long multi-page refresh',async()=>{
 vi.useFakeTimers();
 const items=Array.from({length:13},(_,i)=>({id:`task-${i+1}`,title:`کار ${i+1}`,reason:'امروز',group:'today',dueAt:null,subject_type:'TASK',subject_id:i+1}));
 const page=(rows:typeof items)=>({ok:true,json:async()=>({items:rows,counts:{today:13},total:13})}) as Response;
 vi.mocked(apiFetch).mockResolvedValueOnce(page(items.slice(0,12))).mockResolvedValueOnce(page(items.slice(12)));
 await act(async()=>{render(<DashboardActions/>);});
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'نمایش بیشتر امروز'}));});
 const signals:AbortSignal[]=[];
 vi.mocked(apiFetch).mockImplementation((url,options)=>new Promise((resolve,reject)=>{
  const signal=options?.signal as AbortSignal;signals.push(signal);
  const timer=setTimeout(()=>resolve(page(String(url).includes('offset=12')?items.slice(12):items.slice(0,12))),25_000);
  signal.addEventListener('abort',()=>{clearTimeout(timer);reject(new DOMException('Aborted','AbortError'));});
 }));
 await act(async()=>{fireEvent.focus(window);await vi.advanceTimersByTimeAsync(25_000);});
 await act(async()=>{await vi.advanceTimersByTimeAsync(25_000);});
 expect(signals).toHaveLength(2);expect(signals.every(signal=>!signal.aborted)).toBe(true);
 expect(screen.queryByRole('alert')).toBeNull();expect(screen.getByText('کار 13')).toBeTruthy();
});
it('does not retain previously visible work when access is denied by the server',async()=>{
 vi.mocked(apiFetch).mockResolvedValueOnce(response()).mockResolvedValueOnce({ok:false,status:403} as Response);
 await act(async()=>{render(<DashboardActions/>);});expect(screen.getByText('کار حفظ‌شده')).toBeTruthy();
 await act(async()=>{fireEvent.focus(window);});expect(screen.queryByText('کار حفظ‌شده')).toBeNull();expect(screen.getByRole('alert')).toBeTruthy();
});
