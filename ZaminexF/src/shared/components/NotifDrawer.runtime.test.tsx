// @vitest-environment jsdom
import React from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {NotifDrawer} from './NotifDrawer';
import {apiFetch} from '../lib/apiClient';
vi.mock('../lib/apiClient',()=>({apiFetch:vi.fn()}));
afterEach(()=>{cleanup();vi.clearAllMocks();window.history.replaceState({},'','/');});
Element.prototype.scrollIntoView = vi.fn();
async function choose(label:string, option:string) { fireEvent.keyDown(screen.getByRole('combobox',{name:label}),{key:'Enter'}); const row=await screen.findByRole('option',{name:option,exact:true}); fireEvent.pointerUp(row,{pointerType:'touch'}); fireEvent.click(row); }
const notifications=[{id:1,type:'property_approved',title:'ثبت ملک تأیید شد',message:'پرونده آماده است',createdAt:'2026-11-07T09:00:00Z',isRead:false,metadata:{subject_type:'PROPERTY_CASE',subject_id:5}},{id:2,type:'inquiry_assigned',title:'متقاضی تازه',message:'درخواست جدید',is_read:true,metadata:{subject_type:'INQUIRY',subject_id:6}}];
it('opens an accessible left drawer, filters topics, and closes with Escape',async()=>{
 const close=vi.fn();render(<NotifDrawer open onClose={close} notifications={notifications}/>);
 expect(screen.getByRole('dialog',{name:'اعلان‌ها و کارهای من'})).toBeTruthy();
 fireEvent.click(screen.getByRole('checkbox'));
 await choose('موضوع','متقاضی');
 expect(screen.queryByText('ثبت ملک تأیید شد')).toBeNull();expect(screen.getByText('متقاضی تازه')).toBeTruthy();
 fireEvent.keyDown(document.activeElement!,{key:'Escape'});await waitFor(()=>expect(close).toHaveBeenCalled());
});
it('shows read errors and does not falsely mark an unread notice read',async()=>{
 vi.mocked(apiFetch).mockResolvedValue(new Response('{}',{status:500}));
 render(<NotifDrawer open onClose={()=>{}} notifications={notifications}/>);
 fireEvent.click(screen.getByRole('button',{name:'خوانده‌شده: ثبت ملک تأیید شد'}));
 await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('خوانده‌شدن'));
 expect(screen.getByRole('button',{name:'خوانده‌شده: ثبت ملک تأیید شد'})).toBeTruthy();
});
it('loads personal tasks with paging and distinguishes assignments from own work',async()=>{
 vi.mocked(apiFetch).mockImplementation(async()=>new Response(JSON.stringify({count:2,next:null,results:[{id:7,title:'کار من',origin:'self',created_by:1,assigneeId:1,status:'PENDING',due:'2027-01-02',task_type:'ADMINISTRATIVE'},{id:8,title:'کارشناسی مدیر',origin:'assigned',created_by:2,assigneeId:1,status:'PENDING',due:'2027-01-02',task_type:'SITE_VISIT'}]}),{status:200}));
 render(<NotifDrawer open onClose={()=>{}} currentUserId="1" canViewTasks/>);
 fireEvent.click(screen.getByRole('tab',{name:'کارها و پیگیری‌ها'}));await screen.findByText('کارشناسی مدیر');
 await choose('تعیین‌کننده','ساختهٔ خودم');
 await waitFor(()=>expect(screen.queryByText('کارشناسی مدیر')).toBeNull());expect(screen.getByText('کار من')).toBeTruthy();
 expect(String(vi.mocked(apiFetch).mock.calls[0][0])).toContain('scope=mine');
});
it('keeps notification destinations exact',()=>{
 render(<NotifDrawer open onClose={()=>{}} notifications={notifications}/>);
 fireEvent.click(screen.getByRole('button',{name:'مشاهده: ثبت ملک تأیید شد'}));expect(window.location.pathname).toContain('/crm/property-cases/5');
});

it('names the supply destination and does not offer a fake destination for text-only alerts', () => {
 render(<NotifDrawer open onClose={()=>{}} notifications={[
  {id:11,title:'مسئول عرضه تعیین شد',type:'task_assigned',metadata:{subject_type:'PROPERTY_FILE',subject_id:47}},
  {id:12,title:'خبر بدون پیوند',message:'فقط متن'},
 ]}/>);
 const open=screen.getByRole('button',{name:'مشاهده: مسئول عرضه تعیین شد'});
 expect(open.textContent).toContain('مشاهده فایل عرضه');
 expect(screen.queryByRole('button',{name:'مشاهده: خبر بدون پیوند'})).toBeNull();
 fireEvent.click(open);
 expect(window.location.pathname).toBe('/app/property-files/47/');
});

it('starts with unread notices only and lets the user reveal read notices',()=>{
 render(<NotifDrawer open onClose={()=>{}} notifications={notifications}/>);
 expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
 expect(screen.queryByText('متقاضی تازه')).toBeNull();
 fireEvent.click(screen.getByRole('checkbox'));
 expect(screen.getByText('متقاضی تازه')).toBeTruthy();
});

it('keeps the subject picker inside the drawer focus boundary',async()=>{
 render(<NotifDrawer open onClose={()=>{}} notifications={notifications}/>);
 const subject=screen.getByRole('combobox',{name:'موضوع'});
 subject.focus();
 fireEvent.click(subject);
 const search=await screen.findByRole('searchbox',{name:'جست‌وجوی گزینه‌ها'});
 search.focus();
 await waitFor(()=>expect(document.activeElement).toBe(search));
 fireEvent.change(search,{target:{value:'متقاضی'}});
 fireEvent.click(screen.getByRole('option',{name:'متقاضی',exact:true}));
 await waitFor(()=>expect(screen.queryByRole('searchbox')).toBeNull());
 expect(document.activeElement).toBe(screen.getByRole('combobox',{name:'موضوع'}));
 expect(screen.getByRole('dialog',{name:'اعلان‌ها و کارهای من'})).toBeTruthy();
});
