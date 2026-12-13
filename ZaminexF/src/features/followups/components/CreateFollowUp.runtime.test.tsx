// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {CreateFollowUp} from './CreateFollowUp';
vi.mock('../../crm/components/ContractContactPicker',()=>({ContractContactPicker:({open,onSelect}:any)=>open?<button onClick={()=>onSelect({id:42,full_name:'شخص آزمایشی'})}>انتخاب شخص آزمایشی</button>:null}));
vi.mock('../../../shared/components/ui/JalaliDateInput',()=>({JalaliDateInput:({label,value,onChange}:any)=><label>{label}<input value={value} onChange={e=>onChange(e.target.value)}/></label>}));
vi.mock('../../../shared/components/ui/Time24Input',()=>({Time24Input:({label,value,onChange}:any)=><label>{label}<input value={value} onChange={e=>onChange(e.target.value)}/></label>}));
afterEach(cleanup);
const row={id:'81',title:'پیگیری آزمایشی',type:'Call',contact:'آزمایشی',consultant:'مسئول اصلی',consultantId:'7',date:'2030-01-01T05:30:00.000Z',status:'scheduled',probability:0,propertyId:'40',outcome:null};
it.each(['7','9'])('keeps the actual owner and property while consultant %s edits',async(currentUserId)=>{
 const submit=vi.fn(async()=>{});render(<CreateFollowUp role="consultant" currentUserId={currentUserId} userName="کاربر جاری" navigate={vi.fn()} onSubmit={submit} isSubmitting={false} submitError={null} editingFollowup={row as any} consultants={[]} properties={[{id:40,title:'ملک اصلی'} as any]}/>);
 expect(screen.queryByPlaceholderText('مثال: علیرضا محمدی')).toBeNull();expect(screen.queryByRole('button',{name:'انتخاب از اشخاص'})).toBeNull();
 expect(screen.getByText('مسئول اصلی')).toBeTruthy();expect(screen.getByText('ملک اصلی')).toBeTruthy();
 expect(screen.queryByRole('combobox',{name:'کارشناس مسئول'})).toBeNull();expect(screen.queryByRole('combobox',{name:'ملک مرتبط'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));await waitFor(()=>expect(submit).toHaveBeenCalledWith(expect.objectContaining({consultantId:'7',propertyId:'40'}),'81'));
});

function createForm(){
 const submit=vi.fn(async()=>{});render(<CreateFollowUp role="consultant" currentUserId="7" userName="کاربر جاری" navigate={vi.fn()} onSubmit={submit} isSubmitting={false} submitError={null} consultants={[]} properties={[]}/>);
 fireEvent.change(screen.getByPlaceholderText('مثال: تماس پیگیری پس از بازدید ملک'),{target:{value:'پیگیری آزمایشی'}});
 fireEvent.change(screen.getByRole('textbox',{name:'تاریخ برنامه‌ریزی'}),{target:{value:'2030-01-01'}});
 fireEvent.change(screen.getByRole('textbox',{name:'زمان (به وقت تهران)'}),{target:{value:'09:00'}});
 fireEvent.click(screen.getByRole('button',{name:'انتخاب از اشخاص'}));fireEvent.click(screen.getByRole('button',{name:'انتخاب شخص آزمایشی'}));return submit;
}
it('creates a standalone followup with the selected CRM person identity',async()=>{
 const submit=createForm();fireEvent.click(screen.getByRole('button',{name:'ذخیره پیگیری'}));
 await waitFor(()=>expect(submit).toHaveBeenCalledWith(expect.objectContaining({contact:'شخص آزمایشی',contactId:'42'}),null));
});
it('clears CRM identity when the selected contact name is edited',async()=>{
 const submit=createForm();fireEvent.change(screen.getByPlaceholderText('مثال: علیرضا محمدی'),{target:{value:'نام دستی'}});fireEvent.click(screen.getByRole('button',{name:'ذخیره پیگیری'}));
 await waitFor(()=>expect(submit).toHaveBeenCalled());expect(submit.mock.calls[0][0]).toMatchObject({contact:'نام دستی'});expect(submit.mock.calls[0][0]).not.toHaveProperty('contactId');
});
