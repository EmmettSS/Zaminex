import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,screen,fireEvent,within} from '@testing-library/react';
import {ContractReview} from './components/ContractReview';
import {ContractStructureEditor} from './components/ContractStructureEditor';
import {ContractSettingsManager} from './components/ContractSettingsManager';
import {contractSourceValues} from './lib/contractSourceValues';
import type {ContractLayout} from './lib/contractLayout';
import type {ContractRecord} from './lib/commercialDomain';
import source from '../../../../ZaminexB/apps/crm/data/sale-source-2026-11-07.json';
const paragraphs=new Map<number,string>(source.paragraphs.map((p:{index:number;text:string})=>[p.index,p.text]));
const ranges=[[36,40],[40,47],[47,54],[54,60],[60,83],[83,88],[88,92]];
const layout:ContractLayout={financial_title:paragraphs.get(40)!,document:{title:'مبایعه نامه',party_title:paragraphs.get(0)!,witness_statement:paragraphs.get(92)!,source_sha256:source.sha256,expert_title:paragraphs.get(99)!},sections:ranges.map(([start,end],i)=>({key:`sale_article_${i+2}`,title:paragraphs.get(start)!,fields:[],template:source.paragraphs.filter((p:{index:number})=>p.index>start&&p.index<end).map((p:{text:string})=>p.text).join('\n'),...(i===0?{placement:'subject' as const}:i===1?{placement:'financial' as const}:{})}))};
const schema={version:1,family:'SALE',required_roles:['SELLER','BUYER'],party_roles:{SELLER:'فروشنده',BUYER:'خریدار'},party_fields:[],payment_methods:{},sections:[],layout};
const record={id:1,deal:1,version:1,status:'DRAFT',contract_number:'TEST',details_schema:schema,general_terms_snapshot:{title:'عمومی قدیمی',body:'متن عمومی جایگزین نباید چاپ شود'},terms_snapshot:{},parties:[]} as ContractRecord;
vi.mock('../../shared/components/content/RichTextEditor',()=>({RichTextEditor:({label,text,onChange}:{label:string;text:string;onChange:(doc:unknown,text:string)=>void})=><textarea aria-label={label} value={text} onChange={event=>onChange({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:event.target.value}]}]},event.target.value)}/>}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('prints the eight original titles and every effects clause without a separate general article',()=>{
 render(<ContractReview contract={record}/>);
 const titles=screen.getAllByRole('heading',{level:2}).map(node=>node.textContent).filter(text=>text?.startsWith('ماده '));
 expect(titles).toEqual([paragraphs.get(0),...ranges.map(([start])=>paragraphs.get(start))]);
 expect(screen.getByText(/21- از مفاد سند مطلع شدم/)).toBeTruthy();
 expect(screen.queryByText(/متن عمومی جایگزین/)).toBeNull();
 expect(screen.getByText('امضاء کارشناس فنی و حقوقی')).toBeTruthy();
});
it('uses canonical money with exact rial conversion and ignores an attempted details override',()=>{
 const section={key:'price',title:'قیمت',fields:[{key:'total',label:'ثمن',type:'text',value_source:'sale_price_rial'},{key:'first',label:'قسط',type:'text',value_source:'payment_1_amount_rial'}],template:'{{total}} {{first}}'};
 const contract={...record,terms_snapshot:{sale_price:'9007199254740993'},payment_schedule:[{title:'اول',amount:'5000',due_date:'2030-01-01',method:'TRANSFER'}]};
 const values=contractSourceValues(section,contract,{total:'1'});
 expect(values.total).toBe((9007199254740993n*10n).toLocaleString('fa-IR'));
 expect(values.first).toBe((50000n).toLocaleString('fa-IR'));
});
it('keeps title and text editable through the same dynamic section editor',()=>{
 const change=vi.fn();render(<ContractStructureEditor layout={layout} onChange={change}/>);
 fireEvent.change(screen.getByLabelText('نام بخش 5'),{target:{value:'آثار قرارداد آزمایشی'}});
 expect(change.mock.calls.at(-1)![0].sections[4].title).toBe('آثار قرارداد آزمایشی');
 fireEvent.change(screen.getByLabelText('متن بخش 5'),{target:{value:'بند قابل تنظیم آزمایشی'}});
 expect(change.mock.calls.at(-1)![0].sections[4].template).toBe('بند قابل تنظیم آزمایشی');
});
it('has no special general-terms settings tab and previews the source document',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify([{deal_type:1,deal_type_name:'فروش',versions:[{id:7,number:2,revision:1,status:'PUBLISHED',layout,preview_schema:schema,general_terms:{}}]}]))));
 render(<ContractSettingsManager csrfToken=""/>);
 await screen.findByLabelText('عنوان روی قرارداد');
 expect(screen.queryByRole('tab',{name:'بندهای عمومی'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'پیش‌نمایش فرم'}));
 fireEvent.click(screen.getByRole('button',{name:'نمایش متن کامل قرارداد'}));
 expect(screen.getByRole('heading',{name:paragraphs.get(60)!})).toBeTruthy();
 expect(within(screen.getByRole('dialog')).getByText(/21- از مفاد سند مطلع شدم/)).toBeTruthy();
});

it('binds the contract date in Tehran rather than the previous UTC date',()=>{
 const section={key:'copies',title:'نسخ',fields:[{key:'date',label:'تاریخ',type:'date',value_source:'effective_date'}],template:'{{date}}'};
 expect(contractSourceValues(section,{...record,effective_at:'2030-01-01T21:30:00Z'},{}).date).toBe('2030-01-02');
});
