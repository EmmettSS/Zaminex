import {emptyBehavior} from './lib/dealBehavior';
// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {ContractPartiesDetails} from './components/ContractDetailsForm';
import {ContractReview} from './components/ContractReview';
import type {ContractRecord} from './lib/commercialDomain';
const options={REPRESENTATION:'نمایندگی',WILAYAT:'ولایت',GUARDIANSHIP:'قیمومت',POWER_OF_ATTORNEY:'وکالت'};
const schema={version:1,family:'SALE',sections:[],party_roles:{SELLER:'فروشنده'},fixed_roles:['SELLER'],payment_methods:{},party_fields:[{key:'full_name',label:'نام و نام خانوادگی',type:'text'},{key:'representation_type',label:'نوع اختیار',type:'select',options},{key:'representative_name',label:'نام نماینده / ولی / قیم',type:'text'},{key:'representative_national_code',label:'کد ملی نماینده',type:'text'},{key:'representation_document',label:'شماره و مشخصات مدرک نمایندگی',type:'textarea'}]};
const identity={full_name:'مالک آزمایشی',share:'سه دانگ'};
const contract={id:1,deal:1,version:1,contract_number:'TEST',status:'DRAFT',details_schema:schema,parties:[{id:7,contact:1,party_role:'SELLER',identity_snapshot:identity,signature_status:'PENDING'}]} as ContractRecord;
afterEach(cleanup);
it.each(Object.entries(options))('captures %s without replacing the principal or their ownership share',async(type)=>{
 const save=vi.fn(async(_rows:Array<{id:number;identity:Record<string,string>}>)=>true);
 render(<ContractPartiesDetails contract={contract} schema={schema} identities={[{id:7,identity}]} locked={false} busy={false} onSave={save} onRemove={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'ثبت نماینده/ولی/قیم/وکیل'}));
 fireEvent.change(screen.getByLabelText('نوع اختیار',{selector:'select'}),{target:{value:type}});
 fireEvent.change(screen.getByLabelText('نام نماینده / ولی / قیم'),{target:{value:'نماینده آزمایشی'}});
 fireEvent.change(screen.getByLabelText('کد ملی نماینده'),{target:{value:'1234567890'}});
 fireEvent.change(screen.getByLabelText('شماره و مشخصات مدرک نمایندگی'),{target:{value:'مدرک اختیار آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره مشخصات شخص'}));
 await waitFor(()=>expect(save).toHaveBeenCalledOnce());
 expect(save.mock.calls[0][0][0].identity).toEqual({...identity,representation_type:type,representative_name:'نماینده آزمایشی',representative_national_code:'1234567890',representation_document:'مدرک اختیار آزمایشی'});
});
it('requires identity and authority details when a representative type is selected',()=>{
 const save=vi.fn(async(_rows:Array<{id:number;identity:Record<string,string>}>)=>true);
 render(<ContractPartiesDetails contract={contract} schema={schema} identities={[{id:7,identity}]} locked={false} busy={false} onSave={save} onRemove={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'ثبت نماینده/ولی/قیم/وکیل'}));
 fireEvent.change(screen.getByLabelText('نوع اختیار',{selector:'select'}),{target:{value:'WILAYAT'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره مشخصات شخص'}));
 expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);expect(save).not.toHaveBeenCalled();
});
it('includes the saved authority and its document in the first printed article',()=>{
 const saved={...contract,parties:contract.parties!.map(p=>({...p,identity_snapshot:{...identity,representation_type:'GUARDIANSHIP',representative_name:'قیم آزمایشی',representation_document:'حکم آزمایشی'}}))};
 render(<ContractReview contract={saved}/>);
 expect(screen.getByText(/سمت اقدام‌کننده: قیمومت/)).toBeTruthy();
 expect(screen.getAllByText(/حکم آزمایشی/).length).toBeGreaterThan(0);
 expect(screen.getByRole('heading',{name:'ماده ۱ ـ طرفین قرارداد'})).toBeTruthy();
});

it('does not ask for birth date or erase a previously saved date',async()=>{
 const save=vi.fn(async(_rows:Array<{id:number;identity:Record<string,string>}>)=>true);
 const previous={...identity,birth_date:'1990-01-01'};
 const withBirth={...schema,party_fields:[...schema.party_fields,{key:'birth_date',label:'تاریخ تولد',type:'date'}]};
 render(<ContractPartiesDetails contract={contract} schema={withBirth} identities={[{id:7,identity:previous}]} locked={false} busy={false} onSave={save} onRemove={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'ویرایش مشخصات'}));
 expect(screen.queryByLabelText('تاریخ تولد')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ذخیره مشخصات شخص'}));
 await waitFor(()=>expect(save).toHaveBeenCalledOnce());
 expect(save.mock.calls[0][0][0].identity.birth_date).toBe('1990-01-01');
});

it('edits the principal without repeating or erasing the separate representative form',async()=>{
 const save=vi.fn(async(_rows:Array<{id:number;identity:Record<string,string>}>)=>true);
 const previous={...identity,representation_type:'POWER_OF_ATTORNEY',representative_name:'وکیل آزمایشی',representative_national_code:'1234567890',representation_document:'وکالت‌نامه آزمایشی'};
 render(<ContractPartiesDetails contract={contract} schema={schema} identities={[{id:7,identity:previous}]} locked={false} busy={false} onSave={save} onRemove={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'ویرایش مشخصات'}));
 expect(screen.queryByLabelText('نوع اختیار',{selector:'select'})).toBeNull();
 expect(screen.queryByLabelText('نام نماینده / ولی / قیم')).toBeNull();
 fireEvent.change(screen.getByLabelText('نام و نام خانوادگی'),{target:{value:'نام اصلاح‌شده'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره مشخصات شخص'}));
 await waitFor(()=>expect(save).toHaveBeenCalledOnce());
 expect(save.mock.calls[0][0][0].identity).toEqual({...previous,full_name:'نام اصلاح‌شده'});
 fireEvent.click(screen.getByRole('button',{name:'ویرایش نماینده/ولی/قیم/وکیل'}));
 expect(screen.getByLabelText('نام نماینده / ولی / قیم')).toBeTruthy();
 expect(screen.queryByLabelText('نام و نام خانوادگی')).toBeNull();
});

it('prints the actual representative signature obligation instead of an unsigned principal slot',()=>{
 const principal={code:'SELLER',label:'آزمایشی اصیل',group:'supplier' as const,source:'manual' as const,minimum:1,maximum:null,required_at:'signature' as const,signature:true,locked:false,allow_multiple_groups:false,required_fields:[]};
 const represented={...contract,behavior:{...emptyBehavior(),roles:[principal,{...principal,code:'custom_rep',label:'آزمایشی نماینده',group:'independent' as const,signature:false,minimum:0}]},details_schema:{...schema,signature_roles:['SELLER'],party_roles:{SELLER:'آزمایشی اصیل',custom_rep:'آزمایشی نماینده'}},parties:[...contract.parties!,{id:8,contact:2,contact_name:'نماینده آزمایشی',party_role:'custom_rep',identity_snapshot:{full_name:'نماینده آزمایشی'},signature_status:'SIGNED'}],representations:[{id:1,principal_id:7,representative_id:8,authority:'آزمایشی اختیار معتبر',signature_policy:'representative'}]};
 const {container}=render(<ContractReview contract={represented}/>);
 expect(container.querySelector('.contract-signature[data-party-name="نماینده آزمایشی"]')).toBeTruthy();
 expect(container.querySelector('.contract-signature[data-party-name="مالک آزمایشی"]')).toBeNull();
 expect(screen.getByText(/به نمایندگی از مالک آزمایشی · آزمایشی اختیار معتبر/)).toBeTruthy();
});
