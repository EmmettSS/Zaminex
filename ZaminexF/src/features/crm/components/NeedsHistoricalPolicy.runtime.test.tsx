// @vitest-environment jsdom
import {afterEach,expect,it} from 'vitest';
import {render, cleanup,screen} from '@testing-library/react';
import {NeedsEditor,preferenceToNeedsRow} from './NeedsEditor';
import {InquiryNeedsSummary} from './InquiryNeedsSummary';
afterEach(cleanup);
const types=[{id:1,display_name:'نسخه تازه',published_version:{behavior_snapshot:{financial_mapping:{sale_price:'price'}}},published_versions:[]}];
const saved={deal_type:1,deal_type_version:99,deal_type_name:'نوع ثبت شده',budget_policy:{financial_mapping:{deposit:'deposit'},terms_schema:{fields:[]}},districts:[]};
it('keeps archived saved mapping instead of the latest published type',()=>{
 const row=preferenceToNeedsRow(saved);
 render(<NeedsEditor rows={[row]} onChange={()=>{}} dealTypes={types} districts={[]} propertyTypes={[]}/>);
 expect(screen.getByLabelText('حداکثر ودیعه (تومان)')).toBeTruthy();
 expect(screen.queryByLabelText('حداکثر مبلغ (تومان)')).toBeNull();
});
it('retains the saved type name when the type is no longer selectable',()=>{
 render(<NeedsEditor rows={[preferenceToNeedsRow(saved)]} onChange={()=>{}} dealTypes={[]} districts={[]} propertyTypes={[]} coverage={{restricted:true,ranges:[]}}/>);
 expect(screen.getByText(/نوع ثبت شده/)).toBeTruthy();
});
it('summary uses saved policy and name for a nonselectable no-money type',()=>{
 render(<InquiryNeedsSummary preferences={[{...saved,budget_policy:{financial_mapping:{},terms_schema:{fields:[]}}}]} dealTypes={[]} districts={[]} propertyTypes={[]}/>);
 expect(screen.getByText(/نوع ثبت شده/)).toBeTruthy();
 expect(screen.getByText('بودجه: این نوع معامله بودجهٔ مبلغی ندارد')).toBeTruthy();
});
