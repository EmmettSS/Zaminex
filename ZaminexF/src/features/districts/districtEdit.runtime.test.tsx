// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {setRequestAccess} from '../../shared/lib/requestPermissions';
import {getNavigationGroups,getSettingsEntries} from '../../shared/lib/navigation';
import {DistrictsPage} from './pages/DistrictsPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();setRequestAccess(null);});
it.each(['internal_manager','general_manager','admin'] as const)('places permitted base data once outside settings for %s',role=>{
 expect(getNavigationGroups(role,['basics.manage']).filter(g=>g.heading==='اطلاعات پایه')).toHaveLength(1);
 expect(getNavigationGroups(role,['basics.manage']).flatMap(g=>g.items).filter(i=>i.page==='manage-districts')).toHaveLength(1);
 expect(getSettingsEntries(role,['basics.manage']).some(i=>i.page==='manage-districts')).toBe(false);
 expect(getNavigationGroups(role,[]).flatMap(g=>g.items).some(i=>i.page==='manage-districts')).toBe(false);
});
it.each(['province','city','district'])('edits %s name without changing relations',async level=>{
 const endpoint=level==='province'?'provinces':level==='city'?'cities':'districts';let name='نام آزمایشی';
 const fetcher=vi.fn(async(_input:unknown,init?:RequestInit)=>{
 if(init?.method==='PATCH'){name=JSON.parse(String(init.body)).displayName;return new Response(JSON.stringify({id:1,displayName:name}));}
 return new Response(JSON.stringify([{id:1,displayName:name,isActive:true,province:1,city:1}]));});vi.stubGlobal('fetch',fetcher);
 const changed=vi.fn();render(<PermissionProvider permissions={['basics.manage']}><DistrictsPage csrfToken="" onDistrictsChanged={changed}/></PermissionProvider>);
 if(level!=='province')fireEvent.click(screen.getByRole('button',{name:level==='city'?'شهرها':'محله‌ها',exact:true}));
 fireEvent.click(await screen.findByRole('button',{name:'ویرایش نام آزمایشی'}));
 fireEvent.change(screen.getByRole('textbox',{name:'نام جدید'}),{target:{value:'نام تازه آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));await waitFor(()=>expect(changed).toHaveBeenCalledOnce());
 const call=fetcher.mock.calls.find(([,init])=>init?.method==='PATCH');expect(String(call?.[0])).toBe(`/basics/api/${endpoint}/1/`);
 expect(JSON.parse(String(call?.[1]?.body))).toEqual({displayName:'نام تازه آزمایشی'});expect(screen.queryByRole('dialog')).toBeNull();
});
it('preserves draft after server denial and cancels without another write',async()=>{
 const fetcher=vi.fn(async(_input:unknown,init?:RequestInit)=>new Response(JSON.stringify(init?.method==='PATCH'?{detail:'اجازه ویرایش ندارید'}:[{id:1,displayName:'آزمایشی',isActive:true}]),{status:init?.method==='PATCH'?403:200}));vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider permissions={['basics.manage']}><DistrictsPage csrfToken="" onDistrictsChanged={vi.fn()}/></PermissionProvider>);
 fireEvent.click(await screen.findByRole('button',{name:'ویرایش آزمایشی'}));fireEvent.change(screen.getByRole('textbox',{name:'نام جدید'}),{target:{value:'نام محفوظ'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));expect(await screen.findByRole('alert')).toBeTruthy();expect((screen.getByRole('textbox',{name:'نام جدید'}) as HTMLInputElement).value).toBe('نام محفوظ');
 const writes=fetcher.mock.calls.filter(([,init])=>init?.method==='PATCH').length;fireEvent.click(screen.getByRole('button',{name:'انصراف'}));expect(fetcher.mock.calls.filter(([,init])=>init?.method==='PATCH')).toHaveLength(writes);
});

it('closes editing after permission revocation and sends no update',async()=>{
 const fetcher=vi.fn(async(_input:unknown,_init?:RequestInit)=>new Response(JSON.stringify([{id:1,displayName:'آزمایشی',isActive:true}])));vi.stubGlobal('fetch',fetcher);
 const node=(permissions:string[]) => <PermissionProvider permissions={permissions}><DistrictsPage csrfToken="" onDistrictsChanged={vi.fn()}/></PermissionProvider>;
 const view=render(node(['basics.manage']));fireEvent.click(await screen.findByRole('button',{name:'ویرایش آزمایشی'}));
 view.rerender(node([]));await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());expect(screen.queryByRole('button',{name:'ویرایش آزمایشی'})).toBeNull();
 expect(fetcher.mock.calls.every(call=>!(call[1] as RequestInit|undefined)?.method || (call[1] as RequestInit).method==='GET')).toBe(true);
});
