// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen,within} from '@testing-library/react';
import {ViewingPrintSheet,printViewingSheet} from './components/ViewingPrintSheet';
afterEach(()=>{cleanup();document.querySelectorAll('iframe').forEach(node=>node.remove());vi.restoreAllMocks();vi.unstubAllGlobals();});
const rows=[{id:1,property_file_title:'ملک اول',scheduled_at:'2026-11-04T09:00:00+03:30',result:'PENDING',property_address:'نشانی اول',coordination_phone:'09121111111'},{id:2,property_file_title:'ملک دوم',scheduled_at:'2026-11-04T10:00:00+03:30',result:'PENDING'},{id:3,property_file_title:'لغوشده',result:'CANCELLED'}];
it('offers independent selections and excludes cancelled visits',()=>{
 render(<ViewingPrintSheet viewings={rows} title="متقاضی آزمایشی"/>);
 fireEvent.click(screen.getByRole('button',{name:'چاپ برگه بازدیدها'}));const dialog=screen.getByRole('dialog');
 expect(within(dialog).getAllByRole('checkbox')).toHaveLength(2);
 fireEvent.click(within(dialog).getAllByRole('checkbox')[0]);
 expect(within(dialog).getByRole('button',{name:'چاپ بازدیدهای انتخاب‌شده (۱)'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'پاک‌کردن انتخاب'}));expect((within(dialog).getByRole('button',{name:'چاپ بازدیدهای انتخاب‌شده (۰)'}) as HTMLButtonElement).disabled).toBe(true);
});
it('prints authorized records as text with individual result boxes, notes and no executable user markup',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({companyName:'مجموعه آزمایشی',printDescription:'توضیح سربرگ'}))));
 const append=document.body.appendChild.bind(document.body);
 vi.spyOn(document.body,'appendChild').mockImplementation((node:any)=>{const result=append(node);if(node.tagName==='IFRAME'){node.contentWindow.print=vi.fn();node.contentWindow.focus=vi.fn();}return result;});
 const frame=await printViewingSheet([{...rows[0],property_file_title:'<script>bad()</script>'}], 'متقاضی');
 const body=frame.contentDocument!.body;
 expect(body.querySelector('header')?.textContent).toContain('مجموعه آزمایشی');
 expect(body.querySelector('header')?.textContent).toContain('توضیح سربرگ');
 expect(body.querySelectorAll('article')).toHaveLength(1);expect(body.querySelector('script')).toBeNull();
 expect(body.textContent).toContain('<script>bad()</script>');expect(body.textContent).toContain('نشانی اول');expect(body.textContent).toContain('09121111111');
 expect(body.textContent).toContain('هنوز تصمیم نگرفته');expect(body.textContent).toContain('انجام نشد');expect(body.querySelector('.notes')).toBeTruthy();
});

it('does not print a sheet when letterhead settings cannot be loaded',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('{}',{status:503})));
 await expect(printViewingSheet(rows.slice(0,1),'متقاضی')).rejects.toThrow('اطلاعات سربرگ دریافت نشد');
 expect(document.querySelector('iframe[data-crm-print]')).toBeNull();
});
