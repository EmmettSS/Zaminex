// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {FollowUpsPage} from './FollowUpsPage';
import {apiFetch} from '../../../shared/lib/apiClient';
vi.mock('../../../shared/lib/apiClient',()=>({apiFetch:vi.fn(),readJson:async(r:any)=>r.json(),apiErrorMessage:()=> 'ذخیره انجام نشد'}));
vi.mock('../../../shared/lib/permissions',()=>({usePermissions:()=>({can:()=>true})}));
const linkedState = vi.hoisted(()=>({value:{} as any}));
vi.mock('../../../shared/lib/useLinkedRecord',()=>({useLinkedRecord:()=>linkedState.value}));
vi.mock('../../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input value={value} onChange={e=>onChange(e.target.value)}/></label>}));
vi.mock('../../../shared/components/ActionMenu',()=>({ActionMenu:({actions}:any)=><>{actions.map((a:any)=><button key={a.label} onClick={a.onClick}>{a.label}</button>)}</>}));
afterEach(()=>{cleanup();vi.clearAllMocks();linkedState.value={};});
const base={id:'1',title:'تماس آزمایشی',type:'Call',contact:'آزمایشی',consultant:'کارشناس',consultantId:'7',date:'2030-01-01',status:'scheduled',probability:0,propertyId:null,outcome:null};
function setup(row:any=base){const onLoad=vi.fn(async()=>[row]);render(<FollowUpsPage page="my-followups" role="consultant" currentUserId="7" navigate={vi.fn()} onLoad={onLoad} onEdit={vi.fn()} onDelete={vi.fn()} onArchive={vi.fn()} csrfToken="test"/>);return onLoad;}
it('requires a real completion result and keeps input on API failure',async()=>{
 setup();fireEvent.click(await screen.findByRole('button',{name:'ثبت نتیجه'}));
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه و تکمیل'}));expect(apiFetch).not.toHaveBeenCalled();
 fireEvent.change(screen.getByRole('textbox',{name:'نتیجه پیگیری'}),{target:{value:'با مشتری صحبت شد'}});
 vi.mocked(apiFetch).mockResolvedValue({ok:false,json:async()=>({})} as any);
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه و تکمیل'}));await waitFor(()=>expect(apiFetch).toHaveBeenCalled());
 await waitFor(()=>expect(screen.getByRole('alert').textContent).toBe('ذخیره انجام نشد'));
 expect((screen.getByRole('textbox',{name:'نتیجه پیگیری'}) as HTMLTextAreaElement).value).toBe('با مشتری صحبت شد');
 expect(apiFetch).toHaveBeenCalledWith('/followups/api/followups/1/complete/',expect.objectContaining({method:'POST',body:JSON.stringify({outcome:'با مشتری صحبت شد',probability:0,version:undefined})}),'test');
});
it('sends archive/status filters and does not complete archived rows',async()=>{
 const load=setup({...base,is_archived:true});await screen.findByText('تماس آزمایشی');
 expect(screen.queryByRole('button',{name:'ثبت نتیجه'})).toBeNull();expect(screen.getByRole('button',{name:'بازگردانی از بایگانی'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'بایگانی‌شده'}));await waitFor(()=>expect(load).toHaveBeenLastCalledWith(expect.objectContaining({archived:true})));
 fireEvent.click(screen.getByRole('button',{name:'تکمیل‌شده'}));await waitFor(()=>expect(load).toHaveBeenLastCalledWith(expect.objectContaining({archived:false,status:'completed'})));
});
it('does not infer historical origin or offer postpone without server permission',async()=>{
 setup();await screen.findByText('تماس آزمایشی');expect(screen.getAllByText(/ثبت‌کننده نامشخص/).length).toBeGreaterThan(0);expect(screen.queryByRole('button',{name:'تعویق'})).toBeNull();
});
it('offers postpone only when permitted and rejects missing future date',async()=>{
 setup({...base,origin:'self',canReschedule:true});fireEvent.click(await screen.findByRole('button',{name:'تعویق'}));
 fireEvent.change(screen.getByRole('textbox',{name:'دلیل تعویق'}),{target:{value:'زمان بیشتری لازم است'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت تعویق'}));expect(apiFetch).not.toHaveBeenCalled();expect(screen.getByRole('alert').textContent).toContain('آینده');
});
it('completes with entered result, preserves zero probability and refreshes',async()=>{
 const load=setup({...base,status:'scheduled'});fireEvent.click(await screen.findByRole('button',{name:'ثبت نتیجه'}));
 fireEvent.change(screen.getByRole('textbox',{name:'نتیجه پیگیری'}),{target:{value:'نتیجه واقعی'}});
 vi.mocked(apiFetch).mockResolvedValue({ok:true,json:async()=>({id:'1'})} as any);
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه و تکمیل'}));
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());expect(load.mock.calls.length).toBeGreaterThan(1);
 expect(JSON.parse(String(vi.mocked(apiFetch).mock.calls[0][1]?.body))).toEqual({outcome:'نتیجه واقعی',probability:0});
});
it('requires date paired with next action and does not send a completion early',async()=>{
 setup();fireEvent.click(await screen.findByRole('button',{name:'ثبت نتیجه'}));
 fireEvent.change(screen.getByRole('textbox',{name:'نتیجه پیگیری'}),{target:{value:'نتیجه واقعی'}});
 fireEvent.change(screen.getByRole('textbox',{name:'اقدام بعدی (اختیاری)'}),{target:{value:'تماس مجدد'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه و تکمیل'}));expect(apiFetch).not.toHaveBeenCalled();expect(screen.getByRole('alert').textContent).toContain('آینده');
});
it('never offers completion or postponement for completed records',async()=>{
 setup({...base,status:'completed',canReschedule:true});await screen.findByText('تماس آزمایشی');
 expect(screen.queryByRole('button',{name:'ثبت نتیجه'})).toBeNull();expect(screen.queryByRole('button',{name:'تعویق'})).toBeNull();
});
it('unarchives using the command API',async()=>{
 const load=setup({...base,is_archived:true,version:4});vi.mocked(apiFetch).mockResolvedValue({ok:true,json:async()=>({})} as any);
 fireEvent.click(await screen.findByRole('button',{name:'بازگردانی از بایگانی'}));
 await waitFor(()=>expect(load.mock.calls.length).toBeGreaterThan(1));expect(apiFetch).toHaveBeenCalledWith('/followups/api/followups/1/unarchive/',{method:'POST',body:'{"version":4}'},'test');
});

it('postpones with reason, future Tehran ISO instant and version',async()=>{
 const load=setup({...base,origin:'self',canReschedule:true,version:5});fireEvent.click(await screen.findByRole('button',{name:'تعویق'}));
 fireEvent.change(screen.getByRole('textbox',{name:'دلیل تعویق'}),{target:{value:'مشتری زمان دیگری خواست'}});
 fireEvent.change(screen.getByRole('textbox',{name:'زمان جدید پیگیری'}),{target:{value:'2031-01-01T05:30:00.000Z'}});
 vi.mocked(apiFetch).mockResolvedValue({ok:true,json:async()=>({})} as any);
 fireEvent.click(screen.getByRole('button',{name:'ثبت تعویق'}));await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 expect(apiFetch).toHaveBeenCalledWith('/followups/api/followups/1/reschedule/',{method:'POST',body:JSON.stringify({scheduled_at:'2031-01-01T05:30:00.000Z',reason:'مشتری زمان دیگری خواست',version:5})},'test');expect(load.mock.calls.length).toBeGreaterThan(1);
});

it('hides permanent delete only for exact task-linked followups',async()=>{
 setup({...base,linkedTaskId:44});await screen.findByText('تماس آزمایشی');expect(screen.queryByRole('button',{name:'حذف'})).toBeNull();expect(screen.getByRole('button',{name:'بایگانی'})).toBeTruthy();
});
it('retains delete for historical unlinked followups',async()=>{
 setup();await screen.findByText('تماس آزمایشی');expect(screen.getByRole('button',{name:'حذف'})).toBeTruthy();
});
it('offers completion and postponement on the precise linked record outside list filters',async()=>{
 linkedState.value={id:'99',record:{...base,id:'99',title:'پیگیری مرتبط',linkedTaskId:44,canReschedule:true},reload:vi.fn(),close:vi.fn()};
 setup({...base,status:'completed'});await screen.findByRole('heading',{name:'پیگیری مرتبط'});
 expect(screen.getByRole('button',{name:'تعویق'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'حذف'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه'}));expect(screen.getByRole('dialog').textContent).toContain('پیگیری مرتبط');
});
it.each([['scheduled','برنامه‌ریزی‌شده'],['completed','تکمیل‌شده'],['cancelled','لغوشده']])('translates linked followup status %s and shows its actual outcome',async(status,label)=>{
 linkedState.value={id:'99',record:{...base,id:'99',title:'پیگیری مرتبط',status,outcome:'نتیجه واقعی تماس'},reload:vi.fn(),close:vi.fn()};
 setup();await screen.findByRole('heading',{name:'پیگیری مرتبط'});
 const detail=screen.getByRole('region',{name:'جزئیات پیگیری'});
 expect(detail.textContent).toContain(label);expect(detail.textContent).not.toContain(status);expect(detail.textContent).toContain('نتیجه واقعی تماس');
});

it('opens each list card through its own accessible link and keeps actions independent',async()=>{
 const open=vi.fn();linkedState.value={open};
 setup();const link=await screen.findByRole('link',{name:'مشاهده جزئیات تماس آزمایشی'});
 expect(link.getAttribute('href')).toContain('followup=1');
 fireEvent.click(screen.getByRole('button',{name:'ویرایش'}));expect(open).not.toHaveBeenCalled();
 fireEvent.click(link);expect(open).toHaveBeenCalledWith('1');
});
it('opens details in one modal over the preserved list and closes through its controller',async()=>{
 const close=vi.fn();linkedState.value={id:'99',record:{...base,id:'99',title:'پیگیری مرتبط',notes:'توضیح کامل تماس',outcome:'پاسخ مشتری'},close,reload:vi.fn()};
 setup();expect(await screen.findByRole('heading',{name:'پیگیری مرتبط'})).toBeTruthy();
 expect(screen.queryByRole('heading',{name:'هوش پیگیری'})).toBeNull();
 expect(screen.queryByRole('link',{name:'مشاهده جزئیات تماس آزمایشی'})).toBeNull();
 expect(screen.getByText('توضیح کامل تماس')).toBeTruthy();expect(screen.getByText('پاسخ مشتری')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'بستن جزئیات پیگیری'}));expect(close).toHaveBeenCalledOnce();
});
it('keeps unavailable record errors separate from an empty list and offers retry',()=>{
 const reload=vi.fn();linkedState.value={id:'99',record:null,error:'اجازه مشاهده ندارید',loading:false,close:vi.fn(),reload};
 setup();expect(screen.getByRole('alert').textContent).toContain('اجازه مشاهده ندارید');
 expect(screen.queryByRole('heading',{name:'هوش پیگیری'})).toBeNull();
 const calls=reload.mock.calls.length;fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره'}));expect(reload).toHaveBeenCalledTimes(calls+1);
});
it('shows a dedicated loading state while retrieving an exact followup',()=>{
 linkedState.value={id:'99',record:null,loading:true,close:vi.fn(),reload:vi.fn()};setup();
 expect(screen.getByRole('status').textContent).toContain('در حال دریافت پیگیری');
 expect(screen.queryByRole('heading',{name:'هوش پیگیری'})).toBeNull();
});
it('shows an unarchive failure inside the dedicated detail without hiding the record',async()=>{
 linkedState.value={id:'99',record:{...base,id:'99',title:'پیگیری مرتبط',is_archived:true},close:vi.fn(),reload:vi.fn()};
 vi.mocked(apiFetch).mockResolvedValue({ok:false,json:async()=>({})} as any);
 setup();fireEvent.click(screen.getByRole('button',{name:'بازگردانی از بایگانی'}));
 await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('ذخیره انجام نشد'));
 expect(screen.getByRole('heading',{name:'پیگیری مرتبط'})).toBeTruthy();
});


it('keeps cancelled records terminal and exposes their cancellation reason and result source',async()=>{
 linkedState.value={id:'99',record:{...base,id:'99',title:'پیگیری لغوشده',status:'cancelled',canReschedule:true,cancellation_reason:'پرونده با قرارداد قطعی پایان یافت',result_source:'workflow'},reload:vi.fn(),close:vi.fn()};
 setup();await screen.findByRole('heading',{name:'پیگیری لغوشده'});
 expect(screen.queryByRole('button',{name:'ثبت نتیجه'})).toBeNull();expect(screen.queryByRole('button',{name:'تعویق'})).toBeNull();
 const detail=screen.getByRole('region',{name:'جزئیات پیگیری'});
 expect(detail.textContent).toContain('لغوشده');expect(detail.textContent).not.toContain('برنامه‌ریزی‌شده');
 expect(detail.textContent).toContain('پرونده با قرارداد قطعی پایان یافت');expect(detail.textContent).toContain('گردش کار');
});
it('requests cancelled records through the lifecycle filter',async()=>{
 const load=setup();await screen.findByText('تماس آزمایشی');
 fireEvent.click(screen.getByRole('button',{name:'لغوشده'}));
 await waitFor(()=>expect(load).toHaveBeenLastCalledWith(expect.objectContaining({status:'cancelled',archived:false})));
});

it('keeps an automatic viewing step tied to the actual case action',async()=>{
 setup({...base,title:'ثبت بازدید آزمایشی',managedByWorkflow:true,purpose:'viewing_schedule',workflowOrigin:'automatic'});
 await screen.findByText('ثبت بازدید آزمایشی');
 expect(screen.queryByRole('button',{name:'ثبت نتیجه'})).toBeNull();
});
