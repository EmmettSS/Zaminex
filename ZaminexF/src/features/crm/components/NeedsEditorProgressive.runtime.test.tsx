// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import {render, cleanup, fireEvent, screen, within} from '@testing-library/react';
import { emptyNeedsRow, NeedsEditor, needsRowErrors, needsRowsPayload, preferenceToNeedsRow, prepareNeedsRows, type NeedsRow } from './NeedsEditor';
import { InquiryNeedsSummary } from './InquiryNeedsSummary';
import { budgetLabel } from '../lib/commercialDomain';
afterEach(cleanup);
const types = [{id:1,display_name:'خرید',published_version:{behavior_snapshot:{financial_mapping:{sale_price:'price'}}}},{id:2,display_name:'رهن',published_version:{behavior_snapshot:{financial_mapping:{deposit:'deposit'}}}}];
function Editor({initial=[emptyNeedsRow('1')],dealTypes=types}:{initial?:NeedsRow[];dealTypes?:typeof types}) {
 const [rows,setRows]=useState(initial);
 return <><NeedsEditor rows={rows} onChange={setRows} dealTypes={dealTypes} districts={[{id:1,display_name:'منطقه یک'}]} propertyTypes={[{id:2,display_name:'آپارتمان'}]}/><output data-testid="payload">{JSON.stringify(needsRowsPayload(rows))}</output></>;
}
it('keeps property and maximum budget primary, discloses optional details and preserves closed values',()=>{
 render(<Editor/>);
 expect(screen.getByRole('group',{name:'انواع ملک مطلوب'}).closest('details')).toBeNull();
 const details=screen.getByText(/جزئیات بیشتر/).closest('details')!;
 expect(details.open).toBe(false);
 expect(screen.getByRole('textbox',{name:'حداکثر مبلغ (تومان)'})).toBeTruthy();
 details.open=true;fireEvent(details,new Event('toggle'));
 fireEvent.change(screen.getByRole('textbox',{name:'حداقل متراژ'}),{target:{value:'۸۰'}});
 details.open=false;fireEvent(details,new Event('toggle'));
 expect(screen.getByTestId('payload').textContent).toContain('"min_area":80');
 expect(within(details).getByText(/۸۰/)).toBeTruthy();
});
it('opens existing advanced values and explains choosing a type first',()=>{
 render(<Editor initial={[{...emptyNeedsRow('1'),min_area:'80'}]}/>);
 expect(screen.getByText(/جزئیات بیشتر/).closest('details')!.open).toBe(true);
 cleanup();render(<Editor initial={[emptyNeedsRow()]}/>);
 expect(screen.getByText(/ابتدا نوع معامله را انتخاب کنید/)).toBeTruthy();
});
it('adds an independent same-type need while preserving each row selection',()=>{
 render(<Editor/>);fireEvent.click(screen.getByLabelText('آپارتمان'));
 fireEvent.click(screen.getByRole('button',{name:'افزودن نیاز مستقل'}));
 const payload=JSON.parse(screen.getByTestId('payload').textContent!);
 expect(payload.map((row:{deal_type:number})=>row.deal_type)).toEqual([1,1]);
 expect(payload[0].property_types).toEqual([2]);expect(payload[1].property_types).toEqual([]);
 expect((screen.getByRole('button',{name:'افزودن نیاز مستقل'}) as HTMLButtonElement).disabled).toBe(false);
});
it('limits only adding and retains historical inactive rows above twelve',()=>{
 const initial=Array.from({length:13},(_,i)=>emptyNeedsRow(String(20+i)));
 render(<Editor initial={initial}/>);
 expect(screen.getAllByRole('combobox',{name:'نوع معامله'})).toHaveLength(13);
 expect((screen.getByRole('button',{name:'افزودن نیاز مستقل'}) as HTMLButtonElement).disabled).toBe(true);
 expect(screen.getByText(/سقف ۱۲ نیاز/)).toBeTruthy();
 expect(within(screen.getAllByRole('combobox',{name:'نوع معامله'})[0]).getByText(/نوع معامله ثبت‌شده #20/)).toBeTruthy();
});
it('normalizes Persian and Arabic numeric inputs and rejects invalid or incomplete rows',()=>{
 const row={...emptyNeedsRow('1'),min_area:'۸۰٫۵',max_area:'١٢٠',min_rooms:'۲'};
 expect(needsRowsPayload([row])[0]).toMatchObject({min_area:80.5,max_area:120,min_rooms:2});
 expect(needsRowErrors([{...row,min_area:'۱۲۱'}]).join(' ')).toContain('متراژ');
 expect(needsRowErrors([{...row,min_rooms:'۱٫۵'}]).join(' ')).toContain('اتاق');
 expect(needsRowErrors([{...row,required_conditions:[{label:'',field:'area',operator:'GTE',value:'50'}]}]).join(' ')).toContain('شرط');
 expect(needsRowErrors([{...row,min_area:'abc'}]).join(' ')).toContain('متراژ');
});
it('initial create ignores wholly blank rows only and edit requires a selected need',()=>{
 expect(prepareNeedsRows([emptyNeedsRow()],{allowEmpty:true})).toMatchObject({errors:[],payload:[]});
 expect(prepareNeedsRows([]).errors.length).toBeGreaterThan(0);
 expect(prepareNeedsRows([{...emptyNeedsRow(),min_area:'80'}],{allowEmpty:true}).errors.join(' ')).toContain('نوع معامله');
 expect(prepareNeedsRows([{...emptyNeedsRow(),required_conditions:[{label:'',field:'area',operator:'GTE',value:''}]}],{allowEmpty:true}).errors.length).toBeGreaterThan(0);
});
it('roundtrips legacy condition values without coercion and renders unknown and IN values read-only',()=>{
 const conditions=[{label:'گزینه‌ها',field:'rooms',operator:'IN',value:[1,2]},{label:'قدیمی',field:'custom',operator:'FUTURE',value:{raw:true}},{label:'عدد تاریخی',field:'rooms',operator:'EQ',value:3}];
 const row=preferenceToNeedsRow({deal_type:77,criteria:{required:conditions}});
 expect(needsRowsPayload([row])[0].required_conditions).toEqual(conditions);
 render(<Editor initial={[row]}/>);
 expect(screen.getByText(/۱، ۲/)).toBeTruthy();expect(screen.getByText(/قدیمی · custom · FUTURE/)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'حذف شرط 1'}));
 expect(JSON.parse(screen.getByTestId('payload').textContent!)[0].required_conditions).toEqual(conditions.slice(1));
});
it('summarizes single-sided and missing bounds without an unknown endpoint',()=>{
 expect(budgetLabel({deal_type:1,max_amount:'100'}, {sale_price:'price'})).toBe('تا ۱۰۰ تومان');
 expect(budgetLabel({deal_type:1,min_amount:'100'}, {sale_price:'price'})).toBe('از ۱۰۰ تومان');
 expect(budgetLabel({deal_type:1}, {sale_price:'price'})).toBe('بودجه ثبت نشده است');
 render(<InquiryNeedsSummary preferences={[{deal_type:1,min_area:80}]} dealTypes={types} districts={[]} propertyTypes={[]}/>);
 expect(screen.getByText(/متراژ: از ۸۰ متر/)).toBeTruthy();
 expect(screen.queryByText(/نامشخص/)).toBeNull();
});
it('validates full-size money bounds without losing digit precision and allows empty budgets',()=>{
 expect(needsRowErrors([{...emptyNeedsRow('1'),min_amount:'9007199254740993',max_amount:'9007199254740992'}]).join(' ')).toContain('بودجه');
 expect(prepareNeedsRows([emptyNeedsRow('1')])).toMatchObject({errors:[]});
 expect(needsRowErrors([emptyNeedsRow('1'),emptyNeedsRow('1')])).toEqual([]);
});
it('disables adding at twelve even when another active type exists',()=>{
 const dealTypes=Array.from({length:13},(_,index)=>({...types[0],id:index+1}));
 render(<Editor initial={dealTypes.slice(0,12).map(type=>emptyNeedsRow(type.id))} dealTypes={dealTypes}/>);
 expect((screen.getByRole('button',{name:'افزودن نیاز مستقل'}) as HTMLButtonElement).disabled).toBe(true);
 expect(JSON.parse(screen.getByTestId('payload').textContent!)).toHaveLength(12);
});
it('exposes editable condition controls with names and keeps partial conditions visible until corrected or removed',()=>{
 render(<Editor initial={[{...emptyNeedsRow('1'),required_conditions:[{label:'',field:'area',operator:'GTE',value:''}]}]}/>);
 expect(screen.getByRole('textbox',{name:'عنوان شرط 1'})).toBeTruthy();
 expect(screen.getByRole('combobox',{name:'فیلد شرط 1'})).toBeTruthy();
 expect(screen.getByRole('combobox',{name:'مقایسه شرط 1'})).toBeTruthy();
 fireEvent.change(screen.getByRole('textbox',{name:'مقدار شرط 1'}),{target:{value:'80'}});
 expect(screen.getByText(/عنوان، فیلد، مقایسه و مقدار شرط/)).toBeTruthy();
 expect(JSON.parse(screen.getByTestId('payload').textContent!)[0].required_conditions).toHaveLength(1);
 fireEvent.change(screen.getByRole('textbox',{name:'عنوان شرط 1'}),{target:{value:'حداقل متراژ'}});
 expect(screen.queryByText(/عنوان، فیلد، مقایسه و مقدار شرط/)).toBeNull();
});
it('preserves valid existing decimal budgets and still checks their ordering',()=>{
 expect(prepareNeedsRows([{...emptyNeedsRow('1'),min_amount:'100.50',max_amount:'200.00'}])).toMatchObject({errors:[],payload:[{min_amount:'100.50',max_amount:'200.00'}]});
 expect(needsRowErrors([{...emptyNeedsRow('1'),min_amount:'200.00',max_amount:'100.00'}]).join(' ')).toContain('بودجه');
});
it('keeps details open and focused when replacing its sole advanced value',()=>{
 render(<Editor initial={[{...emptyNeedsRow('1'),min_area:'80'}]}/>);
 const input=screen.getByRole('textbox',{name:'حداقل متراژ'});
 const details=input.closest('details')!;
 input.focus();fireEvent.change(input,{target:{value:''}});
 expect(details.open).toBe(true);expect(document.activeElement).toBe(input);
 fireEvent.change(input,{target:{value:'90'}});
 expect(details.open).toBe(true);
 expect(JSON.parse(screen.getByTestId('payload').textContent!)[0].min_area).toBe(90);
 details.open=false;fireEvent(details,new Event('toggle'));
 fireEvent.change(screen.getByRole('textbox',{name:'حداکثر مبلغ (تومان)'}),{target:{value:'100'}});
 expect(details.open).toBe(false);
});
it('preserves each surviving row disclosure choice when removing an earlier row',()=>{
 render(<Editor initial={[{...emptyNeedsRow('1'),min_area:'80'},{...emptyNeedsRow('2'),min_area:'90'}]}/>);
 const details=screen.getAllByText('جزئیات بیشتر (اختیاری)')[1].closest('details')!;
 details.open=false;fireEvent(details,new Event('toggle'));
 fireEvent.click(screen.getAllByRole('button',{name:'حذف این نیاز'})[0]);
 expect(screen.getByText('جزئیات بیشتر (اختیاری)').closest('details')).toBe(details);
 expect(details.open).toBe(false);
});
it.each(['min_area','max_area','min_rooms','min_amount','max_amount','max_deposit','max_monthly_rent'] as const)('rejects nonblank separator-only %s without changing blank or zero semantics',field=>{
 for(const value of [',','٬',' ,٬ ']) {
  const result=prepareNeedsRows([{...emptyNeedsRow('1'),[field]:value}]);
  expect(result.errors.length).toBeGreaterThan(0);expect(result.payload).toEqual([]);
 }
 const blank=prepareNeedsRows([{...emptyNeedsRow('1'),[field]:' '}]);
 expect(blank.errors).toEqual([]);expect(blank.payload[0][field]).toBeNull();
 const zero=prepareNeedsRows([{...emptyNeedsRow('1'),[field]:'۰'}]);
 expect(zero.errors).toEqual([]);expect(zero.payload[0][field]).toBe(field.includes('area') || field==='min_rooms' ? 0 : '0');
});
