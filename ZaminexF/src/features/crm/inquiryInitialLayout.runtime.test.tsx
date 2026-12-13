// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor,within} from '@testing-library/react';
import {InquiryRegisterPage} from './pages/InquiryRegisterPage';
import type {Role} from '../../shared/lib/types';
vi.mock('../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/></label>}));

async function selectSaleNeed(){
 Element.prototype.scrollIntoView = vi.fn();
 await waitFor(()=>expect(screen.queryByRole('combobox',{name:'نوع معامله'}) || screen.queryAllByText('فروش',{exact:true})[0]).toBeTruthy());
 const combo=screen.queryByRole('combobox',{name:'نوع معامله'});
 if(!combo)return;
 fireEvent.keyDown(combo,{key:'Enter'});
 fireEvent.click(await screen.findByRole('option',{name:'فروش'}));
}
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.localStorage.clear();});
const json=(data:unknown)=>new Response(JSON.stringify(data));
function setup(role:Role,host=false){
 const posted:any[]=[];vi.stubGlobal('fetch',vi.fn(async(input,init)=>{
  const url=String(input);if (url.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});
  if(init?.method==='POST'){posted.push(JSON.parse(String(init.body)));return json({id:81});}
  if(url.includes('/workflow-settings/policy/'))return json({auto_accept_property_leads:false,auto_accept_inquiries:false});
  if(url.includes('/deal-types/'))return json([{id:1,display_name:'فروش',is_active:true}]);
  if(url.includes('/contacts/'))return json([{id:5,full_name:'متقاضی آزمایشی',phones:[]}]);
  if(url.includes('/scopes/'))return json([{id:1,name:'رنج آزمایشی',is_active:true}]);
  return json([]);
 }));
 const view=render(<>{host?<div id="page-actions"/>:null}<InquiryRegisterPage role={role} currentUserId="7" csrfToken="" navigate={vi.fn()}/></>);
 return {posted,...view};
}
it.each(['admin','range_manager','consultant'] as const)('orders and numbers the initial sections like the property form for %s',async(role)=>{
 const {container}=setup(role);await screen.findByRole('heading',{name:'مرحلهٔ ۱: اطلاعات اولیهٔ متقاضی'});
 const groups=Array.from(container.querySelectorAll('section[aria-labelledby^="inquiry-initial-"]'));
 expect(groups.map(g=>g.querySelector('h4')?.textContent?.replace(/\s+/g,' ').trim())).toEqual(['۱اطلاعات متقاضی','۲نیاز و بودجه']);
 expect(groups.every(g=>g.classList.contains('form-section')&&g.classList.contains('rounded-xl'))).toBe(true);
});
it('submits once from the same bottom action host as property registration',async()=>{
 const {posted}=setup('consultant',true);
 await waitFor(()=>expect(screen.getByRole('region',{name:'اقدام‌های ثبت متقاضی'}).closest('#page-actions')).toBeTruthy());
 const bar=screen.getByRole('region',{name:'اقدام‌های ثبت متقاضی'});
 const submit=within(bar).getByRole('button',{name:'ثبت درخواست و ادامه'});
 expect(submit.getAttribute('form')).toBe('inquiry-register-lead-form');
 fireEvent.click(await screen.findByRole('button',{name:'انتخاب از اشخاص موجود'}));
 fireEvent.click(await within(await screen.findByRole('dialog',{name:'انتخاب از اشخاص'})).findByRole('button',{name:/متقاضی آزمایشی/}));
 await selectSaleNeed();
 fireEvent.click(submit);
 await waitFor(()=>expect(posted).toHaveLength(1));expect(posted[0].contact).toBe(5);
 expect(screen.getAllByRole('button',{name:'ثبت درخواست و ادامه'})).toHaveLength(1);
});
it('keeps a sticky fallback when the app action host is absent',async()=>{
 setup('consultant');const bar=await screen.findByRole('region',{name:'اقدام‌های ثبت متقاضی'});
 expect(bar.parentElement?.classList.contains('sticky')).toBe(true);
 expect(bar.parentElement?.classList.contains('bottom-0')).toBe(true);
});

it('does not bypass missing-applicant validation when the form is submitted directly',async()=>{
 const {posted}=setup('consultant');await screen.findByRole('region',{name:'اقدام‌های ثبت متقاضی'});
 fireEvent.submit(document.getElementById('inquiry-register-lead-form')!);
 expect(posted).toHaveLength(0);
});


