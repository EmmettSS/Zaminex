// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {setRequestAccess} from '../../shared/lib/requestPermissions';
import {DistrictsPage} from './pages/DistrictsPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();setRequestAccess(null);});
it.each(['admin','internal_manager','general_manager'] as const)('uses the shared geography controls and independent range grant for %s',async role=>{
 const fetcher=vi.fn(async(_input:unknown,_init?:RequestInit)=>new Response(JSON.stringify([{id:1,displayName:'آزمایشی',isActive:true,city:1,province:1}])));vi.stubGlobal('fetch',fetcher);
 const node=(permissions:string[])=><PermissionProvider role={role} permissions={permissions}><DistrictsPage csrfToken="" onDistrictsChanged={vi.fn()}/></PermissionProvider>;
 const view=render(node(['basics.manage','scope.edit']));
 expect(await screen.findByRole('button',{name:'ویرایش آزمایشی'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'محله‌ها'}));
 expect(screen.getByRole('checkbox',{name:'افزودن خودکار به رنج‌ها'})).toBeTruthy();
 view.rerender(node(['basics.manage']));
 expect(screen.queryByRole('checkbox',{name:'افزودن خودکار به رنج‌ها'})).toBeNull();
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('range_options'))).toBe(false);
});
