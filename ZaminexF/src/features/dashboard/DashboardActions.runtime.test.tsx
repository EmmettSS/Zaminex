// @vitest-environment jsdom
import React from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {DashboardActions} from './DashboardActions';
import {apiFetch} from '../../shared/lib/apiClient';
import {openWorkPath} from '../../shared/lib/notificationTarget';
vi.mock('../../shared/lib/apiClient', () => ({apiFetch: vi.fn()}));
vi.mock('../../shared/lib/notificationTarget', async (original) => ({...await original<any>(), openWorkPath: vi.fn()}));
afterEach(() => {cleanup(); vi.clearAllMocks();});
const response = (items: unknown[] = []) => ({ok:true,json:async()=>({items,counts:{today:items.length},total:items.length})});
it('shows initial loading then hides the entire empty section', async () => {
 vi.mocked(apiFetch).mockResolvedValue(response() as Response);
 render(<DashboardActions/>);
 expect(screen.getByRole('status').textContent).toContain('دریافت');
 await waitFor(()=>expect(screen.queryByRole('status')).toBeNull());
 expect(screen.queryByRole('heading',{name:'الان چه کاری دارم؟'})).toBeNull();
 expect(screen.queryByRole('link',{name:'همه کارهای من'})).toBeNull();
 expect(screen.queryByRole('link',{name:'همه پیگیری‌ها'})).toBeNull();
});
it('shows error with retry and opens the exact subject through guarded navigation', async () => {
 vi.mocked(apiFetch).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(response([{id:'task-8',title:'تماس آزمایشی',reason:'مهلت امروز',group:'today',dueAt:null,subject_type:'TASK',subject_id:8}]) as Response);
 render(<DashboardActions/>);
 expect(await screen.findByRole('alert')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره'}));
 fireEvent.click(await screen.findByRole('link',{name:/تماس آزمایشی/}));
 expect(openWorkPath).toHaveBeenCalledWith(expect.stringContaining('task=8'));
});
it('refreshes on focus and notification changes and removes listeners on unmount', async () => {
 vi.mocked(apiFetch).mockResolvedValue(response() as Response);
 const view=render(<DashboardActions/>);
 await waitFor(()=>expect(screen.queryByRole('status')).toBeNull());
 fireEvent.focus(window);
 await waitFor(()=>expect(apiFetch).toHaveBeenCalledTimes(2));
 await waitFor(()=>expect(screen.queryByRole('status')).toBeNull());
 window.dispatchEvent(new Event('zaminex:notifications-updated'));
 await waitFor(()=>expect(apiFetch).toHaveBeenCalledTimes(3));
 view.unmount(); window.dispatchEvent(new Event('zaminex:notifications-updated'));
 expect(apiFetch).toHaveBeenCalledTimes(3);
});
it('bounds displayed rows and keeps the authoritative total visible', async () => {
 const items=Array.from({length:25},(_,i)=>({id:`task-${i+1}`,title:`کار آزمایشی ${i+1}`,reason:'مهلت امروز',group:'today',dueAt:null,subject_type:'TASK',subject_id:i+1}));
 vi.mocked(apiFetch).mockResolvedValue(response(items) as Response);
 render(<DashboardActions/>);
 await screen.findByText('کار آزمایشی 1');
 expect(screen.getAllByRole('link',{name:/کار آزمایشی/})).toHaveLength(12);
 expect(screen.getByText(/نمایش ۱۲ مورد از ۲۵ کار/)).toBeTruthy();
});
it('retains the previous list with an explicit stale warning after a refresh failure', async () => {
 vi.mocked(apiFetch).mockResolvedValueOnce(response([{id:'task-1',title:'کار حفظ‌شده',reason:'مهلت امروز',group:'today',dueAt:null,subject_type:'TASK',subject_id:1}]) as Response).mockRejectedValueOnce(new Error('offline'));
 render(<DashboardActions/>);
 await screen.findByRole('link',{name:/کار حفظ‌شده/});
 fireEvent.focus(window);
 expect((await screen.findByRole('alert')).textContent).toContain('ممکن است به‌روز نباشد');
 expect(screen.getByRole('link',{name:/کار حفظ‌شده/})).toBeTruthy();
});

it('keeps today appointments visible after many overdue tasks and retains counted groups without preview rows', async () => {
 const items=Array.from({length:25},(_,i)=>({id:`task-${i+1}`,title:`کار قدیمی ${i+1}`,reason:'از تاریخ گذشته',group:'overdue',dueAt:null,subject_type:'TASK',subject_id:i+1}));
 items.push({id:'viewing-1',title:'بازدید امروز آزمایشی',reason:'امروز',group:'viewing',dueAt:null,subject_type:'VIEWING',subject_id:50});
 vi.mocked(apiFetch).mockResolvedValue({ok:true,json:async()=>({items,counts:{overdue:25,viewing:1,interest:2},total:28})} as Response);
 render(<DashboardActions/>);
 expect(await screen.findByRole('link',{name:/بازدید امروز آزمایشی/})).toBeTruthy();
 expect(screen.getAllByRole('link',{name:/کار قدیمی/})).toHaveLength(12);
 expect(screen.getByRole('heading',{name:'امروز · ۳'})).toBeTruthy();
});
it('hides full-list shortcuts when the corresponding permission is absent', async () => {
 const {PermissionProvider}=await import('../../shared/lib/permissions');
 vi.mocked(apiFetch).mockResolvedValue(response([{id:'viewing-1',title:'بازدید آزمایشی',reason:'امروز',group:'viewing',dueAt:null,subject_type:'VIEWING',subject_id:50}]) as Response);
 render(<PermissionProvider permissions={[]} role="consultant"><DashboardActions/></PermissionProvider>);
 await screen.findByText('بازدید آزمایشی');
 expect(screen.queryByRole('link',{name:'همه بازدیدها'})).toBeNull();
 expect(screen.queryByRole('link',{name:'همه کارهای من'})).toBeNull();
 expect(screen.queryByRole('link',{name:'همه پیگیری‌ها'})).toBeNull();
});
it('times out a stalled request and retries with a fresh signal', async () => {
 vi.useFakeTimers();
 try {
  let firstSignal:AbortSignal|undefined;
  vi.mocked(apiFetch).mockImplementationOnce(async (_url,options)=>new Promise<Response>((_resolve,reject)=>{
   firstSignal=options?.signal as AbortSignal;
   firstSignal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')));
  })).mockResolvedValueOnce(response() as Response);
  render(<DashboardActions/>);
  const {act}=await import('@testing-library/react');
  await act(async()=>{await vi.advanceTimersByTimeAsync(45_000);});
  expect(firstSignal?.aborted).toBe(true);
  expect(screen.getByRole('alert')).toBeTruthy();
  await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره'}));});
  expect(screen.queryByRole('heading',{name:'الان چه کاری دارم؟'})).toBeNull();
  expect((vi.mocked(apiFetch).mock.calls.at(-1)?.[1]?.signal as AbortSignal).aborted).toBe(false);
 } finally {cleanup();vi.useRealTimers();}
});
it('provides an explicit direct case link instead of sending the user through task details',async()=>{
 vi.mocked(apiFetch).mockResolvedValue(response([{id:'task-8',title:'کارشناسی آزمایشی',reason:'امروز',group:'today',dueAt:null,subject_type:'TASK',subject_id:8,case_target:{subject_type:'PROPERTY_CASE',subject_id:42}}]) as Response);
 render(<DashboardActions/>);
 const link=await screen.findByRole('link',{name:'مشاهده پرونده'});fireEvent.click(link);
 expect(openWorkPath).toHaveBeenCalledWith(expect.stringContaining('/crm/property-cases/42'));
});
it('keeps the heading outside cards and bounds three-column lists using the shared custom scroll area',async()=>{
 vi.mocked(apiFetch).mockResolvedValue(response(Array.from({length:8},(_,i)=>({id:`task-${i}`,title:`آزمایشی پیمایش ${i}`,reason:'امروز',group:'today',dueAt:null,subject_type:'TASK',subject_id:i+1}))) as Response);
 render(<DashboardActions/>);await screen.findByText('آزمایشی پیمایش 7');
 expect(screen.getByRole('heading',{name:'الان چه کاری دارم؟'}).closest('[data-surface="panel"]')).toBeNull();
 const grid=document.querySelector('[data-dashboard-action-groups]');expect(grid?.className).toContain('xl:grid-cols-3');
 const area=grid?.querySelector('[data-slot="scroll-area"]');expect(area?.className).toContain('h-72');
 expect(area?.querySelector('[data-slot="scroll-area-viewport"]')).toBeTruthy();
});

it('reappears when new work arrives and hides again when the work is cleared', async()=>{
 const item={id:'task-9',title:'کار تازه آزمایشی',reason:'امروز',group:'today',dueAt:null,subject_type:'TASK',subject_id:9};
 vi.mocked(apiFetch).mockResolvedValueOnce(response() as Response).mockResolvedValueOnce(response([item]) as Response).mockResolvedValueOnce(response() as Response);
 render(<DashboardActions/>);
 await waitFor(()=>expect(screen.queryByRole('status')).toBeNull());
 expect(screen.queryByRole('heading',{name:'الان چه کاری دارم؟'})).toBeNull();
 fireEvent.focus(window);
 await screen.findByRole('link',{name:/کار تازه آزمایشی/});
 fireEvent.focus(window);
 await waitFor(()=>expect(screen.queryByRole('heading',{name:'الان چه کاری دارم؟'})).toBeNull());
});
it('shows a refresh error even after a successful empty response', async()=>{
 vi.mocked(apiFetch).mockResolvedValueOnce(response() as Response).mockRejectedValueOnce(new Error('offline'));
 render(<DashboardActions/>);
 await waitFor(()=>expect(screen.queryByRole('status')).toBeNull());
 fireEvent.focus(window);
 expect(await screen.findByRole('alert')).toBeTruthy();
 expect(screen.getByRole('button',{name:'تلاش دوباره'})).toBeTruthy();
});

it('shows exactly three fixed cards and respectful empty states when only today has work', async()=>{
 vi.mocked(apiFetch).mockResolvedValue(response([{id:'task-1',title:'کار امروز آزمایشی',reason:'امروز',group:'today',dueAt:null,subject_type:'TASK',subject_id:1}]) as Response);
 render(<DashboardActions/>);
 await screen.findByText('کار امروز آزمایشی');
 const grid=document.querySelector('[data-dashboard-action-groups]')!;
 expect(within(grid as HTMLElement).getAllByRole('heading',{level:3}).map(h=>h.textContent)).toEqual(['از تاریخ گذشته · ۰','امروز · ۱','پیش‌رو · ۰']);
 expect(screen.getAllByText('در حال حاضر موردی برای پیگیری ندارید.')).toHaveLength(2);
});
it('merges action categories into today without losing counts or links', async()=>{
 const groups=['interest','introduction','viewing','meeting','future'];
 const items=groups.map((group,i)=>({id:`item-${i}`,title:`مورد ${group}`,reason:'نیازمند اقدام',group,dueAt:null,subject_type:'TASK',subject_id:i+1}));
 vi.mocked(apiFetch).mockResolvedValue({ok:true,json:async()=>({items,counts:{interest:2,introduction:3,viewing:1,meeting:1,future:1},total:8})} as Response);
 render(<DashboardActions/>);await screen.findByText('مورد interest');
 expect(screen.getByRole('heading',{name:'امروز · ۷'})).toBeTruthy();
 expect(screen.getByRole('heading',{name:'پیش‌رو · ۱'})).toBeTruthy();
 expect(document.querySelector('[data-dashboard-action-groups]')?.children).toHaveLength(3);
 for(const group of groups) expect(screen.getByRole('link',{name:new RegExp(`مورد ${group}`)})).toBeTruthy();
});

it('opens the exact action while keeping the case as a separate shortcut',async()=>{
 vi.mocked(apiFetch).mockResolvedValue(response([{id:'viewing-7',title:'بازدید دقیق',reason:'در پیش است',group:'future',dueAt:'2026-12-15T10:00:00+03:30',subject_type:'VIEWING',subject_id:7,case_target:{subject_type:'INQUIRY',subject_id:2}}]) as Response);
 render(<DashboardActions/>);
 fireEvent.click(await screen.findByRole('link',{name:/بازدید دقیق/}));
 expect(openWorkPath).toHaveBeenCalledWith(expect.stringContaining('viewing=7'));
 expect(screen.getByRole('link',{name:'مشاهده پرونده'}).getAttribute('href')).toContain('/crm/inquiries/2');
});
it('loads the rest of a bucket inside the same card',async()=>{
 const item=(id:number)=>({id:`task-${id}`,title:`بارگیری ${id}`,reason:'آزمایشی',group:'future',dueAt:null,subject_type:'TASK',subject_id:id});
 vi.mocked(apiFetch).mockResolvedValueOnce({ok:true,json:async()=>({items:[item(1)],counts:{overdue:0,today:0,future:2},total:2})} as Response)
 .mockResolvedValueOnce({ok:true,json:async()=>({items:[item(2)],counts:{overdue:0,today:0,future:2},total:2})} as Response);
 render(<DashboardActions/>);
 fireEvent.click(await screen.findByRole('button',{name:'نمایش بیشتر پیش‌رو'}));
 expect(await screen.findByText('بارگیری 2')).toBeTruthy();
 expect(screen.getByText('بارگیری 1')).toBeTruthy();
 expect(vi.mocked(apiFetch).mock.calls[1][0]).toContain('offset=1');
 expect(screen.queryByRole('button',{name:'نمایش بیشتر پیش‌رو'})).toBeNull();
});

it('keeps rows and retries after loading more fails',async()=>{
 const item={id:'task-1',title:'مورد باقی‌مانده',reason:'آزمایشی',group:'future',dueAt:null,subject_type:'TASK',subject_id:1};
 const data={items:[item],counts:{overdue:0,today:0,future:2},total:2};
 vi.mocked(apiFetch).mockResolvedValueOnce({ok:true,json:async()=>data} as Response).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ok:true,json:async()=>data} as Response);
 render(<DashboardActions/>);
 fireEvent.click(await screen.findByRole('button',{name:'نمایش بیشتر پیش‌رو'}));
 expect(await screen.findByRole('alert')).toBeTruthy();
 expect(screen.getByText('مورد باقی‌مانده')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره'}));
 await waitFor(()=>expect(screen.queryByRole('alert')).toBeNull());
 expect(screen.getByRole('button',{name:'نمایش بیشتر پیش‌رو'})).toBeTruthy();
});
it('does not hide the section when a successful response is malformed',async()=>{
 vi.mocked(apiFetch).mockResolvedValue({ok:true,json:async()=>({items:[],counts:{today:1},total:0})} as Response);
 render(<DashboardActions/>);
 expect(await screen.findByRole('alert')).toBeTruthy();
 expect(screen.getByRole('heading',{name:'الان چه کاری دارم؟'})).toBeTruthy();
});

