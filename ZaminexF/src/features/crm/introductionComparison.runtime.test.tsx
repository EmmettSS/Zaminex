// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,within,waitFor} from '@testing-library/react';
import {IntroductionsComparison} from './components/IntroductionsComparison';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const intros=[1,2,3,4].map(id=>({id,version:1,status:'OPEN',customer_interest:'INTERESTED',property_file:id,property_file_title:`فایل ${id}`,property_file_card:{id,area:100,salePrice:id*1000000}}));
it('compares real loaded features with an explicit no, and caps selection at three',async()=>{
 vi.stubGlobal('fetch',vi.fn(async input=>{
  const id=Number(String(input).match(/explore\/(\d+)/)?.[1]);
  return new Response(JSON.stringify({id,propertyAttributeDetails:[{name:'parking',displayName:'پارکینگ',dataType:'Boolean',value:id===1}],attributeDetails:[]}));
 }));
 render(<IntroductionsComparison introductions={intros} csrfToken="" navigate={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'مقایسه فایل‌ها'}));
 fireEvent.click(screen.getByRole('checkbox',{name:'فایل 1'}));fireEvent.click(screen.getByRole('checkbox',{name:'فایل 2'}));
 const table=await screen.findByRole('table');
 expect(await within(table).findByText('پارکینگ')).toBeTruthy();
 expect(within(table).getByText('دارد')).toBeTruthy();expect(within(table).getByText('ندارد')).toBeTruthy();
 fireEvent.click(screen.getByRole('checkbox',{name:'فایل 3'}));
 expect((screen.getByRole('checkbox',{name:'فایل 4'}) as HTMLInputElement).disabled).toBe(true);
});
it('reports unavailable details instead of showing missing features as absent',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({detail:'خطا'}),{status:500})));
 render(<IntroductionsComparison introductions={intros} csrfToken="" navigate={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'مقایسه فایل‌ها'}));
 fireEvent.click(screen.getByRole('checkbox',{name:'فایل 1'}));fireEvent.click(screen.getByRole('checkbox',{name:'فایل 2'}));
 const dialog=screen.getByRole('dialog',{name:'مقایسه فایل‌های معرفی‌شده'});
 expect((await within(dialog).findByRole('alert')).textContent).toContain('ویژگی‌های فایل‌ها دریافت نشد؛ این وضعیت به معنی نداشتن امکانات نیست.');
 expect(screen.queryByText('ندارد')).toBeNull();
 expect(screen.getByRole('button',{name:'تلاش دوباره دریافت ویژگی‌ها'})).toBeTruthy();
});

it('opens comparison as a modal, keeps selection on accidental outside clicks, and restores it after reopening',async()=>{
 vi.stubGlobal('fetch',vi.fn(async input=>new Response(JSON.stringify({id:Number(String(input).match(/explore\/(\d+)/)?.[1]),propertyAttributeDetails:[],attributeDetails:[]}))));
 render(<IntroductionsComparison introductions={intros} csrfToken="" navigate={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'مقایسه فایل‌ها'}));
 const dialog=screen.getByRole('dialog',{name:'مقایسه فایل‌های معرفی‌شده'});
 fireEvent.click(within(dialog).getByRole('checkbox',{name:'فایل 1'}));
 fireEvent.mouseDown(dialog.parentElement!);
 expect(screen.getByRole('dialog',{name:'مقایسه فایل‌های معرفی‌شده'})).toBeTruthy();
 fireEvent.click(within(dialog).getByRole('button',{name:'بستن پنجره'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'مقایسه فایل‌ها'}));
 expect((screen.getByRole('checkbox',{name:'فایل 1'}) as HTMLInputElement).checked).toBe(true);
});
it('returns from file details to the same comparison without losing selected files',async()=>{
 vi.stubGlobal('fetch',vi.fn(async input=>{
  const id=Number(String(input).match(/explore\/(\d+)/)?.[1]);
  return new Response(JSON.stringify({id,title:`فایل ${id}`,propertyAttributeDetails:[],attributeDetails:[]}));
 }));
 render(<IntroductionsComparison introductions={intros} csrfToken="" navigate={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'مقایسه فایل‌ها'}));
 fireEvent.click(screen.getByRole('checkbox',{name:'فایل 1'}));fireEvent.click(screen.getByRole('checkbox',{name:'فایل 2'}));
 const comparison=screen.getByRole('dialog',{name:'مقایسه فایل‌های معرفی‌شده'});
 fireEvent.click(within(comparison).getAllByRole('button',{name:'جزئیات فایل'})[0]);
 expect(await screen.findByRole('dialog',{name:'جزئیات فایل عرضه'})).toBeTruthy();
 expect(screen.queryByRole('dialog',{name:'مقایسه فایل‌های معرفی‌شده'})).toBeNull();
 fireEvent.keyDown(window,{key:'Escape'});
 expect(await screen.findByRole('dialog',{name:'مقایسه فایل‌های معرفی‌شده'})).toBeTruthy();
 expect((screen.getByRole('checkbox',{name:'فایل 1'}) as HTMLInputElement).checked).toBe(true);
 expect((screen.getByRole('checkbox',{name:'فایل 2'}) as HTMLInputElement).checked).toBe(true);
});

