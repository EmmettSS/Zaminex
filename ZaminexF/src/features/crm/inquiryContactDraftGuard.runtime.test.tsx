import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {requestAppNavigation} from '../../shared/lib/appNavigationGuard';
import {InquiryRegisterPage} from './pages/InquiryRegisterPage';
vi.mock('./components/ContractContactPicker',()=>({ContractContactPicker:({open,onSelect}:{open:boolean;onSelect:(person:{id:number;full_name:string})=>void})=>open?<button onClick={()=>onSelect({id:5,full_name:'شخص آزمایشی'})}>گزینش شخص آزمایشی</button>:null}));
function setup(saved=true){
 const proceed=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async(input,init)=>{
  const url=String(input);
  const body=init?.method==='POST'?saved?{id:83}:{detail:'ثبت آزمایشی ناموفق'}:url.includes('registration-options')?{restricted:false,ranges:[]}:url.includes('deal-types')?[{id:1,display_name:'فروش',is_active:true}]:[];
  return new Response(JSON.stringify(body),{status:init?.method==='POST'&&!saved?500:200,headers:{'Content-Type':'application/json'}});
 }));
 render(<PermissionProvider permissions={['case.create','contact.view']}><InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" navigate={()=>requestAppNavigation(proceed)}/></PermissionProvider>);
 return proceed;
}
afterEach(()=>{cleanup();vi.unstubAllGlobals();localStorage.clear();});
it.each(['نام کامل متقاضی','شماره تماس متقاضی','شرح اولیهٔ درخواست (اختیاری)'])('warns before leaving after editing only %s',async label=>{
 const proceed=setup();
 await screen.findByText('فروش',{exact:true});
 fireEvent.change(screen.getByLabelText(label),{target:{value:label==='شماره تماس متقاضی'?'09121112233':'آزمایشی'}});
 act(()=>expect(requestAppNavigation(proceed)).toBe(false));
 expect(screen.getByRole('dialog',{name:'تغییرات ثبت نشده'})).toBeTruthy();
 expect(proceed).not.toHaveBeenCalled();
});
it('warns before leaving after selecting only an existing applicant',async()=>{
 const proceed=setup();await screen.findByText('فروش',{exact:true});
 fireEvent.click(screen.getByRole('button',{name:'انتخاب از اشخاص موجود'}));
 fireEvent.click(screen.getByRole('button',{name:'گزینش شخص آزمایشی'}));
 act(()=>expect(requestAppNavigation(proceed)).toBe(false));
 expect(screen.getByRole('dialog',{name:'تغییرات ثبت نشده'})).toBeTruthy();
});
it.each([true,false])('clears the contact draft guard only after successful creation: saved=%s',async saved=>{
 const proceed=setup(saved);await screen.findByText('فروش',{exact:true});
 fireEvent.change(screen.getByLabelText('نام کامل متقاضی'),{target:{value:'متقاضی آزمایشی'}});
 fireEvent.change(screen.getByLabelText('شماره تماس متقاضی'),{target:{value:'09121112233'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت درخواست و ادامه'}));
 if(saved){
  await waitFor(()=>expect(proceed).toHaveBeenCalledOnce());
  expect(screen.queryByRole('dialog',{name:'تغییرات ثبت نشده'})).toBeNull();
  expect((screen.getByLabelText('نام کامل متقاضی') as HTMLInputElement).value).toBe('');
 }else{
  await screen.findByText('ثبت آزمایشی ناموفق');
  act(()=>expect(requestAppNavigation(proceed)).toBe(false));
  expect(screen.getByRole('dialog',{name:'تغییرات ثبت نشده'})).toBeTruthy();
 }
});
