// @vitest-environment jsdom
import {afterEach,expect,it} from 'vitest';
import {render, cleanup,screen} from '@testing-library/react';
import {ContractReview} from './components/ContractReview';
import {contractSourceValues,financialArticleDocument,subjectArticleDocument,contractSectionDocument} from './lib/contractSourceValues';
import {richText} from '../../shared/components/content/richText';
import type {ContractRecord} from './lib/commercialDomain';
import type {ContractLayoutSection} from './lib/contractLayout';
afterEach(cleanup);
function record(family:string,sections:ContractLayoutSection[],witnesses='2'){
 return {id:1,version:1,contract_number:'TEST',status:'DRAFT',deal_family:family,contract_details:{sale_effective_date:'2026-11-08'},subject_property:{property_type:'آپارتمان',address:'نشانی ملک',area:'120'},terms_snapshot:{},details_schema:{family,version:1,sections:[],party_fields:[],party_roles:{LANDLORD:'موجر',TENANT:'مستأجر',SELLER:'مالک',BUYER:'سازنده'},layout:{document:{title:family,party_title:'ماده ۱ ـ طرفین',witness_statement:'گواهی',source_sha256:'test',witness_count:witnesses},financial_title:'مالی',shared_articles:{parties:{title:'طرفین',body:''},subject:{title:'موضوع',body:''},financial:{title:'مالی',body:''}},sections}},parties:[]} as unknown as ContractRecord;
}
it('derives rental sums from the canonical deposit and monthly rent, including Persian months',()=>{
 const section={key:'rent',title:'اجاره',fields:[{key:'monthly',label:'ماهانه',type:'text',value_source:'rent_monthly_rial'},{key:'total',label:'جمع',type:'text',value_source:'rent_total_rial'},{key:'deposit',label:'ودیعه',type:'text',value_source:'rent_deposit_toman'}],template:''} as ContractLayoutSection;
 const row=record('RENT',[section]);row.terms_snapshot={monthly_rent:'2000000',deposit:'50000000'};
 const values=contractSourceValues(section,row,{rent_months:'۱۲'});
 expect(values.monthly).toBe('۲۰٬۰۰۰٬۰۰۰');expect(values.total).toBe('۲۴۰٬۰۰۰٬۰۰۰');expect(values.deposit).toBe('۵۰٬۰۰۰٬۰۰۰');
});
it('builds presale prices from its own total and keeps fractional toman unit prices',()=>{
 const section={key:'price',title:'قیمت',placement:'financial',fields:[{key:'total',label:'قیمت',type:'text',value_source:'presale_price_rial'},{key:'unit',label:'متری',type:'text',value_source:'presale_unit_toman'}],template:'کل {{total}} ریال، متری {{unit}} تومان'} as ContractLayoutSection;
 const row=record('PRE_SALE',[section]);row.contract_details={presale_total_price:'100000000000000001',sale_unit_price_rial:'125'};
 const values=contractSourceValues(section,row,row.contract_details!);
 expect(values.total).toBe('۱٬۰۰۰٬۰۰۰٬۰۰۰٬۰۰۰٬۰۰۰٬۰۱۰');expect(values.unit).toBe('۱۲٫۵');
 row.payment_schedule=[{title:'قسط',amount:'1000',due_date:'2026-12-01',method:'CHECK'}];
 expect(richText(financialArticleDocument(row))).toContain('۱٬۰۰۰');
 row.payment_schedule=[];expect(richText(financialArticleDocument(row))).not.toContain('قسط');
 row.terms_snapshot={down_payment:'5000',installments:'شرح اقساط توافق‌شده'};
 const terms=contractSourceValues({key:'terms',title:'پرداخت',template:'',fields:[{key:'down',label:'پیش‌پرداخت',type:'text',value_source:'presale_down_payment_toman'},{key:'installments',label:'اقساط',type:'text',value_source:'presale_installments'}]} as ContractLayoutSection,row,{});
 expect(terms).toEqual({down:'۵٬۰۰۰',installments:'شرح اقساط توافق‌شده'});
});
it('uses the partnership terms for contributions and shares and does not invent missing shares',()=>{
 const section={key:'shares',title:'سهام',template:'',fields:[{key:'owner',label:'مالک',type:'text',value_source:'partnership_owner_share'},{key:'builder',label:'سازنده',type:'text',value_source:'partnership_builder_share'},{key:'contribution',label:'آورده',type:'text',value_source:'partnership_contribution'}]} as ContractLayoutSection;
 const row=record('PARTNERSHIP',[section]);row.terms_snapshot={owner_share:'۳۳٫۳',contribution:'تعهد سازنده'};
 expect(contractSourceValues(section,row,{})).toEqual({owner:'۳۳٫۳',builder:'66.7',contribution:'تعهد سازنده'});
 row.terms_snapshot.owner_share=null;expect(contractSourceValues(section,row,{}).builder).toBe('');
});
it('uses the family subject template and unsaved details without duplicating the general subject',()=>{
 const section={key:'subject',placement:'subject',title:'موضوع',template:'موضوع {{description}}، طبقه {{floor}}',fields:[{key:'description',label:'ملک',type:'text',value_source:'subject_text'},{key:'floor',label:'طبقه',type:'text'}]} as ContractLayoutSection;
 const row=record('PARTNERSHIP',[section]);row.contract_details={floor:'6'};
 expect(richText(subjectArticleDocument(row,'ملک اصلی')).trim()).toBe('موضوع ملک اصلی، طبقه 6');
});
it('keeps rent duration before its financial article and renders the source witness count',()=>{
 const row=record('RENT',[{key:'subject',placement:'subject',title:'ماده ۲ ـ موضوع',fields:[],template:'موضوع'},{key:'duration',title:'ماده ۳ ـ مدت اجاره',fields:[],template:'دوازده ماه'},{key:'price',placement:'financial',title:'ماده ۴ ـ اجاره‌بها',fields:[],template:'قیمت'}],'4');
 render(<ContractReview contract={row}/>);
 const headings=screen.getAllByRole('heading',{level:2}).map(node=>node.textContent);
 expect(headings.indexOf('ماده ۳ ـ مدت اجاره')).toBeLessThan(headings.indexOf('ماده ۴ ـ اجاره‌بها'));
 expect(screen.getByText(/گواه ۴/)).toBeTruthy();expect(screen.queryByText(/گواه ۵/)).toBeNull();
});

