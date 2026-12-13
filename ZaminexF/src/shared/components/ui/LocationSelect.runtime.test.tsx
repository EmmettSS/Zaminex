// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render as rtlRender,screen,waitFor,act} from '@testing-library/react';
import {PermissionProvider} from '../../lib/permissions';
import {LocationSelect,useLocationTree,findLocationPath} from './LocationSelect';
const render=(ui:React.ReactElement)=>rtlRender(ui,{wrapper:({children})=><PermissionProvider permissions={['basics.manage']}>{children}</PermissionProvider>});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const tree=[{id:1,name:'p',displayName:'استان',cities:[{id:2,name:'c',displayName:'شهر',districts:[{id:3,name:'moalem-no',displayName:'معلم نو'}]},{id:4,name:'c2',displayName:'شهر دوم',districts:[]}]}];
const base={tree,provinceId:'1',cityId:'2',districtId:'',onProvinceChange:vi.fn(),onCityChange:vi.fn()};
function search(q='معلم'){fireEvent.click(screen.getByRole('button',{name:'انتخاب محله'}));fireEvent.change(screen.getByPlaceholderText('جستجوی محله…'),{target:{value:q}});}
it('offers adding معلم beside معلم نو and selects the resolved server district',async()=>{
 const change=vi.fn(),create=vi.fn().mockResolvedValue({id:8,name:'moalem',displayName:'معلم'});
 render(<LocationSelect {...base} onDistrictChange={change} onDistrictCreate={create}/>);search();
 expect(screen.getByRole('button',{name:'معلم نو'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'افزودن «معلم»'}));
 await waitFor(()=>expect(change).toHaveBeenCalledWith('8',expect.objectContaining({displayName:'معلم'})));
});
it('keeps exact existing resolution available and selects its original id',async()=>{
 const change=vi.fn(),create=vi.fn().mockResolvedValue(tree[0].cities[0].districts[0]);
 render(<LocationSelect {...base} onDistrictChange={change} onDistrictCreate={create}/>);search('معلم نو');
 fireEvent.click(screen.getByRole('button',{name:'افزودن «معلم نو»'}));
 await waitFor(()=>expect(change).toHaveBeenCalledWith('3',expect.anything()));
});
it('retains query and an actionable error after failure without double submission',async()=>{
 let reject!:(e:Error)=>void;const create=vi.fn(()=>new Promise<never>((_,r)=>{reject=r;}));
 render(<LocationSelect {...base} onDistrictChange={vi.fn()} onDistrictCreate={create}/>);search();
 const add=screen.getByRole('button',{name:'افزودن «معلم»'});fireEvent.click(add);fireEvent.click(add);expect(create).toHaveBeenCalledTimes(1);
 await act(async()=>reject(new Error('دسترسی ندارید')));
 expect(screen.getByRole('alert').textContent).toContain('دسترسی ندارید');expect((screen.getByPlaceholderText('جستجوی محله…') as HTMLInputElement).value).toBe('معلم');
 expect((screen.getByRole('button',{name:'افزودن «معلم»'}) as HTMLButtonElement).disabled).toBe(false);
});
it('does not select an old-city result after the city changes while pending',async()=>{
 let resolve!:(v:any)=>void;const create=vi.fn(()=>new Promise<any>(r=>{resolve=r;})),change=vi.fn();
 const view=render(<LocationSelect {...base} onDistrictChange={change} onDistrictCreate={create}/>);search();fireEvent.click(screen.getByRole('button',{name:'افزودن «معلم»'}));
 view.rerender(<LocationSelect {...base} cityId="4" onDistrictChange={change} onDistrictCreate={create}/>);
 await act(async()=>resolve({id:8,name:'m',displayName:'معلم'}));expect(change).not.toHaveBeenCalled();
});
it('does not offer creation for consumers without the callback',()=>{render(<LocationSelect {...base} onDistrictChange={vi.fn()}/>);search();expect(screen.queryByRole('button',{name:'افزودن «معلم»'})).toBeNull();});
it('resolves via csrf API and merges a new district into the actual parent tree',async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(tree))).mockResolvedValueOnce(new Response(JSON.stringify({id:8,name:'m',displayName:'معلم',city:2,province:1,created:true})));
 vi.stubGlobal('fetch',fetcher);
 function Harness(){const locations=useLocationTree('test-csrf');return <><button onClick={()=>locations.resolveDistrict('معلم','2','1')}>resolve</button><output>{JSON.stringify(findLocationPath(locations.tree,8))}:{locations.tree[0]?.cities[0]?.districts.map(d=>d.displayName).join(',')}</output></>;}
 render(<Harness/>);await waitFor(()=>expect(screen.getByRole('status').textContent).toContain('معلم نو'));
 fireEvent.click(screen.getByRole('button',{name:'resolve'}));await waitFor(()=>expect(screen.getByRole('status').textContent).toContain('"cityId":"2"'));
 expect(fetcher.mock.calls[1][1]).toMatchObject({method:'POST',headers:expect.objectContaining({'X-CSRFToken':'test-csrf'}),body:JSON.stringify({city:2,province:1,display_name:'معلم'})});
});