it('rejects invalid dates before committing rows that would crash rendering',async()=>{
 const item={id:'task-1',title:'آزمایشی',reason:'مهلت',group:'today',dueAt:{invalid:true},subject_type:'TASK',subject_id:1};
 vi.mocked(apiFetch).mockResolvedValue(response([item]) as Response);
 render(<DashboardActions/>);
 expect(await screen.findByRole('alert')).toBeTruthy();
 expect(screen.queryByRole('link',{name:/آزمایشی/})).toBeNull();
});

it('defaults to my work and keeps team accessible when my list is empty',async()=>{
 const teamItem={id:'task-23',title:'کار همکار آزمایشی',reason:'امروز',group:'today',dueAt:null,subject_type:'TASK',subject_id:23,responsible_names:['همکار آزمایشی']};
 vi.mocked(apiFetch).mockImplementation(async url=>({ok:true,json:async()=>String(url).includes('audience=team')
  ? {items:[teamItem],counts:{today:1},total:1,audience_counts:{mine:0,team:1}}
  : {items:[],counts:{today:0},total:0,audience_counts:{mine:0,team:1}}}) as Response);
 render(<DashboardActions/>);
 const team=await screen.findByRole('tab',{name:/کارهای تیم/});
 expect(vi.mocked(apiFetch).mock.calls[0][0]).toContain('audience=mine');
 expect(screen.getByRole('tab',{name:/کارهای من/}).getAttribute('aria-selected')).toBe('true');
 fireEvent.mouseDown(team,{button:0,ctrlKey:false});
 await screen.findByText('کار همکار آزمایشی');
 expect(screen.getByText('مسئول: همکار آزمایشی')).toBeTruthy();
 expect(vi.mocked(apiFetch).mock.calls.at(-1)?.[0]).toContain('audience=team');
});