it('does not generate empty grant payment rows in a later partnership article',()=>{
 const section={key:'shares',title:'قدرالسهم',template:'توافق سهم طرفین\nبلاعوض اول {{grant}} تومان در {{date}}',fields:[{key:'grant',label:'بلاعوض',type:'text',value_source:'payment_1_amount_toman'},{key:'date',label:'سررسید',type:'date',value_source:'payment_1_date'}]} as ContractLayoutSection;
 const row=record('PARTNERSHIP',[section]);row.payment_schedule=[];
 expect(richText(contractSectionDocument(section,row))).not.toContain('بلاعوض اول');
 row.payment_schedule=[{title:'بلاعوض',amount:'1000',due_date:'2026-12-01',method:'TRANSFER'}];
 expect(richText(contractSectionDocument(section,row))).toContain('بلاعوض اول ۱٬۰۰۰ تومان');
});

it('uses explicitly configured subject template regardless of the base name',()=>{
 const section={key:'subject',placement:'subject',title:'موضوع اجاره',template:'متعلقات {{amenities}}، تاریخ سند {{date}}',fields:[{key:'amenities',label:'متعلقات',type:'text'},{key:'date',label:'تاریخ سند',type:'date'}]} as ContractLayoutSection;
 const row=record('RENT',[section]);row.contract_details={amenities:'متن تکراری آزمایشی',date:'2026-12-08'};
 const text=richText(subjectArticleDocument(row,'مشخصات ثبت‌شده ملک و امکانات کارشناسی'));
 expect(text).toContain('متن تکراری آزمایشی');expect(text).toContain('تاریخ سند');
});

it('binds subject document identifiers and appraisal coordinates to their common sources',()=>{
 const section={key:'subject',placement:'subject',title:'موضوع',template:'{{unique}} {{series}} {{year}} {{coordinates}} {{registry}}',fields:[
 {key:'unique',label:'یکتا',type:'text',value_source:'property_title_unique'},
 {key:'series',label:'سری',type:'text',value_source:'property_title_series'},
 {key:'year',label:'سال',type:'text',value_source:'property_title_year'},
 {key:'coordinates',label:'مختصات',type:'text',value_source:'property_coordinates'},
 {key:'registry',label:'بخش',type:'text',value_source:'registry_section'},
 ]} as ContractLayoutSection;
 const row=record('PRE_SALE',[section]);row.subject_property={...row.subject_property,coordinates:'36.5, 53.1'};row.registration_details={registry_section:'12'};
 const values=contractSourceValues(section,row,{title_type:'تک برگ',title_unique:'001234',title_series:'الف',title_year:'1405'});
 expect(values).toMatchObject({unique:'001234',series:'الف',year:'1405',coordinates:'36.5, 53.1',registry:'12'});
});
