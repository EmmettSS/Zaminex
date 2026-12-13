// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../../shared/lib/permissions';
import {AddPropertyWizard} from './AddPropertyWizard';
import {EditPropertyWizard} from './EditPropertyWizard';
vi.mock('../../../shared/lib/useAttributeSchema',()=>({useBasicsCatalog:()=>({catalog:{propertyTypes:[{id:1,displayName:'آپارتمان'}],usages:[]}}),useAttributeSchema:()=>({schema:null,loading:false})}));
vi.mock('../../../shared/components/ui/PropertyMapPicker',()=>({PropertyMapPicker:()=>null}));
vi.mock('../../../shared/components/ui/LocationSelect',()=>({
 useLocationTree:()=>({tree:[{id:1,name:'p',displayName:'استان',cities:[{id:1,name:'c',displayName:'شهر',districts:[{id:10,name:'inside',displayName:'داخل رنج'},{id:20,name:'outside',displayName:'خارج رنج'}]}]}]}),
 LocationSelect:({tree,errors}:any)=><><output data-testid="location-options">{JSON.stringify(tree)}</output>{errors?.districtId?<p role="alert">{errors.districtId}</p>:null}</>,
 findLocationPath:()=>({provinceId:'1',cityId:'1'}),
}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
async function setup(edit:boolean,failed=false,districtId=10){
 vi.stubGlobal('fetch',vi.fn(async input=>new Response(JSON.stringify(String(input).includes('registration-options')?(failed?{detail:'خطای پوشش'}:{restricted:true,ranges:[{id:1,deal_type_ids:[1],district_ids:[10]}]}):[]),{status:String(input).includes('registration-options')&&failed?500:200,headers:{'Content-Type':'application/json'}})));
 const common={role:'consultant' as const,navigate:vi.fn(),onSubmit:vi.fn(),isSubmitting:false,submitError:null,consultants:[]};
 render(<PermissionProvider permissions={[edit?'property.edit':'property.create']}>{edit?<EditPropertyWizard {...common} propertyId="1" property={{id:1,title:'ملک آزمایشی',propertyTypeRef:1,area:100,districtId,fullAddress:'آدرس آزمایشی'} as any}/>:<AddPropertyWizard {...common} onUploadImages={vi.fn()}/>}</PermissionProvider>);
 if(!edit){
  fireEvent.change(screen.getByLabelText(/نام مالک/),{target:{value:'مالک'}});
  fireEvent.change(screen.getByLabelText(/نام خانوادگی مالک/),{target:{value:'آزمایشی'}});
  fireEvent.change(screen.getByLabelText(/شماره موبایل مالک/),{target:{value:'09121112233'}});
 }
 await waitFor(()=>expect(screen.getByRole('combobox',{name:/نوع ملک/}).getAttribute('aria-expanded')).not.toBeNull());
 fireEvent.click(screen.getByRole('button',{name:'ادامه'}));
 if(!edit)fireEvent.change(await screen.findByLabelText(/مساحت/),{target:{value:'100'}});
 fireEvent.click(screen.getByRole('button',{name:'ادامه'}));
 return screen.findByTestId('location-options');
}
it.each([false,true])('direct property wizard filters location choices to own coverage: edit=%s',async edit=>{
 const choices=await setup(edit);
 await waitFor(()=>expect(choices.textContent).toContain('داخل رنج'));
 expect(choices.textContent).not.toContain('خارج رنج');
});
it.each([false,true])('direct property wizard fails closed on unavailable coverage: edit=%s',async edit=>{
 const choices=await setup(edit,true);
 await waitFor(()=>expect(choices.textContent).toBe('[]'));
});

it('requires an out-of-coverage existing property district to be corrected before saving',async()=>{
 await setup(true,false,20);
 fireEvent.click(screen.getByRole('button',{name:'ادامه'}));
 expect(await screen.findByRole('alert')).toHaveProperty('textContent','محله ملک باید در پوشش رنج فعال شما باشد.');
 expect(screen.queryByRole('button',{name:'ذخیره تغییرات'})).toBeNull();
});
