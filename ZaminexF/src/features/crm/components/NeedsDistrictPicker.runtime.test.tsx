// @vitest-environment jsdom
import {useState} from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {render, cleanup, fireEvent, screen, within} from '@testing-library/react';
import {NeedsDistrictPicker} from './NeedsDistrictPicker';
import {apiFetch} from '../../../shared/lib/apiClient';
vi.mock('../../../shared/lib/apiClient',()=>({apiFetch:vi.fn()}));
const tree=[{id:1,displayName:'استان اول',cities:[{id:10,displayName:'شهر اول',districts:Array.from({length:200},(_,i)=>({id:i+1,displayName:`منطقه ${i+1}`}))}]},{id:2,displayName:'استان دوم',cities:[{id:20,displayName:'شهر دوم',districts:[{id:301,displayName:'منطقه دیگر'}]}]}];
afterEach(()=>{cleanup();vi.resetAllMocks();});
function Picker({initial=[],allowedDistrictIds}:{initial?:string[];allowedDistrictIds?:number[]}){const [value,setValue]=useState(initial);return <><NeedsDistrictPicker value={value} onChange={setValue} districts={[]} allowedDistrictIds={allowedDistrictIds}/><output data-testid="selected">{JSON.stringify(value)}</output></>;}
function reply(){vi.mocked(apiFetch).mockResolvedValue({ok:true,json:async()=>tree} as Response);}
it('keeps 200 districts out of the form, scopes by province/city and searches inside a bounded dialog',async()=>{
 reply();render(<Picker/>);expect(screen.queryByRole('checkbox')).toBeNull();expect(apiFetch).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));
 fireEvent.click(await screen.findByRole('combobox',{name:'استان'}));fireEvent.click(screen.getByRole('option',{name:'استان اول'}));
 const dialog=screen.getByRole('dialog',{name:'انتخاب مناطق مطلوب'});expect(within(dialog).getAllByRole('checkbox')).toHaveLength(200);expect(within(dialog).queryByLabelText('منطقه دیگر')).toBeNull();
 fireEvent.change(within(dialog).getByRole('textbox',{name:'جست‌وجوی منطقه'}),{target:{value:'منطقه 200'}});expect(within(dialog).getAllByRole('checkbox')).toHaveLength(1);
 fireEvent.click(within(dialog).getByLabelText('منطقه 200'));expect(screen.getByTestId('selected').textContent).toBe('[]');
 fireEvent.click(within(dialog).getByRole('button',{name:/تأیید انتخاب/}));expect(screen.getByTestId('selected').textContent).toBe('["200"]');expect(screen.getByText('استان اول / شهر اول / منطقه 200')).toBeTruthy();
});
it('cancels without changing saved unknown IDs and preserves selections across cities',async()=>{
 reply();render(<Picker initial={['999']}/>);fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));
 fireEvent.click(await screen.findByRole('combobox',{name:'استان'}));fireEvent.click(screen.getByRole('option',{name:'استان اول'}));fireEvent.click(screen.getByLabelText('منطقه 1'));
 fireEvent.click(screen.getByRole('combobox',{name:'استان'}));fireEvent.click(screen.getByRole('option',{name:'استان دوم'}));fireEvent.click(screen.getByLabelText('منطقه دیگر'));
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));expect(screen.getByTestId('selected').textContent).toBe('["999"]');
 fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));fireEvent.click(await screen.findByRole('combobox',{name:'استان'}));fireEvent.click(screen.getByRole('option',{name:'استان اول'}));expect((screen.getByLabelText('منطقه 1') as HTMLInputElement).checked).toBe(false);
 fireEvent.click(screen.getByLabelText('منطقه 1'));fireEvent.click(screen.getByRole('combobox',{name:'استان'}));fireEvent.click(screen.getByRole('option',{name:'استان دوم'}));fireEvent.click(screen.getByLabelText('منطقه دیگر'));fireEvent.click(screen.getByRole('button',{name:/تأیید انتخاب/}));expect(JSON.parse(screen.getByTestId('selected').textContent!)).toEqual(['999','1','301']);
});
it('distinguishes loading failures from empty data and retries without dropping selected IDs',async()=>{
 vi.mocked(apiFetch).mockRejectedValue(new Error('offline'));render(<Picker initial={['999']}/>);fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));
 expect(await screen.findByRole('alert')).toBeTruthy();expect((screen.getByRole('button',{name:/تأیید انتخاب/}) as HTMLButtonElement).disabled).toBe(true);reply();fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره'}));expect(await screen.findByRole('combobox',{name:'استان'})).toBeTruthy();expect(screen.getByTestId('selected').textContent).toBe('["999"]');
});
it('resolves the full province/city path of saved regions without opening the dialog',async()=>{
 reply();render(<Picker initial={['200']}/>);expect(await screen.findByText('استان اول / شهر اول / منطقه 200')).toBeTruthy();expect(screen.queryByRole('dialog')).toBeNull();
});
it('prevents Enter in district search from implicitly submitting the surrounding inquiry form',async()=>{
 reply();render(<form><Picker/></form>);fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));await screen.findByRole('combobox',{name:'استان'});
 const enter=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});screen.getByRole('textbox',{name:'جست‌وجوی منطقه'}).dispatchEvent(enter);expect(enter.defaultPrevented).toBe(true);
});

