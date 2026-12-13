// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
const mocks=vi.hoisted(()=>({search:vi.fn(),resolve:vi.fn(),flyTo:vi.fn(),map:{getCenter:()=>({lat:36.5,lng:53}),invalidateSize:vi.fn()}}));
vi.mock('../../lib/iranLocations',()=>({DEFAULT_VIEW_CENTER:[36.4,53.2],DEFAULT_VIEW_ZOOM:8,searchPlaceCandidates:mocks.search,resolvePlace:mocks.resolve}));
vi.mock('react-leaflet',()=>({MapContainer:({children}:{children:React.ReactNode})=><div>{children}</div>,TileLayer:()=>null,Marker:()=>null,Popup:()=>null,useMap:()=>({...mocks.map,flyTo:mocks.flyTo}),useMapEvents:()=>null}));
vi.mock('./PropertyMarkerPopup',()=>({makePinIcon:()=>({}),PropertyMarkerPopupBody:()=>null}));
import {PropertyMapPicker} from './PropertyMapPicker';
afterEach(()=>{cleanup();vi.clearAllMocks();});
const candidates=[{label:'کوچه معلم، ساری، مازندران',location:[36.51,53.01]},{label:'خیابان معلم، ساری، مازندران',location:[36.52,53.02]}];
it('district selection lists full addresses; only explicit choice pans and confirmation saves',async()=>{
 mocks.search.mockResolvedValue({status:'found',candidates});
 const change=vi.fn();render(<PropertyMapPicker value={null} onChange={change} provinceName="مازندران" cityName="ساری" districtName="معلم" showUtmEntry={false}/>);
 const street=await screen.findByRole('button',{name:'خیابان معلم، ساری، مازندران'});
 expect(screen.getByRole('button',{name:'کوچه معلم، ساری، مازندران'})).toBeTruthy();
 expect(mocks.flyTo).not.toHaveBeenCalled();expect(change).not.toHaveBeenCalled();
 fireEvent.click(street);
 await waitFor(()=>expect(mocks.flyTo).toHaveBeenCalledWith([36.52,53.02],15,{duration:0.8}));
 expect(change).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'تایید موقعیت ملک'}));expect(change).toHaveBeenCalledWith([36.5,53]);
});
it('free text also requires choosing an address and does not submit the surrounding form',async()=>{
 mocks.search.mockResolvedValue({status:'found',candidates});const submit=vi.fn(e=>e.preventDefault());
 render(<form noValidate onSubmit={submit}><PropertyMapPicker value={null} onChange={vi.fn()} showUtmEntry={false}/></form>);
 const input=screen.getByPlaceholderText('جستجوی مکان (محله، شهر، آدرس)…');
 fireEvent.change(input,{target:{value:'معلم'}});fireEvent.keyDown(input,{key:'Enter'});
 await screen.findByRole('button',{name:'خیابان معلم، ساری، مازندران'});
 // No automatic result pan: initial default focus may have flown once.
 expect(mocks.flyTo.mock.calls.some(([point])=>point[0]===36.51 || point[0]===36.52)).toBe(false);
 expect(submit).not.toHaveBeenCalled();
 fireEvent.change(input,{target:{value:'معلم جدید'}});
 expect(screen.queryByRole('button',{name:'خیابان معلم، ساری، مازندران'})).toBeNull();
});
it('discards stale district results when the selected city changes',async()=>{
 let finish:(value:unknown)=>void=()=>{};
 mocks.search.mockReturnValueOnce(new Promise(resolve=>{finish=resolve;})).mockResolvedValueOnce({status:'not_found'});
 const {rerender}=render(<PropertyMapPicker value={null} onChange={vi.fn()} cityName="ساری" districtName="معلم" showUtmEntry={false}/>);
 rerender(<PropertyMapPicker value={null} onChange={vi.fn()} cityName="بابل" districtName="معلم" showUtmEntry={false}/>);
 await waitFor(()=>expect(mocks.search).toHaveBeenCalledTimes(2));
 finish({status:'found',candidates});
 await waitFor(()=>expect(screen.queryByRole('button',{name:'خیابان معلم، ساری، مازندران'})).toBeNull());
});
