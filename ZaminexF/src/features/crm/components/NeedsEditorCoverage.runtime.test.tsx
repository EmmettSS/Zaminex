// @vitest-environment jsdom
import React,{useState} from 'react';
import {afterEach,expect,it} from 'vitest';
import {render, cleanup,fireEvent,screen} from '@testing-library/react';
import {NeedsEditor,emptyNeedsRow,needsRowsPayload} from './NeedsEditor';
afterEach(cleanup);
const types=[{id:1,display_name:'خرید',published_version:{behavior_snapshot:{financial_mapping:{sale_price:'p'}}}},{id:2,display_name:'اجاره',published_version:{behavior_snapshot:{financial_mapping:{deposit:'d',monthly_rent:'r'}}}}];
it('renders a single registrable type as text and hides unrelated transaction options',()=>{
 render(<NeedsEditor rows={[emptyNeedsRow('1')]} onChange={()=>{}} dealTypes={types} districts={[]} propertyTypes={[]} coverage={{restricted:true,ranges:[{id:1,deal_type_ids:[1],district_ids:[10]}]}}/>);
 expect(screen.queryByRole('combobox',{name:'نوع معامله'})).toBeNull();
 expect(screen.getByText('خرید')).toBeTruthy();
 expect(screen.queryByText('اجاره',{selector:'option'})).toBeNull();
});
it('changing transaction clears incompatible budgets and financial conditions',()=>{
 function Editor(){const [rows,setRows]=useState([{...emptyNeedsRow('1'),max_amount:'500',districts:['10'],required_conditions:[{label:'قیمت',field:'sale_price',operator:'LTE',value:'500'}]}]);return <><NeedsEditor rows={rows} onChange={setRows} dealTypes={types} districts={[]} propertyTypes={[]}/><output data-testid="payload">{JSON.stringify(needsRowsPayload(rows))}</output></>;}
 const {container}=render(<Editor/>);
 const select=container.querySelector('select')!;fireEvent.change(select,{target:{value:'2'}});
 const row=JSON.parse(screen.getByTestId('payload').textContent!)[0];
 expect(row.max_amount).toBeNull();expect(row.min_amount).toBeNull();expect(row.required_conditions).toEqual([]);
 expect(screen.queryByLabelText('حداکثر مبلغ (تومان)')).toBeNull();
});