it('starts with new applicant fields and opens the same people dialog as property registration without losing typed values',async()=>{
 setup('consultant');
 const name=await screen.findByLabelText('نام کامل متقاضی');
 fireEvent.change(name,{target:{value:'متقاضی آزمایشی تازه'}});
 fireEvent.change(screen.getByLabelText('شماره تماس متقاضی'),{target:{value:'09121112233'}});
 fireEvent.click(screen.getByRole('button',{name:'انتخاب از اشخاص موجود'}));
 const dialog=await screen.findByRole('dialog',{name:'انتخاب از اشخاص'});
 fireEvent.click(within(dialog).getByRole('button',{name:'انصراف'}));
 expect((screen.getByLabelText('نام کامل متقاضی') as HTMLInputElement).value).toBe('متقاضی آزمایشی تازه');
 fireEvent.click(screen.getByRole('button',{name:'انتخاب از اشخاص موجود'}));
 fireEvent.click(await within(await screen.findByRole('dialog',{name:'انتخاب از اشخاص'})).findByRole('button',{name:/متقاضی آزمایشی/}));
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(screen.getByText('متقاضی آزمایشی')).toBeTruthy();
 expect(screen.queryByLabelText('نام کامل متقاضی')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ثبت شخص جدید'}));
 expect((screen.getByLabelText('نام کامل متقاضی') as HTMLInputElement).value).toBe('متقاضی آزمایشی تازه');
});


it('explains independent assignment for an admin without asking for a global responsible person',async()=>{
 setup('admin');
 expect(await screen.findByText('بعد از ثبت، هر محله به رنج منطبق فرستاده می‌شود و مدیر همان رنج کارشناس را تعیین می‌کند.')).toBeTruthy();
 expect(screen.queryByRole('button',{name:/مسئول پرونده انتخاب مسئول پرونده/})).toBeNull();
 expect(screen.queryByLabelText('مهلت پیگیری')).toBeNull();
 expect(screen.queryByRole('combobox',{name:'رنج مسئول'})).toBeNull();
});

it('does not select one global range for an inquiry whose neighborhoods route independently',async()=>{
 setup('consultant');
 await screen.findByRole('heading',{name:'مرحلهٔ ۱: اطلاعات اولیهٔ متقاضی'});
 expect(screen.queryByRole('combobox',{name:'رنج پرونده (الزامی)'})).toBeNull();
 expect(screen.queryByText('رنج آزمایشی')).toBeNull();
 expect(screen.getByText('بعد از ثبت، هر محله به رنج منطبق فرستاده می‌شود و مدیر همان رنج کارشناس را تعیین می‌کند.')).toBeTruthy();
});

it('blocks a consultant without active coverage before creating a person or inquiry',async()=>{
 const posts:Record<string,unknown>[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input,init)=>{
  if(init?.method==='POST'){posts.push(JSON.parse(String(init.body)));return json({id:82});}
  if(String(input).includes('registration-options'))return json({restricted:true,ranges:[]});
  if(String(input).includes('/deal-types/'))return json([{id:1,display_name:'فروش',is_active:true}]);
  return json([]);
 }));
 render(<InquiryRegisterPage role="consultant" currentUserId="7" csrfToken="" navigate={vi.fn()}/>);
 fireEvent.change(await screen.findByLabelText('نام کامل متقاضی'),{target:{value:'متقاضی آزمایشی'}});
 fireEvent.change(screen.getByLabelText('شماره تماس متقاضی'),{target:{value:'09121112233'}});
 await screen.findByText('رنج فعالی با نوع معامله و محلهٔ قابل ثبت برای شما تعریف نشده است.');
 expect((screen.getByRole('button',{name:'ثبت درخواست و ادامه'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.submit(document.getElementById('inquiry-register-lead-form')!);
 expect(posts).toHaveLength(0);
});

it('rejects an incomplete need before creating either the person or the inquiry',async()=>{
 const posts:unknown[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input,init)=>{if(init?.method==='POST')posts.push(init.body);if(String(input).includes('registration-options'))return json({restricted:false,ranges:[]});if(String(input).includes('deal-types'))return json([{id:1,display_name:'فروش'},{id:2,display_name:'اجاره'}]);return json([]);}));
 render(<InquiryRegisterPage role="consultant" currentUserId="7" csrfToken="" navigate={vi.fn()}/>);
 fireEvent.change(await screen.findByLabelText('نام کامل متقاضی'),{target:{value:'متقاضی آزمایشی'}});
 fireEvent.change(screen.getByLabelText('شماره تماس متقاضی'),{target:{value:'09121112233'}});
 fireEvent.submit(document.getElementById('inquiry-register-lead-form')!);
 expect(await screen.findByText('نیاز 1: نوع معامله را انتخاب کنید.')).toBeTruthy();
 expect(posts).toHaveLength(0);
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
