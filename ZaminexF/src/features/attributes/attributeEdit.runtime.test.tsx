// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {setRequestAccess} from '../../shared/lib/requestPermissions';
import {AttributesPage} from './pages/AttributesPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();setRequestAccess(null);});
function setup(status=200,isCore=false){
 let name='ویژگی آزمایشی';
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>{
  const url=String(input);
  if(init?.method==='PATCH'){
   if(status!==200)return new Response(JSON.stringify({displayName:['نام تکراری است']}),{status});
   name=JSON.parse(String(init.body)).displayName;
   return new Response(JSON.stringify({id:7,displayName:name}));
  }
  if(url.includes('/attributes/'))return new Response(JSON.stringify([{id:7,name:'stable-key',displayName:name,dataType:'text',entity:'property',category:'general',unit:'',isActive:true,isCore,options:[],usageCount:2}]));
  if(url.includes('/catalog/'))return new Response(JSON.stringify({propertyTypes:[],dealTypes:[]}));
  return new Response(JSON.stringify([]));
 });vi.stubGlobal('fetch',fetcher);return fetcher;
}
const node=(permissions=['basics.attributes'])=><PermissionProvider permissions={permissions}><AttributesPage csrfToken=""/></PermissionProvider>;
it.each([false,true])('renames attribute (core=%s) using only displayName',async core=>{
 const fetcher=setup(200,core);render(node());
 fireEvent.click(await screen.findByRole('button',{name:'ویرایش ویژگی آزمایشی'}));
 fireEvent.change(screen.getByRole('textbox',{name:'نام جدید'}),{target:{value:'  نام تازه  '}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 expect(await screen.findByText('نام تازه')).toBeTruthy();
 const writes=fetcher.mock.calls.filter(([,init])=>init?.method==='PATCH');expect(writes).toHaveLength(1);
 expect(writes[0][0]).toBe('/basics/api/attributes/7/');expect(JSON.parse(String(writes[0][1]?.body))).toEqual({displayName:'نام تازه'});
});
it('keeps draft on rejection and cancels without another write',async()=>{
 const fetcher=setup(400);render(node());fireEvent.click(await screen.findByRole('button',{name:'ویرایش ویژگی آزمایشی'}));
 fireEvent.change(screen.getByRole('textbox',{name:'نام جدید'}),{target:{value:'نام محفوظ'}});fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));
 expect(await screen.findByRole('alert')).toBeTruthy();expect((screen.getByRole('textbox',{name:'نام جدید'}) as HTMLInputElement).value).toBe('نام محفوظ');
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));expect(fetcher.mock.calls.filter(([,init])=>init?.method==='PATCH')).toHaveLength(1);
});
it('prevents blank names and cancels without writing',async()=>{
 const fetcher=setup();render(node());fireEvent.click(await screen.findByRole('button',{name:'ویرایش ویژگی آزمایشی'}));
 fireEvent.change(screen.getByRole('textbox',{name:'نام جدید'}),{target:{value:'   '}});
 expect((screen.getByRole('button',{name:'ذخیره تغییرات'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));expect(fetcher.mock.calls.filter(([,init])=>init?.method==='PATCH')).toHaveLength(0);
});
it('removes editing after permission revocation',async()=>{
 const fetcher=setup();const view=render(node());fireEvent.click(await screen.findByRole('button',{name:'ویرایش ویژگی آزمایشی'}));view.rerender(node([]));
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());expect(screen.queryByRole('button',{name:'ویرایش ویژگی آزمایشی'})).toBeNull();
 expect(fetcher.mock.calls.filter(([,init])=>init?.method==='PATCH')).toHaveLength(0);
});
