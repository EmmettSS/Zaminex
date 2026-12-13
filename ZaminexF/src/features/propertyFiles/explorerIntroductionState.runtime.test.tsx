// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen,within} from '@testing-library/react';
import {PropertyFileExplorer} from './components/PropertyFileExplorer';
vi.mock('../../shared/lib/useAttributeSchema',()=>({useBasicsCatalog:()=>({catalog:{dealTypes:[],propertyTypes:[]}})}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('shows server introduction state on explorer cards and their detail dialog',async()=>{
 const base={description:'',dealTypeId:1,dealTypeDisplay:'فروش',propertyTitle:'ملک آزمایشی',propertyType:'آپارتمان',area:120,district:'آزمایشی',city:'آزمایشی',imageUrl:null,consultantId:7,consultantName:'کارشناس',consultantAvatar:null,channel:'WEBSITE',channelDisplay:'پرتال',propertyId:9,isMine:true};
 const rows=[{...base,id:1,title:'معرفی باز',already_introduced:true,previously_introduced:true},{...base,id:2,title:'معرفی بسته',already_introduced:false,previously_introduced:true},{...base,id:3,title:'معرفی تازه',already_introduced:false,previously_introduced:false}];
 vi.stubGlobal('fetch',vi.fn(async(input)=>new Response(JSON.stringify(String(input).includes('/explore/?')?{count:3,results:rows}:{...rows[0],status:'ACTIVE',publishChannel:'WEBSITE',property_detail:null,attributeDetails:[]}))));
 const select=vi.fn();render(<PropertyFileExplorer navigate={vi.fn()} inquiryId={61} onSelectForInquiry={select}/>);
 const existing=await screen.findByRole('button',{name:'قبلاً معرفی شده'});expect((existing as HTMLButtonElement).disabled).toBe(true);fireEvent.click(existing);expect(select).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'معرفی مجدد'}));expect(select).toHaveBeenCalledWith(2);
 fireEvent.click(screen.getAllByRole('button',{name:'جزئیات'})[0]);
 const dialog=screen.getByRole('dialog');const action=await within(dialog).findByRole('button',{name:'قبلاً معرفی شده'});expect((action as HTMLButtonElement).disabled).toBe(true);
});
