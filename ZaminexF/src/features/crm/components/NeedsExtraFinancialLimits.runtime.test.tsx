// @vitest-environment jsdom
import {useState} from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen} from '@testing-library/react';
import {emptyNeedsRow,NeedsEditor,needsRowsPayload,needsRowErrors,preferenceToNeedsRow} from './NeedsEditor';
import {InquiryNeedsSummary} from './InquiryNeedsSummary';
const presale={id:1,display_name:'پیش‌فروش',published_version:{behavior_snapshot:{financial_mapping:{down_payment:'advance',commission_base:'advance'}},terms_schema:{fields:[{key:'advance',label:'پرداخت اولیه',type:'integer',unit:'تومان'}]}}};
const partnership={id:2,display_name:'مشارکت',published_version:{behavior_snapshot:{financial_mapping:{owner_share:'share'}},terms_schema:{fields:[{key:'share',label:'سهم زمین مالک',type:'decimal',unit:'درصد'}]}}};
afterEach(cleanup);
function Editor({id=1,limits={}}:{id?:number;limits?:Record<string,{min:string;max:string}>}){
 const [rows,setRows]=useState([{...emptyNeedsRow(String(id)),financial_limits:limits}]);
 return <><NeedsEditor rows={rows} onChange={setRows} dealTypes={[presale,partnership]} districts={[]} propertyTypes={[]}/><output data-testid="payload">{JSON.stringify(needsRowsPayload(rows))}</output></>;
}
it('uses configured presale limits and serializes Persian money without a generic sale budget',()=>{
 render(<Editor/>);
 expect(screen.queryByRole('textbox',{name:'حداکثر مبلغ (تومان)'})).toBeNull();
 fireEvent.change(screen.getByRole('textbox',{name:'حداقل پرداخت اولیه (تومان)'}),{target:{value:'۱۲۳۴۵۶۷'}});
 expect(JSON.parse(screen.getByTestId('payload').textContent!)[0].financial_limits).toEqual({down_payment:{min:'1234567',max:null}});
 expect(screen.queryByText(/commission_base/)).toBeNull();
});
it('edits decimal ownership percentages with their configured label and no money fields',()=>{
 render(<Editor id={2}/>);
 expect(screen.queryByRole('textbox',{name:'حداکثر مبلغ (تومان)'})).toBeNull();
 fireEvent.change(screen.getByRole('textbox',{name:'حداکثر سهم زمین مالک (درصد)'}),{target:{value:'۵۵٫۵'}});
 expect(JSON.parse(screen.getByTestId('payload').textContent!)[0].financial_limits).toEqual({owner_share:{min:null,max:'55.5'}});
});
it('drops incompatible target limits when changing deal type',async()=>{
 render(<Editor limits={{down_payment:{min:'100',max:'200'}}}/>);
 Element.prototype.scrollIntoView=vi.fn();
 fireEvent.keyDown(screen.getByRole('combobox',{name:'نوع معامله'}),{key:'Enter'});
 fireEvent.click(await screen.findByRole('option',{name:'مشارکت',exact:true}));
 expect(JSON.parse(screen.getByTestId('payload').textContent!)[0].financial_limits).toBeUndefined();
});
it('loads stored limits and validates ordering, monetary integers and percentage bounds',()=>{
 const row=preferenceToNeedsRow({deal_type:2,criteria:{financial_limits:{owner_share:{min:'40.5',max:'55'}}}});
 expect(row.financial_limits).toEqual({owner_share:{min:'40.5',max:'55'}});
 expect(needsRowErrors([{...row,financial_limits:{owner_share:{min:'101',max:''}}}]).length).toBeGreaterThan(0);
 expect(needsRowErrors([{...row,financial_limits:{owner_share:{min:'55',max:'40'}}}]).length).toBeGreaterThan(0);
 expect(needsRowErrors([{...emptyNeedsRow('1'),financial_limits:{down_payment:{min:'1.5',max:''}}}]).length).toBeGreaterThan(0);
 expect(needsRowErrors([row])).toEqual([]);
});
it('uses saved schema labels and units in read-only summaries after the live type changes',()=>{
 render(<InquiryNeedsSummary preferences={[{deal_type:2,budget_policy:{financial_mapping:{owner_share:'old_share'},terms_schema:{fields:[{key:'old_share',label:'سهم توافقی ثبت‌شده',type:'decimal',unit:'درصد'}]}},criteria:{financial_limits:{owner_share:{min:'40.5',max:'55'}}}}]} dealTypes={[partnership]} districts={[]} propertyTypes={[]}/>);
 expect(screen.getByText(/سهم توافقی ثبت‌شده/).textContent).toContain('درصد');
 expect(screen.queryByText(/تومان/)).toBeNull();
});
it('retains pinned editor field meanings when the current type schema changes',()=>{
 const row={...emptyNeedsRow('2'),budget_policy:{financial_mapping:{owner_share:'old'},terms_schema:{fields:[{key:'old',label:'سهم نسخه قبلی',type:'decimal',unit:'درصد'}]}},financial_limits:{owner_share:{min:'40.5',max:'55'}}};
 render(<NeedsEditor rows={[row]} onChange={()=>{}} dealTypes={[partnership]} districts={[]} propertyTypes={[]}/>);
 expect((screen.getByRole('textbox',{name:'حداقل سهم نسخه قبلی (درصد)'}) as HTMLInputElement).value).toBe('40.5');
 expect(screen.queryByRole('textbox',{name:'حداقل سهم زمین مالک (درصد)'})).toBeNull();
});
it('validates inclusive percentage endpoints and precise large money, omitting blank entries',()=>{
 expect(needsRowErrors([{...emptyNeedsRow('2'),financial_limits:{owner_share:{min:'0',max:'100'}}}])).toEqual([]);
 expect(needsRowErrors([{...emptyNeedsRow('2'),financial_limits:{owner_share:{min:'-1',max:'100'}}}]).length).toBeGreaterThan(0);
 expect(needsRowErrors([{...emptyNeedsRow('1'),financial_limits:{down_payment:{min:'9007199254740993',max:'9007199254740992'}}}]).length).toBeGreaterThan(0);
 expect(needsRowsPayload([{...emptyNeedsRow('1'),financial_limits:{down_payment:{min:'۹۰۰۷۱۹۹۲۵۴۷۴۰۹۹۳',max:''},owner_share:{min:'',max:''}}}])[0].financial_limits).toEqual({down_payment:{min:'9007199254740993',max:null}});
});