it('saves one-click rejection using the real introduction version and refreshes eligible choices',async()=>{
 const post=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async(input,init)=>{
  if(init?.method==='POST'){post(String(input),JSON.parse(String(init.body)));return new Response(JSON.stringify({status:'CLOSED'}));}
  return new Response(JSON.stringify({id:2,title:'فایل 2',propertyAttributeDetails:[],attributeDetails:[]}));
 }));
 let mounted:ReturnType<typeof render>;
 const onChanged=vi.fn(async()=>{mounted.rerender(<IntroductionsComparison introductions={intros.map(item=>item.id===2?{...item,status:'CLOSED',customer_interest:'NOT_INTERESTED'}:item)} csrfToken="" navigate={vi.fn()} onChanged={onChanged}/>);});
 mounted=render(<IntroductionsComparison introductions={intros} csrfToken="" navigate={vi.fn()} onChanged={onChanged}/>);
 fireEvent.click(screen.getByRole('button',{name:'مقایسه فایل‌ها'}));
 fireEvent.click(screen.getByRole('checkbox',{name:'فایل 1'}));fireEvent.click(screen.getByRole('checkbox',{name:'فایل 2'}));
 const table=screen.getByRole('table');
 fireEvent.click(within(table).getAllByRole('button',{name:'بدون علاقه'})[0]);
 fireEvent.click(within(screen.getByRole('dialog',{name:'تأیید عدم علاقه'})).getByRole('button',{name:'تأیید عدم علاقه'}));
 await screen.findByText('حداقل دو فایل معرفی‌شده انتخاب کنید.');
 expect(post).toHaveBeenCalledWith('/crm/api/introductions/2/feedback/',{customer_interest:'NOT_INTERESTED',version:1});
 expect(screen.queryByRole('checkbox',{name:'فایل 2'})).toBeNull();
});

it('disables comparison until two eligible files exist and includes unanswered choices once eligible',()=>{
 const mounted=render(<IntroductionsComparison introductions={[{...intros[0],customer_interest:'UNKNOWN'}]} csrfToken="" navigate={vi.fn()}/>);
 expect((screen.getByRole('button',{name:'مقایسه فایل‌ها'}) as HTMLButtonElement).disabled).toBe(true);
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(screen.getByText(/برای مقایسه حداقل دو معرفی باز لازم است/)).toBeTruthy();
 mounted.rerender(<IntroductionsComparison introductions={[{...intros[0],customer_interest:'UNKNOWN'},intros[1]]} csrfToken="" navigate={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'مقایسه فایل‌ها'}));
 const dialog=screen.getByRole('dialog');
 expect(within(dialog).getByRole('checkbox',{name:'فایل 1'})).toBeTruthy();
 expect(within(dialog).getByRole('checkbox',{name:'فایل 2'})).toBeTruthy();
 expect(within(dialog).queryByRole('img')).toBeNull();
});

it('prints only the selected comparison with real features and no action controls',async()=>{
 vi.stubGlobal('fetch',vi.fn(async input=>new Response(JSON.stringify({id:Number(String(input).match(/explore\/(\d+)/)?.[1]),propertyAttributeDetails:[{name:'parking',displayName:'پارکینگ',value:false}],attributeDetails:[]}))));
 const append=document.body.appendChild.bind(document.body);
 vi.spyOn(document.body,'appendChild').mockImplementation((node:any)=>{const result=append(node);if(node.tagName==='IFRAME'){node.contentWindow.print=vi.fn();node.contentWindow.focus=vi.fn();}return result;});
 render(<IntroductionsComparison introductions={intros} csrfToken="" navigate={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'مقایسه فایل‌ها'}));
 fireEvent.click(screen.getByRole('checkbox',{name:'فایل 1'}));fireEvent.click(screen.getByRole('checkbox',{name:'فایل 2'}));
 await within(screen.getByRole('table')).findByText('پارکینگ');
 fireEvent.click(screen.getByRole('button',{name:'چاپ مقایسه'}));
 await waitFor(()=>expect(document.querySelector('iframe[data-crm-print]')).toBeTruthy());
 const frame=document.querySelector('iframe[data-crm-print]') as HTMLIFrameElement;
 expect(frame.contentDocument!.body.textContent).toContain('پارکینگ');expect(frame.contentDocument!.body.textContent).toContain('ندارد');
 expect(frame.contentDocument!.querySelectorAll('button')).toHaveLength(0);expect(frame.contentDocument!.body.textContent).not.toContain('فایل 3');frame.remove();vi.restoreAllMocks();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