it('discards old pages and ignores a late response when changing audiences',async()=>{
 const item=(id:number,title:string)=>({id:`task-${id}`,title,reason:'آزمایشی',group:'future',dueAt:null,subject_type:'TASK',subject_id:id});
 let resolveOld:(value:Response)=>void=()=>{};
 vi.mocked(apiFetch).mockResolvedValueOnce({ok:true,json:async()=>({items:[item(1,'کار شخصی')],counts:{future:2},total:2,audience_counts:{mine:2,team:1}})} as Response)
 .mockImplementationOnce(()=>new Promise(resolve=>{resolveOld=resolve;}))
 .mockResolvedValueOnce({ok:true,json:async()=>({items:[item(3,'کار تیمی')],counts:{future:1},total:1,audience_counts:{mine:2,team:1}})} as Response);
 render(<DashboardActions/>);
 fireEvent.click(await screen.findByRole('button',{name:'نمایش بیشتر پیش‌رو'}));
 fireEvent.mouseDown(screen.getByRole('tab',{name:/کارهای تیم/}),{button:0,ctrlKey:false});
 await screen.findByText('کار تیمی');
 resolveOld({ok:true,json:async()=>({items:[item(2,'پاسخ قدیمی')],counts:{future:2},total:2})} as Response);
 await waitFor(()=>expect(screen.queryByText('کار شخصی')).toBeNull());
 expect(screen.queryByText('پاسخ قدیمی')).toBeNull();
 expect(screen.queryByRole('button',{name:'نمایش بیشتر پیش‌رو'})).toBeNull();
});

it('drops visible team rows immediately when the permission snapshot changes',async()=>{
 const {PermissionProvider}=await import('../../shared/lib/permissions');
 const item={id:'task-24',title:'کار با مجوز قبلی',reason:'آزمایشی',group:'today',dueAt:null,subject_type:'TASK',subject_id:24};
 vi.mocked(apiFetch).mockResolvedValue({ok:true,json:async()=>({items:[item],counts:{today:1},total:1,audience_counts:{mine:0,team:1}})} as Response);
 const view=render(<PermissionProvider role="internal_manager" permissions={['task.view','task.manage']}><DashboardActions/></PermissionProvider>);
 await screen.findByText('کار با مجوز قبلی');
 vi.mocked(apiFetch).mockImplementation(()=>new Promise(()=>{}));
 view.rerender(<PermissionProvider role="internal_manager" permissions={[]}><DashboardActions/></PermissionProvider>);
 expect(screen.queryByText('کار با مجوز قبلی')).toBeNull();
 expect(screen.getByRole('status')).toBeTruthy();
});
