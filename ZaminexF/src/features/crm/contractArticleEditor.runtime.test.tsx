// @vitest-environment jsdom
import {useState} from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,screen,fireEvent,act,waitFor,within} from '@testing-library/react';
import {ContractArticleEditor} from './components/ContractArticleEditor';
import {ContractPartiesTable} from './components/ContractPartiesTable';
import {richDocument,type RichDocument} from '../../shared/components/content/richText';
import type {ContractRecord} from './lib/commercialDomain';
afterEach(cleanup);
it('updates generated prose live, preserves edits, and confirms regeneration',async()=>{
 const save=vi.fn(async()=>true);
 function Form(){const [value,setValue]=useState('۱');const [document,setDocument]=useState<RichDocument>();return <><button onClick={()=>setValue('۲')}>تغییر فیلد</button><ContractArticleEditor label="متن ماده آزمایشی" generated={richDocument(undefined,'مبلغ '+value)} document={document} locked={false} busy={false} onChange={setDocument} onSave={save}/></>;}
 render(<Form/>);
 const editor=await screen.findByRole('textbox',{name:'متن ماده آزمایشی'},{timeout:10000});
 fireEvent.click(screen.getByRole('button',{name:'تغییر فیلد'}));
 await waitFor(()=>expect(editor.textContent).toBe('مبلغ ۲'));
 await act(async()=>{(editor as any).editor.commands.setContent('<p><strong>متن اختصاصی</strong></p>');});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره متن ماده آزمایشی'}));
 expect(save.mock.calls[0][0].content[0].content[0].marks).toEqual([{type:'bold'}]);
 fireEvent.click(screen.getByRole('button',{name:'بازسازی متن ماده آزمایشی'}));
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'انصراف'}));
 expect(editor.textContent).toBe('متن اختصاصی');
 fireEvent.click(screen.getByRole('button',{name:'بازسازی متن ماده آزمایشی'}));
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'بازسازی متن'}));
 await waitFor(()=>expect(editor.textContent).toBe('مبلغ ۲'));
},15000);
it('renders saved text without editable controls when signed or finalized',()=>{
 render(<ContractArticleEditor label="متن ماده" generated={richDocument(undefined,'تولیدی')} document={richDocument(undefined,'ذخیره‌شده')} locked busy={false} onChange={vi.fn()} onSave={vi.fn()}/>);
 expect(screen.getByText('ذخیره‌شده')).toBeTruthy();expect(screen.queryByRole('textbox')).toBeNull();expect(screen.queryByRole('button',{name:'ذخیره متن ماده'})).toBeNull();
});
it('renders the first article as horizontal party tables with authority and no birth date',()=>{
 const contract={id:1,deal:1,status:'DRAFT',version:1,contract_number:'TEST',details_schema:{fixed_roles:['SELLER'],party_fields:[{key:'birth_date',label:'تاریخ تولد',type:'date'},{key:'representation_type',label:'اختیار',type:'select',options:{GUARDIANSHIP:'قیمومت'}}],party_roles:{SELLER:'فروشنده',BUYER:'خریدار'},layout:{document:{party_title:'ماده ۱- طرفین'}}},parties:[{id:1,party_role:'SELLER',contact_name:'مالک آزمایشی',identity_snapshot:{full_name:'مالک آزمایشی',father_name:'پدر آزمایشی',national_code:'1234567890',identity_number:'123',birth_date:'1990-01-01',representation_type:'GUARDIANSHIP',representative_name:'قیم آزمایشی',representation_document:'حکم آزمایشی'}},{id:2,party_role:'BUYER',contact_name:'خریدار آزمایشی',identity_snapshot:{}}]} as ContractRecord;
 contract.parties!.reverse();
 const {container}=render(<ContractPartiesTable contract={contract}/>);
 expect(container.querySelector("tbody tr th")?.textContent).toContain("فروشنده");
 expect(screen.getByRole('table')).toBeTruthy();
 expect(container.querySelector('[style*="background"]')).toBeNull();
 expect(screen.getAllByRole('columnheader',{name:'نام و نام خانوادگی'})).toHaveLength(2);
 expect(screen.getByText('پدر آزمایشی')).toBeTruthy();expect(screen.getByText(/سمت اقدام‌کننده: قیمومت/)).toBeTruthy();
 expect(screen.queryByText('1990-01-01')).toBeNull();expect(screen.queryByRole('textbox')).toBeNull();
});