it('toggles only permitted search results while preserving selections outside the results',async()=>{
 reply();render(<Picker initial={['301','2']} allowedDistrictIds={[1,2,10,301]}/>);
 fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));
 fireEvent.click(await screen.findByRole('combobox',{name:'استان'}));
 fireEvent.click(screen.getByRole('option',{name:'استان اول'}));
 const search=screen.getByRole('textbox',{name:'جست‌وجوی منطقه'});
 fireEvent.change(search,{target:{value:'منطقه 1'}});
 fireEvent.click(screen.getByRole('button',{name:'انتخاب همه'}));
 expect(screen.getAllByRole('checkbox',{checked:true})).toHaveLength(2);
 expect(screen.queryByLabelText('منطقه 11')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'لغو انتخاب همه'}));
 expect(screen.queryAllByRole('checkbox',{checked:true})).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:'انتخاب همه'}));
 fireEvent.click(screen.getByRole('button',{name:/تأیید انتخاب/}));
 expect(JSON.parse(screen.getByTestId('selected').textContent!)).toEqual(['301','2','1','10']);
});

it('makes a previously selected uncovered district removable without offering it again',async()=>{
 reply();
 render(<Picker initial={['2']} allowedDistrictIds={[1]}/>);
 fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));
 await screen.findByLabelText('منطقه 1');
 expect(screen.queryByLabelText('منطقه 2')).toBeNull();
 expect((screen.getByRole('button',{name:'تأیید انتخاب (۱)'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:/حذف .*منطقه 2/}));
 fireEvent.click(screen.getByLabelText('منطقه 1'));
 fireEvent.click(screen.getByRole('button',{name:'تأیید انتخاب (۱)'}));
 expect(screen.getByTestId('selected').textContent).toBe('["1"]');
});


it('refreshes districts on reopening after a new covered neighborhood was created elsewhere',async()=>{
 const oldTree=[{id:1,displayName:'استان آزمایشی',cities:[{id:10,displayName:'شهر آزمایشی',districts:[{id:1,displayName:'محله قبلی'}]}]}];
 const freshTree=[{...oldTree[0],cities:[{...oldTree[0].cities[0],districts:[...oldTree[0].cities[0].districts,{id:2,displayName:'محله تازه آزمایشی'}]}]}];
 vi.mocked(apiFetch).mockResolvedValueOnce({ok:true,json:async()=>oldTree} as Response).mockResolvedValueOnce({ok:true,json:async()=>freshTree} as Response);
 render(<Picker allowedDistrictIds={[1,2]}/>);
 fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));
 fireEvent.click(await screen.findByLabelText('محله قبلی'));
 fireEvent.click(screen.getByRole('button',{name:/تأیید انتخاب/}));
 fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));
 expect(await screen.findByLabelText('محله تازه آزمایشی')).toBeTruthy();
 expect((screen.getByLabelText('محله قبلی') as HTMLInputElement).checked).toBe(true);
 expect(apiFetch).toHaveBeenCalledTimes(2);
});
