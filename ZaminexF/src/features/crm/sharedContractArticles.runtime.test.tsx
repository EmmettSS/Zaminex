// @vitest-environment jsdom
import {useState} from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen} from '@testing-library/react';
import {ContractStructureEditor} from './components/ContractStructureEditor';
import type {ContractLayout} from './lib/contractLayout';
vi.mock('../../shared/components/content/RichTextEditor',()=>({RichTextEditor:({label,text,onChange}:{label:string;text:string;onChange:(doc:unknown,text:string)=>void})=><textarea aria-label={label} value={text} onChange={event=>onChange({},event.target.value)}/>}));
afterEach(cleanup);
it('keeps first three settings fixed while editing type-specific titles and notes',()=>{
 const initial:ContractLayout={document:{title:'فروش',party_title:'طرفین',witness_statement:'',source_sha256:''},financial_title:'ثمن',shared_articles:{parties:{title:'طرفین',body:''},subject:{title:'موضوع',body:''},financial:{title:'ثمن',body:'تبصره فروش'}},sections:[{key:'sale_article_2',title:'موضوع',placement:'subject',fields:[{key:'area',label:'مساحت',type:'text'}],template:'{{area}}'},{key:'sale_article_3',title:'ثمن',placement:'financial',fields:[],template:''},{key:'effects',title:'آثار',fields:[],template:'بندها'}]};
 let result=initial;
 function Form(){const [layout,setLayout]=useState(initial);return <ContractStructureEditor layout={layout} onChange={value=>{result=value;setLayout(value);}}/>;}
 render(<Form/>);
 expect(screen.queryByLabelText('عنوان فیلد 1-1')).toBeNull();
 expect(screen.getAllByRole('button',{name:'حذف بخش'})).toHaveLength(1);
 expect(screen.getByRole('button',{name:'بخش 3 بالاتر'}).hasAttribute('disabled')).toBe(true);
 fireEvent.change(screen.getByLabelText('عنوان ماده 3'),{target:{value:'ثمن معامله فروش'}});
 fireEvent.change(screen.getByLabelText('توضیح ماده 3'),{target:{value:'تبصره اصلاح‌شده'}});
 expect(result.financial_title).toBe('ثمن معامله فروش');
 expect(result.sections[1].title).toBe('ثمن معامله فروش');
 expect(result.shared_articles?.financial.body).toBe('تبصره اصلاح‌شده');
 expect(result.sections[0].fields).toEqual(initial.sections[0].fields);
 expect(result.sections[2]).toEqual(initial.sections[2]);
});
