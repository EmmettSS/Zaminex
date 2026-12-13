// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {LocationSelect} from './LocationSelect';
import {PermissionProvider} from '../../lib/permissions';
import {apiFetch} from '../../lib/apiClient';
import {setRequestAccess} from '../../lib/requestPermissions';
afterEach(()=>{cleanup();setRequestAccess(null);vi.unstubAllGlobals();});
const tree=[{id:1,name:'p',displayName:'استان',cities:[{id:2,name:'c',displayName:'شهر',districts:[{id:3,name:'old',displayName:'محله قبلی'}]}]}];
const base={tree,provinceId:'1',cityId:'2',districtId:'',onProvinceChange:vi.fn(),onCityChange:vi.fn()};
function search(){fireEvent.click(screen.getByRole('button',{name:'انتخاب محله'}));fireEvent.change(screen.getByPlaceholderText('جستجوی محله…'),{target:{value:'آزمایشی'}});}
it.each([null,[],['case.create'],['case.appraise']])('hides creation without explicit district-management grant: %j',permissions=>{
 const create=vi.fn();render(<PermissionProvider role="consultant" permissions={permissions}><LocationSelect {...base} onDistrictCreate={create} onDistrictChange={vi.fn()}/></PermissionProvider>);search();
 expect(screen.queryByRole('button',{name:'افزودن «آزمایشی»'})).toBeNull();fireEvent.keyDown(screen.getByPlaceholderText('جستجوی محله…'),{key:'Enter'});expect(create).not.toHaveBeenCalled();
});
it('allows explicit grant then hides creation and ignores a pending result after revocation',async()=>{
 let finish!:(v:any)=>void;const create=vi.fn(()=>new Promise<any>(resolve=>{finish=resolve;}));const change=vi.fn();
 const node=(permissions:string[])=> <PermissionProvider role="consultant" permissions={permissions}><LocationSelect {...base} onDistrictCreate={create} onDistrictChange={change}/></PermissionProvider>;
 const view=render(node(['basics.manage']));search();fireEvent.click(screen.getByRole('button',{name:'افزودن «آزمایشی»'}));view.rerender(node([]));
 expect(screen.queryByRole('button',{name:'افزودن «آزمایشی»'})).toBeNull();await act(async()=>{finish({id:9,name:'new',displayName:'آزمایشی'});});expect(change).not.toHaveBeenCalled();
});
it.each(['case.create','case.appraise'])('does not send district creation requests with only %s',async permission=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);setRequestAccess({authenticated:true,role:'consultant',permissions:[permission]});
 await expect(apiFetch('/basics/api/districts/resolve/',{method:'POST',body:'{}'})).rejects.toThrow();expect(fetcher).not.toHaveBeenCalled();
});
